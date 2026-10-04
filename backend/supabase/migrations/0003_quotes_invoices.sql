-- =============================================================================
-- 0003: Quotes, invoices and payments
--
-- Flow: quote (draft → sent → accepted/declined) → invoice (draft → sent →
-- void) → payments. Payment status (unpaid / partially paid / paid / overdue)
-- is derived from amount_paid_minor, total_minor and due_date; it isn't stored.
--
-- Rules enforced here rather than in the API, so they hold for every caller:
--   * Totals are calculated by the database from the lines (save_* functions).
--   * Quote and invoice status changes follow fixed transitions (triggers).
--   * Accepted/declined quotes and sent/void invoices can't be edited.
--   * Invoice numbers are assigned when an invoice is sent, from a per
--     organization counter, so issued invoices are numbered without gaps.
--     Only drafts (which have no number) can be deleted.
--   * Payments can't exceed the invoice total.
--
-- As in 0002, tables have RLS enabled without policies (API only), and
-- composite foreign keys keep every reference inside one organization.
-- Functions raise stable error messages that the API maps to HTTP errors.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Types
-- -----------------------------------------------------------------------------

create type public.quote_status as enum ('draft', 'sent', 'accepted', 'declined');
create type public.invoice_status as enum ('draft', 'sent', 'void');
create type public.payment_method as enum ('bank_transfer', 'card', 'cash', 'other');

-- -----------------------------------------------------------------------------
-- Document numbering
-- -----------------------------------------------------------------------------

create table public.document_sequences (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('quote', 'invoice')),
  next_value integer not null check (next_value > 0),
  primary key (organization_id, kind)
);

-- Returns the next number for an organization, e.g. Q-0001 or INV-0042.
-- The upsert locks the counter row until the calling transaction ends, so
-- concurrent calls can't get the same number, and a rolled back transaction
-- gives its number back.
create function public.next_document_number(p_organization_id uuid, p_kind text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_value integer;
  v_digits text;
begin
  insert into public.document_sequences as s (organization_id, kind, next_value)
  values (p_organization_id, p_kind, 2)
  on conflict (organization_id, kind) do update set next_value = s.next_value + 1
  returning s.next_value - 1 into v_value;

  v_digits := v_value::text;
  return case p_kind when 'quote' then 'Q-' else 'INV-' end
    || lpad(v_digits, greatest(4, char_length(v_digits)), '0');
end;
$$;

-- -----------------------------------------------------------------------------
-- Line amounts
--
-- subtotal = round(quantity × unit price)
-- discount = round(subtotal × discount % / 100)
-- total    = subtotal − discount
-- All amounts are minor units; round() rounds halves away from zero. The app
-- mirrors this for live totals while editing (app/src/lib/totals.ts).
-- -----------------------------------------------------------------------------

create function public.compute_line_amounts(
  p_quantity numeric,
  p_unit_price_minor bigint,
  p_discount_percent numeric,
  out subtotal_minor bigint,
  out discount_minor bigint,
  out total_minor bigint
)
language sql
immutable
set search_path = ''
as $$
  select gross, discount, gross - discount
  from (select round(p_quantity * p_unit_price_minor)::bigint as gross) g,
       lateral (select round(gross * p_discount_percent / 100)::bigint as discount) d;
$$;

-- -----------------------------------------------------------------------------
-- Quotes
-- -----------------------------------------------------------------------------

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  number text not null,
  customer_id uuid not null,
  status public.quote_status not null default 'draft',
  issue_date date not null default current_date,
  valid_until date not null,
  notes text check (char_length(notes) <= 2000),
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  subtotal_minor bigint not null default 0 check (subtotal_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  total_minor bigint not null default 0 check (total_minor >= 0),
  sent_at timestamptz,
  accepted_at timestamptz,
  declined_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total_minor = subtotal_minor - discount_minor),
  check (valid_until >= issue_date),
  unique (organization_id, number),
  unique (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers (organization_id, id)
);

create index quotes_organization_status_idx
  on public.quotes (organization_id, status, issue_date desc);
create index quotes_customer_idx on public.quotes (organization_id, customer_id);

create table public.quote_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  quote_id uuid not null,
  position integer not null check (position >= 0),
  -- Where the line came from; null for free-text lines.
  product_id uuid,
  description text not null check (char_length(trim(description)) between 1 and 1000),
  quantity numeric(12, 2) not null check (quantity > 0 and quantity <= 1000000),
  unit text not null check (char_length(trim(unit)) between 1 and 20),
  unit_price_minor bigint not null check (unit_price_minor between 0 and 100000000000),
  discount_percent numeric(5, 2) not null default 0 check (discount_percent between 0 and 100),
  line_subtotal_minor bigint not null check (line_subtotal_minor >= 0),
  line_discount_minor bigint not null check (line_discount_minor >= 0),
  line_total_minor bigint not null check (line_total_minor >= 0),
  check (line_total_minor = line_subtotal_minor - line_discount_minor),
  unique (quote_id, position),
  foreign key (organization_id, quote_id)
    references public.quotes (organization_id, id) on delete cascade,
  foreign key (organization_id, product_id) references public.products (organization_id, id)
);

