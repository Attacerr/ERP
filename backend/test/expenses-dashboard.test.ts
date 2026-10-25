import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./db";

let t: TestDb;
let userId: string;
let organizationId: string;

beforeAll(async () => {
  t = await createTestDb();
});

beforeEach(async () => {
  userId = await t.createUser(`user-${crypto.randomUUID()}@example.com`);
  organizationId = await t.createOrganization(userId);
});

async function categoryId(orgId: string, name: string) {
  const { rows } = await t.db.query<{ id: string }>(
    "select id from public.expense_categories where organization_id = $1 and name = $2",
    [orgId, name],
  );
  return rows[0].id;
}

async function addExpense(options: {
  category?: string;
  amount: number;
  spentOn?: string;
  supplierId?: string | null;
  orgId?: string;
}) {
  const orgId = options.orgId ?? organizationId;
  const { rows } = await t.db.query<{ id: string; currency_code: string }>(
    `insert into public.expenses (organization_id, category_id, supplier_id, description, amount_minor, spent_on)
     values ($1, $2, $3, 'Test', $4, coalesce($5::date, current_date))
     returning id, currency_code`,
    [
      orgId,
      await categoryId(orgId, options.category ?? "Materials"),
      options.supplierId ?? null,
      options.amount,
      options.spentOn ?? null,
    ],
  );
  return rows[0];
}

const lines = JSON.stringify([
  { description: "Work", quantity: 1, unit: "hour", unit_price_minor: 100000 },
]);

async function createCustomer() {
  const { rows } = await t.db.query<{ id: string }>(
    "insert into public.customers (organization_id, name) values ($1, 'Customer') returning id",
    [organizationId],
  );
  return rows[0].id;
}

/** A sent invoice of 1000.00, issued and due on the given dates. */
async function sentInvoice(customerId: string, issueDate: string, dueDate: string) {
  const { rows } = await t.db.query<{ id: string }>(
    "select id from public.save_invoice($1, $2, null, $3, $4, $5, null, $6)",
    [organizationId, userId, customerId, issueDate, dueDate, lines],
  );
  await t.db.query("select public.send_invoice($1, $2)", [organizationId, rows[0].id]);
  return rows[0].id;
}

const pay = (invoiceId: string, amount: number, paidOn: string) =>
  t.db.query("select public.record_invoice_payment($1, $2, $3, $4, $5, 'bank_transfer', null)", [
    organizationId,
    userId,
    invoiceId,
    amount,
    paidOn,
  ]);

async function summary(from: string, to: string) {
  const { rows } = await t.db.query<{ summary: Record<string, unknown> }>(
    "select public.dashboard_summary($1, $2, $3) as summary",
    [organizationId, from, to],
  );
  return rows[0].summary;
}

describe("expense categories", () => {
  it("gives new organizations the default categories", async () => {
    const { rows } = await t.db.query<{ name: string }>(
      "select name from public.expense_categories where organization_id = $1 order by name",
      [organizationId],
    );
    expect(rows.map((row) => row.name)).toEqual([
      "Equipment & tools",
      "Marketing",
      "Materials",
      "Office",
      "Other",
      "Software & subscriptions",
      "Travel",
      "Vehicle & fuel",
    ]);
  });

  it("seeds idempotently and keeps names unique ignoring case", async () => {
    await t.db.query("select public.seed_default_expense_categories($1)", [organizationId]);
    const { rows } = await t.db.query<{ count: number }>(
      "select count(*)::int as count from public.expense_categories where organization_id = $1",
      [organizationId],
    );
    expect(rows[0].count).toBe(8);

    await expect(
      t.db.query("insert into public.expense_categories (organization_id, name) values ($1, 'TRAVEL')", [
        organizationId,
      ]),
    ).rejects.toThrow(/duplicate key/);
  });
});

