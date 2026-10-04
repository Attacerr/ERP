-- =============================================================================
-- 0004: List views for quotes and invoices
--
-- The API lists documents from these views because the Data API can't search
-- across a join (customer name) or compare columns (paid vs total), which the
-- payment status filters need.
--
-- security_invoker makes the views check RLS as the caller, so the app's
-- public key still sees nothing; only the API (service role) reads them.
-- =============================================================================

create view public.quote_list
with (security_invoker = true)
as
select
  q.id,
  q.organization_id,
  q.number,
  q.status,
  q.issue_date,
  q.valid_until,
  q.currency_code,
  q.total_minor,
  q.customer_id,
  c.name as customer_name,
  i.id as invoice_id,
  q.created_at
from public.quotes q
join public.customers c on c.organization_id = q.organization_id and c.id = q.customer_id
left join public.invoices i on i.quote_id = q.id;

-- payment_status:
--   draft / void        the invoice status
--   paid                nothing left to pay
--   overdue             sent, not fully paid, past the due date
--   partially_paid      sent, some paid, not yet due
--   unpaid              sent, nothing paid, not yet due
create view public.invoice_list
with (security_invoker = true)
as
select
  i.id,
  i.organization_id,
  i.number,
  i.status,
  case
    when i.status = 'draft' then 'draft'
    when i.status = 'void' then 'void'
    when i.amount_paid_minor >= i.total_minor then 'paid'
    when i.due_date < current_date then 'overdue'
    when i.amount_paid_minor > 0 then 'partially_paid'
    else 'unpaid'
  end as payment_status,
  i.issue_date,
  i.due_date,
  i.currency_code,
  i.total_minor,
  i.amount_paid_minor,
  i.total_minor - i.amount_paid_minor as balance_minor,
  i.customer_id,
  -- Sent invoices show the customer name as it was when they were sent.
  coalesce(i.customer_snapshot ->> 'name', c.name) as customer_name,
  i.quote_id,
  i.created_at
from public.invoices i
join public.customers c on c.organization_id = i.organization_id and c.id = i.customer_id;

revoke all on public.quote_list, public.invoice_list from public, anon, authenticated;
grant select on public.quote_list, public.invoice_list to service_role;
