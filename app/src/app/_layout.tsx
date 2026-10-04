import { QueryClientProvider } from '@tanstack/react-query';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScreenError } from '@/components/ScreenError';
import { queryClient } from '@/lib/queryClient';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';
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

/**
 * Each section of the app is only reachable in the matching auth status.
 * When a guard turns false, the router redirects to the first available
 * screen, so the order below matters.
 */
function RootNavigator() {
  const { status } = useAuth();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Protected guard={status === 'ready'}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>

      <Stack.Protected guard={status === 'onboarding'}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>

      <Stack.Protected guard={status === 'error'}>
        <Stack.Screen name="connection-error" />
      </Stack.Protected>

      <Stack.Protected guard={status === 'loading' || status === 'signedOut'}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}
