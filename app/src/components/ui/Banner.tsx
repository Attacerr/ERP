import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '@/theme';

interface BannerProps {
  message: string;
  tone?: 'error' | 'success' | 'info';
}

export function Banner({ message, tone = 'error' }: BannerProps) {
  const palette = tones[tone];

  return (
    <View
      accessibilityRole="alert"
      style={[styles.banner, { backgroundColor: palette.background }]}
    >
      <Text style={[styles.text, { color: palette.text }]}>{message}</Text>
    </View>
  );
}

const tones = {
  error: { background: colors.dangerSoft, text: colors.danger },
  success: { background: colors.successSoft, text: colors.success },
  info: { background: colors.primarySoft, text: colors.primary },
};

const styles = StyleSheet.create({
  banner: {
    borderRadius: radius.md,
    padding: spacing.md,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
  },
});