create trigger quotes_set_updated_at
  before update on public.quotes
  for each row execute function public.set_updated_at();

-- Allowed status changes: draft → sent → accepted | declined. Stamps the
-- matching timestamp, and locks accepted/declined quotes.
create function public.check_quote_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('accepted', 'declined')
     and (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
    raise exception 'quote_not_editable';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'draft' and new.status = 'sent')
      or (old.status = 'sent' and new.status in ('accepted', 'declined'))
    ) then
      raise exception 'invalid_status_transition';
    end if;

    case new.status
      when 'sent' then new.sent_at := coalesce(new.sent_at, now());
      when 'accepted' then new.accepted_at := coalesce(new.accepted_at, now());
      when 'declined' then new.declined_at := coalesce(new.declined_at, now());
      else null;
    end case;
  end if;

  return new;
end;
$$;

create trigger quotes_check_update
  before update on public.quotes
  for each row execute function public.check_quote_update();

-- Only drafts can be deleted directly. Cascades (pg_trigger_depth() > 1),
-- e.g. deleting a whole organization, are allowed.
create function public.check_quote_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'draft' and pg_trigger_depth() = 1 then
    raise exception 'quote_not_deletable';
  end if;
  return old;
end;
$$;

create trigger quotes_check_delete
  before delete on public.quotes
  for each row execute function public.check_quote_delete();

-- Lines of accepted/declined quotes can't change.
create function public.check_quote_lines_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status public.quote_status;
begin
  if pg_trigger_depth() > 1 then
    return coalesce(new, old);
  end if;

  select status into v_status
  from public.quotes
  where id = coalesce(new.quote_id, old.quote_id);

  if v_status in ('accepted', 'declined') then
    raise exception 'quote_not_editable';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger quote_lines_check_change
  before insert or update or delete on public.quote_lines
  for each row execute function public.check_quote_lines_change();

-- -----------------------------------------------------------------------------
-- Invoices
-- -----------------------------------------------------------------------------

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  -- Assigned when the invoice is sent; drafts have no number.
  number text,
  customer_id uuid not null,
  -- The quote this invoice was created from, if any (at most one invoice each).
  quote_id uuid unique,
  status public.invoice_status not null default 'draft',
  issue_date date not null default current_date,
  due_date date not null,
  notes text check (char_length(notes) <= 2000),
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  subtotal_minor bigint not null default 0 check (subtotal_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  total_minor bigint not null default 0 check (total_minor >= 0),
  amount_paid_minor bigint not null default 0 check (amount_paid_minor >= 0),
  -- Customer details as they were when the invoice was sent, so later edits
  -- to the customer don't change an issued invoice.
  customer_snapshot jsonb,
  sent_at timestamptz,
  voided_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total_minor = subtotal_minor - discount_minor),
  check (amount_paid_minor <= total_minor),
  check (due_date >= issue_date),
  check (status = 'draft' or (number is not null and customer_snapshot is not null)),
  unique (organization_id, number),
  unique (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers (organization_id, id),
  foreign key (organization_id, quote_id) references public.quotes (organization_id, id)
);

