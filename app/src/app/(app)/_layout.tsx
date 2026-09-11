import { Stack } from 'expo-router';
import { colors } from '@/theme';

/** Tabs at the root; detail and form screens are pushed on top of them. */
export default function AppLayout() {
  return (
    <Stack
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
