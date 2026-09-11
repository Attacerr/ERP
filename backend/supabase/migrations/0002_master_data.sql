-- =============================================================================
-- 0002: Organization settings, customers, suppliers, products and services
--
-- Like organization_invites, the new tables have RLS enabled without any
-- policies: only the API (service role) can read or write them.
--
-- Master data is never hard deleted because documents (quotes, invoices,
-- expenses) will reference it. Records are archived instead.
--
-- `unique (organization_id, id)` on each master data table lets later tables
-- use composite foreign keys, so a document can never reference a record that
-- belongs to another organization.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Organization settings
-- -----------------------------------------------------------------------------

-- VAT is out of scope for the MVP.
alter table public.organizations drop column vat_number;

alter table public.organizations
  add column address_line1 text check (char_length(address_line1) <= 200),
  add column address_line2 text check (char_length(address_line2) <= 200),
  add column postal_code text check (char_length(postal_code) <= 20),
  add column city text check (char_length(city) <= 100),
  add column email text check (char_length(email) <= 254),
  add column phone text check (char_length(phone) <= 40),
  -- Printed on invoices, e.g. bank account details.
  add column payment_instructions text check (char_length(payment_instructions) <= 1000),
  add column default_payment_terms_days integer not null default 14
    check (default_payment_terms_days between 0 and 365),
  add column quote_validity_days integer not null default 30
    check (quote_validity_days between 1 and 365);

-- Re-create create_organization without the VAT parameter.
drop function public.create_organization(uuid, text, text, text, text);

create function public.create_organization(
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

  return v_organization;
end;
$$;

revoke execute on function public.create_organization(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.create_organization(uuid, text, text, text)
  to service_role;

-- -----------------------------------------------------------------------------
-- Customers and suppliers (same shape)
-- -----------------------------------------------------------------------------

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 200),
  contact_name text check (char_length(contact_name) <= 200),
  email text check (char_length(email) <= 254),
  phone text check (char_length(phone) <= 40),
  address_line1 text check (char_length(address_line1) <= 200),
  address_line2 text check (char_length(address_line2) <= 200),
  postal_code text check (char_length(postal_code) <= 20),
  city text check (char_length(city) <= 100),
  country_code char(2) check (country_code ~ '^[A-Z]{2}$'),
  notes text check (char_length(notes) <= 2000),
  archived_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create index customers_organization_name_idx
  on public.customers (organization_id, name);

create trigger customers_set_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 200),
  contact_name text check (char_length(contact_name) <= 200),
  email text check (char_length(email) <= 254),
  phone text check (char_length(phone) <= 40),
  address_line1 text check (char_length(address_line1) <= 200),
  address_line2 text check (char_length(address_line2) <= 200),
  postal_code text check (char_length(postal_code) <= 20),
  city text check (char_length(city) <= 100),
  country_code char(2) check (country_code ~ '^[A-Z]{2}$'),
  notes text check (char_length(notes) <= 2000),
  archived_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create index suppliers_organization_name_idx
  on public.suppliers (organization_id, name);

create trigger suppliers_set_updated_at
  before update on public.suppliers
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Products and services
-- -----------------------------------------------------------------------------

create type public.product_kind as enum ('product', 'service');

create table public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind public.product_kind not null default 'product',
  name text not null check (char_length(trim(name)) between 1 and 200),
  description text check (char_length(description) <= 2000),
  unit text not null default 'pcs' check (char_length(trim(unit)) between 1 and 20),
  -- Price in minor units (e.g. øre/cents) of the organization's currency.
  unit_price_minor bigint not null default 0
    check (unit_price_minor between 0 and 100000000000),
  sku text check (char_length(sku) <= 64),
  archived_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create index products_organization_name_idx
  on public.products (organization_id, name);

create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Row level security (API only)
-- -----------------------------------------------------------------------------

alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.products enable row level security;
