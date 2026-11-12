import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function OnboardingLayout() {
  return (
    <Stack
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
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="create-organization" options={{ title: '' }} />
      <Stack.Screen name="join-organization" options={{ title: '' }} />
    </Stack>
  );
}
