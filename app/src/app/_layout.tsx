import { QueryClientProvider } from '@tanstack/react-query';
import { SplashScreen, Stack, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScreenError } from '@/components/ScreenError';
import { queryClient } from '@/lib/queryClient';
import { AuthProvider, useAuth, type AuthStatus } from '@/providers/AuthProvider';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

// Last-resort fallback if the providers or route guards themselves crash.
export { ScreenError as ErrorBoundary };

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SplashScreenController />
        <StatusBar style="dark" />
        <RootNavigator />
      </AuthProvider>
    </QueryClientProvider>
  );
}

function SplashScreenController() {
  const { status } = useAuth();

  if (status !== 'loading') {
    SplashScreen.hide();
  }

  return null;
}

/** Where each auth status belongs. */
const homeFor: Record<AuthStatus, Href> = {
  loading: '/sign-in',
  signedOut: '/sign-in',
  onboarding: '/onboarding',
  error: '/connection-error',
  updateRequired: '/update-required',
  ready: '/',
};

/**
 * Each section of the app is only reachable in the matching auth status.
 * Every top-level screen is guarded, so each guard says where to go instead:
 * the screen that matches the current status.
 */
function RootNavigator() {
  const { status } = useAuth();
  const home = homeFor[status];

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Protected guard={status === 'ready'} redirectTo={home}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>

      <Stack.Protected guard={status === 'onboarding'} redirectTo={home}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>

      <Stack.Protected guard={status === 'error'} redirectTo={home}>
        <Stack.Screen name="connection-error" />
      </Stack.Protected>

      <Stack.Protected guard={status === 'updateRequired'} redirectTo={home}>
        <Stack.Screen name="update-required" />
      </Stack.Protected>

      <Stack.Protected guard={status === 'loading' || status === 'signedOut'} redirectTo={home}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}
