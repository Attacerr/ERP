// Row shapes as stored in Postgres (snake_case) and the camelCase shapes the
// API returns. Keep these in sync with supabase/migrations.

// Type-only: contracts.ts imports productKinds from this file at runtime.
import type { PartyResponse, ProductResponse } from "./contracts";

export const organizationRoles = ["owner", "admin", "member"] as const;
export type OrganizationRole = (typeof organizationRoles)[number];

export interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
}

export const organizationColumns =
  "id, name, country_code, currency_code, address_line1, address_line2, postal_code, city, email, phone, payment_instructions, default_payment_terms_days, quote_validity_days, created_at";

export interface OrganizationRow {
  id: string;
  name: string;
  country_code: string;
  currency_code: string;
  address_line1: string | null;
  address_line2: string | null;
  postal_code: string | null;
  city: string | null;
  email: string | null;
  phone: string | null;
  payment_instructions: string | null;
  default_payment_terms_days: number;
  quote_validity_days: number;
  created_at: string;
}

export interface OrganizationInviteRow {
  id: string;
  code: string;
  role: OrganizationRole;
  email: string | null;
  created_at: string;
  expires_at: string;
}

/** Customers and suppliers share the same shape. */
export const partyColumns =
  "id, name, contact_name, email, phone, address_line1, address_line2, postal_code, city, country_code, notes, archived_at, created_at, updated_at";

export interface PartyRow {
  id: string;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  address_line1: string | null;
  address_line2: string | null;
  postal_code: string | null;
  city: string | null;
  country_code: string | null;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export const productKinds = ["product", "service"] as const;
export type ProductKind = (typeof productKinds)[number];

export const productColumns =
  "id, kind, name, description, unit, unit_price_minor, sku, archived_at, created_at, updated_at";

export interface ProductRow {
  id: string;
  kind: ProductKind;
  name: string;
  description: string | null;
  unit: string;
  unit_price_minor: number;
  sku: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export const toProfile = (row: ProfileRow) => ({
  id: row.id,
  email: row.email,
  fullName: row.full_name,
});

export const toOrganization = (row: OrganizationRow) => ({
  id: row.id,
  name: row.name,
  countryCode: row.country_code,
  currencyCode: row.currency_code,
  addressLine1: row.address_line1,
  addressLine2: row.address_line2,
  postalCode: row.postal_code,
  city: row.city,
  email: row.email,
  phone: row.phone,
  paymentInstructions: row.payment_instructions,
  defaultPaymentTermsDays: row.default_payment_terms_days,
  quoteValidityDays: row.quote_validity_days,
  createdAt: row.created_at,
});

export const toInvite = (row: OrganizationInviteRow) => ({
  id: row.id,
  code: row.code,
  role: row.role,
  email: row.email,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
});

export const toParty = (row: PartyRow): PartyResponse => ({
  id: row.id,
  name: row.name,
  contactName: row.contact_name,
  email: row.email,
  phone: row.phone,
  addressLine1: row.address_line1,
  addressLine2: row.address_line2,
  postalCode: row.postal_code,
  city: row.city,
  countryCode: row.country_code,
  notes: row.notes,
  archivedAt: row.archived_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const toProduct = (row: ProductRow): ProductResponse => ({
  id: row.id,
  kind: row.kind,
  name: row.name,
  description: row.description,
  unit: row.unit,
  unitPriceMinor: Number(row.unit_price_minor),
  sku: row.sku,
  archivedAt: row.archived_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});
