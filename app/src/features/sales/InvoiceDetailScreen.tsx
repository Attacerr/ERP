import { Ionicons } from '@expo/vector-icons';
import { useMutation } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { Screen } from '@/components/ui/Screen';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { canManage } from '@/lib/types';
import { useMembership } from '@/providers/AuthProvider';
import { colors, spacing, typography } from '@/theme';
import { invoicesApi } from './api';
import { DocumentLines, Row } from './components/DocumentLines';
import { confirm } from './confirm';
import { useInvalidateSales, useInvoice } from './hooks';
import { paymentMethodLabels, paymentStatusLabels } from './labels';
import type { Invoice, Payment } from './types';

export const invoiceTitle = (invoice: Pick<Invoice, 'number'>) =>
  invoice.number ? `Invoice ${invoice.number}` : 'Draft invoice';

export function InvoiceDetailScreen({ id }: { id: string }) {
  const invoice = useInvoice(id);

  return (
    <>
      <Stack.Screen options={{ title: invoice.data ? invoiceTitle(invoice.data) : 'Invoice' }} />
      {invoice.data ? (
        <InvoiceDetail
          invoice={invoice.data}
          refreshing={invoice.isRefetching}
          onRefresh={invoice.refetch}
        />
      ) : invoice.isError ? (
        <Screen edges={['bottom']}>
          <Banner message={getErrorMessage(invoice.error)} />
        </Screen>
      ) : (
        <ActivityIndicator style={{ marginTop: 48 }} />
      )}
    </>
  );
}

type Action = 'send' | 'void' | 'delete' | { deletePayment: string };

