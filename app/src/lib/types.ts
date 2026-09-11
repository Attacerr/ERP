// Response shapes returned by the API (see backend/src/lib/models.ts).

export type OrganizationRole = 'owner' | 'admin' | 'member';

export interface Profile {
  id: string;
  email: string;
  fullName: string;
}

export interface Organization {
  id: string;
  name: string;
  countryCode: string;
  currencyCode: string;
  addressLine1: string | null;
  addressLine2: string | null;
  postalCode: string | null;
  city: string | null;
  email: string | null;
  phone: string | null;
  paymentInstructions: string | null;
  defaultPaymentTermsDays: number;
  quoteValidityDays: number;
  createdAt: string;
}

export interface Membership {
  role: OrganizationRole;
  organization: Organization;
}

export interface Account {
  profile: Profile;
  memberships: Membership[];
}

export interface Member {
  id: string;
  userId: string;
  role: OrganizationRole;
  fullName: string;
  email: string;
  joinedAt: string;
}

export interface Invite {
  id: string;
  code: string;
  role: Exclude<OrganizationRole, 'owner'>;
  email: string | null;
  createdAt: string;
  expiresAt: string;
}

export const roleLabels: Record<OrganizationRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
};

export const canManage = (role: OrganizationRole) => role === 'owner' || role === 'admin';

// --- Lists -------------------------------------------------------------------

export type RecordStatus = 'active' | 'archived';

export interface ListParams {
  q?: string;
  status?: RecordStatus;
  limit?: number;
  offset?: number;
}

export interface Page<T> {
  items: T[];
  nextOffset: number | null;
}

// --- Master data -------------------------------------------------------------

/** Customers and suppliers share the same shape. */
export interface Party {
  id: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  postalCode: string | null;
  city: string | null;
  countryCode: string | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PartyInput = Omit<Party, 'id' | 'archivedAt' | 'createdAt' | 'updatedAt'>;

export type PartyKind = 'customers' | 'suppliers';

export type ProductKind = 'product' | 'service';

export interface Product {
  id: string;
  kind: ProductKind;
  name: string;
  description: string | null;
  unit: string;
  /** Price in minor units (e.g. øre/cents) of the organization currency. */
  unitPriceMinor: number;
  sku: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ProductInput = Omit<Product, 'id' | 'archivedAt' | 'createdAt' | 'updatedAt'>;

export type OrganizationSettingsInput = Omit<Organization, 'id' | 'createdAt'>;
