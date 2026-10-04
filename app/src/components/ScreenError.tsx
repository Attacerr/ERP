import { Ionicons } from '@expo/vector-icons';
import type { ErrorBoundaryProps } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { colors, spacing, typography } from '@/theme';

/**
 * Fallback for screens that crash while rendering (Expo Router error
 * boundary). Errors in event handlers and API calls don't reach this; those
 * are shown as banners and alerts by the screens themselves.
 */
export function ScreenError({ error, retry }: ErrorBoundaryProps) {
  const [retrying, setRetrying] = useState(false);

  return (
    <View style={styles.container} accessibilityRole="alert">
      <Ionicons name="warning-outline" size={40} color={colors.danger} />
      <Text style={[typography.heading, styles.center]}>Something went wrong</Text>
      <Text style={[styles.message, styles.center]}>
        This screen couldn't be shown. Try again, or go back and continue elsewhere.
      </Text>
      {__DEV__ ? <Text style={[styles.details, styles.center]}>{error.message}</Text> : null}
      <View style={styles.action}>
        <Button
          title="Try again"
          loading={retrying}
          onPress={async () => {
            setRetrying(true);
            try {
              await retry();
            } finally {
              setRetrying(false);
            }
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: colors.background,
  },
  center: {
    textAlign: 'center',
  },
  message: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.textMuted,
  },
  details: {
    fontSize: 13,
    color: colors.danger,
    fontFamily: 'monospace',
  },
  action: {
    alignSelf: 'stretch',
    marginTop: spacing.sm,
  },
});
