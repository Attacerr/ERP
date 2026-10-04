import { describe, expect, it } from "vitest";
import { mapDatabaseError } from "../src/lib/dbErrors";
import {
  invoiceSchema,
  paymentSchema,
  paymentStatus,
  quoteSchema,
  toLinesParam,
  today,
} from "../src/lib/documents";

const line = { description: "Consulting", quantity: 2, unit: "hour", unitPriceMinor: 12550 };
const customerId = "11111111-1111-4111-8111-111111111111";

describe("paymentStatus", () => {
  const invoice = (status: "draft" | "sent" | "void", paid: number, due = "2026-10-10") => ({
    status,
    total_minor: 1000,
    amount_paid_minor: paid,
    due_date: due,
  });

  it.each([
    [invoice("draft", 0), "draft"],
    [invoice("void", 0), "void"],
    [invoice("sent", 0), "unpaid"],
    [invoice("sent", 400), "partially_paid"],
    [invoice("sent", 1000), "paid"],
    [invoice("sent", 400, "2026-10-01"), "overdue"],
    [invoice("sent", 1000, "2026-10-01"), "paid"],
  ])("%o → %s", (row, expected) => {
    expect(paymentStatus(row, "2026-10-05")).toBe(expected);
  });

  it("is not overdue on the due date itself", () => {
    expect(paymentStatus(invoice("sent", 0, "2026-10-05"), "2026-10-05")).toBe("unpaid");
  });
});

describe("today", () => {
  it("formats the local date", () => {
    expect(today(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });
});

describe("document schemas", () => {
  it("accepts a minimal quote and defaults the discount", () => {
    const quote = quoteSchema.parse({ customerId, lines: [line] });
    expect(quote.lines[0].discountPercent).toBe(0);
  });

  it("requires a customer and at least one line", () => {
    expect(() => quoteSchema.parse({ lines: [line] })).toThrow();
    expect(() => quoteSchema.parse({ customerId, lines: [] })).toThrow("Add at least one line");
  });

  it.each([
    [{ quantity: 0 }, "Quantity must be more than 0"],
    [{ quantity: 1.005 }, "at most 2 decimals"],
    [{ unitPriceMinor: 12.5 }, "whole number"],
    [{ unitPriceMinor: -1 }, "can't be negative"],
    [{ discountPercent: 101 }, "more than 100%"],
    [{ description: "  " }, "needs a description"],
  ])("rejects line %o", (override, message) => {
    expect(() => quoteSchema.parse({ customerId, lines: [{ ...line, ...override }] })).toThrow(
      message,
    );
  });

  it("accepts quantities and discounts with two decimals", () => {
    const quote = quoteSchema.parse({
      customerId,
      lines: [{ ...line, quantity: 1.25, discountPercent: 12.5 }],
    });
    expect(quote.lines[0]).toMatchObject({ quantity: 1.25, discountPercent: 12.5 });
  });

  it("checks date formats and order", () => {
    expect(() =>
      quoteSchema.parse({ customerId, lines: [line], issueDate: "05-10-2026" }),
    ).toThrow("YYYY-MM-DD");
    expect(() =>
      quoteSchema.parse({
        customerId,
        lines: [line],
        issueDate: "2026-10-05",
        validUntil: "2026-10-01",
      }),
    ).toThrow("Valid until can't be before the issue date");
    expect(() =>
      invoiceSchema.parse({
        customerId,
        lines: [line],
        issueDate: "2026-10-05",
        dueDate: "2026-10-01",
      }),
    ).toThrow("due date can't be before");
  });

  it("validates payments", () => {
    expect(paymentSchema.parse({ amountMinor: 500 })).toMatchObject({ method: "bank_transfer" });
    expect(() => paymentSchema.parse({ amountMinor: 0 })).toThrow("more than 0");
    expect(() => paymentSchema.parse({ amountMinor: 5, method: "crypto" })).toThrow();
  });

  it("maps lines to the database function's shape", () => {
    expect(toLinesParam([{ ...line, discountPercent: 10, productId: null }])).toEqual([
      {
        product_id: null,
        description: "Consulting",
        quantity: 2,
        unit: "hour",
        unit_price_minor: 12550,
        discount_percent: 10,
      },
    ]);
  });
});

describe("mapDatabaseError", () => {
  it("maps messages raised by the database functions", () => {
    expect(mapDatabaseError({ code: "P0001", message: "overpayment" })).toMatchObject({
      status: 400,
      code: "overpayment",
    });
    expect(mapDatabaseError({ code: "P0001", message: "quote_not_editable" })).toMatchObject({
      status: 409,
    });
    expect(mapDatabaseError({ code: "P0001", message: "invoice_not_found" })).toMatchObject({
      status: 404,
    });
  });

  it("maps constraint violations to client errors", () => {
    expect(mapDatabaseError({ code: "23514", message: "violates check constraint" })).toMatchObject(
      { status: 400, code: "invalid_value" },
    );
    expect(mapDatabaseError({ code: "23503", message: "violates foreign key" })).toMatchObject({
      status: 400,
      code: "invalid_reference",
    });
  });

  it("leaves unknown errors alone", () => {
    expect(mapDatabaseError({ code: "XX000", message: "boom" })).toBeNull();
    expect(mapDatabaseError(new Error("boom"))).toBeNull();
    expect(mapDatabaseError("boom")).toBeNull();
  });
});
