import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./db";

let t: TestDb;
let userId: string;
let organizationId: string;
let customerId: string;

beforeAll(async () => {
  t = await createTestDb();
});

// A fresh organization per test keeps document numbers predictable.
beforeEach(async () => {
  userId = await t.createUser(`user-${crypto.randomUUID()}@example.com`);
  organizationId = await t.createOrganization(userId);
  customerId = await createCustomer(organizationId, "Nordic Bikes");
});

async function createCustomer(orgId: string, name: string) {
  const { rows } = await t.db.query<{ id: string }>(
    "insert into public.customers (organization_id, name, city) values ($1, $2, 'Aarhus') returning id",
    [orgId, name],
  );
  return rows[0].id;
}

async function createProduct(orgId: string) {
  const { rows } = await t.db.query<{ id: string }>(
    "insert into public.products (organization_id, name, unit_price_minor) values ($1, 'Widget', 10000) returning id",
    [orgId],
  );
  return rows[0].id;
}

interface Line {
  product_id?: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price_minor: number;
  discount_percent?: number;
}

const defaultLines: Line[] = [
  { description: "Consulting", quantity: 2, unit: "hour", unit_price_minor: 12550, discount_percent: 10 },
  { description: "Travel", quantity: 1, unit: "pcs", unit_price_minor: 5000 },
];

interface Document {
  id: string;
  number: string | null;
  status: string;
  issue_date: string;
  subtotal_minor: number;
  discount_minor: number;
  total_minor: number;
  amount_paid_minor: number;
  customer_snapshot: Record<string, unknown> | null;
  [key: string]: unknown;
}

async function saveQuote(
  options: { quoteId?: string; customer?: string; lines?: Line[]; validUntil?: string } = {},
) {
  const { rows } = await t.db.query<Document>(
    "select * from public.save_quote($1, $2, $3, $4, null, $5, 'Thanks!', $6)",
    [
      organizationId,
      userId,
      options.quoteId ?? null,
      options.customer ?? customerId,
      options.validUntil ?? null,
      JSON.stringify(options.lines ?? defaultLines),
    ],
  );
  return rows[0];
}

async function saveInvoice(options: { invoiceId?: string; lines?: Line[] } = {}) {
  const { rows } = await t.db.query<Document>(
    "select * from public.save_invoice($1, $2, $3, $4, null, null, null, $5)",
    [
      organizationId,
      userId,
      options.invoiceId ?? null,
      customerId,
      JSON.stringify(options.lines ?? defaultLines),
    ],
  );
  return rows[0];
}

const setQuoteStatus = (quoteId: string, status: string) =>
  t.db.query("update public.quotes set status = $2 where id = $1", [quoteId, status]);

async function sendInvoice(invoiceId: string) {
  const { rows } = await t.db.query<Document>("select * from public.send_invoice($1, $2)", [
    organizationId,
    invoiceId,
  ]);
  return rows[0];
}

const recordPayment = (invoiceId: string, amount: number) =>
  t.db.query(
    "select * from public.record_invoice_payment($1, $2, $3, $4, null, 'bank_transfer', null)",
    [organizationId, userId, invoiceId, amount],
  );

async function getInvoice(invoiceId: string) {
  const { rows } = await t.db.query<Document>("select * from public.invoices where id = $1", [
    invoiceId,
  ]);
  return rows[0];
}

async function acceptedQuote() {
  const quote = await saveQuote();
  await setQuoteStatus(quote.id, "sent");
  await setQuoteStatus(quote.id, "accepted");
  return quote;
}

describe("document numbers", () => {
  const next = async (orgId: string, kind: string) => {
    const { rows } = await t.db.query<{ number: string }>(
      "select public.next_document_number($1, $2) as number",
      [orgId, kind],
    );
    return rows[0].number;
  };

  it("counts per organization and kind", async () => {
    const otherOrg = await t.createOrganization(userId, "Other");

    expect(await next(organizationId, "quote")).toBe("Q-0001");
    expect(await next(organizationId, "quote")).toBe("Q-0002");
    expect(await next(organizationId, "invoice")).toBe("INV-0001");
    expect(await next(otherOrg, "quote")).toBe("Q-0001");
  });

  it("keeps all digits past 9999", async () => {
    await t.db.query(
      "insert into public.document_sequences (organization_id, kind, next_value) values ($1, 'invoice', 12345)",
      [organizationId],
    );
    expect(await next(organizationId, "invoice")).toBe("INV-12345");
  });
});

