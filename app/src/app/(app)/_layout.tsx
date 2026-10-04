import { Stack } from 'expo-router';
import { ScreenError } from '@/components/ScreenError';
import { colors } from '@/theme';

/** Tabs at the root; detail and form screens are pushed on top of them. */
export default function AppLayout() {
  return (
    <Stack
      // A crashing screen shows the fallback; the header stays usable.
      unstable_screenErrorBoundary={ScreenError}
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="team" options={{ title: 'Team' }} />
      <Stack.Screen name="settings" options={{ title: 'Organization' }} />
    </Stack>
  );
}
