import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow, ListSeparator } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { getErrorMessage } from '@/lib/api';
import { daysBetween, formatDate, todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { useAuth, useMembership } from '@/providers/AuthProvider';
import { colors, radius, spacing, typography } from '@/theme';
import type { ActivityItem, DashboardPeriod } from './api';
import { useActivity, useDashboard } from './hooks';
import { CategoryBars, StatTile } from './components';

const periods = [
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'this_year', label: 'This year' },
] as const;

const quickActions = [
  { title: 'New quote', href: '/quotes/new' },
  { title: 'New invoice', href: '/invoices/new' },
  { title: 'New expense', href: '/expenses/new' },
  { title: 'New customer', href: '/customers/new' },
] as const;

const entityHref = (item: ActivityItem): Href =>
  item.entityType === 'quote'
    ? `/quotes/${item.entityId}`
    : item.entityType === 'invoice'
      ? `/invoices/${item.entityId}`
      : `/expenses/${item.entityId}`;

const entityIcon = {
  quote: 'document-text-outline',
  invoice: 'receipt-outline',
  expense: 'wallet-outline',
} as const;

/** "Today 14:05", "Yesterday 09:12" or "3 Oct 2026". */
function activityTime(createdAt: string) {
  const date = new Date(createdAt);
  const days = daysBetween(createdAt.slice(0, 10), todayISO());
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Yesterday ${time}`;
  return formatDate(createdAt.slice(0, 10));
}

export function DashboardScreen() {
  const { account } = useAuth();
  const { organization } = useMembership();
  const [period, setPeriod] = useState<DashboardPeriod>('this_month');
  const dashboard = useDashboard(period);
  const activity = useActivity();
  const [refreshing, setRefreshing] = useState(false);

  const firstName = account?.profile.fullName.split(' ')[0];
  const money = (minor: number) => formatMoney(minor, organization.currencyCode);
  const data = dashboard.data;

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([dashboard.refetch(), activity.refetch()]);
    setRefreshing(false);
  };

  return (
    <Screen edges={['top']} refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>{organization.name}</Text>
        <Text style={typography.title}>{firstName ? `Hi, ${firstName}` : 'Hi there'}</Text>
      </View>

      <SegmentedControl options={periods} value={period} onChange={setPeriod} />

      {dashboard.isError && !data ? (
        <Banner message={getErrorMessage(dashboard.error)} />
      ) : !data ? (
        <ActivityIndicator style={styles.loading} />
      ) : (
        <>
          <View style={styles.tiles}>
            <StatTile label="Received" value={money(data.receivedMinor)} />
            <StatTile label="Expenses" value={money(data.expensesMinor)} />
            <StatTile
              label="Net (received − expenses)"
              value={`${data.netMinor < 0 ? '−' : ''}${money(Math.abs(data.netMinor))}`}
            />
            <StatTile label="Invoiced" value={money(data.invoicedMinor)} />
          </View>

          <Text style={styles.sectionTitle}>Right now</Text>
          <View style={styles.tiles}>
            <StatTile
              label="Outstanding"
              value={money(data.outstandingMinor)}
              onPress={() => router.navigate('/sales')}
            />
            {data.overdueCount > 0 ? (
              <StatTile
                label="Overdue"
                value={money(data.overdueMinor)}
                detail={`${data.overdueCount} invoice${data.overdueCount === 1 ? '' : 's'}`}
                status={{ icon: 'alert-circle', tone: 'danger' }}
                onPress={() => router.navigate('/sales')}
              />
            ) : (
              <StatTile label="Overdue" value={money(0)} detail="Nothing overdue" />
            )}
            <StatTile
              label="Open quotes"
              value={money(data.openQuotesMinor)}
              detail={`${data.openQuotesCount} quote${data.openQuotesCount === 1 ? '' : 's'}`}
              onPress={() => router.navigate('/sales')}
            />
          </View>

          {data.overdueInvoices.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="alert-circle" size={16} color={colors.danger} />
                <Text style={[styles.sectionTitle, styles.dangerText]}>Overdue invoices</Text>
              </View>
              <View style={styles.group}>
                {data.overdueInvoices.map((invoice, index) => (
                  <View key={invoice.id}>
                    {index > 0 ? <ListSeparator /> : null}
                    <ListRow
                      title={invoice.customerName}
                      subtitle={`${invoice.number} · due ${formatDate(invoice.dueDate)} · ${daysBetween(invoice.dueDate, todayISO())} days late`}
                      trailing={money(invoice.balanceMinor)}
                      onPress={() => router.push(`/invoices/${invoice.id}`)}
                    />
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <Card>
            <Text style={typography.heading}>Top expense categories</Text>
            {data.topCategories.length > 0 ? (
              <CategoryBars categories={data.topCategories} currency={organization.currencyCode} />
            ) : (
              <Text style={typography.caption}>No expenses in this period.</Text>
            )}
          </Card>
        </>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Recent activity</Text>
        {activity.data && activity.data.length > 0 ? (
          <View style={styles.group}>
            {activity.data.map((item, index) => (
              <View key={item.id}>
                {index > 0 ? <ListSeparator /> : null}
                <ListRow
                  icon={entityIcon[item.entityType]}
                  title={item.summary}
                  subtitle={[activityTime(item.createdAt), item.actorName].filter(Boolean).join(' · ')}
                  trailing={item.amountMinor !== null ? money(item.amountMinor) : undefined}
                  onPress={() => router.push(entityHref(item))}
                />
              </View>
            ))}
          </View>
        ) : activity.isPending ? (
          <ActivityIndicator />
        ) : (
          <Text style={typography.caption}>
            Quotes, invoices, payments and expenses will show up here.
          </Text>
        )}
      </View>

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
    </Screen>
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
  loading: {
    marginTop: spacing.xxl,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginLeft: spacing.xs,
  },
  dangerText: {
    color: colors.danger,
    marginLeft: 0,
  },
  group: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surface,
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
});
