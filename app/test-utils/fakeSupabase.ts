import type { Session } from '@supabase/supabase-js';

// Stand-in for `@/lib/supabase` in tests (wired up in jest.setup.ts).
// Tests control the auth session with `fakeAuth`.

type Listener = (event: string, session: Session | null) => void;

let currentSession: Session | null = null;
const listeners = new Set<Listener>();

export const fakeAuth = {
  /** Simulates signing in (session) or out (null). */
  setSession(session: Session | null) {
    currentSession = session;
    listeners.forEach((listener) => listener(session ? 'SIGNED_IN' : 'SIGNED_OUT', session));
  },
  /** Sets the session restored on startup, before anything subscribes. */
  setInitialSession(session: Session | null) {
    currentSession = session;
  },
  reset() {
    currentSession = null;
    listeners.clear();
  },
};

export const makeSession = (userId = 'user-1'): Session =>
  ({ access_token: `token-${userId}`, user: { id: userId } }) as unknown as Session;

export const fakeStorage = {
  uploadToSignedUrl: jest.fn(async () => ({ data: { path: 'x' }, error: null })),
};

export const supabase = {
  storage: {
    from: jest.fn(() => fakeStorage),
  },
  auth: {
    onAuthStateChange: jest.fn((listener: Listener) => {
      listeners.add(listener);
      listener('INITIAL_SESSION', currentSession);
      return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } };
    }),
    getSession: jest.fn(async () => ({ data: { session: currentSession }, error: null })),
    signOut: jest.fn(async () => {
      fakeAuth.setSession(null);
      return { error: null };
    }),
    signInWithPassword: jest.fn(),
    signUp: jest.fn(),
    startAutoRefresh: jest.fn(),
    stopAutoRefresh: jest.fn(),
  },
};
