import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { api, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/providers/AuthProvider';
import { colors, spacing, typography } from '@/theme';

const CODE_LENGTH = 8;

export default function JoinOrganizationScreen() {
  const { refreshAccount } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const normalized = code.replace(/[^a-z0-9]/gi, '').toUpperCase();

  const submit = async () => {
    if (normalized.length !== CODE_LENGTH) {
      setError(`Invite codes are ${CODE_LENGTH} characters long.`);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await api.acceptInvite(normalized);
      // Switches the auth status to "ready", which routes into the app.
      await refreshAccount();
    } catch (err) {
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <Screen
      edges={['bottom']}
      footer={
        <Button
          title="Join organization"
          onPress={submit}
          loading={submitting}
          disabled={normalized.length !== CODE_LENGTH}
        />
      }
    >
      <View style={styles.header}>
        <Text style={typography.title}>Join your team</Text>
        <Text style={styles.subtitle}>
          Enter the invite code you received from an owner or admin of your organization.
        </Text>
      </View>

      {error ? <Banner message={error} /> : null}

      <TextField
        label="Invite code"
        value={code}
        onChangeText={(text) => setCode(text.toUpperCase())}
        placeholder="ABCD2345"
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        maxLength={CODE_LENGTH + 2}
        returnKeyType="go"
        onSubmitEditing={submit}
        style={styles.codeInput}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.textMuted,
  },
  codeInput: {
    fontSize: 22,
    letterSpacing: 4,
    fontWeight: '600',
    textAlign: 'center',
  },
});
