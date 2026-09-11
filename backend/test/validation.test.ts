import { describe, expect, it } from "vitest";
import { z } from "zod";
import { optionalCountryCode, optionalEmail, optionalText, toColumns } from "../src/lib/validation";

describe("optionalText", () => {
  const schema = z.object({ notes: optionalText(5) });

  it("keeps undefined so PATCH leaves the field alone", () => {
    expect(schema.parse({})).toEqual({});
  });

  it("turns empty strings into null so the field is cleared", () => {
    expect(schema.parse({ notes: "   " })).toEqual({ notes: null });
    expect(schema.parse({ notes: null })).toEqual({ notes: null });
  });

  it("trims and enforces the max length", () => {
    expect(schema.parse({ notes: " hi " })).toEqual({ notes: "hi" });
    expect(() => schema.parse({ notes: "too long" })).toThrow();
  });
});

describe("optionalEmail", () => {
  const schema = z.object({ email: optionalEmail() });

  it("accepts valid emails and empty values", () => {
    expect(schema.parse({ email: "a@b.dk" })).toEqual({ email: "a@b.dk" });
    expect(schema.parse({ email: "" })).toEqual({ email: null });
  });

  it("rejects invalid emails", () => {
    expect(() => schema.parse({ email: "not-an-email" })).toThrow();
  });
});

describe("optionalCountryCode", () => {
  const schema = z.object({ countryCode: optionalCountryCode() });

  it("uppercases valid codes", () => {
    expect(schema.parse({ countryCode: "dk" })).toEqual({ countryCode: "DK" });
  });

  it("rejects invalid codes", () => {
    expect(() => schema.parse({ countryCode: "DNK" })).toThrow();
  });
});

describe("toColumns", () => {
  it("maps keys to columns and drops undefined values", () => {
    expect(
      toColumns(
        { name: "Acme", contactName: null, email: undefined },
        { name: "name", contactName: "contact_name", email: "email" },
      ),
    ).toEqual({ name: "Acme", contact_name: null });
  });
});
