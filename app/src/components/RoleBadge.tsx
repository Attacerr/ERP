import { StyleSheet, Text, View } from 'react-native';
import { roleLabels, type OrganizationRole } from '@/lib/types';
import { colors, radius, spacing } from '@/theme';

export function RoleBadge({ role }: { role: OrganizationRole }) {
  const highlighted = role !== 'member';

  return (
    <View style={[styles.badge, highlighted && styles.highlighted]}>
      <Text style={[styles.text, highlighted && styles.highlightedText]}>{roleLabels[role]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    backgroundColor: colors.surfaceMuted,
  },
  highlighted: {
    backgroundColor: colors.primarySoft,
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  highlightedText: {
    color: colors.primary,
  },
});