create index invoices_organization_status_idx
  on public.invoices (organization_id, status, due_date);
create index invoices_customer_idx on public.invoices (organization_id, customer_id);

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  invoice_id uuid not null,
  position integer not null check (position >= 0),
  product_id uuid,
  description text not null check (char_length(trim(description)) between 1 and 1000),
  quantity numeric(12, 2) not null check (quantity > 0 and quantity <= 1000000),
  unit text not null check (char_length(trim(unit)) between 1 and 20),
  unit_price_minor bigint not null check (unit_price_minor between 0 and 100000000000),
  discount_percent numeric(5, 2) not null default 0 check (discount_percent between 0 and 100),
  line_subtotal_minor bigint not null check (line_subtotal_minor >= 0),
  line_discount_minor bigint not null check (line_discount_minor >= 0),
  line_total_minor bigint not null check (line_total_minor >= 0),
  check (line_total_minor = line_subtotal_minor - line_discount_minor),
  unique (invoice_id, position),
  foreign key (organization_id, invoice_id)
    references public.invoices (organization_id, id) on delete cascade,
  foreign key (organization_id, product_id) references public.products (organization_id, id)
);

create trigger invoices_set_updated_at
  before update on public.invoices
  for each row execute function public.set_updated_at();

-- Allowed status changes: draft → sent → void (only without payments).
-- Once sent, only the status, the paid amount and voided_at may change.
create function public.check_invoice_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_mutable text[] := array['status', 'amount_paid_minor', 'voided_at', 'updated_at'];
begin
  if old.status = 'void' then
    raise exception 'invoice_not_editable';
  end if;

  if old.status = 'sent'
     and (to_jsonb(new) - v_mutable) is distinct from (to_jsonb(old) - v_mutable) then
    raise exception 'invoice_not_editable';
  end if;

  if new.status is distinct from old.status then
    if old.status = 'draft' and new.status = 'sent' then
      new.sent_at := coalesce(new.sent_at, now());
    elsif old.status = 'sent' and new.status = 'void' then
      if old.amount_paid_minor > 0 then
        raise exception 'invoice_has_payments';
      end if;
      new.voided_at := coalesce(new.voided_at, now());
    else
      raise exception 'invalid_status_transition';
    end if;
  end if;

  -- Payments only apply to sent invoices.
  if new.amount_paid_minor is distinct from old.amount_paid_minor and new.status <> 'sent' then
    raise exception 'invoice_not_open';
  end if;

  return new;
end;
$$;

create trigger invoices_check_update
  before update on public.invoices
  for each row execute function public.check_invoice_update();

-- Only drafts can be deleted directly, which keeps issued invoice numbers
-- gap-free. Cascades from deleting a whole organization are allowed.
create function public.check_invoice_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'draft' and pg_trigger_depth() = 1 then
    raise exception 'invoice_not_deletable';
  end if;
  return old;
end;
$$;

create trigger invoices_check_delete
  before delete on public.invoices
  for each row execute function public.check_invoice_delete();

-- Lines can only change while the invoice is a draft.
create function public.check_invoice_lines_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status public.invoice_status;
begin
  if pg_trigger_depth() > 1 then
    return coalesce(new, old);
  end if;

  select status into v_status
  from public.invoices
  where id = coalesce(new.invoice_id, old.invoice_id);

  if v_status in ('sent', 'void') then
    raise exception 'invoice_not_editable';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger invoice_lines_check_change
  before insert or update or delete on public.invoice_lines
  for each row execute function public.check_invoice_lines_change();

-- -----------------------------------------------------------------------------
-- Payments
-- -----------------------------------------------------------------------------

create table public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  invoice_id uuid not null,
  amount_minor bigint not null check (amount_minor > 0 and amount_minor <= 100000000000),
  paid_on date not null default current_date,
  method public.payment_method not null default 'bank_transfer',
  note text check (char_length(note) <= 500),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  -- Only drafts can be deleted directly and drafts have no payments, so this
  -- cascade only applies when a whole organization is deleted.
  foreign key (organization_id, invoice_id)
    references public.invoices (organization_id, id) on delete cascade
);

