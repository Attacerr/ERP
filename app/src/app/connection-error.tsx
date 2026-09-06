import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { getErrorMessage } from '@/lib/api';
import { useAuth } from '@/providers/AuthProvider';
import { colors, typography } from '@/theme';

/** Shown when the user is signed in but their account couldn't be loaded. */
export default function ConnectionErrorScreen() {
  const { error, refreshAccount, signOut } = useAuth();
  const [retryError, setRetryError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const retry = async () => {
    setRetrying(true);
    setRetryError(null);
    try {
      await refreshAccount();
    } catch (err) {
      setRetryError(getErrorMessage(err));
    } finally {
      setRetrying(false);
    }
  };

  return (
    <Screen contentStyle={styles.centered}>
      <Card>
        <Text style={typography.heading}>We couldn't load your account</Text>
        <Text style={styles.body}>
          Check your internet connection and try again.
        </Text>
        <Banner message={retryError ?? error ?? 'Unknown error'} />
        <Button title="Try again" onPress={retry} loading={retrying} />
        <Button title="Sign out" variant="ghost" onPress={signOut} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: {
    justifyContent: 'center',
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.textMuted,
  },
});
