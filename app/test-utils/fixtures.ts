import type { Account, Membership, Organization, OrganizationRole, Party } from '@/lib/types';

export const organization: Organization = {
  id: 'org-1',
  name: 'Acme ApS',
  countryCode: 'DK',
  currencyCode: 'DKK',
  addressLine1: null,
  addressLine2: null,
  postalCode: null,
  city: null,
  email: null,
  phone: null,
  paymentInstructions: null,
  defaultPaymentTermsDays: 14,
  quoteValidityDays: 30,
  createdAt: '2026-09-01T10:00:00Z',
};

export const membership = (role: OrganizationRole = 'owner'): Membership => ({
  role,
  organization,
});

export const account = (memberships: Membership[] = [membership()]): Account => ({
  profile: { id: 'user-1', email: 'jane@example.com', fullName: 'Jane Doe' },
  memberships,
});

export const customer = (overrides: Partial<Party> = {}): Party => ({
  id: 'customer-1',
  name: 'Nordic Bikes',
  contactName: 'Ole Hansen',
  email: 'ole@nordicbikes.dk',
  phone: null,
  addressLine1: null,
  addressLine2: null,
  postalCode: null,
  city: 'Aarhus',
  countryCode: 'DK',
  notes: null,
  archivedAt: null,
  createdAt: '2026-09-01T10:00:00Z',
  updatedAt: '2026-09-01T10:00:00Z',
  ...overrides,
});
