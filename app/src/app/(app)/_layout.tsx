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
        // iOS 26+ defaults to a translucent system header that content slides
        // under; keep the solid header the screens are laid out for.
        headerTransparent: false,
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
