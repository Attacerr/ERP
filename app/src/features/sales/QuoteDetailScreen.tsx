import { useMutation } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { Screen } from '@/components/ui/Screen';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { getErrorMessage } from '@/lib/api';
import { formatDate, todayISO } from '@/lib/dates';
import { useMembership } from '@/providers/AuthProvider';
import { spacing, typography } from '@/theme';
import { quotesApi } from './api';
import { DocumentLines, Row } from './components/DocumentLines';
import { confirm } from './confirm';
import { useInvalidateSales, useQuote } from './hooks';
import { quoteStatusLabels } from './labels';
import type { Quote } from './types';

export function QuoteDetailScreen({ id }: { id: string }) {
  const quote = useQuote(id);

  return (
    <>
      <Stack.Screen options={{ title: quote.data?.number ?? 'Quote' }} />
      {quote.data ? (
        <QuoteDetail quote={quote.data} refreshing={quote.isRefetching} onRefresh={quote.refetch} />
      ) : quote.isError ? (
        <Screen edges={['bottom']}>
          <Banner message={getErrorMessage(quote.error)} />
        </Screen>
      ) : (
        <ActivityIndicator style={{ marginTop: 48 }} />
      )}
    </>
  );
}

function QuoteDetail({
  quote,
  refreshing,
  onRefresh,
}: {
  quote: Quote;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { organization } = useMembership();
  const invalidate = useInvalidateSales();
  const status = quoteStatusLabels[quote.status];
  const editable = quote.status === 'draft' || quote.status === 'sent';
  const expired = editable && quote.validUntil < todayISO();

  const action = useMutation({
    mutationFn: async (kind: 'send' | 'accept' | 'decline' | 'convert' | 'delete') => {
      switch (kind) {
        case 'convert':
          return (await quotesApi.convert(organization.id, quote.id)).invoice.id;
        case 'delete':
          await quotesApi.remove(organization.id, quote.id);
          return null;
        default:
          await quotesApi.setStatus(organization.id, quote.id, kind);
          return null;
      }
    },
    onSuccess: async (invoiceId, kind) => {
      await invalidate();
      if (kind === 'convert' && invoiceId) router.replace(`/invoices/${invoiceId}`);
      if (kind === 'delete') router.back();
    },
    onError: (error) => Alert.alert('Something went wrong', getErrorMessage(error)),
  });

  const run = async (
    kind: 'send' | 'accept' | 'decline' | 'convert' | 'delete',
    dialog?: [title: string, message: string, label: string, destructive?: boolean],
  ) => {
    if (dialog && !(await confirm(dialog[0], dialog[1], dialog[2], { destructive: dialog[3] }))) {
      return;
    }
    action.mutate(kind);
  };

  const busy = (kind: string) => action.isPending && action.variables === kind;

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: editable
            ? () => (
                <HeaderButton
                  icon="create-outline"
                  accessibilityLabel="Edit quote"
                  onPress={() => router.push(`/quotes/${quote.id}/edit`)}
                />
              )
            : undefined,
        }}
      />
      <Screen edges={['bottom']} refreshing={refreshing} onRefresh={onRefresh}>
        {expired ? (
          <Banner tone="info" message={`This quote expired on ${formatDate(quote.validUntil)}.`} />
        ) : null}

        <Card>
          <View style={styles.header}>
            <View style={styles.flex}>
              <Text style={typography.heading}>{quote.customer.name}</Text>
              <Text style={typography.caption}>Quote {quote.number}</Text>
            </View>
            <StatusBadge label={status.label} tone={status.tone} />
          </View>
          <Row label="Issued" value={formatDate(quote.issueDate)} />
          <Row label="Valid until" value={formatDate(quote.validUntil)} />
        </Card>

        <DocumentLines
          lines={quote.lines}
          currency={quote.currencyCode}
          subtotalMinor={quote.subtotalMinor}
          discountMinor={quote.discountMinor}
          totalMinor={quote.totalMinor}
        />

        {quote.notes ? (
          <Card>
            <Text style={typography.heading}>Notes</Text>
            <Text style={styles.notes}>{quote.notes}</Text>
          </Card>
        ) : null}

        <View style={styles.actions}>
          <Button
            title="Preview & share PDF"
            variant="secondary"
            onPress={() => router.push(`/quotes/${quote.id}/preview`)}
          />

          {quote.status === 'draft' ? (
            <Button title="Mark as sent" variant="secondary" loading={busy('send')} onPress={() => run('send')} />
          ) : null}

          {editable ? (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button
                  title="Accepted"
                  loading={busy('accept')}
                  onPress={() =>
                    run('accept', [
                      'Mark as accepted?',
                      'The quote is locked once accepted. You can then turn it into an invoice.',
                      'Accept',
                    ])
                  }
                />
              </View>
              <View style={styles.flex}>
                <Button
                  title="Declined"
                  variant="danger"
                  loading={busy('decline')}
                  onPress={() =>
                    run('decline', ['Mark as declined?', 'The quote is locked once declined.', 'Decline', true])
                  }
                />
              </View>
            </View>
          ) : null}

          {quote.status === 'accepted' && !quote.invoiceId ? (
            <Button title="Create invoice" loading={busy('convert')} onPress={() => run('convert')} />
          ) : null}

          {quote.invoiceId ? (
            <Button
              title="View invoice"
              variant="secondary"
              onPress={() => router.push(`/invoices/${quote.invoiceId}`)}
            />
          ) : null}

          {quote.status === 'draft' ? (
            <Button
              title="Delete draft"
              variant="ghost"
              loading={busy('delete')}
              onPress={() =>
                run('delete', [
                  'Delete this quote?',
                  `Quote ${quote.number} will be deleted permanently.`,
                  'Delete',
                  true,
                ])
              }
            />
          ) : null}
        </View>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  flex: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  notes: {
    fontSize: 15,
    lineHeight: 21,
  },
  actions: {
    gap: spacing.sm,
  },
});
