

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- -----------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile automatically when a user signs up. `full_name` is passed
-- from the app via `options.data.full_name` on sign up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(trim(new.raw_user_meta_data ->> 'full_name'), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep the profile email in sync when a user changes their email.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set email = coalesce(new.email, '')
  where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- -----------------------------------------------------------------------------
-- Organizations
-- -----------------------------------------------------------------------------

create type public.organization_role as enum ('owner', 'admin', 'member');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  country_code char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  vat_number text check (vat_number is null or char_length(vat_number) <= 40),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger organizations_set_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.organization_role not null default 'member',
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index organization_members_user_id_idx
  on public.organization_members (user_id);

-- Single-use invite codes. Owners can invite admins and members; admins can
-- invite members (enforced in the API). Nobody can be invited as owner.
create table public.organization_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{8}$'),
  role public.organization_role not null default 'member' check (role <> 'owner'),
  email text check (email is null or email = lower(email)),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz
);

create index organization_invites_organization_id_idx
  on public.organization_invites (organization_id);

-- -----------------------------------------------------------------------------
-- Row level security
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.organization_invites enable row level security;

-- security definer so it can be used inside organization_members policies
-- without recursing into them.
create or replace function public.is_organization_member(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members
    where organization_id = p_organization_id
      and user_id = (select auth.uid())
  );
$$;

create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "Members can read their organizations"
  on public.organizations for select
  to authenticated
  using (public.is_organization_member(id));

create policy "Members can read memberships of their organizations"
  on public.organization_members for select
  to authenticated
  using (public.is_organization_member(organization_id));



create or replace function public.create_organization(
  p_user_id uuid,
  p_name text,
  p_country_code text,
  p_currency_code text,
  p_vat_number text default null
)
returns public.organizations
language plpgsql
set search_path = ''
as $$
declare
  v_organization public.organizations;
begin
  insert into public.organizations (name, country_code, currency_code, vat_number, created_by)
  values (
    trim(p_name),
    upper(p_country_code),
    upper(p_currency_code),
    nullif(trim(p_vat_number), ''),
    p_user_id
  )
  returning * into v_organization;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_organization.id, p_user_id, 'owner');

  return v_organization;
end;
$$;

create or replace function public.accept_organization_invite(
  p_user_id uuid,
  p_code text
)
returns public.organization_members
language plpgsql
set search_path = ''
as $$
declare
  v_invite public.organization_invites;
  v_user_email text;
  v_membership public.organization_members;
begin
  select * into v_invite
  from public.organization_invites
  where code = upper(trim(p_code))
  for update;

  if not found or v_invite.revoked_at is not null then
    raise exception 'invite_not_found';
  end if;

  if v_invite.accepted_at is not null then
    raise exception 'invite_already_used';
  end if;

  if v_invite.expires_at < now() then
    raise exception 'invite_expired';
  end if;

  if v_invite.email is not null then
    select lower(email) into v_user_email from public.profiles where id = p_user_id;
    if v_user_email is distinct from v_invite.email then
      raise exception 'invite_email_mismatch';
    end if;
  end if;

  if exists (
    select 1 from public.organization_members
    where organization_id = v_invite.organization_id and user_id = p_user_id
  ) then
    raise exception 'already_member';
  end if;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_invite.organization_id, p_user_id, v_invite.role)
  returning * into v_membership;

  update public.organization_invites
  set accepted_by = p_user_id, accepted_at = now()
  where id = v_invite.id;

  return v_membership;
end;
$$;

-- Functions in the public schema are exposed through the Data API, and
-- Postgres grants EXECUTE to PUBLIC by default. These take a user id as a
-- parameter, so they must never be callable by anon/authenticated clients.
revoke execute on function public.create_organization(uuid, text, text, text, text)
  from public, anon, authenticated;
revoke execute on function public.accept_organization_invite(uuid, text)
  from public, anon, authenticated;
grant execute on function public.create_organization(uuid, text, text, text, text)
  to service_role;
grant execute on function public.accept_organization_invite(uuid, text)
  to service_role;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_user_email_change() from public, anon, authenticated;
