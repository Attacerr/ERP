import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { RoleBadge } from '@/components/RoleBadge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useApiQuery } from '@/hooks/useApiQuery';
import { api, getErrorMessage } from '@/lib/api';
import { roleLabels, type Invite } from '@/lib/types';
import { isEmail } from '@/lib/validation';
import { useMembership } from '@/providers/AuthProvider';
import { colors, radius, spacing, typography } from '@/theme';

export default function TeamScreen() {
  const { organization, role } = useMembership();
  const canInvite = role === 'owner' || role === 'admin';

  const members = useApiQuery(() => api.listMembers(organization.id), [organization.id]);
  const invites = useApiQuery(
    async () => (canInvite ? api.listInvites(organization.id) : { invites: [] }),
    [organization.id, canInvite],
  );

  const refresh = () => {
    void members.refresh();
    void invites.refresh();
  };

  return (
    <Screen edges={['top']} refreshing={members.refreshing} onRefresh={refresh}>
      <View style={styles.header}>
        <Text style={typography.title}>Team</Text>
        <Text style={styles.subtitle}>People with access to {organization.name}.</Text>
      </View>

      <Card>
        <Text style={typography.heading}>Members</Text>
        {members.loading ? (
          <ActivityIndicator />
        ) : members.error ? (
          <Banner message={members.error} />
        ) : (
          members.data?.members.map((member) => (
            <View key={member.id} style={styles.row}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {(member.fullName || member.email).charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{member.fullName || member.email}</Text>
                <Text style={typography.caption}>{member.email}</Text>
              </View>
              <RoleBadge role={member.role} />
            </View>
          ))
        )}
      </Card>

      {canInvite ? (
        <>
          <InviteForm
            organizationId={organization.id}
            canInviteAdmins={role === 'owner'}
            onCreated={(invite) =>
              invites.setData((current) => ({
                invites: [invite, ...(current?.invites ?? [])],
              }))
            }
          />

          {invites.data && invites.data.invites.length > 0 ? (
            <Card>
              <Text style={typography.heading}>Pending invites</Text>
              {invites.data.invites.map((invite) => (
                <InviteRow
                  key={invite.id}
                  invite={invite}
                  organizationName={organization.name}
                  onRevoke={async () => {
                    await api.revokeInvite(organization.id, invite.id);
                    invites.setData((current) => ({
                      invites: (current?.invites ?? []).filter((item) => item.id !== invite.id),
                    }));
                  }}
                />
              ))}
            </Card>
          ) : null}
          {invites.error ? <Banner message={invites.error} /> : null}
        </>
      ) : null}
    </Screen>
  );
}

interface InviteFormProps {
  organizationId: string;
  canInviteAdmins: boolean;
  onCreated: (invite: Invite) => void;
}

function InviteForm({ organizationId, canInviteAdmins, onCreated }: InviteFormProps) {
  const [inviteRole, setInviteRole] = useState<Invite['role']>('member');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (email.trim() && !isEmail(email)) {
      setError('Enter a valid email address, or leave it empty.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const { invite } = await api.createInvite(organizationId, {
        role: inviteRole,
        email: email.trim() || undefined,
      });
      onCreated(invite);
      setEmail('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <Text style={typography.heading}>Invite someone</Text>
      <Text style={styles.subtitle}>
        Create a code and share it. They enter it after creating their account.
      </Text>

      {canInviteAdmins ? (
        <View style={styles.segmented} accessibilityRole="radiogroup">
          {(['member', 'admin'] as const).map((option) => {
            const selected = inviteRole === option;
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setInviteRole(option)}
                style={[styles.segment, selected && styles.segmentSelected]}
              >
                <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                  {roleLabels[option]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <TextField
        label="Email (optional)"
        value={email}
        onChangeText={setEmail}
        hint="If set, only this email address can use the code."
        placeholder="colleague@company.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
      />

      {error ? <Banner message={error} /> : null}

      <Button title="Create invite code" onPress={submit} loading={submitting} />
    </Card>
  );
}

interface InviteRowProps {
  invite: Invite;
  organizationName: string;
  onRevoke: () => Promise<void>;
}

function InviteRow({ invite, organizationName, onRevoke }: InviteRowProps) {
  const [revoking, setRevoking] = useState(false);

  const share = () =>
    Share.share({
      message: `You're invited to join ${organizationName}. Create an account in the app and enter this invite code: ${invite.code}`,
    });

  const confirmRevoke = () =>
    Alert.alert('Revoke invite?', `The code ${invite.code} will stop working.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Revoke',
        style: 'destructive',
        onPress: async () => {
          setRevoking(true);
          try {
            await onRevoke();
          } catch (err) {
            setRevoking(false);
            Alert.alert('Could not revoke invite', getErrorMessage(err));
          }
        },
      },
    ]);

  return (
    <View style={styles.invite}>
      <View style={styles.inviteHeader}>
        <Text style={styles.code} selectable>
          {invite.code}
        </Text>
        <RoleBadge role={invite.role} />
      </View>
      <Text style={typography.caption}>
        {invite.email ? `For ${invite.email} · ` : ''}Expires{' '}
        {new Date(invite.expiresAt).toLocaleDateString()}
      </Text>
      <View style={styles.inviteActions}>
        <View style={styles.flex}>
          <Button title="Share" variant="secondary" compact onPress={share} />
        </View>
        <View style={styles.flex}>
          <Button
            title="Revoke"
            variant="danger"
            compact
            loading={revoking}
            onPress={confirmRevoke}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.primary,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: 3,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  segmentSelected: {
    backgroundColor: colors.surface,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textMuted,
  },
  segmentTextSelected: {
    color: colors.text,
  },
  invite: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  inviteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  code: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 3,
    color: colors.text,
  },
  inviteActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
});
