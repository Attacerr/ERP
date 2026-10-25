import { Router } from "express";
import { z } from "zod";
import {
  documentCustomerColumns,
  documentListSchema,
  invoiceColumns,
  lineColumns,
  quoteColumns,
  quoteListColumns,
  quoteSchema,
  quoteStatuses,
  toDocumentCustomer,
  toInvoice,
  toLine,
  toLinesParam,
  toQuote,
  toQuoteSummary,
  type DocumentCustomerRow,
  type InvoiceRow,
  type LineRow,
  type QuoteListRow,
  type QuoteRow,
} from "../../lib/documents";
import { recordActivity } from "../../lib/activity";
import { notFound } from "../../lib/errors";
import { ilikePattern, toPage } from "../../lib/pagination";
import { getAuth } from "../../middleware/auth";
import { getMembership } from "../../middleware/organization";
import { supabase } from "../../supabase";

// Mounted at /organizations/:organizationId/quotes behind requireMembership().
export const quotesRouter = Router();

const listQuotesSchema = documentListSchema.extend({
  status: z.enum([...quoteStatuses, "all"]).default("all"),
});

quotesRouter.get("/", async (request, response) => {
  const { organizationId } = getMembership(request);
  const query = listQuotesSchema.parse(request.query);

  let select = supabase
    .from("quote_list")
    .select(quoteListColumns)
    .eq("organization_id", organizationId)
    .order("issue_date", { ascending: false })
    .order("number", { ascending: false })
    .range(query.offset, query.offset + query.limit);

  if (query.status !== "all") select = select.eq("status", query.status);

  const pattern = query.q ? ilikePattern(query.q) : null;
  if (pattern) select = select.or(`number.ilike.${pattern},customer_name.ilike.${pattern}`);

  const { data, error } = await select.overrideTypes<QuoteListRow[], { merge: false }>();
  if (error) throw error;

  response.json(toPage(data, query, toQuoteSummary));
});

/** The quote with its lines, customer and the invoice made from it (if any). */
async function getQuoteDetail(organizationId: string, quoteId: unknown) {
  const id = z.uuid().safeParse(quoteId);
  if (!id.success) throw notFound("Quote not found");

  const { data: quote, error } = await supabase
    .from("quotes")
    .select(quoteColumns)
    .eq("organization_id", organizationId)
    .eq("id", id.data)
    .maybeSingle<QuoteRow>();

  if (error) throw error;
  if (!quote) throw notFound("Quote not found");

  const [lines, customer, invoice] = await Promise.all([
    supabase
      .from("quote_lines")
      .select(lineColumns)
      .eq("quote_id", quote.id)
      .order("position")
      .overrideTypes<LineRow[], { merge: false }>(),
    supabase
      .from("customers")
      .select(documentCustomerColumns)
      .eq("organization_id", organizationId)
      .eq("id", quote.customer_id)
      .single<DocumentCustomerRow>(),
    supabase.from("invoices").select("id").eq("quote_id", quote.id).maybeSingle<{ id: string }>(),
  ]);

  if (lines.error) throw lines.error;
  if (customer.error) throw customer.error;
  if (invoice.error) throw invoice.error;

  return {
    ...toQuote(quote),
    customer: toDocumentCustomer(customer.data),
    lines: lines.data.map(toLine),
    invoiceId: invoice.data?.id ?? null,
  };
}

async function saveQuote(
  organizationId: string,
  userId: string,
  quoteId: string | null,
  body: unknown,
) {
  const input = quoteSchema.parse(body);

  const { data, error } = await supabase
    .rpc("save_quote", {
      p_organization_id: organizationId,
      p_user_id: userId,
      p_quote_id: quoteId,
      p_customer_id: input.customerId,
      p_issue_date: input.issueDate ?? null,
      p_valid_until: input.validUntil ?? null,
      p_notes: input.notes ?? null,
      p_lines: toLinesParam(input.lines),
    })
    .single<QuoteRow>();

  if (error) throw error;
  return getQuoteDetail(organizationId, data.id);
}

