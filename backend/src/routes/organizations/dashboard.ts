import { Router } from "express";
import { z } from "zod";
import {
  invoiceListColumns,
  toInvoiceSummary,
  type InvoiceListRow,
} from "../../lib/documents";
import { dashboardPeriods, periodRange } from "../../lib/periods";
import { getMembership } from "../../middleware/organization";
import { supabase } from "../../supabase";

// Mounted at /organizations/:organizationId behind requireMembership().
export const dashboardRouter = Router();

interface SummaryRow {
  invoiced_minor: number;
  received_minor: number;
  expenses_minor: number;
  outstanding_minor: number;
  overdue_count: number;
  overdue_minor: number;
  open_quotes_count: number;
  open_quotes_minor: number;
  top_categories: { id: string; name: string; amount_minor: number }[];
}

const dashboardSchema = z.object({
  period: z.enum(dashboardPeriods).default("this_month"),
});

dashboardRouter.get("/dashboard", async (request, response) => {
  const { organizationId } = getMembership(request);
  const { period } = dashboardSchema.parse(request.query);
  const { from, to } = periodRange(period);

  const [summary, overdue] = await Promise.all([
    supabase.rpc("dashboard_summary", {
      p_organization_id: organizationId,
      p_from: from,
      p_to: to,
    }),
    // The five invoices that have been overdue the longest.
    supabase
      .from("invoice_list")
      .select(invoiceListColumns)
      .eq("organization_id", organizationId)
      .eq("payment_status", "overdue")
      .order("due_date")
      .limit(5)
      .overrideTypes<InvoiceListRow[], { merge: false }>(),
  ]);

  if (summary.error) throw summary.error;
  if (overdue.error) throw overdue.error;

  const s = summary.data as SummaryRow;
  const received = Number(s.received_minor);
  const expenses = Number(s.expenses_minor);

  response.json({
    period,
    from,
    to,
    invoicedMinor: Number(s.invoiced_minor),
    receivedMinor: received,
    expensesMinor: expenses,
    /** Cash basis: money received minus money spent in the period. */
    netMinor: received - expenses,
    outstandingMinor: Number(s.outstanding_minor),
    overdueCount: Number(s.overdue_count),
    overdueMinor: Number(s.overdue_minor),
    openQuotesCount: Number(s.open_quotes_count),
    openQuotesMinor: Number(s.open_quotes_minor),
    topCategories: s.top_categories.map((category) => ({
      id: category.id,
      name: category.name,
      amountMinor: Number(category.amount_minor),
    })),
    overdueInvoices: overdue.data.map(toInvoiceSummary),
  });
});

const activitySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

dashboardRouter.get("/activity", async (request, response) => {
  const { organizationId } = getMembership(request);
  const { limit } = activitySchema.parse(request.query);

  const { data, error } = await supabase
    .from("activity_events")
    .select("id, kind, entity_type, entity_id, summary, amount_minor, created_at, actor:profiles(full_name)")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;

  const rows = data as unknown as {
    id: string;
    kind: string;
    entity_type: "quote" | "invoice" | "expense";
    entity_id: string;
    summary: string;
    amount_minor: number | null;
    created_at: string;
    actor: { full_name: string } | null;
  }[];

  response.json({
    items: rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      entityType: row.entity_type,
      entityId: row.entity_id,
      summary: row.summary,
      amountMinor: row.amount_minor === null ? null : Number(row.amount_minor),
      actorName: row.actor?.full_name || null,
      createdAt: row.created_at,
    })),
  });
});