describe("line amounts", () => {
  it.each([
    // quantity, unit price, discount %, → subtotal, discount, total
    [2, 12550, 10, 25100, 2510, 22590],
    [1.5, 333, 0, 500, 0, 500], // 499.5 rounds up
    [1, 5, 50, 5, 3, 2], // 2.5 rounds up
    [3, 0, 0, 0, 0, 0],
    [1, 9999, 100, 9999, 9999, 0],
  ])("%d × %d at %d%% off", async (quantity, price, discount, subtotal, discountMinor, total) => {
    const { rows } = await t.db.query(
      "select subtotal_minor, discount_minor, total_minor from public.compute_line_amounts($1, $2, $3)",
      [quantity, price, discount],
    );
    expect(rows[0]).toEqual({
      subtotal_minor: subtotal,
      discount_minor: discountMinor,
      total_minor: total,
    });
  });
});

describe("quotes", () => {
  it("creates a numbered draft with calculated totals and organization defaults", async () => {
    const quote = await saveQuote();

    expect(quote).toMatchObject({
      number: "Q-0001",
      status: "draft",
      currency_code: "DKK",
      subtotal_minor: 30100,
      discount_minor: 2510,
      total_minor: 27590,
      notes: "Thanks!",
    });

    const { rows } = await t.db.query<{ valid_days: number }>(
      "select valid_until - issue_date as valid_days from public.quotes where id = $1",
      [quote.id],
    );
    expect(rows[0].valid_days).toBe(30);

    const lines = await t.db.query(
      "select position, description, line_total_minor from public.quote_lines where quote_id = $1 order by position",
      [quote.id],
    );
    expect(lines.rows).toEqual([
      { position: 0, description: "Consulting", line_total_minor: 22590 },
      { position: 1, description: "Travel", line_total_minor: 5000 },
    ]);
  });

  it("replaces lines and recalculates when edited", async () => {
    const quote = await saveQuote();

    const updated = await saveQuote({
      quoteId: quote.id,
      lines: [{ description: "Design", quantity: 1, unit: "project", unit_price_minor: 80000 }],
    });

    expect(updated).toMatchObject({ id: quote.id, number: "Q-0001", total_minor: 80000 });
    const { rows } = await t.db.query<{ count: number }>(
      "select count(*)::int as count from public.quote_lines where quote_id = $1",
      [quote.id],
    );
    expect(rows[0].count).toBe(1);
  });

  it("validates lines and customers", async () => {
    const archived = await createCustomer(organizationId, "Old customer");
    await t.db.query("update public.customers set archived_at = now() where id = $1", [archived]);
    const otherOrg = await t.createOrganization(userId, "Other");
    const foreignCustomer = await createCustomer(otherOrg, "Not ours");
    const foreignProduct = await createProduct(otherOrg);

    await expect(saveQuote({ lines: [] })).rejects.toThrow("lines_required");
    await expect(saveQuote({ customer: archived })).rejects.toThrow("customer_not_found");
    await expect(saveQuote({ customer: foreignCustomer })).rejects.toThrow("customer_not_found");
    await expect(
      saveQuote({ lines: [{ ...defaultLines[0], product_id: foreignProduct }] }),
    ).rejects.toThrow(/foreign key/);
    await expect(
      saveQuote({ lines: [{ ...defaultLines[0], quantity: 0 }] }),
    ).rejects.toThrow(/check constraint/);
    await expect(
      saveQuote({ lines: [{ ...defaultLines[0], discount_percent: 120 }] }),
    ).rejects.toThrow(/check constraint|numeric field overflow/);
  });

  it("allows linking lines to the organization's own products", async () => {
    const productId = await createProduct(organizationId);
    const quote = await saveQuote({ lines: [{ ...defaultLines[0], product_id: productId }] });
    expect(quote.total_minor).toBe(22590);
  });

  it("follows the status flow and stamps timestamps", async () => {
    const quote = await saveQuote();

    await expect(setQuoteStatus(quote.id, "accepted")).rejects.toThrow("invalid_status_transition");
    await setQuoteStatus(quote.id, "sent");
    await setQuoteStatus(quote.id, "accepted");

    const { rows } = await t.db.query(
      "select status, sent_at is not null as sent, accepted_at is not null as accepted from public.quotes where id = $1",
      [quote.id],
    );
    expect(rows[0]).toEqual({ status: "accepted", sent: true, accepted: true });
  });

  it("can still be edited after sending, but not after accepting", async () => {
    const quote = await saveQuote();
    await setQuoteStatus(quote.id, "sent");
    await expect(saveQuote({ quoteId: quote.id })).resolves.toMatchObject({ status: "sent" });

    await setQuoteStatus(quote.id, "accepted");
    await expect(saveQuote({ quoteId: quote.id })).rejects.toThrow("quote_not_editable");
    await expect(
      t.db.query("update public.quotes set notes = 'changed' where id = $1", [quote.id]),
    ).rejects.toThrow("quote_not_editable");
    await expect(
      t.db.query("delete from public.quote_lines where quote_id = $1", [quote.id]),
    ).rejects.toThrow("quote_not_editable");
  });

  it("only deletes drafts", async () => {
    const draft = await saveQuote();
    const sent = await saveQuote();
    await setQuoteStatus(sent.id, "sent");

    await t.db.query("delete from public.quotes where id = $1", [draft.id]);
    await expect(
      t.db.query("delete from public.quotes where id = $1", [sent.id]),
    ).rejects.toThrow("quote_not_deletable");
  });
});

