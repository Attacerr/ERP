import { describe, expect, it } from "vitest";
import { ilikePattern, listQuerySchema, toPage } from "../src/lib/pagination";

describe("listQuerySchema", () => {
  it("applies defaults and coerces query strings", () => {
    expect(listQuerySchema.parse({})).toEqual({ status: "active", limit: 25, offset: 0 });
    expect(listQuerySchema.parse({ limit: "10", offset: "20", status: "archived", q: " acme " }))
      .toEqual({ q: "acme", status: "archived", limit: 10, offset: 20 });
  });

  it("rejects out of range values", () => {
    expect(() => listQuerySchema.parse({ limit: "0" })).toThrow();
    expect(() => listQuerySchema.parse({ limit: "101" })).toThrow();
    expect(() => listQuerySchema.parse({ offset: "-1" })).toThrow();
    expect(() => listQuerySchema.parse({ status: "deleted" })).toThrow();
  });
});

describe("ilikePattern", () => {
  it("wraps the search in wildcards", () => {
    expect(ilikePattern("acme")).toBe("*acme*");
  });

  it("strips characters that would break the PostgREST or() filter", () => {
    expect(ilikePattern("a,b(c)")).toBe("*a b c*");
    expect(ilikePattern("100%")).toBe("*100*");
  });

  it("returns null for an empty search", () => {
    expect(ilikePattern("  ")).toBeNull();
    expect(ilikePattern("*,")).toBeNull();
  });
});

describe("toPage", () => {
  const double = (n: number) => n * 2;

  it("returns the next offset when there are more rows", () => {
    expect(toPage([1, 2, 3], { limit: 2, offset: 4 }, double)).toEqual({
      items: [2, 4],
      nextOffset: 6,
    });
  });

  it("returns null on the last page", () => {
    expect(toPage([1, 2], { limit: 2, offset: 0 }, double)).toEqual({
      items: [2, 4],
      nextOffset: null,
    });
  });
});
