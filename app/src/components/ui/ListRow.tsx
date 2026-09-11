import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/theme';

interface ListRowProps {
  title: string;
  subtitle?: string | null;
  /** Shown on the right, e.g. a price or a badge. */
  trailing?: ReactNode;
  icon?: ComponentProps<typeof Ionicons>['name'];
  onPress?: () => void;
  /** Dims the row, e.g. for archived records. */
  muted?: boolean;
}

export function ListRow({ title, subtitle, trailing, icon, onPress, muted }: ListRowProps) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {icon ? (
        <View style={styles.icon}>
          <Ionicons name={icon} size={20} color={colors.primary} />
        </View>
      ) : null}
      <View style={[styles.text, muted && styles.muted]}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={typography.caption} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {typeof trailing === 'string' ? <Text style={styles.trailing}>{trailing}</Text> : trailing}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: 2,
  },
  muted: {
    opacity: 0.55,
  },
  title: {
    fontSize: 16,
    fontWeight: '500',
    color: colors.text,
  },
  trailing: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.text,
  },
});

export function ListSeparator() {
  return <View style={separatorStyle.separator} />;
}

const separatorStyle = StyleSheet.create({
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: spacing.lg,
  },
});
