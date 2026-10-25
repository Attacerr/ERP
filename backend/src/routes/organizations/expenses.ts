import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { recordActivity } from "../../lib/activity";
import { badRequest, notFound } from "../../lib/errors";
import {
  expenseColumnMap,
  expenseColumns,
  expenseListColumns,
  expenseSchema,
  listExpensesSchema,
  receiptPathPattern,
  RECEIPTS_BUCKET,
  toExpense,
  toExpenseSummary,
  type ExpenseListRow,
  type ExpenseRow,
} from "../../lib/expenses";
import { ilikePattern, toPage } from "../../lib/pagination";
import { toColumns } from "../../lib/validation";
import { getAuth } from "../../middleware/auth";
import { getMembership, requireRole } from "../../middleware/organization";
import { supabase } from "../../supabase";

// Mounted at /organizations/:organizationId/expenses behind requireMembership().
export const expensesRouter = Router();

const parseId = (value: unknown) => {
  const id = z.uuid().safeParse(value);
  if (!id.success) throw notFound("Expense not found");
  return id.data;
};

expensesRouter.get("/", async (request, response) => {
  const { organizationId } = getMembership(request);
  const query = listExpensesSchema.parse(request.query);

  let select = supabase
    .from("expense_list")
    .select(expenseListColumns)
    .eq("organization_id", organizationId)
    .order("spent_on", { ascending: false })
    .order("created_at", { ascending: false })
    .range(query.offset, query.offset + query.limit);

  if (query.categoryId) select = select.eq("category_id", query.categoryId);
  if (query.supplierId) select = select.eq("supplier_id", query.supplierId);
  if (query.from) select = select.gte("spent_on", query.from);
  if (query.to) select = select.lte("spent_on", query.to);

  const pattern = query.q ? ilikePattern(query.q) : null;
  if (pattern) {
    select = select.or(
      `description.ilike.${pattern},supplier_name.ilike.${pattern},category_name.ilike.${pattern}`,
    );
  }

  const { data, error } = await select.overrideTypes<ExpenseListRow[], { merge: false }>();
  if (error) throw error;

  response.json(toPage(data, query, toExpenseSummary));
});

async function getExpenseRow(organizationId: string, expenseId: unknown) {
  const { data, error } = await supabase
    .from("expenses")
    .select(expenseColumns)
    .eq("organization_id", organizationId)
    .eq("id", parseId(expenseId))
    .maybeSingle<ExpenseRow>();

  if (error) throw error;
  if (!data) throw notFound("Expense not found");
  return data;
}

async function withReceiptUrl(row: ExpenseRow) {
  if (!row.receipt_path) return toExpense(row, null);

  const { data, error } = await supabase.storage
    .from(RECEIPTS_BUCKET)
    .createSignedUrl(row.receipt_path, 60 * 60);

  // A missing file shouldn't make the whole expense unreadable.
  if (error) console.error("Could not sign receipt URL", error);
  return toExpense(row, data?.signedUrl ?? null);
}

/** New links must point at an active category / supplier of the organization. */
async function ensureActive(
  table: "expense_categories" | "suppliers",
  organizationId: string,
  id: string,
  label: string,
) {
  const { data, error } = await supabase
    .from(table)
    .select("id")
    .eq("organization_id", organizationId)
    .eq("id", id)
    .is("archived_at", null)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw badRequest(`${label}_not_found`, `Choose an active ${label} from your list`);
}

async function validateLinks(
  organizationId: string,
  body: { categoryId: string; supplierId?: string | null },
  current?: ExpenseRow,
) {
  if (body.categoryId !== current?.category_id) {
    await ensureActive("expense_categories", organizationId, body.categoryId, "category");
  }
  if (body.supplierId && body.supplierId !== current?.supplier_id) {
    await ensureActive("suppliers", organizationId, body.supplierId, "supplier");
  }
}

expensesRouter.post("/", async (request, response) => {
  const { userId } = getAuth(request);
  const { organizationId } = getMembership(request);
  const body = expenseSchema.parse(request.body);
  await validateLinks(organizationId, body);

  const { data, error } = await supabase
    .from("expenses")
    .insert({
      ...toColumns(body, expenseColumnMap),
      organization_id: organizationId,
      created_by: userId,
    })
    .select(expenseColumns)
    .single<ExpenseRow>();

  if (error) throw error;

  await recordActivity({
    organizationId,
    actorId: userId,
    kind: "expense_created",
    entityType: "expense",
    entityId: data.id,
    summary: `Expense: ${data.description}`,
    amountMinor: Number(data.amount_minor),
  });

  response.status(201).json({ expense: toExpense(data, null) });
});

