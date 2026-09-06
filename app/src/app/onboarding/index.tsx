import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/providers/AuthProvider';
import { colors, radius, spacing, typography } from '@/theme';

export default function OnboardingScreen() {
  const { account, signOut } = useAuth();
  const firstName = account?.profile.fullName.split(' ')[0];

  return (
    <Screen footer={<Button title="Sign out" variant="ghost" onPress={signOut} />}>
      <View style={styles.header}>
        <Text style={typography.title}>
          {firstName ? `Welcome, ${firstName}` : 'Welcome'}
        </Text>
        <Text style={styles.subtitle}>
          Let's get you set up. Are you starting a new organization or joining your team?
        </Text>
      </View>

      <ChoiceCard
        icon="business-outline"
        title="Create an organization"
        description="Set up your business. You'll be the owner and can invite your team later."
        onPress={() => router.push('/onboarding/create-organization')}
      />
      <ChoiceCard
        icon="people-outline"
        title="Join an organization"
        description="Got an invite code from a colleague? Use it to join their organization."
        onPress={() => router.push('/onboarding/join-organization')}
      />
    </Screen>
  );
}

interface ChoiceCardProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  description: string;
  onPress: () => void;
}

function ChoiceCard({ icon, title, description, onPress }: ChoiceCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={description}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={24} color={colors.primary} />
      </View>
      <View style={styles.cardText}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardDescription}>{description}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.sm,
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.textMuted,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardPressed: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: {
    flex: 1,
    gap: spacing.xs,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.text,
  },
  cardDescription: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textMuted,
  },
});
