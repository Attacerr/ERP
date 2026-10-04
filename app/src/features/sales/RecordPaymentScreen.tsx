import { useMutation } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { DateField } from '@/components/ui/DateField';
import { FilterChips } from '@/components/ui/FilterChips';
import { FormSection } from '@/components/ui/FormSection';
import { MoneyField } from '@/components/ui/MoneyField';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { getErrorMessage, getFieldErrors } from '@/lib/api';
import { todayISO } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { useMembership } from '@/providers/AuthProvider';
import { typography } from '@/theme';
import { invoicesApi } from './api';
import { useInvalidateSales, useInvoice } from './hooks';
import { invoiceTitle } from './InvoiceDetailScreen';
import { paymentMethodLabels } from './labels';
import type { Invoice, PaymentMethod } from './types';

const methodOptions = (Object.keys(paymentMethodLabels) as PaymentMethod[]).map((value) => ({
  value,
  label: paymentMethodLabels[value],
}));

export function RecordPaymentScreen({ invoiceId }: { invoiceId: string }) {
  const invoice = useInvoice(invoiceId);

  return (
    <>
      <Stack.Screen options={{ title: 'Record payment' }} />
      {invoice.data ? (
        <PaymentForm invoice={invoice.data} />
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

function PaymentForm({ invoice }: { invoice: Invoice }) {
  const { organization } = useMembership();
  const invalidate = useInvalidateSales();
  // Most payments settle the invoice, so default to the full balance.
  const [amountMinor, setAmountMinor] = useState<number | null>(invoice.balanceMinor);
  const [paidOn, setPaidOn] = useState(todayISO());
  const [method, setMethod] = useState<PaymentMethod>('bank_transfer');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      invoicesApi.recordPayment(organization.id, invoice.id, {
        amountMinor: amountMinor!,
        paidOn,
        method,
        note,
      }),
    onSuccess: async () => {
      await invalidate();
      router.back();
    },
    onError: (error) => {
      setErrors(getFieldErrors(error));
      setFormError(getErrorMessage(error));
    },
  });

  const submit = () => {
    const nextErrors: Record<string, string> = {};
    if (amountMinor === null || amountMinor <= 0) nextErrors.amountMinor = 'Enter an amount';
    else if (amountMinor > invoice.balanceMinor) {
      nextErrors.amountMinor = `The balance is ${formatMoney(invoice.balanceMinor, invoice.currencyCode)}`;
    }
    if (paidOn > todayISO()) nextErrors.paidOn = "The payment date can't be in the future";
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    save.mutate();
  };

  return (
    <Screen
      edges={['bottom']}
      footer={<Button title="Record payment" onPress={submit} loading={save.isPending} />}
    >
      <Text style={typography.caption}>
        {invoiceTitle(invoice)} · {invoice.customer.name} · balance{' '}
        {formatMoney(invoice.balanceMinor, invoice.currencyCode)}
      </Text>

      {formError ? <Banner message={formError} /> : null}

      <FormSection>
        <MoneyField
          label="Amount"
          value={amountMinor}
          onChange={setAmountMinor}
          currency={invoice.currencyCode}
          error={errors.amountMinor}
        />
        <DateField label="Paid on" value={paidOn} onChange={setPaidOn} error={errors.paidOn} />
        <Text style={typography.label}>Method</Text>
        <FilterChips options={methodOptions} value={method} onChange={setMethod} />
        <TextField
          label="Note (optional)"
          value={note}
          onChangeText={setNote}
          error={errors.note}
          placeholder="e.g. bank reference"
          maxLength={500}
        />
      </FormSection>
    </Screen>
  );
}
