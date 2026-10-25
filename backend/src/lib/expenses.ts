import { z } from "zod";
import { paymentMethods, today } from "./documents";
import { optionalText } from "./validation";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), "Enter a valid date");

/** Tomorrow, to allow for time zones ahead of the server. */
const latestSpentOn = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return today(date);
};

export const expenseSchema = z.object({
  categoryId: z.uuid("Choose a category"),
  supplierId: z.uuid().nullish(),
  description: z.string().trim().min(1, "Enter a description").max(200),
  amountMinor: z
    .number()
    .int("Amount must be a whole number of minor units")
    .positive("Amount must be more than 0")
    .max(100_000_000_000),
  spentOn: isoDate.refine((value) => value <= latestSpentOn(), "The date can't be in the future"),
  paymentMethod: z.enum(paymentMethods).default("card"),
  notes: optionalText(2000),
});

export const expenseColumnMap = {
  categoryId: "category_id",
  supplierId: "supplier_id",
  description: "description",
  amountMinor: "amount_minor",
  spentOn: "spent_on",
  paymentMethod: "payment_method",
  notes: "notes",
};

export const listExpensesSchema = z.object({
  q: z.string().trim().max(100).optional(),
  categoryId: z.uuid().optional(),
  supplierId: z.uuid().optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

export const expenseColumns =
  "id, category_id, supplier_id, description, amount_minor, currency_code, spent_on, payment_method, notes, receipt_path, created_at, updated_at";

export interface ExpenseRow {
  id: string;
  category_id: string;
  supplier_id: string | null;
  description: string;
  amount_minor: number;
  currency_code: string;
  spent_on: string;
  payment_method: (typeof paymentMethods)[number];
  notes: string | null;
  receipt_path: string | null;
  created_at: string;
  updated_at: string;
}

export const toExpense = (row: ExpenseRow, receiptUrl: string | null) => ({
  id: row.id,
  categoryId: row.category_id,
  supplierId: row.supplier_id,
  description: row.description,
  amountMinor: Number(row.amount_minor),
  currencyCode: row.currency_code,
  spentOn: row.spent_on,
  paymentMethod: row.payment_method,
  notes: row.notes,
  hasReceipt: row.receipt_path !== null,
  /** Short-lived signed URL for viewing the receipt image. */
  receiptUrl,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const expenseListColumns =
  "id, spent_on, description, amount_minor, currency_code, payment_method, category_id, category_name, supplier_id, supplier_name, has_receipt";

export interface ExpenseListRow {
  id: string;
  spent_on: string;
  description: string;
  amount_minor: number;
  currency_code: string;
  payment_method: (typeof paymentMethods)[number];
  category_id: string;
  category_name: string;
  supplier_id: string | null;
  supplier_name: string | null;
  has_receipt: boolean;
}

export const toExpenseSummary = (row: ExpenseListRow) => ({
  id: row.id,
  spentOn: row.spent_on,
  description: row.description,
  amountMinor: Number(row.amount_minor),
  currencyCode: row.currency_code,
  paymentMethod: row.payment_method,
  categoryId: row.category_id,
  categoryName: row.category_name,
  supplierId: row.supplier_id,
  supplierName: row.supplier_name,
  hasReceipt: row.has_receipt,
});

export const categoryColumns = "id, name, archived_at, created_at, updated_at";

export interface CategoryRow {
  id: string;
  name: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export const toCategory = (row: CategoryRow) => ({
  id: row.id,
  name: row.name,
  archivedAt: row.archived_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const RECEIPTS_BUCKET = "receipts";

/** Receipts must live under {organizationId}/{expenseId}/. */
export const receiptPathPattern = (organizationId: string, expenseId: string) =>
  new RegExp(`^${organizationId}/${expenseId}/[0-9a-f-]{36}\\.(jpg|png|heic)$`);
