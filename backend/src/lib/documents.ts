import { z } from "zod";
import { optionalText } from "./validation";

// Shared by quotes and invoices: request schemas, row shapes and mappers.

// --- Requests ------------------------------------------------------------------

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), "Enter a valid date");

const hasAtMostTwoDecimals = (value: number) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

export const lineSchema = z.object({
  productId: z.uuid().nullish(),
  description: z.string().trim().min(1, "Each line needs a description").max(1000),
  quantity: z
    .number()
    .positive("Quantity must be more than 0")
    .max(1_000_000)
    .refine(hasAtMostTwoDecimals, "Quantity can have at most 2 decimals"),
  unit: z.string().trim().min(1, "Each line needs a unit").max(20),
  unitPriceMinor: z
    .number()
    .int("Price must be a whole number of minor units")
    .min(0, "Price can't be negative")
    .max(100_000_000_000),
  discountPercent: z
    .number()
    .min(0, "Discount can't be negative")
    .max(100, "Discount can't be more than 100%")
    .refine(hasAtMostTwoDecimals, "Discount can have at most 2 decimals")
    .default(0),
});

export type LineInput = z.infer<typeof lineSchema>;

const documentBase = {
  customerId: z.uuid("Choose a customer"),
  issueDate: isoDate.nullish(),
  notes: optionalText(2000),
  lines: z.array(lineSchema).min(1, "Add at least one line").max(200),
};

export const quoteSchema = z
  .object({ ...documentBase, validUntil: isoDate.nullish() })
  .refine((body) => !body.issueDate || !body.validUntil || body.validUntil >= body.issueDate, {
    message: "Valid until can't be before the issue date",
    path: ["validUntil"],
  });

export const invoiceSchema = z
  .object({ ...documentBase, dueDate: isoDate.nullish() })
  .refine((body) => !body.issueDate || !body.dueDate || body.dueDate >= body.issueDate, {
    message: "The due date can't be before the issue date",
    path: ["dueDate"],
  });

/** Lines in the shape the save_quote / save_invoice functions expect. */
export const toLinesParam = (lines: LineInput[]) =>
  lines.map((line) => ({
    product_id: line.productId ?? null,
    description: line.description,
    quantity: line.quantity,
    unit: line.unit,
    unit_price_minor: line.unitPriceMinor,
    discount_percent: line.discountPercent,
  }));

export const paymentMethods = ["bank_transfer", "card", "cash", "other"] as const;

export const paymentSchema = z.object({
  amountMinor: z
    .number()
    .int("Amount must be a whole number of minor units")
    .positive("Amount must be more than 0")
    .max(100_000_000_000),
  paidOn: isoDate.nullish(),
  method: z.enum(paymentMethods).default("bank_transfer"),
  note: optionalText(500),
});

// --- Rows and mappers ----------------------------------------------------------

export const quoteStatuses = ["draft", "sent", "accepted", "declined"] as const;
export type QuoteStatus = (typeof quoteStatuses)[number];

export const invoiceStatuses = ["draft", "sent", "void"] as const;
export type InvoiceStatus = (typeof invoiceStatuses)[number];

export const paymentStatuses = [
  "draft",
  "unpaid",
  "partially_paid",
  "overdue",
  "paid",
  "void",
] as const;
export type PaymentStatus = (typeof paymentStatuses)[number];

export const lineColumns =
  "id, position, product_id, description, quantity, unit, unit_price_minor, discount_percent, line_subtotal_minor, line_discount_minor, line_total_minor";

export interface LineRow {
  id: string;
  position: number;
  product_id: string | null;
  description: string;
  quantity: number | string;
  unit: string;
  unit_price_minor: number;
  discount_percent: number | string;
  line_subtotal_minor: number;
  line_discount_minor: number;
  line_total_minor: number;
}

export const toLine = (row: LineRow) => ({
  id: row.id,
  productId: row.product_id,
  description: row.description,
  quantity: Number(row.quantity),
  unit: row.unit,
  unitPriceMinor: Number(row.unit_price_minor),
  discountPercent: Number(row.discount_percent),
  subtotalMinor: Number(row.line_subtotal_minor),
  discountMinor: Number(row.line_discount_minor),
  totalMinor: Number(row.line_total_minor),
});

/** Customer details as shown on a document. */
export interface DocumentCustomerRow {
  id?: string;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  address_line1: string | null;
  address_line2: string | null;
  postal_code: string | null;
  city: string | null;
  country_code: string | null;
}

export const documentCustomerColumns =
  "id, name, contact_name, email, phone, address_line1, address_line2, postal_code, city, country_code";

export const toDocumentCustomer = (row: DocumentCustomerRow) => ({
  name: row.name,
  contactName: row.contact_name,
  email: row.email,
  phone: row.phone,
  addressLine1: row.address_line1,
  addressLine2: row.address_line2,
  postalCode: row.postal_code,
  city: row.city,
  countryCode: row.country_code,
});

export const quoteColumns =
  "id, number, status, customer_id, issue_date, valid_until, notes, currency_code, subtotal_minor, discount_minor, total_minor, sent_at, accepted_at, declined_at, created_at, updated_at";