describe("converting quotes to invoices", () => {
  it("creates a draft invoice with the quote's lines and payment terms", async () => {
    const quote = await acceptedQuote();

    const { rows } = await t.db.query<Document>(
      "select * from public.convert_quote_to_invoice($1, $2, $3)",
      [organizationId, userId, quote.id],
    );
    const invoice = rows[0];

    expect(invoice).toMatchObject({
      status: "draft",
      number: null,
      quote_id: quote.id,
      total_minor: 27590,
      notes: "Thanks!",
    });
    const terms = await t.db.query<{ days: number }>(
      "select due_date - issue_date as days from public.invoices where id = $1",
      [invoice.id],
    );
    expect(terms.rows[0].days).toBe(14);
    const lines = await t.db.query<{ count: number }>(
      "select count(*)::int as count from public.invoice_lines where invoice_id = $1",
      [invoice.id],
    );
    expect(lines.rows[0].count).toBe(2);
  });

  it("requires an accepted quote and only converts it once", async () => {
    const draft = await saveQuote();
    const accepted = await acceptedQuote();
    const convert = (quoteId: string) =>
      t.db.query("select public.convert_quote_to_invoice($1, $2, $3)", [
        organizationId,
        userId,
        quoteId,
      ]);

    await expect(convert(draft.id)).rejects.toThrow("quote_not_accepted");
    await convert(accepted.id);
    await expect(convert(accepted.id)).rejects.toThrow("quote_already_invoiced");
  });
});

describe("invoices", () => {
  it("assigns a number and freezes customer details when sent", async () => {
    const draft = await saveInvoice();
    expect(draft).toMatchObject({ status: "draft", number: null, customer_snapshot: null });

    const sent = await sendInvoice(draft.id);
    expect(sent).toMatchObject({ status: "sent", number: "INV-0001" });
    expect(sent.customer_snapshot).toMatchObject({ name: "Nordic Bikes", city: "Aarhus" });

    // Renaming the customer later doesn't change the issued invoice.
    await t.db.query("update public.customers set name = 'Renamed' where id = $1", [customerId]);
    expect((await getInvoice(draft.id)).customer_snapshot).toMatchObject({ name: "Nordic Bikes" });
  });

  it("numbers only sent invoices, without gaps from deleted drafts", async () => {
    const discarded = await saveInvoice();
    const kept = await saveInvoice();

    await t.db.query("delete from public.invoices where id = $1", [discarded.id]);
    expect((await sendInvoice(kept.id)).number).toBe("INV-0001");
    expect((await sendInvoice((await saveInvoice()).id)).number).toBe("INV-0002");
  });

  it("can't be edited, re-sent or deleted once sent", async () => {
    const invoice = await sendInvoice((await saveInvoice()).id);

    await expect(saveInvoice({ invoiceId: invoice.id })).rejects.toThrow("invoice_not_editable");
    await expect(sendInvoice(invoice.id)).rejects.toThrow("invoice_not_draft");
    await expect(
      t.db.query("update public.invoices set total_minor = 1, subtotal_minor = 1 where id = $1", [
        invoice.id,
      ]),
    ).rejects.toThrow("invoice_not_editable");
    await expect(
      t.db.query("update public.invoice_lines set description = 'x' where invoice_id = $1", [
        invoice.id,
      ]),
    ).rejects.toThrow("invoice_not_editable");
    await expect(
      t.db.query("delete from public.invoices where id = $1", [invoice.id]),
    ).rejects.toThrow("invoice_not_deletable");
  });

  it("can be voided when nothing has been paid", async () => {
    const draft = await saveInvoice();
    await expect(
      t.db.query("update public.invoices set status = 'void' where id = $1", [draft.id]),
    ).rejects.toThrow("invalid_status_transition");

    await sendInvoice(draft.id);
    await t.db.query("update public.invoices set status = 'void' where id = $1", [draft.id]);

    const voided = await getInvoice(draft.id);
    expect(voided.status).toBe("void");
    expect(voided.voided_at).not.toBeNull();
    await expect(
      t.db.query("update public.invoices set status = 'sent' where id = $1", [draft.id]),
    ).rejects.toThrow("invoice_not_editable");
  });
});