function InvoiceDetail({
  invoice,
  refreshing,
  onRefresh,
}: {
  invoice: Invoice;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { organization, role } = useMembership();
  const invalidate = useInvalidateSales();
  const status = paymentStatusLabels[invoice.paymentStatus];
  const money = (minor: number) => formatMoney(minor, invoice.currencyCode);
  const isManager = canManage(role);

  const action = useMutation({
    mutationFn: async (kind: Action) => {
      if (typeof kind === 'object') {
        return invoicesApi.deletePayment(organization.id, invoice.id, kind.deletePayment);
      }
      switch (kind) {
        case 'send':
          return invoicesApi.send(organization.id, invoice.id);
        case 'void':
          return invoicesApi.void(organization.id, invoice.id);
        case 'delete':
          return invoicesApi.remove(organization.id, invoice.id);
      }
    },
    onSuccess: async (_result, kind) => {
      await invalidate();
      if (kind === 'delete') router.back();
    },
    onError: (error) => Alert.alert('Something went wrong', getErrorMessage(error)),
  });

  const busy = (kind: 'send' | 'void' | 'delete') => action.isPending && action.variables === kind;

  const send = async () => {
    const ok = await confirm(
      'Send this invoice?',
      'It gets the next invoice number and can no longer be edited. You can share the PDF afterwards.',
      'Send',
    );
    if (ok) action.mutate('send');
  };

  const voidInvoice = async () => {
    const ok = await confirm(
      'Void this invoice?',
      'The invoice stays on record with its number, but nothing is owed on it any more.',
      'Void',
      { destructive: true },
    );
    if (ok) action.mutate('void');
  };

  const deleteDraft = async () => {
    const ok = await confirm('Delete this draft?', 'The draft invoice will be deleted.', 'Delete', {
      destructive: true,
    });
    if (ok) action.mutate('delete');
  };

  const deletePayment = async (payment: Payment) => {
    const ok = await confirm(
      'Delete payment?',
      `${money(payment.amountMinor)} from ${formatDate(payment.paidOn)} will be removed and added back to the balance.`,
      'Delete',
      { destructive: true },
    );
    if (ok) action.mutate({ deletePayment: payment.id });
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerRight:
            invoice.status === 'draft'
              ? () => (
                  <HeaderButton
                    icon="create-outline"
                    accessibilityLabel="Edit invoice"
                    onPress={() => router.push(`/invoices/${invoice.id}/edit`)}
                  />
                )
              : undefined,
        }}
      />
      <Screen edges={['bottom']} refreshing={refreshing} onRefresh={onRefresh}>
        {invoice.paymentStatus === 'overdue' ? (
          <Banner message={`Overdue since ${formatDate(invoice.dueDate)}.`} />
        ) : null}
        {invoice.status === 'draft' ? (
          <Banner
            tone="info"
            message="This is a draft. Send it to give it an invoice number before sharing it with the customer."
          />
        ) : null}

        <Card>
          <View style={styles.header}>
            <View style={styles.flex}>
              <Text style={typography.heading}>{invoice.customer.name}</Text>
              <Text style={typography.caption}>{invoiceTitle(invoice)}</Text>
            </View>
            <StatusBadge label={status.label} tone={status.tone} />
          </View>
          <Row label="Issued" value={formatDate(invoice.issueDate)} />
          <Row label="Due" value={formatDate(invoice.dueDate)} />
          {invoice.quoteNumber ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => invoice.quoteId && router.push(`/quotes/${invoice.quoteId}`)}
            >
              <Row label="From quote" value={invoice.quoteNumber} />
            </Pressable>
          ) : null}
          {invoice.status === 'sent' ? (
            <>
              <Row label="Paid" value={money(invoice.amountPaidMinor)} />
              <Row label="Balance due" value={money(invoice.balanceMinor)} strong />
            </>
          ) : null}
        </Card>

        <DocumentLines
          lines={invoice.lines}
          currency={invoice.currencyCode}
          subtotalMinor={invoice.subtotalMinor}
          discountMinor={invoice.discountMinor}
          totalMinor={invoice.totalMinor}
        />

        {invoice.status !== 'draft' ? (
          <Card>
            <Text style={typography.heading}>Payments</Text>
            {invoice.payments.length === 0 ? (
              <Text style={typography.caption}>No payments recorded yet.</Text>
            ) : (
              invoice.payments.map((payment) => (
                <View key={payment.id} style={styles.payment}>
                  <View style={styles.flex}>
                    <Text style={styles.paymentAmount}>{money(payment.amountMinor)}</Text>
                    <Text style={typography.caption}>
                      {formatDate(payment.paidOn)} · {paymentMethodLabels[payment.method]}
                      {payment.note ? ` · ${payment.note}` : ''}
                    </Text>
                  </View>
                  {isManager && invoice.status === 'sent' ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete payment of ${money(payment.amountMinor)}`}
                      onPress={() => deletePayment(payment)}
                      hitSlop={12}
                    >
                      <Ionicons name="trash-outline" size={20} color={colors.danger} />
                    </Pressable>
                  ) : null}
                </View>
              ))
            )}
          </Card>
        ) : null}

        {invoice.notes ? (
          <Card>
            <Text style={typography.heading}>Notes</Text>
            <Text style={styles.notes}>{invoice.notes}</Text>
          </Card>
        ) : null}

        <View style={styles.actions}>
          {invoice.status === 'draft' ? (
            <Button title="Send invoice" loading={busy('send')} onPress={send} />
          ) : null}

          {invoice.status === 'sent' && invoice.balanceMinor > 0 ? (
            <Button
              title="Record payment"
              onPress={() => router.push(`/invoices/${invoice.id}/payment`)}
            />
          ) : null}

          <Button
            title={invoice.status === 'draft' ? 'Preview PDF' : 'Preview & share PDF'}
            variant="secondary"
            onPress={() => router.push(`/invoices/${invoice.id}/preview`)}
          />

          {invoice.status === 'sent' && invoice.amountPaidMinor === 0 && isManager ? (
            <Button title="Void invoice" variant="ghost" loading={busy('void')} onPress={voidInvoice} />
          ) : null}

          {invoice.status === 'draft' ? (
            <Button title="Delete draft" variant="ghost" loading={busy('delete')} onPress={deleteDraft} />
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
  payment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  paymentAmount: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  notes: {
    fontSize: 15,
    lineHeight: 21,
  },
  actions: {
    gap: spacing.sm,
  },
});
