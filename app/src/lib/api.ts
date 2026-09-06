import { config } from '@/config';
import { supabase } from '@/lib/supabase';
import type { Account, Invite, Member, Membership, Profile } from '@/lib/types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Use this token instead of reading the current session. */
  accessToken?: string;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const accessToken =
    options.accessToken ?? (await supabase.auth.getSession()).data.session?.access_token;

  let response: Response;
  try {
    response = await fetch(`${config.apiUrl}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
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
    throw new ApiError(
      response.status,
      json?.error?.code ?? 'unknown_error',
      json?.error?.message ?? `Request failed (${response.status})`,
    );
  }

  return json as T;
}

export const api = {
  getAccount: (accessToken?: string) => request<Account>('/me', { accessToken }),

  updateProfile: (body: { fullName: string }) =>
    request<{ profile: Profile }>('/me', { method: 'PATCH', body }),

  createOrganization: (body: {
    name: string;
    countryCode: string;
    currencyCode: string;
    vatNumber?: string;
  }) => request<{ membership: Membership }>('/organizations', { method: 'POST', body }),

  acceptInvite: (code: string) =>
    request<{ membership: Membership }>('/invites/accept', { method: 'POST', body: { code } }),

  listMembers: (organizationId: string) =>
    request<{ members: Member[] }>(`/organizations/${organizationId}/members`),

  listInvites: (organizationId: string) =>
    request<{ invites: Invite[] }>(`/organizations/${organizationId}/invites`),

  createInvite: (organizationId: string, body: { role: Invite['role']; email?: string }) =>
    request<{ invite: Invite }>(`/organizations/${organizationId}/invites`, {
      method: 'POST',
      body,
    }),

  revokeInvite: (organizationId: string, inviteId: string) =>
    request<void>(`/organizations/${organizationId}/invites/${inviteId}`, { method: 'DELETE' }),
};

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}