describe("payments", () => {
  it("tracks partial and full payment", async () => {
    const invoice = await sendInvoice((await saveInvoice()).id);

    await recordPayment(invoice.id, 10000);
    expect((await getInvoice(invoice.id)).amount_paid_minor).toBe(10000);

    await recordPayment(invoice.id, 17590);
    expect((await getInvoice(invoice.id)).amount_paid_minor).toBe(27590);
  });

  it("rejects overpayment and payments on drafts", async () => {
    const draft = await saveInvoice();
    await expect(recordPayment(draft.id, 100)).rejects.toThrow("invoice_not_open");

    await sendInvoice(draft.id);
    await recordPayment(draft.id, 27000);
    await expect(recordPayment(draft.id, 591)).rejects.toThrow("overpayment");
    await expect(recordPayment(draft.id, 0)).rejects.toThrow(/check constraint/);
  });

  it("restores the balance when a payment is deleted", async () => {
    const invoice = await sendInvoice((await saveInvoice()).id);
    const { rows } = await recordPayment(invoice.id, 5000);
    const paymentId = (rows[0] as { id: string }).id;

    await t.db.query("select public.delete_invoice_payment($1, $2, $3)", [
      organizationId,
      invoice.id,
      paymentId,
    ]);

    expect((await getInvoice(invoice.id)).amount_paid_minor).toBe(0);
    await expect(
      t.db.query("select public.delete_invoice_payment($1, $2, $3)", [
        organizationId,
        invoice.id,
        paymentId,
      ]),
    ).rejects.toThrow("payment_not_found");
  });

  it("blocks voiding an invoice that has payments", async () => {
    const invoice = await sendInvoice((await saveInvoice()).id);
    await recordPayment(invoice.id, 100);

    await expect(
      t.db.query("update public.invoices set status = 'void' where id = $1", [invoice.id]),
    ).rejects.toThrow("invoice_has_payments");
  });

  it("only works within the invoice's organization", async () => {
    const invoice = await sendInvoice((await saveInvoice()).id);
    const otherOrg = await t.createOrganization(userId, "Other");

    await expect(
      t.db.query(
        "select public.record_invoice_payment($1, $2, $3, 100, null, 'cash', null)",
        [otherOrg, userId, invoice.id],
      ),
    ).rejects.toThrow("invoice_not_found");
  });
});

