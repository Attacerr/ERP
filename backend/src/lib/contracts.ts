import { z } from "zod";
import { productKinds } from "./models";
import { optionalCountryCode, optionalEmail, optionalText } from "./validation";

// The API contract for master data: request bodies the routes accept and the
// response shapes the mappers in models.ts return. The OpenAPI generator in
// src/scripts reads these too, so this file must stay free of anything that
// loads config.ts (routes, records.ts, middleware), which needs env variables.

// ---------------------------------------------------------------------------
// Requests

export const productSchema = z.object({
  kind: z.enum(productKinds).default("product"),
  name: z.string().trim().min(1, "Name is required").max(200),
  description: optionalText(2000),
  unit: z.string().trim().min(1, "Unit is required").max(20).default("pcs"),
  unitPriceMinor: z
    .number()
    .int("Price must be a whole number of minor units")
    .min(0, "Price can't be negative")
    .max(100_000_000_000),
  sku: optionalText(64),
});

// .partial() keeps defaults, so strip them: only send what the client sent.
export const productUpdateSchema = productSchema
  .extend({
    kind: z.enum(productKinds),
    unit: z.string().trim().min(1, "Unit is required").max(20),
  })
  .partial();

/** Customers and suppliers have the same fields. */
export const partySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  contactName: optionalText(200),
  email: optionalEmail(),
  phone: optionalText(40),
  addressLine1: optionalText(200),
  addressLine2: optionalText(200),
  postalCode: optionalText(20),
  city: optionalText(100),
  countryCode: optionalCountryCode(),
  notes: optionalText(2000),
});

export const partyUpdateSchema = partySchema.partial();

// ---------------------------------------------------------------------------
// Responses
//
// Plain types only (string, number, enum, null): formats like uuid or
// date-time add noise to contract diffs without saying anything about
// compatibility.

export const productResponseSchema = z.object({
  id: z.string(),
  kind: z.enum(productKinds),
  name: z.string(),
  description: z.string().nullable(),
  unit: z.string(),
  unitPriceMinor: z.number(),
  sku: z.string().nullable(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const partyResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  contactName: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  addressLine1: z.string().nullable(),
  addressLine2: z.string().nullable(),
  postalCode: z.string().nullable(),
  city: z.string().nullable(),
  countryCode: z.string().nullable(),
  notes: z.string().nullable(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ProductResponse = z.infer<typeof productResponseSchema>;
export type PartyResponse = z.infer<typeof partyResponseSchema>;

/** `{ items, nextOffset }` returned by list endpoints. */
export const listResponse = <Item extends z.ZodType>(item: Item) =>
  z.object({
    items: z.array(item),
    nextOffset: z.number().nullable(),
  });

/** `{ item }` returned by endpoints that read or write a single record. */
export const itemResponse = <Item extends z.ZodType>(item: Item) => z.object({ item });
