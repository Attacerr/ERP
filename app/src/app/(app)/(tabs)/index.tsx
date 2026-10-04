import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { RoleBadge } from '@/components/RoleBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { countryName } from '@/lib/regions';
import { useAuth, useMembership } from '@/providers/AuthProvider';
import { colors, spacing, typography } from '@/theme';

// Placeholder until the dashboard is built. Lists the upcoming MVP modules.
const upcoming = ['Expenses', 'Dashboard'];

const quickActions = [
  { title: 'New quote', href: '/quotes/new' },
  { title: 'New invoice', href: '/invoices/new' },
  { title: 'New customer', href: '/customers/new' },
  { title: 'New product', href: '/products/new' },
] as const;

export default function HomeScreen() {
  const { account } = useAuth();
  const { organization, role } = useMembership();
  const firstName = account?.profile.fullName.split(' ')[0];
  const address = [
    organization.addressLine1,
    [organization.postalCode, organization.city].filter(Boolean).join(' '),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Screen edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>{organization.name}</Text>
        <Text style={typography.title}>{firstName ? `Hi, ${firstName}` : 'Hi there'}</Text>
      </View>

      <Card>
        <View style={styles.cardHeader}>
          <Text style={typography.heading}>{organization.name}</Text>
          <RoleBadge role={role} />
        </View>
        <Detail label="Country" value={countryName(organization.countryCode)} />
        <Detail label="Currency" value={organization.currencyCode} />
        {address ? <Detail label="Address" value={address} /> : null}
        <Button
          title="Organization settings"
          variant="ghost"
          compact
          onPress={() => router.push('/settings')}
        />
      </Card>

      <Card>
        <Text style={typography.heading}>Quick actions</Text>
        <View style={styles.actions}>
          {quickActions.map((action) => (
            <View key={action.href} style={styles.action}>
              <Button
                title={action.title}
                variant="secondary"
                compact
                onPress={() => router.push(action.href)}
              />
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <Text style={typography.heading}>Coming soon</Text>
        {upcoming.map((item) => (
          <View key={item} style={styles.upcomingRow}>
            <View style={styles.dot} />
            <Text style={styles.upcomingText}>{item}</Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Text style={typography.caption}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  eyebrow: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  detail: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  detailValue: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  action: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  upcomingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  upcomingText: {
    fontSize: 15,
    color: colors.textMuted,
  },
});
