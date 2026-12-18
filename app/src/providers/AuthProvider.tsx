import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, ApiError, getErrorMessage, onUpdateRequired } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase';
import type { Account, Membership } from '@/lib/types';

/**
 * - loading:    restoring the session / fetching the account
 * - signedOut:  no session
 * - onboarding: signed in, but not a member of any organization yet
 * - ready:      signed in with an organization
 * - error:      signed in, but the account could not be loaded (e.g. API down)
 * - updateRequired: the API no longer supports this app version. Overrides
 *                   every other status until the app is updated.
 */
export type AuthStatus =
  | 'loading'
  | 'signedOut'
  | 'onboarding'
  | 'ready'
  | 'error'
  | 'updateRequired';

interface AuthState {
  status: AuthStatus;
  session: Session | null;
  account: Account | null;
  error: string | null;
}

interface AuthContextValue extends AuthState {
  /** The organization the user is currently working in. */
  membership: Membership | null;
  /** Re-fetches the account. Throws on failure so callers can show the error. */
  refreshAccount: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const statusFor = (account: Account): AuthStatus =>
  account.memberships.length > 0 ? 'ready' : 'onboarding';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    status: 'loading',
    session: null,
    account: null,
    error: null,
  });
  const sessionRef = useRef<Session | null>(null);
  // Kept apart from `state` so no later state change can clear it.
  const [updateRequired, setUpdateRequired] = useState<string | null>(null);

  // Any API call can learn that this version is no longer supported.
  useEffect(() => onUpdateRequired((error) => setUpdateRequired(error.message)), []);

  const loadAccount = useCallback(async (session: Session) => {
    const isCurrent = () => sessionRef.current?.user.id === session.user.id;

    try {
      const account = await api.getAccount(session.access_token);
      if (!isCurrent()) return;
      setState({ status: statusFor(account), session: sessionRef.current, account, error: null });
    } catch (error) {
      if (!isCurrent()) return;
      // The stored session is no longer valid (e.g. the user was deleted).
      if (error instanceof ApiError && error.status === 401) {
        await supabase.auth.signOut({ scope: 'local' });
        return;
      }
      setState((current) => ({ ...current, status: 'error', error: getErrorMessage(error) }));
    }
  }, []);

  useEffect(() => {
    // Fires immediately with the stored session (INITIAL_SESSION), then on
    // every sign in, sign out and token refresh.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const previous = sessionRef.current;
      sessionRef.current = session;

      if (!session) {
        // Never show cached data from the previous user.
        queryClient.clear();
        setState({ status: 'signedOut', session: null, account: null, error: null });
        return;
      }

      // Token refresh or user update for the same user: keep the account.
      if (previous?.user.id === session.user.id) {
        setState((current) => ({ ...current, session }));
        return;
      }

      setState({ status: 'loading', session, account: null, error: null });
      // Supabase can deadlock if other supabase calls are awaited inside this
      // callback, so load the account on the next tick.
      setTimeout(() => void loadAccount(session), 0);
    });

    return () => subscription.unsubscribe();
  }, [loadAccount]);

  const refreshAccount = useCallback(async () => {
    if (!sessionRef.current) return;
    const account = await api.getAccount();
    setState({ status: statusFor(account), session: sessionRef.current, account, error: null });
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    // Still clear the local session if the server could not be reached.
    if (error) await supabase.auth.signOut({ scope: 'local' });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      ...(updateRequired !== null && { status: 'updateRequired' as const, error: updateRequired }),
      membership: state.account?.memberships[0] ?? null,
      refreshAccount,
      signOut,
    }),
    [state, updateRequired, refreshAccount, signOut],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const context = use(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

/** For screens that only render when the user has an organization. */
export function useMembership() {
  const { membership } = useAuth();
  if (!membership) {
    throw new Error('useMembership must be used in a screen that requires an organization');
  }
  return membership;
}