export interface QuoteRow {
  id: string;
  number: string;
  status: QuoteStatus;
  customer_id: string;
  issue_date: string;
  valid_until: string;
  notes: string | null;
  currency_code: string;
  subtotal_minor: number;
  discount_minor: number;
  total_minor: number;
  sent_at: string | null;
  accepted_at: string | null;
  declined_at: string | null;
  created_at: string;
  updated_at: string;
}

export const toQuote = (row: QuoteRow) => ({
  id: row.id,
  number: row.number,
  status: row.status,
  customerId: row.customer_id,
  issueDate: row.issue_date,
  validUntil: row.valid_until,
  notes: row.notes,
  currencyCode: row.currency_code,
  subtotalMinor: Number(row.subtotal_minor),
  discountMinor: Number(row.discount_minor),
  totalMinor: Number(row.total_minor),
  sentAt: row.sent_at,
  acceptedAt: row.accepted_at,
  declinedAt: row.declined_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const quoteListColumns =
  "id, number, status, issue_date, valid_until, currency_code, total_minor, customer_id, customer_name, invoice_id";

export interface QuoteListRow {
  id: string;
  number: string;
  status: QuoteStatus;
  issue_date: string;
  valid_until: string;
  currency_code: string;
  total_minor: number;
  customer_id: string;
  customer_name: string;
  invoice_id: string | null;
}

export const toQuoteSummary = (row: QuoteListRow) => ({
  id: row.id,
  number: row.number,
  status: row.status,
  issueDate: row.issue_date,
  validUntil: row.valid_until,
  currencyCode: row.currency_code,
  totalMinor: Number(row.total_minor),
  customerId: row.customer_id,
  customerName: row.customer_name,
  invoiceId: row.invoice_id,
});

export const invoiceColumns =
  "id, number, status, customer_id, quote_id, issue_date, due_date, notes, currency_code, subtotal_minor, discount_minor, total_minor, amount_paid_minor, customer_snapshot, sent_at, voided_at, created_at, updated_at";

export interface InvoiceRow {
  id: string;
  number: string | null;
  status: InvoiceStatus;
  customer_id: string;
  quote_id: string | null;
  issue_date: string;
  due_date: string;
  notes: string | null;
  currency_code: string;
  subtotal_minor: number;
  discount_minor: number;
  total_minor: number;
  amount_paid_minor: number;
  customer_snapshot: DocumentCustomerRow | null;
  sent_at: string | null;
  voided_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Same rule as the invoice_list view (migration 0004). */
export function paymentStatus(
  invoice: Pick<InvoiceRow, "status" | "total_minor" | "amount_paid_minor" | "due_date">,
  today: string,
): PaymentStatus {
  if (invoice.status === "draft" || invoice.status === "void") return invoice.status;
  const total = Number(invoice.total_minor);
  const paid = Number(invoice.amount_paid_minor);
  if (paid >= total) return "paid";
  if (invoice.due_date < today) return "overdue";
  return paid > 0 ? "partially_paid" : "unpaid";
}

/** Today's date (YYYY-MM-DD) in the server's time zone, like current_date. */
export function today(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const toInvoice = (row: InvoiceRow, todayDate = today()) => ({
  id: row.id,
  number: row.number,
  status: row.status,
  paymentStatus: paymentStatus(row, todayDate),
  customerId: row.customer_id,
  quoteId: row.quote_id,
  issueDate: row.issue_date,
  dueDate: row.due_date,
  notes: row.notes,
  currencyCode: row.currency_code,
  subtotalMinor: Number(row.subtotal_minor),
  discountMinor: Number(row.discount_minor),
  totalMinor: Number(row.total_minor),
  amountPaidMinor: Number(row.amount_paid_minor),
  balanceMinor: Number(row.total_minor) - Number(row.amount_paid_minor),
  sentAt: row.sent_at,
  voidedAt: row.voided_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const invoiceListColumns =
  "id, number, status, payment_status, issue_date, due_date, currency_code, total_minor, amount_paid_minor, balance_minor, customer_id, customer_name, quote_id";

export interface InvoiceListRow {
  id: string;
  number: string | null;
  status: InvoiceStatus;
  payment_status: PaymentStatus;
  issue_date: string;
  due_date: string;
  currency_code: string;
  total_minor: number;
  amount_paid_minor: number;
  balance_minor: number;
  customer_id: string;
  customer_name: string;
  quote_id: string | null;
}

export const toInvoiceSummary = (row: InvoiceListRow) => ({
  id: row.id,
  number: row.number,
  status: row.status,
  paymentStatus: row.payment_status,
  issueDate: row.issue_date,
  dueDate: row.due_date,
  currencyCode: row.currency_code,
  totalMinor: Number(row.total_minor),
  amountPaidMinor: Number(row.amount_paid_minor),
  balanceMinor: Number(row.balance_minor),
  customerId: row.customer_id,
  customerName: row.customer_name,
  quoteId: row.quote_id,
});

export const paymentColumns = "id, amount_minor, paid_on, method, note, created_at";

export interface PaymentRow {
  id: string;
  amount_minor: number;
  paid_on: string;
  method: (typeof paymentMethods)[number];
  note: string | null;
  created_at: string;
}

export const toPayment = (row: PaymentRow) => ({
  id: row.id,
  amountMinor: Number(row.amount_minor),
  paidOn: row.paid_on,
  method: row.method,
  note: row.note,
  createdAt: row.created_at,
});

// --- Lists ---------------------------------------------------------------------

export const documentListSchema = z.object({
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});
