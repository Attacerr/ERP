import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { api, ApiError, getErrorMessage, getFieldErrors } from '@/lib/api';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';
import { fakeAuth, makeSession } from '../../test-utils/fakeSupabase';

// Expo fills expoConfig from app.json in a real build; Jest has no manifest.
jest.mock('expo-constants', () => ({ expoConfig: { version: '1.1.0' } }));

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

const jsonResponse = (status: number, body: unknown) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

describe('api requests', () => {
  it('sends the session access token', async () => {
    fakeAuth.setInitialSession(makeSession('user-7'));
    fetchMock.mockResolvedValue(jsonResponse(200, { members: [] }));

    await api.listMembers('org-1');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://api.test/organizations/org-1/members');
    expect(init.headers.Authorization).toBe('Bearer token-user-7');
  });

  it('sends the app version', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { members: [] }));

    await api.listMembers('org-1');

    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers['X-App-Version']).toBe('1.1.0');
  });

  it('builds list query strings and skips empty values', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { items: [], nextOffset: null }));

    await api.parties.list('org-1', 'customers', {
      q: 'nordic bikes',
      status: 'active',
      limit: 25,
      offset: 0,
    });
    await api.products.list('org-1', { q: '', kind: undefined, status: 'archived' });

    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://api.test/organizations/org-1/customers?q=nordic%20bikes&status=active&limit=25&offset=0',
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      'http://api.test/organizations/org-1/products?status=archived',
    );
  });

  it('sends JSON bodies', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { item: {} }));

    await api.products.create('org-1', {
      kind: 'service',
      name: 'Consulting',
      description: null,
      unit: 'hour',
      unitPriceMinor: 95000,
      sku: null,
    });

    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toMatchObject({ name: 'Consulting', unitPriceMinor: 95000 });
  });

  it('returns undefined for 204 responses', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 204 } as Response);
    await expect(api.revokeInvite('org-1', 'invite-1')).resolves.toBeUndefined();
  });
});

describe('api errors', () => {
  it('turns error responses into ApiError with code and field issues', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(400, {
        error: {
          code: 'validation_failed',
          message: 'Name is required',
          issues: [{ path: 'name', message: 'Name is required' }],
        },
      }),
    );

    const error = await api.parties.create('org-1', 'customers', {} as never).catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: 'validation_failed' });
    expect(getFieldErrors(error)).toEqual({ name: 'Name is required' });
    expect(getErrorMessage(error)).toBe('Name is required');
  });

  it('reports network failures in plain language', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    const error = await api.listMembers('org-1').catch((e) => e);

    expect(error).toMatchObject({ status: 0, code: 'network_error' });
    expect(error.message).toMatch(/can't reach the server/i);
  });

  it('handles error responses without a JSON body', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    } as unknown as Response);

    const error = await api.listMembers('org-1').catch((e) => e);

    expect(error).toMatchObject({ status: 502, code: 'unknown_error' });
    expect(error.message).toBe('Request failed (502)');
  });

  it('switches the auth status to updateRequired on app_update_required', async () => {
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(AuthProvider, null, children);
    const { result } = await renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('signedOut'));

    const message = 'This version of the app (1.1.0) is no longer supported.';
    fetchMock.mockResolvedValue(
      jsonResponse(426, { error: { code: 'app_update_required', message } }),
    );

    // Any call can get this answer, not only the account load.
    const error = await act(() => api.listMembers('org-1').catch((e) => e));

    expect(error).toMatchObject({ status: 426, code: 'app_update_required' });
    expect(result.current.status).toBe('updateRequired');
    expect(result.current.error).toBe(message);
  });

  it('has no field errors for non-API errors', () => {
    expect(getFieldErrors(new Error('boom'))).toEqual({});
  });
});