expensesRouter.get("/:id", async (request, response) => {
  const { organizationId } = getMembership(request);
  const row = await getExpenseRow(organizationId, request.params.id);
  response.json({ expense: await withReceiptUrl(row) });
});

// Replaces all fields; the form always sends them.
expensesRouter.put("/:id", async (request, response) => {
  const { organizationId } = getMembership(request);
  const current = await getExpenseRow(organizationId, request.params.id);
  const body = expenseSchema.parse(request.body);
  await validateLinks(organizationId, body, current);

  const { data, error } = await supabase
    .from("expenses")
    .update({ ...toColumns(body, expenseColumnMap), supplier_id: body.supplierId ?? null })
    .eq("organization_id", organizationId)
    .eq("id", current.id)
    .select(expenseColumns)
    .single<ExpenseRow>();

  if (error) throw error;
  response.json({ expense: await withReceiptUrl(data) });
});

async function removeReceiptFile(path: string | null) {
  if (!path) return;
  const { error } = await supabase.storage.from(RECEIPTS_BUCKET).remove([path]);
  if (error) console.error("Could not delete receipt", path, error);
}

expensesRouter.delete("/:id", requireRole("owner", "admin"), async (request, response) => {
  const { organizationId } = getMembership(request);
  const current = await getExpenseRow(organizationId, request.params.id);

  const { error } = await supabase
    .from("expenses")
    .delete()
    .eq("organization_id", organizationId)
    .eq("id", current.id);

  if (error) throw error;
  await removeReceiptFile(current.receipt_path);
  response.status(204).end();
});

// --- Receipts ------------------------------------------------------------------
//
// 1. POST /:id/receipt/upload-url returns a signed URL for one upload.
// 2. The app uploads the image straight to Storage with it.
// 3. PUT /:id/receipt { path } attaches the uploaded file to the expense.

const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/heic": "heic" } as const;

const uploadUrlSchema = z.object({
  contentType: z.enum(Object.keys(extensions) as [keyof typeof extensions]).default("image/jpeg"),
});

expensesRouter.post("/:id/receipt/upload-url", async (request, response) => {
  const { organizationId } = getMembership(request);
  const expense = await getExpenseRow(organizationId, request.params.id);
  const { contentType } = uploadUrlSchema.parse(request.body ?? {});

  const path = `${organizationId}/${expense.id}/${randomUUID()}.${extensions[contentType]}`;
  const { data, error } = await supabase.storage.from(RECEIPTS_BUCKET).createSignedUploadUrl(path);
  if (error) throw error;

  response.status(201).json({ path: data.path, token: data.token, signedUrl: data.signedUrl });
});

const attachSchema = z.object({ path: z.string().max(300) });

expensesRouter.put("/:id/receipt", async (request, response) => {
  const { organizationId } = getMembership(request);
  const expense = await getExpenseRow(organizationId, request.params.id);
  const { path } = attachSchema.parse(request.body);

  if (!receiptPathPattern(organizationId, expense.id).test(path)) {
    throw badRequest("invalid_receipt_path", "This receipt doesn't belong to the expense");
  }

  const { data: exists, error: existsError } = await supabase.storage
    .from(RECEIPTS_BUCKET)
    .exists(path);
  if (existsError) throw existsError;
  if (!exists) throw badRequest("receipt_not_uploaded", "The receipt upload didn't finish. Try again.");

  const { data, error } = await supabase
    .from("expenses")
    .update({ receipt_path: path })
    .eq("organization_id", organizationId)
    .eq("id", expense.id)
    .select(expenseColumns)
    .single<ExpenseRow>();

  if (error) throw error;
  if (expense.receipt_path !== path) await removeReceiptFile(expense.receipt_path);
  response.json({ expense: await withReceiptUrl(data) });
});

expensesRouter.delete("/:id/receipt", async (request, response) => {
  const { organizationId } = getMembership(request);
  const expense = await getExpenseRow(organizationId, request.params.id);

  const { data, error } = await supabase
    .from("expenses")
    .update({ receipt_path: null })
    .eq("organization_id", organizationId)
    .eq("id", expense.id)
    .select(expenseColumns)
    .single<ExpenseRow>();

  if (error) throw error;
  await removeReceiptFile(expense.receipt_path);
  response.json({ expense: toExpense(data, null) });
});
