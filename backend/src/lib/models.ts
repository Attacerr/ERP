// Row shapes as stored in Postgres (snake_case) and the camelCase shapes the
// API returns. Keep these in sync with supabase/migrations.

export const organizationRoles = ["owner", "admin", "member"] as const;
export type OrganizationRole = (typeof organizationRoles)[number];

export interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
}

export interface OrganizationRow {
  id: string;
  name: string;
  country_code: string;
  currency_code: string;
  vat_number: string | null;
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
  vatNumber: row.vat_number,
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
