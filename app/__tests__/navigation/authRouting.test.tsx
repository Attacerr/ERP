import { Text } from 'react-native';
import { act, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { api, ApiError } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { account, membership } from '../../test-utils/fixtures';
import { fakeAuth, makeSession } from '../../test-utils/fakeSupabase';

jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  api: { getAccount: jest.fn() },
}));

const getAccount = api.getAccount as jest.Mock;

// Real layouts (including the route guards in src/app/_layout.tsx), with the
// screens the user lands on replaced by placeholders.
const placeholder = (name: string) => () => <Text>{name}</Text>;

// renderRouter() adds getPathname() & co. to the value render() returns, but
// with @testing-library/react-native v14 that value is a Promise. Keep a
// reference to it (for the router matchers) and await the render separately.
async function renderApp() {
  const router = renderRouter({
    appDir: 'src/app',
    overrides: {
      '(auth)/sign-in': placeholder('Sign in screen'),
      '(auth)/sign-up': placeholder('Sign up screen'),
      'onboarding/index': placeholder('Onboarding screen'),
      'connection-error': placeholder('Connection error screen'),
      '(app)/(tabs)/index': placeholder('Home screen'),
      '(app)/(tabs)/more': placeholder('More screen'),
    },
  });
  await router;
  return { router };
}

beforeEach(() => {
  getAccount.mockReset();
});

it('shows sign in when there is no session', async () => {
  await renderApp();

  // Only the screen is asserted: on a cold start the guard renders sign in
  // without rewriting the initial URL ("/"). Redirects (and URL changes)
  // happen when a guard changes, see "returns to sign in after signing out".
  expect(await screen.findByText('Sign in screen')).toBeOnTheScreen();
  expect(getAccount).not.toHaveBeenCalled();
});

it('sends signed-in users without an organization to onboarding', async () => {
  fakeAuth.setInitialSession(makeSession());
  getAccount.mockResolvedValue(account([]));

  const { router } = await renderApp();

  expect(await screen.findByText('Onboarding screen')).toBeOnTheScreen();
  expect(router).toHavePathname('/onboarding');
});

it('sends members into the app', async () => {
  fakeAuth.setInitialSession(makeSession());
  getAccount.mockResolvedValue(account([membership('member')]));

  const { router } = await renderApp();

  expect(await screen.findByText('Home screen')).toBeOnTheScreen();
  expect(router).toHavePathname('/');
});

it('moves from sign in to the app after signing in', async () => {
  getAccount.mockResolvedValue(account());
  await renderApp();
  await screen.findByText('Sign in screen');

  await act(async () => fakeAuth.setSession(makeSession()));

  expect(await screen.findByText('Home screen')).toBeOnTheScreen();
  expect(getAccount).toHaveBeenCalledWith('token-user-1');
});

it('returns to sign in after signing out', async () => {
  fakeAuth.setInitialSession(makeSession());
  getAccount.mockResolvedValue(account());
  const { router } = await renderApp();
  await screen.findByText('Home screen');

  await act(async () => fakeAuth.setSession(null));

  expect(await screen.findByText('Sign in screen')).toBeOnTheScreen();
  expect(router).toHavePathname('/sign-in');
});

it('shows the connection error screen when the API is unreachable', async () => {
  fakeAuth.setInitialSession(makeSession());
  getAccount.mockRejectedValue(new ApiError(0, 'network_error', "Can't reach the server."));

  await renderApp();

  expect(await screen.findByText('Connection error screen')).toBeOnTheScreen();
});

it('signs out when the stored session is rejected by the API', async () => {
  fakeAuth.setInitialSession(makeSession());
  getAccount.mockRejectedValue(new ApiError(401, 'unauthorized', 'Invalid or expired session'));

  await renderApp();

  // The sign in screen is already visible while the account loads, so wait
  // for the sign out itself.
  await waitFor(() => expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' }));
  expect(screen.getByText('Sign in screen')).toBeOnTheScreen();
  expect(getAccount).toHaveBeenCalledTimes(1);
});