quotesRouter.post("/", async (request, response) => {
  const { userId } = getAuth(request);
  const { organizationId } = getMembership(request);
  const quote = await saveQuote(organizationId, userId, null, request.body);
  await recordActivity({
    organizationId,
    actorId: userId,
    kind: "quote_created",
    entityType: "quote",
    entityId: quote.id,
    summary: `Quote ${quote.number} created for ${quote.customer.name}`,
    amountMinor: quote.totalMinor,
  });
  response.status(201).json({ quote });
});

quotesRouter.get("/:id", async (request, response) => {
  const { organizationId } = getMembership(request);
  response.json({ quote: await getQuoteDetail(organizationId, request.params.id) });
});

// Replaces the whole quote (header and lines); the editor always sends both.
quotesRouter.put("/:id", async (request, response) => {
  const { userId } = getAuth(request);
  const { organizationId } = getMembership(request);
  const id = z.uuid().safeParse(request.params.id);
  if (!id.success) throw notFound("Quote not found");

  const quote = await saveQuote(organizationId, userId, id.data, request.body);
  response.json({ quote });
});

// Only drafts can be deleted (enforced by the database).
quotesRouter.delete("/:id", async (request, response) => {
  const { organizationId } = getMembership(request);
  const id = z.uuid().safeParse(request.params.id);
  if (!id.success) throw notFound("Quote not found");

  const { data, error } = await supabase
    .from("quotes")
    .delete()
    .eq("organization_id", organizationId)
    .eq("id", id.data)
    .select("id");

  if (error) throw error;
  if (data.length === 0) throw notFound("Quote not found");
  response.status(204).end();
});

async function setStatus(organizationId: string, quoteId: string, status: "sent" | "accepted" | "declined") {
  const { data, error } = await supabase
    .from("quotes")
    .update({ status })
    .eq("organization_id", organizationId)
    .eq("id", quoteId)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (!data) throw notFound("Quote not found");
}

const statusVerbs = { sent: "sent", accepted: "accepted", declined: "declined" } as const;

const statusActions = {
  send: ["sent"],
  // A customer can accept or decline a quote that was never marked as sent
  // (e.g. agreed in person), so drafts are sent first.
  accept: ["sent", "accepted"],
  decline: ["sent", "declined"],
} as const;

for (const [action, steps] of Object.entries(statusActions)) {
  quotesRouter.post(`/:id/${action}`, async (request, response) => {
    const { userId } = getAuth(request);
    const { organizationId } = getMembership(request);
    const quote = await getQuoteDetail(organizationId, request.params.id);
    const finalStatus = steps[steps.length - 1];
    const changed = quote.status !== finalStatus;

    for (const status of steps) {
      if (status === "sent" && quote.status !== "draft") continue;
      await setStatus(organizationId, quote.id, status);
    }

    if (changed) {
      await recordActivity({
        organizationId,
        actorId: userId,
        kind: `quote_${finalStatus}`,
        entityType: "quote",
        entityId: quote.id,
        summary: `Quote ${quote.number} for ${quote.customer.name} ${statusVerbs[finalStatus]}`,
        amountMinor: quote.totalMinor,
      });
    }

    response.json({ quote: await getQuoteDetail(organizationId, quote.id) });
  });
}

quotesRouter.post("/:id/convert", async (request, response) => {
  const { userId } = getAuth(request);
  const { organizationId } = getMembership(request);
  const id = z.uuid().safeParse(request.params.id);
  if (!id.success) throw notFound("Quote not found");

  const { data, error } = await supabase
    .rpc("convert_quote_to_invoice", {
      p_organization_id: organizationId,
      p_user_id: userId,
      p_quote_id: id.data,
    })
    .select(invoiceColumns)
    .single<InvoiceRow>();

  if (error) throw error;
  await recordActivity({
    organizationId,
    actorId: userId,
    kind: "invoice_created",
    entityType: "invoice",
    entityId: data.id,
    summary: "Draft invoice created from an accepted quote",
    amountMinor: Number(data.total_minor),
  });
  response.status(201).json({ invoice: toInvoice(data) });
});
