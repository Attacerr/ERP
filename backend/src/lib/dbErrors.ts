import { badRequest, conflict, HttpError, notFound } from "./errors";

// Turns errors from Postgres / PostgREST into API errors in one place.
//
// The database functions and triggers raise stable messages such as
// 'overpayment' (see supabase/migrations). Constraint violations that slip
// past the API's own validation become 400s instead of 500s.

const knownMessages: Record<string, () => HttpError> = {
  organization_not_found: () => notFound("Organization not found"),
  customer_not_found: () =>
    badRequest("customer_not_found", "Choose an active customer from your customer list"),
  lines_required: () => badRequest("lines_required", "Add at least one line"),
  too_many_lines: () => badRequest("too_many_lines", "A document can have at most 200 lines"),
  quote_not_found: () => notFound("Quote not found"),
  quote_not_editable: () =>
    conflict("quote_not_editable", "Accepted or declined quotes can't be changed"),
  quote_not_deletable: () =>
    conflict("quote_not_deletable", "Only draft quotes can be deleted"),
  quote_not_accepted: () =>
    conflict("quote_not_accepted", "Only accepted quotes can be turned into invoices"),
  quote_already_invoiced: () =>
    conflict("quote_already_invoiced", "This quote has already been turned into an invoice"),
  invoice_not_found: () => notFound("Invoice not found"),
  invoice_not_editable: () =>
    conflict("invoice_not_editable", "Sent or voided invoices can't be changed"),
  invoice_not_deletable: () =>
    conflict("invoice_not_deletable", "Only draft invoices can be deleted"),
  invoice_not_draft: () => conflict("invoice_not_draft", "This invoice has already been sent"),
  invoice_has_payments: () =>
    conflict("invoice_has_payments", "Invoices with payments can't be voided"),
  invoice_not_open: () =>
    conflict("invoice_not_open", "Payments can only be recorded on sent invoices"),
  invalid_status_transition: () =>
    conflict("invalid_status_transition", "That status change isn't allowed"),
  payment_not_found: () => notFound("Payment not found"),
  payment_date_in_future: () =>
    badRequest("payment_date_in_future", "The payment date can't be in the future"),
  overpayment: () =>
    badRequest("overpayment", "The payment is more than the remaining balance"),
};

const knownCodes: Record<string, () => HttpError> = {
  // check_violation, not_null_violation, numeric_value_out_of_range
  "23514": () => badRequest("invalid_value", "Some of the values aren't valid"),
  "23502": () => badRequest("invalid_value", "A required value is missing"),
  "22003": () => badRequest("invalid_value", "A number is too large"),
  // foreign_key_violation
  "23503": () =>
    badRequest("invalid_reference", "A selected customer or product doesn't exist"),
  // unique_violation
  "23505": () => conflict("duplicate", "This record already exists"),
};

interface DatabaseError {
  code?: unknown;
  message?: unknown;
}

const isDatabaseError = (error: unknown): error is DatabaseError =>
  typeof error === "object" && error !== null && "code" in error && "message" in error;

/** Returns an HttpError for a recognised database error, otherwise null. */
export function mapDatabaseError(error: unknown): HttpError | null {
  if (!isDatabaseError(error)) return null;

  if (typeof error.message === "string" && knownMessages[error.message]) {
    return knownMessages[error.message]();
  }
  if (typeof error.code === "string" && knownCodes[error.code]) {
    return knownCodes[error.code]();
  }
  return null;
}