describe("access and cleanup", () => {
  it("only lets the service role call the API functions", async () => {
    const signatures = [
      "public.save_quote(uuid,uuid,uuid,uuid,date,date,text,jsonb)",
      "public.save_invoice(uuid,uuid,uuid,uuid,date,date,text,jsonb)",
      "public.convert_quote_to_invoice(uuid,uuid,uuid)",
      "public.send_invoice(uuid,uuid)",
      "public.record_invoice_payment(uuid,uuid,uuid,bigint,date,payment_method,text)",
      "public.delete_invoice_payment(uuid,uuid,uuid)",
      "public.next_document_number(uuid,text)",
    ];

    for (const signature of signatures) {
      for (const role of ["anon", "authenticated"]) {
        const { rows } = await t.db.query<{ allowed: boolean }>(
          "select has_function_privilege($1, $2, 'execute') as allowed",
          [role, signature],
        );
        expect(rows[0].allowed, `${role} on ${signature}`).toBe(false);
      }
    }
  });

  it("hides quotes and invoices from Data API clients", async () => {
    await saveQuote();
    await sendInvoice((await saveInvoice()).id);

    const visible = await t.asUser(userId, async () => {
      const { rows } = await t.db.query<{ quotes: number; invoices: number }>(
        "select (select count(*)::int from public.quotes) as quotes, (select count(*)::int from public.invoices) as invoices",
      );
      return rows[0];
    });

    expect(visible).toEqual({ quotes: 0, invoices: 0 });
  });

  it("still lets a whole organization be deleted", async () => {
    await acceptedQuote();
    const invoice = await sendInvoice((await saveInvoice()).id);
    await recordPayment(invoice.id, 100);

    await t.db.query("delete from public.organizations where id = $1", [organizationId]);

    const { rows } = await t.db.query<{ count: number }>(
      "select count(*)::int as count from public.invoices where organization_id = $1",
      [organizationId],
    );
    expect(rows[0].count).toBe(0);
  });
});

describe("list views", () => {
  const listInvoice = async (invoiceId: string) => {
    const { rows } = await t.db.query<{
      payment_status: string;
      balance_minor: number;
      customer_name: string;
    }>("select payment_status, balance_minor, customer_name from public.invoice_list where id = $1", [
      invoiceId,
    ]);
    return rows[0];
  };

  it("derives the payment status of invoices", async () => {
    const draft = await saveInvoice();
    expect((await listInvoice(draft.id)).payment_status).toBe("draft");

    const invoice = await sendInvoice((await saveInvoice()).id);
    expect(await listInvoice(invoice.id)).toMatchObject({
      payment_status: "unpaid",
      balance_minor: 27590,
    });

    await recordPayment(invoice.id, 7590);
    expect(await listInvoice(invoice.id)).toMatchObject({
      payment_status: "partially_paid",
      balance_minor: 20000,
    });

    await recordPayment(invoice.id, 20000);
    expect(await listInvoice(invoice.id)).toMatchObject({ payment_status: "paid", balance_minor: 0 });

    const voided = await sendInvoice((await saveInvoice()).id);
    await t.db.query("update public.invoices set status = 'void' where id = $1", [voided.id]);
    expect((await listInvoice(voided.id)).payment_status).toBe("void");
  });

  it("marks sent invoices past their due date as overdue", async () => {
    const { rows } = await t.db.query<Document>(
      "select * from public.save_invoice($1, $2, null, $3, current_date - 30, current_date - 1, null, $4)",
      [organizationId, userId, customerId, JSON.stringify(defaultLines)],
    );
    await sendInvoice(rows[0].id);
    expect((await listInvoice(rows[0].id)).payment_status).toBe("overdue");
  });

  it("shows the customer name as it was when the invoice was sent", async () => {
    const invoice = await sendInvoice((await saveInvoice()).id);
    await t.db.query("update public.customers set name = 'Renamed' where id = $1", [customerId]);
    expect((await listInvoice(invoice.id)).customer_name).toBe("Nordic Bikes");
  });

  it("links quotes to the invoice made from them", async () => {
    const quote = await acceptedQuote();
    const { rows } = await t.db.query<{ id: string }>(
      "select id from public.convert_quote_to_invoice($1, $2, $3)",
      [organizationId, userId, quote.id],
    );
    const list = await t.db.query(
      "select customer_name, invoice_id from public.quote_list where id = $1",
      [quote.id],
    );
    expect(list.rows[0]).toEqual({ customer_name: "Nordic Bikes", invoice_id: rows[0].id });
  });

  it("hides the views from Data API clients", async () => {
    await saveQuote();
    const result = await t
      .asUser(userId, async () => {
        const { rows } = await t.db.query("select * from public.quote_list");
        return rows.length;
      })
      .catch((error: Error) => error.message);

    // asUser() grants select on everything (like Supabase's defaults), so the
    // view is readable there; security_invoker still applies the tables' RLS.
    // Without that grant the migration's revoke gives "permission denied".
    expect(result === 0 || /permission denied/.test(String(result))).toBe(true);
  });
});
