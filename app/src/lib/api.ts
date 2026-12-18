import Constants from 'expo-constants';
import { config } from '@/config';
import { supabase } from '@/lib/supabase';
import type {
  Account,
  Invite,
  ListParams,
  Member,
  Membership,
  Organization,
  OrganizationSettingsInput,
  Page,
  Party,
  PartyInput,
  PartyKind,
  Product,
  ProductInput,
  ProductKind,
  Profile,
} from '@/lib/types';

export interface ApiIssue {
  path: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly issues: ApiIssue[] = [],
  ) {
    super(message);
  }
}

type QueryValue = string | number | undefined;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, QueryValue>;
  /** Use this token instead of reading the current session. */
  accessToken?: string;
}

function toQueryString(query: Record<string, QueryValue> = {}) {
  const params = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return params.length > 0 ? `?${params.join('&')}` : '';
}

/** This build's version (app.json), sent so the API can turn away old versions. */
const appVersion = Constants.expoConfig?.version;

type UpdateRequiredListener = (error: ApiError) => void;
const updateRequiredListeners = new Set<UpdateRequiredListener>();

/**
 * Called when the API says this app version is no longer supported. Any
 * request can get that answer, so request() reports it here (AuthProvider
 * listens) as well as throwing it to the caller.
 */
export function onUpdateRequired(listener: UpdateRequiredListener) {
  updateRequiredListeners.add(listener);
  return () => {
    updateRequiredListeners.delete(listener);
  };
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const accessToken =
    options.accessToken ?? (await supabase.auth.getSession()).data.session?.access_token;

  let response: Response;
  try {
    response = await fetch(`${config.apiUrl}${path}${toQueryString(options.query)}`, {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...(appVersion && { 'X-App-Version': appVersion }),
        ...(options.body !== undefined && { 'Content-Type': 'application/json' }),
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network_error', "Can't reach the server. Check your connection.");
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const json = await response.json().catch(() => null);

  if (!response.ok) {
    const error = new ApiError(
      response.status,
      json?.error?.code ?? 'unknown_error',
      json?.error?.message ?? `Request failed (${response.status})`,
      json?.error?.issues ?? [],
    );
    if (error.code === 'app_update_required') {
      updateRequiredListeners.forEach((listener) => listener(error));
    }
    throw error;
  }

  return json as T;
}

const org = (organizationId: string) => `/organizations/${organizationId}`;

export const api = {
  getAccount: (accessToken?: string) => request<Account>('/me', { accessToken }),

  updateProfile: (body: { fullName: string }) =>
    request<{ profile: Profile }>('/me', { method: 'PATCH', body }),

  createOrganization: (body: { name: string; countryCode: string; currencyCode: string }) =>
    request<{ membership: Membership }>('/organizations', { method: 'POST', body }),

  updateOrganization: (organizationId: string, body: Partial<OrganizationSettingsInput>) =>
    request<{ organization: Organization }>(org(organizationId), { method: 'PATCH', body }),

  acceptInvite: (code: string) =>
    request<{ membership: Membership }>('/invites/accept', { method: 'POST', body: { code } }),

  listMembers: (organizationId: string) =>
    request<{ members: Member[] }>(`${org(organizationId)}/members`),

  listInvites: (organizationId: string) =>
    request<{ invites: Invite[] }>(`${org(organizationId)}/invites`),

  createInvite: (organizationId: string, body: { role: Invite['role']; email?: string }) =>
    request<{ invite: Invite }>(`${org(organizationId)}/invites`, { method: 'POST', body }),

  revokeInvite: (organizationId: string, inviteId: string) =>
    request<void>(`${org(organizationId)}/invites/${inviteId}`, { method: 'DELETE' }),

  parties: {
    list: (organizationId: string, kind: PartyKind, params: ListParams) =>
      request<Page<Party>>(`${org(organizationId)}/${kind}`, { query: { ...params } }),
    get: (organizationId: string, kind: PartyKind, id: string) =>
      request<{ item: Party }>(`${org(organizationId)}/${kind}/${id}`),
    create: (organizationId: string, kind: PartyKind, body: PartyInput) =>
      request<{ item: Party }>(`${org(organizationId)}/${kind}`, { method: 'POST', body }),
    update: (organizationId: string, kind: PartyKind, id: string, body: Partial<PartyInput>) =>
      request<{ item: Party }>(`${org(organizationId)}/${kind}/${id}`, { method: 'PATCH', body }),
    setArchived: (organizationId: string, kind: PartyKind, id: string, archived: boolean) =>
      request<{ item: Party }>(
        `${org(organizationId)}/${kind}/${id}/${archived ? 'archive' : 'restore'}`,
        { method: 'POST' },
      ),
  },

  products: {
    list: (organizationId: string, params: ListParams & { kind?: ProductKind }) =>
      request<Page<Product>>(`${org(organizationId)}/products`, { query: { ...params } }),
    get: (organizationId: string, id: string) =>
      request<{ item: Product }>(`${org(organizationId)}/products/${id}`),
    create: (organizationId: string, body: ProductInput) =>
      request<{ item: Product }>(`${org(organizationId)}/products`, { method: 'POST', body }),
    update: (organizationId: string, id: string, body: Partial<ProductInput>) =>
      request<{ item: Product }>(`${org(organizationId)}/products/${id}`, {
        method: 'PATCH',
        body,
      }),
    setArchived: (organizationId: string, id: string, archived: boolean) =>
      request<{ item: Product }>(
        `${org(organizationId)}/products/${id}/${archived ? 'archive' : 'restore'}`,
        { method: 'POST' },
      ),
  },
};

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}

/** Validation errors from the API keyed by field name, e.g. `{ email: '...' }`. */
export function getFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  return Object.fromEntries(error.issues.map((issue) => [issue.path, issue.message]));
}
