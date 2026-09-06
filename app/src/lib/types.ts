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
  vatNumber: string | null;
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
