import { Router } from "express";
import { z } from "zod";
import {
  documentCustomerColumns,
  documentListSchema,
  invoiceColumns,
  invoiceListColumns,
  invoiceSchema,
  lineColumns,
  paymentColumns,
  paymentSchema,
  toDocumentCustomer,
  toInvoice,
  toInvoiceSummary,
  toLine,
  toLinesParam,
  toPayment,
  type DocumentCustomerRow,
  type InvoiceListRow,
  type InvoiceRow,
  type LineRow,
  type PaymentRow,
} from "../../lib/documents";
import { recordActivity, type ActivityInput } from "../../lib/activity";
import { notFound } from "../../lib/errors";
import { ilikePattern, toPage } from "../../lib/pagination";
import { getAuth } from "../../middleware/auth";
import { getMembership, requireRole } from "../../middleware/organization";
import { supabase } from "../../supabase";

// Mounted at /organizations/:organizationId/invoices behind requireMembership().
export const invoicesRouter = Router();

// "open" = sent and not fully paid (unpaid, partially paid or overdue).
const invoiceFilters = ["all", "draft", "open", "overdue", "paid", "void"] as const;

const listInvoicesSchema = documentListSchema.extend({
  status: z.enum(invoiceFilters).default("all"),
});

invoicesRouter.get("/", async (request, response) => {
  const { organizationId } = getMembership(request);
  const query = listInvoicesSchema.parse(request.query);

  let select = supabase
    .from("invoice_list")
    .select(invoiceListColumns)
    .eq("organization_id", organizationId)
    .order("issue_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(query.offset, query.offset + query.limit);

  switch (query.status) {
    case "open":
      select = select.in("payment_status", ["unpaid", "partially_paid", "overdue"]);
      break;
    case "all":
      break;
    default:
      select = select.eq("payment_status", query.status);
  }

  const pattern = query.q ? ilikePattern(query.q) : null;
  if (pattern) select = select.or(`number.ilike.${pattern},customer_name.ilike.${pattern}`);

  const { data, error } = await select.overrideTypes<InvoiceListRow[], { merge: false }>();
  if (error) throw error;

  response.json(toPage(data, query, toInvoiceSummary));
});

const parseId = (value: unknown, label = "Invoice") => {
  const id = z.uuid().safeParse(value);
  if (!id.success) throw notFound(`${label} not found`);
  return id.data;
};

/** The invoice with its lines, payments and customer details. */
async function getInvoiceDetail(organizationId: string, invoiceId: unknown) {
  const id = parseId(invoiceId);

  const { data: invoice, error } = await supabase
    .from("invoices")
    .select(invoiceColumns)
    .eq("organization_id", organizationId)
    .eq("id", id)
    .maybeSingle<InvoiceRow>();

  if (error) throw error;
  if (!invoice) throw notFound("Invoice not found");

  const [lines, payments, liveCustomer, quote] = await Promise.all([
    supabase
      .from("invoice_lines")
      .select(lineColumns)
      .eq("invoice_id", invoice.id)
      .order("position")
      .overrideTypes<LineRow[], { merge: false }>(),
    supabase
      .from("invoice_payments")
      .select(paymentColumns)
      .eq("invoice_id", invoice.id)
      .order("paid_on")
      .order("created_at")
      .overrideTypes<PaymentRow[], { merge: false }>(),
    // Sent invoices use the snapshot taken when they were sent.
    invoice.customer_snapshot
      ? Promise.resolve({ data: null, error: null })
      : supabase
          .from("customers")
          .select(documentCustomerColumns)
          .eq("organization_id", organizationId)
          .eq("id", invoice.customer_id)
          .single<DocumentCustomerRow>(),
    invoice.quote_id
      ? supabase.from("quotes").select("number").eq("id", invoice.quote_id).single<{ number: string }>()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (lines.error) throw lines.error;
  if (payments.error) throw payments.error;
  if (liveCustomer.error) throw liveCustomer.error;
  if (quote.error) throw quote.error;

  const customer = invoice.customer_snapshot ?? liveCustomer.data;
  if (!customer) throw notFound("Customer not found");

  return {
    ...toInvoice(invoice),
    quoteNumber: quote.data?.number ?? null,
    customer: toDocumentCustomer(customer),
    lines: lines.data.map(toLine),
    payments: payments.data.map(toPayment),
  };
}

type InvoiceDetail = Awaited<ReturnType<typeof getInvoiceDetail>>;

const invoiceName = (invoice: InvoiceDetail) =>
  invoice.number ? `Invoice ${invoice.number}` : "Draft invoice";

function logInvoice(
  organizationId: string,
  actorId: string,
  invoice: InvoiceDetail,
  kind: string,
  summary: string,
  amountMinor: number | null = invoice.totalMinor,
) {
  const entry: ActivityInput = {
    organizationId,
    actorId,
    kind,
    entityType: "invoice",
    entityId: invoice.id,
    summary,
    amountMinor,
  };
  return recordActivity(entry);
}

async function saveInvoice(
  organizationId: string,
  userId: string,
  invoiceId: string | null,
  body: unknown,
) {
  const input = invoiceSchema.parse(body);

  const { data, error } = await supabase
    .rpc("save_invoice", {
      p_organization_id: organizationId,
      p_user_id: userId,
      p_invoice_id: invoiceId,
      p_customer_id: input.customerId,
      p_issue_date: input.issueDate ?? null,
      p_due_date: input.dueDate ?? null,
      p_notes: input.notes ?? null,
      p_lines: toLinesParam(input.lines),
    })
    .single<InvoiceRow>();

  if (error) throw error;
  return getInvoiceDetail(organizationId, data.id);
}

invoicesRouter.post("/", async (request, response) => {
  const { userId } = getAuth(request);
  const { organizationId } = getMembership(request);
  const invoice = await saveInvoice(organizationId, userId, null, request.body);
  await logInvoice(organizationId, userId, invoice, "invoice_created", `Draft invoice created for ${invoice.customer.name}`);
  response.status(201).json({ invoice });
});

invoicesRouter.get("/:id", async (request, response) => {
  const { organizationId } = getMembership(request);
  response.json({ invoice: await getInvoiceDetail(organizationId, request.params.id) });
});

// Replaces the whole draft (header and lines).
invoicesRouter.put("/:id", async (request, response) => {
  const { userId } = getAuth(request);
  const { organizationId } = getMembership(request);
  const invoice = await saveInvoice(organizationId, userId, parseId(request.params.id), request.body);
  response.json({ invoice });
});

// Only drafts can be deleted (enforced by the database).
invoicesRouter.delete("/:id", async (request, response) => {
  const { organizationId } = getMembership(request);

  const { data, error } = await supabase
    .from("invoices")
    .delete()
    .eq("organization_id", organizationId)
    .eq("id", parseId(request.params.id))
    .select("id");

  if (error) throw error;
  if (data.length === 0) throw notFound("Invoice not found");
  response.status(204).end();
});

// Assigns the invoice number and locks the invoice.
invoicesRouter.post("/:id/send", async (request, response) => {
  const { organizationId } = getMembership(request);

  const { error } = await supabase.rpc("send_invoice", {
    p_organization_id: organizationId,
    p_invoice_id: parseId(request.params.id),
  });

  if (error) throw error;
  const invoice = await getInvoiceDetail(organizationId, request.params.id);
  await logInvoice(organizationId, getAuth(request).userId, invoice, "invoice_sent", `${invoiceName(invoice)} sent to ${invoice.customer.name}`);
  response.json({ invoice });
});

invoicesRouter.post("/:id/void", requireRole("owner", "admin"), async (request, response) => {
  const { organizationId } = getMembership(request);

  const { data, error } = await supabase
    .from("invoices")
    .update({ status: "void" })
    .eq("organization_id", organizationId)
    .eq("id", parseId(request.params.id))
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (!data) throw notFound("Invoice not found");
  const invoice = await getInvoiceDetail(organizationId, request.params.id);
  await logInvoice(organizationId, getAuth(request).userId, invoice, "invoice_voided", `${invoiceName(invoice)} for ${invoice.customer.name} voided`);
  response.json({ invoice });
});

invoicesRouter.post("/:id/payments", async (request, response) => {
  const { userId } = getAuth(request);
  const { organizationId } = getMembership(request);
  const input = paymentSchema.parse(request.body);

  const { error } = await supabase.rpc("record_invoice_payment", {
    p_organization_id: organizationId,
    p_user_id: userId,
    p_invoice_id: parseId(request.params.id),
    p_amount_minor: input.amountMinor,
    p_paid_on: input.paidOn ?? null,
    p_method: input.method,
    p_note: input.note ?? null,
  });

  if (error) throw error;
  const invoice = await getInvoiceDetail(organizationId, request.params.id);
  await logInvoice(organizationId, userId, invoice, "payment_recorded", `Payment received for ${invoiceName(invoice)} from ${invoice.customer.name}`, input.amountMinor);
  response.status(201).json({ invoice });
});

invoicesRouter.delete(
  "/:id/payments/:paymentId",
  requireRole("owner", "admin"),
  async (request, response) => {
    const { organizationId } = getMembership(request);

    const { error } = await supabase.rpc("delete_invoice_payment", {
      p_organization_id: organizationId,
      p_invoice_id: parseId(request.params.id),
      p_payment_id: parseId(request.params.paymentId, "Payment"),
    });

    if (error) throw error;
    const invoice = await getInvoiceDetail(organizationId, request.params.id);
    await logInvoice(organizationId, getAuth(request).userId, invoice, "payment_deleted", `Payment removed from ${invoiceName(invoice)}`, null);
    response.json({ invoice });
  },
);