describe("expenses", () => {
  it("uses the organization's currency", async () => {
    const expense = await addExpense({ amount: 4999 });
    expect(expense.currency_code).toBe("DKK");
  });

  it("only links categories and suppliers of the same organization", async () => {
    const otherOrg = await t.createOrganization(userId, "Other");
    const otherCategory = await categoryId(otherOrg, "Travel");
    const { rows } = await t.db.query<{ id: string }>(
      "insert into public.suppliers (organization_id, name) values ($1, 'Their supplier') returning id",
      [otherOrg],
    );

    await expect(
      t.db.query(
        "insert into public.expenses (organization_id, category_id, description, amount_minor) values ($1, $2, 'x', 100)",
        [organizationId, otherCategory],
      ),
    ).rejects.toThrow(/foreign key/);
    await expect(addExpense({ amount: 100, supplierId: rows[0].id })).rejects.toThrow(/foreign key/);
  });

  it("rejects zero and negative amounts", async () => {
    await expect(addExpense({ amount: 0 })).rejects.toThrow(/check constraint/);
    await expect(addExpense({ amount: -5 })).rejects.toThrow(/check constraint/);
  });

  it("lists expenses with category and supplier names", async () => {
    const { rows } = await t.db.query<{ id: string }>(
      "insert into public.suppliers (organization_id, name) values ($1, 'Bauhaus') returning id",
      [organizationId],
    );
    const expense = await addExpense({ amount: 25000, category: "Equipment & tools", supplierId: rows[0].id });

    const list = await t.db.query(
      "select category_name, supplier_name, has_receipt from public.expense_list where id = $1",
      [expense.id],
    );
    expect(list.rows[0]).toEqual({
      category_name: "Equipment & tools",
      supplier_name: "Bauhaus",
      has_receipt: false,
    });
  });

  it("creates the private receipts bucket", async () => {
    const { rows } = await t.db.query("select public from storage.buckets where id = 'receipts'");
    expect(rows).toEqual([{ public: false }]);
  });

  it("hides expenses and the list view from Data API clients", async () => {
    await addExpense({ amount: 100 });
    const visible = await t.asUser(userId, async () => {
      const { rows } = await t.db.query<{ expenses: number; list: number }>(
        "select (select count(*)::int from public.expenses) as expenses, (select count(*)::int from public.expense_list) as list",
      );
      return rows[0];
    });
    expect(visible).toEqual({ expenses: 0, list: 0 });
  });
});

describe("dashboard_summary", () => {
  it("sums invoiced, received, outstanding, overdue, expenses and open quotes", async () => {
    const customerId = await createCustomer();

    // In October: two invoices of 1000.00, one overdue and partly paid.
    const overdue = await sentInvoice(customerId, "2026-10-01", "2026-10-02");
    const current = await sentInvoice(customerId, "2026-10-15", "2099-12-31");
    await pay(overdue, 30000, "2026-10-10");
    await pay(current, 100000, "2026-10-20");

    // Issued in September: counts for outstanding, not for October.
    await sentInvoice(customerId, "2026-09-01", "2099-12-31");
    // Drafts never count.
    await t.db.query("select public.save_invoice($1, $2, null, $3, '2026-10-05', null, null, $4)", [
      organizationId,
      userId,
      customerId,
      lines,
    ]);

    await addExpense({ amount: 20000, category: "Materials", spentOn: "2026-10-03" });
    await addExpense({ amount: 5000, category: "Materials", spentOn: "2026-10-04" });
    await addExpense({ amount: 12000, category: "Travel", spentOn: "2026-10-31" });
    await addExpense({ amount: 99999, category: "Travel", spentOn: "2026-11-01" });

    await t.db.query("select public.save_quote($1, $2, null, $3, null, null, null, $4)", [
      organizationId,
      userId,
      customerId,
      lines,
    ]);

    const result = await summary("2026-10-01", "2026-10-31");

    expect(result).toMatchObject({
      invoiced_minor: 200000,
      received_minor: 130000,
      expenses_minor: 37000,
      // Overdue 700.00 + September invoice 1000.00
      outstanding_minor: 170000,
      overdue_count: 1,
      overdue_minor: 70000,
      open_quotes_count: 1,
      open_quotes_minor: 100000,
    });
    expect(result.top_categories).toEqual([
      expect.objectContaining({ name: "Materials", amount_minor: 25000 }),
      expect.objectContaining({ name: "Travel", amount_minor: 12000 }),
    ]);
  });

  it("is all zeros for a new organization", async () => {
    expect(await summary("2026-01-01", "2026-12-31")).toEqual({
      invoiced_minor: 0,
      received_minor: 0,
      expenses_minor: 0,
      outstanding_minor: 0,
      overdue_count: 0,
      overdue_minor: 0,
      open_quotes_count: 0,
      open_quotes_minor: 0,
      top_categories: [],
    });
  });

  it("only includes the organization's own data", async () => {
    const otherOrg = await t.createOrganization(userId, "Other");
    await addExpense({ amount: 5000, orgId: otherOrg, spentOn: "2026-10-03" });
    expect((await summary("2026-10-01", "2026-10-31")).expenses_minor).toBe(0);
  });

  it("is only callable by the API", async () => {
    for (const role of ["anon", "authenticated"]) {
      const { rows } = await t.db.query<{ allowed: boolean }>(
        "select has_function_privilege($1, 'public.dashboard_summary(uuid,date,date)', 'execute') as allowed",
        [role],
      );
      expect(rows[0].allowed).toBe(false);
    }
  });
});
