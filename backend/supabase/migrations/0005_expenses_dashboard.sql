-- =============================================================================
-- 0005: Expenses, receipts, activity feed and dashboard figures
--
-- As before, tables have RLS enabled without policies (API only), views use
-- security_invoker, and functions are callable by the API (service role) only.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Expense categories
-- -----------------------------------------------------------------------------

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

-- One category per name per organization, ignoring case.
create unique index expense_categories_organization_name_idx
  on public.expense_categories (organization_id, lower(name));

create trigger expense_categories_set_updated_at
  before update on public.expense_categories
  for each row execute function public.set_updated_at();

-- Default categories for a new organization. Safe to run more than once.
create function public.seed_default_expense_categories(p_organization_id uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.expense_categories (organization_id, name)
  select p_organization_id, name
  from unnest(array[
    'Materials',
    'Equipment & tools',
    'Software & subscriptions',
    'Travel',
    'Vehicle & fuel',
    'Office',
    'Marketing',
    'Other'
  ]) as name
  on conflict (organization_id, lower(name)) do nothing;
$$;

-- New organizations get the default categories.
create or replace function public.create_organization(
  p_user_id uuid,
  p_name text,
  p_country_code text,
  p_currency_code text
)
returns public.organizations
language plpgsql
set search_path = ''
as $$
declare
  v_organization public.organizations;
begin
  insert into public.organizations (name, country_code, currency_code, created_by)
  values (trim(p_name), upper(p_country_code), upper(p_currency_code), p_user_id)
  returning * into v_organization;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_organization.id, p_user_id, 'owner');

  perform public.seed_default_expense_categories(v_organization.id);

  return v_organization;
end;
$$;

-- Existing organizations get them too.
select public.seed_default_expense_categories(id) from public.organizations;

-- -----------------------------------------------------------------------------
-- Expenses
-- -----------------------------------------------------------------------------

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  category_id uuid not null,
  supplier_id uuid,
  description text not null check (char_length(trim(description)) between 1 and 200),
  amount_minor bigint not null check (amount_minor > 0 and amount_minor <= 100000000000),
  -- Set from the organization on insert (see trigger below).
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  spent_on date not null default current_date,
  payment_method public.payment_method not null default 'card',
  notes text check (char_length(notes) <= 2000),
  -- Object path in the private "receipts" storage bucket.
  receipt_path text check (char_length(receipt_path) <= 300),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  constraint expenses_category_fkey foreign key (organization_id, category_id)
    references public.expense_categories (organization_id, id),
  constraint expenses_supplier_fkey foreign key (organization_id, supplier_id)
    references public.suppliers (organization_id, id)
);

create index expenses_organization_spent_on_idx
  on public.expenses (organization_id, spent_on desc);
create index expenses_category_idx on public.expenses (organization_id, category_id);
create index expenses_supplier_idx on public.expenses (organization_id, supplier_id);

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

-- Expenses are recorded in the organization's currency.
create function public.set_expense_currency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select currency_code into new.currency_code
  from public.organizations
  where id = new.organization_id;
  return new;
end;
$$;

create trigger expenses_set_currency
  before insert on public.expenses
  for each row execute function public.set_expense_currency();

create view public.expense_list
with (security_invoker = true)
as
select
  e.id,
  e.organization_id,
  e.spent_on,
  e.description,
  e.amount_minor,
  e.currency_code,
  e.payment_method,
  e.category_id,
  c.name as category_name,
  e.supplier_id,
  s.name as supplier_name,
  e.receipt_path is not null as has_receipt,
  e.created_at
from public.expenses e
join public.expense_categories c
  on c.organization_id = e.organization_id and c.id = e.category_id
left join public.suppliers s
  on s.organization_id = e.organization_id and s.id = e.supplier_id;

-- -----------------------------------------------------------------------------
-- Receipt storage
--
-- Private bucket: the app never reads it directly. The API hands out short
-- lived signed URLs for uploading and viewing. Paths are
-- {organization_id}/{expense_id}/{uuid}.jpg
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760, array['image/jpeg', 'image/png', 'image/heic'])
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- Activity feed
--
-- Written by the API after successful changes (backend/src/lib/activity.ts).
-- -----------------------------------------------------------------------------

create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  kind text not null check (char_length(kind) between 1 and 60),
  entity_type text not null check (entity_type in ('quote', 'invoice', 'expense')),
  entity_id uuid not null,
  summary text not null check (char_length(summary) between 1 and 300),
  amount_minor bigint,
  created_at timestamptz not null default now()
);

create index activity_events_organization_created_idx
  on public.activity_events (organization_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Dashboard
-- -----------------------------------------------------------------------------

-- Figures for the dashboard. Period figures cover p_from..p_to (inclusive);
-- outstanding, overdue and open quotes are as of today.
create function public.dashboard_summary(p_organization_id uuid, p_from date, p_to date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'invoiced_minor', (
      select coalesce(sum(total_minor), 0) from public.invoices
      where organization_id = p_organization_id and status = 'sent'
        and issue_date between p_from and p_to
    ),
    'received_minor', (
      select coalesce(sum(amount_minor), 0) from public.invoice_payments
      where organization_id = p_organization_id and paid_on between p_from and p_to
    ),
    'expenses_minor', (
      select coalesce(sum(amount_minor), 0) from public.expenses
      where organization_id = p_organization_id and spent_on between p_from and p_to
    ),
    'outstanding_minor', (
      select coalesce(sum(total_minor - amount_paid_minor), 0) from public.invoices
      where organization_id = p_organization_id and status = 'sent'
    ),
    'overdue_count', (
      select count(*) from public.invoices
      where organization_id = p_organization_id and status = 'sent'
        and amount_paid_minor < total_minor and due_date < current_date
    ),
    'overdue_minor', (
      select coalesce(sum(total_minor - amount_paid_minor), 0) from public.invoices
      where organization_id = p_organization_id and status = 'sent'
        and amount_paid_minor < total_minor and due_date < current_date
    ),
    'open_quotes_count', (
      select count(*) from public.quotes
      where organization_id = p_organization_id and status in ('draft', 'sent')
    ),
    'open_quotes_minor', (
      select coalesce(sum(total_minor), 0) from public.quotes
      where organization_id = p_organization_id and status in ('draft', 'sent')
    ),
    'top_categories', (
      select coalesce(jsonb_agg(top order by top.amount_minor desc), '[]'::jsonb)
      from (
        select c.id, c.name, sum(e.amount_minor) as amount_minor
        from public.expenses e
        join public.expense_categories c
          on c.organization_id = e.organization_id and c.id = e.category_id
        where e.organization_id = p_organization_id and e.spent_on between p_from and p_to
        group by c.id, c.name
        order by amount_minor desc
        limit 5
      ) as top
    )
  );
$$;

-- -----------------------------------------------------------------------------
-- Access (API only)
-- -----------------------------------------------------------------------------

alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;
alter table public.activity_events enable row level security;

revoke all on public.expense_list from public, anon, authenticated;
grant select on public.expense_list to service_role;

revoke execute on function public.seed_default_expense_categories(uuid) from public, anon, authenticated;
revoke execute on function public.set_expense_currency() from public, anon, authenticated;
revoke execute on function public.dashboard_summary(uuid, date, date) from public, anon, authenticated;
grant execute on function public.seed_default_expense_categories(uuid) to service_role;
grant execute on function public.dashboard_summary(uuid, date, date) to service_role;