create index invoice_payments_invoice_idx on public.invoice_payments (invoice_id, paid_on);

-- -----------------------------------------------------------------------------
-- Row level security (API only)
-- -----------------------------------------------------------------------------

alter table public.document_sequences enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_lines enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;
alter table public.invoice_payments enable row level security;

-- -----------------------------------------------------------------------------
-- API functions (service role only)
--
-- Lines are passed as a JSON array of objects with the keys product_id
-- (optional), description, quantity, unit, unit_price_minor and
-- discount_percent (optional). Saving replaces all lines and recalculates the
-- document totals.
-- -----------------------------------------------------------------------------

-- Checks the lines argument; shared by save_quote and save_invoice.
create function public.validate_lines(p_lines jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'lines_required';
  end if;
  if jsonb_array_length(p_lines) > 200 then
    raise exception 'too_many_lines';
  end if;
end;
$$;

-- The customer must belong to the organization and not be archived.
create function public.ensure_active_customer(p_organization_id uuid, p_customer_id uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  perform 1
  from public.customers
  where organization_id = p_organization_id
    and id = p_customer_id
    and archived_at is null;

  if not found then
    raise exception 'customer_not_found';
  end if;
end;
$$;

create function public.save_quote(
  p_organization_id uuid,
  p_user_id uuid,
  p_quote_id uuid,          -- null creates a new quote
  p_customer_id uuid,
  p_issue_date date,        -- null: today
  p_valid_until date,       -- null: issue date + organization default
  p_notes text,
  p_lines jsonb
)
returns public.quotes
language plpgsql
set search_path = ''
as $$
declare
  v_organization public.organizations;
  v_quote public.quotes;
  v_issue_date date := coalesce(p_issue_date, current_date);
begin
  perform public.validate_lines(p_lines);

  select * into v_organization from public.organizations where id = p_organization_id;
  if not found then
    raise exception 'organization_not_found';
  end if;

  if p_quote_id is null then
    perform public.ensure_active_customer(p_organization_id, p_customer_id);

    insert into public.quotes (
      organization_id, number, customer_id, issue_date, valid_until, notes,
      currency_code, created_by
    )
    values (
      p_organization_id,
      public.next_document_number(p_organization_id, 'quote'),
      p_customer_id,
      v_issue_date,
      coalesce(p_valid_until, v_issue_date + v_organization.quote_validity_days),
      nullif(trim(p_notes), ''),
      v_organization.currency_code,
      p_user_id
    )
    returning * into v_quote;
  else
    select * into v_quote
    from public.quotes
    where id = p_quote_id and organization_id = p_organization_id
    for update;

    if not found then
      raise exception 'quote_not_found';
    end if;
    if v_quote.status not in ('draft', 'sent') then
      raise exception 'quote_not_editable';
    end if;
    -- Keeping an archived customer on an existing quote is fine; switching to
    -- one isn't.
    if p_customer_id is distinct from v_quote.customer_id then
      perform public.ensure_active_customer(p_organization_id, p_customer_id);
    end if;

    update public.quotes
    set customer_id = p_customer_id,
        issue_date = v_issue_date,
        valid_until = coalesce(p_valid_until, v_issue_date + v_organization.quote_validity_days),
        notes = nullif(trim(p_notes), '')
    where id = v_quote.id;

    delete from public.quote_lines where quote_id = v_quote.id;
  end if;

  insert into public.quote_lines (
    organization_id, quote_id, position, product_id, description, quantity, unit,
    unit_price_minor, discount_percent,
    line_subtotal_minor, line_discount_minor, line_total_minor
  )
  select
    p_organization_id,
    v_quote.id,
    line.position - 1,
    nullif(line.value ->> 'product_id', '')::uuid,
    trim(line.value ->> 'description'),
    (line.value ->> 'quantity')::numeric,
    trim(line.value ->> 'unit'),
    (line.value ->> 'unit_price_minor')::bigint,
    coalesce((line.value ->> 'discount_percent')::numeric, 0),
    amounts.subtotal_minor,
    amounts.discount_minor,
    amounts.total_minor
  from jsonb_array_elements(p_lines) with ordinality as line(value, position)
  cross join lateral public.compute_line_amounts(
    (line.value ->> 'quantity')::numeric,
    (line.value ->> 'unit_price_minor')::bigint,
    coalesce((line.value ->> 'discount_percent')::numeric, 0)
  ) as amounts;

  update public.quotes
  set subtotal_minor = totals.subtotal_minor,
      discount_minor = totals.discount_minor,
      total_minor = totals.total_minor
  from (
    select sum(line_subtotal_minor) as subtotal_minor,
           sum(line_discount_minor) as discount_minor,
           sum(line_total_minor) as total_minor
    from public.quote_lines
    where quote_id = v_quote.id
  ) as totals
  where id = v_quote.id
  returning quotes.* into v_quote;

  return v_quote;
end;
$$;

create function public.save_invoice(
  p_organization_id uuid,
  p_user_id uuid,
  p_invoice_id uuid,        -- null creates a new draft invoice
  p_customer_id uuid,
  p_issue_date date,        -- null: today
  p_due_date date,          -- null: issue date + organization payment terms
  p_notes text,
  p_lines jsonb
)
returns public.invoices
language plpgsql
set search_path = ''
as $$
declare
  v_organization public.organizations;
  v_invoice public.invoices;
  v_issue_date date := coalesce(p_issue_date, current_date);
begin
  perform public.validate_lines(p_lines);

  select * into v_organization from public.organizations where id = p_organization_id;
  if not found then
    raise exception 'organization_not_found';
  end if;

  if p_invoice_id is null then
    perform public.ensure_active_customer(p_organization_id, p_customer_id);

    insert into public.invoices (
      organization_id, customer_id, issue_date, due_date, notes, currency_code, created_by
    )
    values (
      p_organization_id,
      p_customer_id,
      v_issue_date,
      coalesce(p_due_date, v_issue_date + v_organization.default_payment_terms_days),
      nullif(trim(p_notes), ''),
      v_organization.currency_code,
      p_user_id
    )
    returning * into v_invoice;
  else
    select * into v_invoice
    from public.invoices
    where id = p_invoice_id and organization_id = p_organization_id
    for update;

    if not found then
      raise exception 'invoice_not_found';
    end if;
    if v_invoice.status <> 'draft' then
      raise exception 'invoice_not_editable';
    end if;
    if p_customer_id is distinct from v_invoice.customer_id then
      perform public.ensure_active_customer(p_organization_id, p_customer_id);
    end if;

    update public.invoices
    set customer_id = p_customer_id,
        issue_date = v_issue_date,
        due_date = coalesce(p_due_date, v_issue_date + v_organization.default_payment_terms_days),
        notes = nullif(trim(p_notes), '')
    where id = v_invoice.id;

    delete from public.invoice_lines where invoice_id = v_invoice.id;
  end if;

  insert into public.invoice_lines (
    organization_id, invoice_id, position, product_id, description, quantity, unit,
    unit_price_minor, discount_percent,
    line_subtotal_minor, line_discount_minor, line_total_minor
  )
  select
    p_organization_id,
    v_invoice.id,
    line.position - 1,
    nullif(line.value ->> 'product_id', '')::uuid,
    trim(line.value ->> 'description'),
    (line.value ->> 'quantity')::numeric,
    trim(line.value ->> 'unit'),
    (line.value ->> 'unit_price_minor')::bigint,
    coalesce((line.value ->> 'discount_percent')::numeric, 0),
    amounts.subtotal_minor,
    amounts.discount_minor,
    amounts.total_minor
  from jsonb_array_elements(p_lines) with ordinality as line(value, position)
  cross join lateral public.compute_line_amounts(
    (line.value ->> 'quantity')::numeric,
    (line.value ->> 'unit_price_minor')::bigint,
    coalesce((line.value ->> 'discount_percent')::numeric, 0)
  ) as amounts;

  update public.invoices
  set subtotal_minor = totals.subtotal_minor,
      discount_minor = totals.discount_minor,
      total_minor = totals.total_minor
  from (
    select sum(line_subtotal_minor) as subtotal_minor,
           sum(line_discount_minor) as discount_minor,
           sum(line_total_minor) as total_minor
    from public.invoice_lines
    where invoice_id = v_invoice.id
  ) as totals
  where id = v_invoice.id
  returning invoices.* into v_invoice;

  return v_invoice;
end;
$$;

-- Creates a draft invoice from an accepted quote, copying its lines.
create function public.convert_quote_to_invoice(
  p_organization_id uuid,
  p_user_id uuid,
  p_quote_id uuid
)
returns public.invoices
language plpgsql
set search_path = ''
as $$
declare
  v_quote public.quotes;
  v_terms integer;
  v_invoice public.invoices;
begin
  select * into v_quote
  from public.quotes
  where id = p_quote_id and organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'quote_not_found';
  end if;
  if v_quote.status <> 'accepted' then
    raise exception 'quote_not_accepted';
  end if;
  if exists (select 1 from public.invoices where quote_id = v_quote.id) then
    raise exception 'quote_already_invoiced';
  end if;

  select default_payment_terms_days into v_terms
  from public.organizations
  where id = p_organization_id;

  insert into public.invoices (
    organization_id, customer_id, quote_id, issue_date, due_date, notes, currency_code,
    subtotal_minor, discount_minor, total_minor, created_by
  )
  values (
    p_organization_id, v_quote.customer_id, v_quote.id, current_date, current_date + v_terms,
    v_quote.notes, v_quote.currency_code,
    v_quote.subtotal_minor, v_quote.discount_minor, v_quote.total_minor, p_user_id
  )
  returning * into v_invoice;

  insert into public.invoice_lines (
    organization_id, invoice_id, position, product_id, description, quantity, unit,
    unit_price_minor, discount_percent,
    line_subtotal_minor, line_discount_minor, line_total_minor
  )
  select
    organization_id, v_invoice.id, position, product_id, description, quantity, unit,
    unit_price_minor, discount_percent,
    line_subtotal_minor, line_discount_minor, line_total_minor
  from public.quote_lines
  where quote_id = v_quote.id;

  return v_invoice;
end;
$$;

-- Issues a draft invoice: assigns the next invoice number and freezes the
-- customer details.
create function public.send_invoice(p_organization_id uuid, p_invoice_id uuid)
returns public.invoices
language plpgsql
set search_path = ''
as $$
declare
  v_invoice public.invoices;
  v_customer public.customers;
begin
  select * into v_invoice
  from public.invoices
  where id = p_invoice_id and organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'invoice_not_found';
  end if;
  if v_invoice.status <> 'draft' then
    raise exception 'invoice_not_draft';
  end if;

  select * into v_customer
  from public.customers
  where organization_id = p_organization_id and id = v_invoice.customer_id;

  update public.invoices
  set status = 'sent',
      number = public.next_document_number(p_organization_id, 'invoice'),
      customer_snapshot = jsonb_build_object(
        'name', v_customer.name,
        'contact_name', v_customer.contact_name,
        'email', v_customer.email,
        'phone', v_customer.phone,
        'address_line1', v_customer.address_line1,
        'address_line2', v_customer.address_line2,
        'postal_code', v_customer.postal_code,
        'city', v_customer.city,
        'country_code', v_customer.country_code
      )
  where id = v_invoice.id
  returning * into v_invoice;

  return v_invoice;
end;
$$;

create function public.record_invoice_payment(
  p_organization_id uuid,
  p_user_id uuid,
  p_invoice_id uuid,
  p_amount_minor bigint,
  p_paid_on date,           -- null: today
  p_method public.payment_method,
  p_note text
)
returns public.invoice_payments
language plpgsql
set search_path = ''
as $$
declare
  v_invoice public.invoices;
  v_payment public.invoice_payments;
  v_paid_on date := coalesce(p_paid_on, current_date);
begin
  select * into v_invoice
  from public.invoices
  where id = p_invoice_id and organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'invoice_not_found';
  end if;
  if v_invoice.status <> 'sent' then
    raise exception 'invoice_not_open';
  end if;
  if v_paid_on > current_date + 1 then
    raise exception 'payment_date_in_future';
  end if;
  if v_invoice.amount_paid_minor + p_amount_minor > v_invoice.total_minor then
    raise exception 'overpayment';
  end if;

  insert into public.invoice_payments (
    organization_id, invoice_id, amount_minor, paid_on, method, note, created_by
  )
  values (
    p_organization_id, v_invoice.id, p_amount_minor, v_paid_on,
    coalesce(p_method, 'bank_transfer'), nullif(trim(p_note), ''), p_user_id
  )
  returning * into v_payment;

  update public.invoices
  set amount_paid_minor = amount_paid_minor + p_amount_minor
  where id = v_invoice.id;

  return v_payment;
end;
$$;

create function public.delete_invoice_payment(
  p_organization_id uuid,
  p_invoice_id uuid,
  p_payment_id uuid
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_invoice public.invoices;
  v_amount bigint;
begin
  select * into v_invoice
  from public.invoices
  where id = p_invoice_id and organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'invoice_not_found';
  end if;
  if v_invoice.status <> 'sent' then
    raise exception 'invoice_not_open';
  end if;

  delete from public.invoice_payments
  where id = p_payment_id and invoice_id = v_invoice.id
  returning amount_minor into v_amount;

  if v_amount is null then
    raise exception 'payment_not_found';
  end if;

  update public.invoices
  set amount_paid_minor = amount_paid_minor - v_amount
  where id = v_invoice.id;
end;
$$;

-- Functions in the public schema are exposed through the Data API and
-- executable by PUBLIC by default; these must only be callable by the API.
revoke execute on function public.next_document_number(uuid, text) from public, anon, authenticated;
revoke execute on function public.compute_line_amounts(numeric, bigint, numeric) from public, anon, authenticated;
revoke execute on function public.validate_lines(jsonb) from public, anon, authenticated;
revoke execute on function public.ensure_active_customer(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.save_quote(uuid, uuid, uuid, uuid, date, date, text, jsonb) from public, anon, authenticated;
revoke execute on function public.save_invoice(uuid, uuid, uuid, uuid, date, date, text, jsonb) from public, anon, authenticated;
revoke execute on function public.convert_quote_to_invoice(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.send_invoice(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.record_invoice_payment(uuid, uuid, uuid, bigint, date, public.payment_method, text) from public, anon, authenticated;
revoke execute on function public.delete_invoice_payment(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.check_quote_update() from public, anon, authenticated;
revoke execute on function public.check_quote_delete() from public, anon, authenticated;
revoke execute on function public.check_quote_lines_change() from public, anon, authenticated;
revoke execute on function public.check_invoice_update() from public, anon, authenticated;
revoke execute on function public.check_invoice_delete() from public, anon, authenticated;
revoke execute on function public.check_invoice_lines_change() from public, anon, authenticated;

-- The helpers are called from inside the API functions, which run as the
-- caller (service_role).
grant execute on function public.next_document_number(uuid, text) to service_role;
grant execute on function public.compute_line_amounts(numeric, bigint, numeric) to service_role;
grant execute on function public.validate_lines(jsonb) to service_role;
grant execute on function public.ensure_active_customer(uuid, uuid) to service_role;
grant execute on function public.save_quote(uuid, uuid, uuid, uuid, date, date, text, jsonb) to service_role;
grant execute on function public.save_invoice(uuid, uuid, uuid, uuid, date, date, text, jsonb) to service_role;
grant execute on function public.convert_quote_to_invoice(uuid, uuid, uuid) to service_role;
grant execute on function public.send_invoice(uuid, uuid) to service_role;
grant execute on function public.record_invoice_payment(uuid, uuid, uuid, bigint, date, public.payment_method, text) to service_role;
grant execute on function public.delete_invoice_payment(uuid, uuid, uuid) to service_role;
