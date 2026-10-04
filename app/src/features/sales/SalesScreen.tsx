import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FilterChips } from '@/components/ui/FilterChips';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { ListRow } from '@/components/ui/ListRow';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ListScreen } from '@/components/list/ListScreen';
import { formatDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { queryKeys } from '@/lib/queryClient';
import { useMembership } from '@/providers/AuthProvider';
import { colors, spacing, typography } from '@/theme';
import { invoicesApi, quotesApi } from './api';
import { paymentStatusLabels, quoteStatusLabels } from './labels';
import type { InvoiceFilter, InvoiceSummary, QuoteFilter, QuoteSummary } from './types';

type Tab = 'quotes' | 'invoices';

const tabs = [
  { value: 'quotes', label: 'Quotes' },
  { value: 'invoices', label: 'Invoices' },
] as const;

const quoteFilters: { value: QuoteFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'sent', label: 'Sent' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'declined', label: 'Declined' },
];

const invoiceFilters: { value: InvoiceFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'open', label: 'Unpaid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
  { value: 'void', label: 'Void' },
];

export function SalesScreen() {
  const [tab, setTab] = useState<Tab>('quotes');

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={typography.title}>Sales</Text>
        <HeaderButton
          icon="add-circle-outline"
          accessibilityLabel={tab === 'quotes' ? 'New quote' : 'New invoice'}
          onPress={() => router.push(tab === 'quotes' ? '/quotes/new' : '/invoices/new')}
        />
      </View>
      <View style={styles.tabs}>
        <SegmentedControl options={tabs} value={tab} onChange={setTab} />
      </View>
      {tab === 'quotes' ? <QuoteList /> : <InvoiceList />}
    </SafeAreaView>
  );
}

function QuoteList() {
  const { organization } = useMembership();
  const [status, setStatus] = useState<QuoteFilter>('all');

  return (
    <ListScreen<QuoteSummary>
      queryKey={[...queryKeys.quotes(organization.id), { status }]}
      fetchPage={({ q, limit, offset }) => quotesApi.list(organization.id, { q, status, limit, offset })}
      keyExtractor={(item) => item.id}
      renderItem={(item) => {
        const badge = quoteStatusLabels[item.status];
        return (
          <ListRow
            title={item.customerName}
            subtitle={`${item.number} · ${formatDate(item.issueDate)} · ${formatMoney(item.totalMinor, item.currencyCode)}`}
            trailing={<StatusBadge label={badge.label} tone={badge.tone} />}
            onPress={() => router.push(`/quotes/${item.id}`)}
          />
        );
      }}
      archiveToggle={false}
      filterActive={status !== 'all'}
      filters={<FilterChips options={quoteFilters} value={status} onChange={setStatus} />}
      searchPlaceholder="Search by number or customer"
      emptyTitle="No quotes yet"
      emptyMessage="Create a quote to send a price to a customer."
      emptyActionTitle="New quote"
      onEmptyAction={() => router.push('/quotes/new')}
    />
  );
}

function InvoiceList() {
  const { organization } = useMembership();
  const [status, setStatus] = useState<InvoiceFilter>('all');

  return (
    <ListScreen<InvoiceSummary>
      queryKey={[...queryKeys.invoices(organization.id), { status }]}
      fetchPage={({ q, limit, offset }) =>
        invoicesApi.list(organization.id, { q, status, limit, offset })
      }
      keyExtractor={(item) => item.id}
      renderItem={(item) => {
        const badge = paymentStatusLabels[item.paymentStatus];
        const amount =
          item.paymentStatus === 'partially_paid' || item.paymentStatus === 'overdue'
            ? `${formatMoney(item.balanceMinor, item.currencyCode)} due`
            : formatMoney(item.totalMinor, item.currencyCode);
        return (
          <ListRow
            title={item.customerName}
            subtitle={`${item.number ?? 'Draft'} · due ${formatDate(item.dueDate)} · ${amount}`}
            trailing={<StatusBadge label={badge.label} tone={badge.tone} />}
            onPress={() => router.push(`/invoices/${item.id}`)}
          />
        );
      }}
      archiveToggle={false}
      filterActive={status !== 'all'}
      filters={<FilterChips options={invoiceFilters} value={status} onChange={setStatus} />}
      searchPlaceholder="Search by number or customer"
      emptyTitle="No invoices yet"
      emptyMessage="Invoices are created from accepted quotes, or directly."
      emptyActionTitle="New invoice"
      onEmptyAction={() => router.push('/invoices/new')}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  tabs: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
});
