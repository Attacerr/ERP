import { describe, expect, it } from "vitest";
import { today } from "../src/lib/documents";
import { expenseSchema, receiptPathPattern } from "../src/lib/expenses";
import { periodRange } from "../src/lib/periods";

describe("periodRange", () => {
  it("covers the whole current month", () => {
    expect(periodRange("this_month", "2026-10-25")).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(periodRange("this_month", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });

  it("covers last month, across a year end", () => {
    expect(periodRange("last_month", "2026-10-25")).toEqual({ from: "2026-09-01", to: "2026-09-30" });
    expect(periodRange("last_month", "2027-01-05")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("covers the whole year", () => {
    expect(periodRange("this_year", "2026-10-25")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });
});

describe("expenseSchema", () => {
  const valid = {
    categoryId: "11111111-1111-4111-8111-111111111111",
    description: "Screws",
    amountMinor: 4995,
    spentOn: "2026-10-01",
  };

  it("accepts a minimal expense and defaults the payment method", () => {
    expect(expenseSchema.parse(valid)).toMatchObject({ paymentMethod: "card", description: "Screws" });
  });

  it("requires a category, description and positive whole amount", () => {
    expect(() => expenseSchema.parse({ ...valid, categoryId: undefined })).toThrow();
    expect(() => expenseSchema.parse({ ...valid, description: " " })).toThrow("Enter a description");
    expect(() => expenseSchema.parse({ ...valid, amountMinor: 0 })).toThrow("more than 0");
    expect(() => expenseSchema.parse({ ...valid, amountMinor: 10.5 })).toThrow("whole number");
  });

  it("rejects dates in the future", () => {
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    expect(() => expenseSchema.parse({ ...valid, spentOn: today(nextWeek) })).toThrow(
      "can't be in the future",
    );
    expect(expenseSchema.parse({ ...valid, spentOn: today() }).spentOn).toBe(today());
  });
});

describe("receiptPathPattern", () => {
  const org = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const expense = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const file = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const pattern = receiptPathPattern(org, expense);

  it("accepts files under the expense's folder", () => {
    expect(pattern.test(`${org}/${expense}/${file}.jpg`)).toBe(true);
  });

  it("rejects other organizations, expenses and path tricks", () => {
    expect(pattern.test(`${file}/${expense}/${file}.jpg`)).toBe(false);
    expect(pattern.test(`${org}/${file}/${file}.jpg`)).toBe(false);
    expect(pattern.test(`${org}/${expense}/../${file}.jpg`)).toBe(false);
    expect(pattern.test(`${org}/${expense}/${file}.exe`)).toBe(false);
  });
});
