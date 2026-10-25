import { useMutation, useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { DateField } from '@/components/ui/DateField';
import { FilterChips } from '@/components/ui/FilterChips';
import { FormSection } from '@/components/ui/FormSection';
import { MoneyField } from '@/components/ui/MoneyField';
import { Screen } from '@/components/ui/Screen';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { paymentMethodLabels } from '@/features/sales/labels';
import { confirm } from '@/features/sales/confirm';
import type { PaymentMethod } from '@/features/sales/types';
import { api, getErrorMessage, getFieldErrors } from '@/lib/api';
import { todayISO } from '@/lib/dates';
import { queryKeys } from '@/lib/queryClient';
import { canManage } from '@/lib/types';
import { useMembership } from '@/providers/AuthProvider';
import { expensesApi } from './api';
import { useActiveCategories, useInvalidateExpenses } from './hooks';
import { ReceiptPicker, type ReceiptValue } from './ReceiptPicker';
import { uploadReceipt } from './receipts';
import type { Expense } from './types';

const methodOptions = (Object.keys(paymentMethodLabels) as PaymentMethod[]).map((value) => ({
  value,
  label: paymentMethodLabels[value],
}));

interface FormValues {
  description: string;
  amountMinor: number | null;
  spentOn: string;
  categoryId: string | null;
  supplierId: string | null;
  paymentMethod: PaymentMethod;
  notes: string;
}

type FieldErrors = Partial<Record<keyof FormValues, string>>;

/** Create (no `id`) or edit an expense, including its receipt photo. */
export function ExpenseFormScreen({ id }: { id?: string }) {
  const { organization } = useMembership();

  const query = useQuery({
    queryKey: [...queryKeys.expenses(organization.id), 'detail', id],
    queryFn: async () => (await expensesApi.get(organization.id, id!)).expense,
    enabled: id !== undefined,
  });

  return (
    <>
      <Stack.Screen options={{ title: id ? 'Expense' : 'New expense' }} />
      {id === undefined ? (
        <ExpenseForm />
      ) : query.data ? (
        <ExpenseForm expense={query.data} />
      ) : query.isError ? (
        <Screen edges={['bottom']}>
          <Banner message={getErrorMessage(query.error)} />
        </Screen>
      ) : (
        <ActivityIndicator style={{ marginTop: 48 }} />
      )}
    </>
  );
}

function ExpenseForm({ expense }: { expense?: Expense }) {
  const { organization, role } = useMembership();
  const invalidate = useInvalidateExpenses();
  const categories = useActiveCategories();
  const suppliers = useQuery({
    queryKey: [...queryKeys.parties(organization.id, 'suppliers'), 'picker'],
    queryFn: () => api.parties.list(organization.id, 'suppliers', { status: 'active', limit: 100 }),
  });

  const [values, setValues] = useState<FormValues>({
    description: expense?.description ?? '',
    amountMinor: expense?.amountMinor ?? null,
    spentOn: expense?.spentOn ?? todayISO(),
    categoryId: expense?.categoryId ?? null,
    supplierId: expense?.supplierId ?? null,
    paymentMethod: expense?.paymentMethod ?? 'card',
    notes: expense?.notes ?? '',
  });
  const [receipt, setReceipt] = useState<ReceiptValue>(
    expense?.hasReceipt ? { kind: 'saved', url: expense.receiptUrl } : null,
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const set =
    <K extends keyof FormValues>(key: K) =>
    (value: FormValues[K]) => {
      setValues((current) => ({ ...current, [key]: value }));
      setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
    };

  const categoryOptions = useMemo(() => {
    const options = (categories.data ?? []).map((c) => ({ value: c.id, label: c.name }));
    // Keep an archived category selectable on an existing expense.
    if (expense && !options.some((option) => option.value === expense.categoryId)) {
      options.unshift({ value: expense.categoryId, label: 'Archived category' });
    }
    return options;
  }, [categories.data, expense]);

  const supplierOptions = useMemo(() => {
    const options = (suppliers.data?.items ?? []).map((s) => ({ value: s.id, label: s.name }));
    if (expense?.supplierId && !options.some((option) => option.value === expense.supplierId)) {
      options.unshift({ value: expense.supplierId, label: 'Archived supplier' });
    }
    return options;
  }, [suppliers.data, expense]);

  const save = useMutation({
    mutationFn: async () => {
      const body = {
        description: values.description.trim(),
        amountMinor: values.amountMinor!,
        spentOn: values.spentOn,
        categoryId: values.categoryId!,
        supplierId: values.supplierId,
        paymentMethod: values.paymentMethod,
        notes: values.notes,
      };
      const saved = expense
        ? (await expensesApi.update(organization.id, expense.id, body)).expense
        : (await expensesApi.create(organization.id, body)).expense;

      // The expense is saved at this point; a receipt problem is reported
      // separately so the user doesn't enter the expense twice.
      try {
        if (receipt?.kind === 'new') {
          await uploadReceipt(organization.id, saved.id, receipt);
        } else if (receipt === null && expense?.hasReceipt) {
          await expensesApi.removeReceipt(organization.id, saved.id);
        }
        return { receiptError: null };
      } catch (error) {
        return { receiptError: getErrorMessage(error) };
      }
    },
    onSuccess: async ({ receiptError }) => {
      await invalidate();
      if (receiptError) {
        Alert.alert(
          'Expense saved, receipt not updated',
          `${receiptError}\n\nOpen the expense to try adding the receipt again.`,
        );
      }
      router.back();
    },
    onError: (error) => {
      setErrors(getFieldErrors(error));
      setFormError(getErrorMessage(error));
    },
  });

  const remove = useMutation({
    mutationFn: () => expensesApi.remove(organization.id, expense!.id),
    onSuccess: async () => {
      await invalidate();
      router.back();
    },
    onError: (error) => Alert.alert('Could not delete expense', getErrorMessage(error)),
  });

  const submit = () => {
    const nextErrors: FieldErrors = {};
    if (!values.description.trim()) nextErrors.description = 'Enter a description';
    if (values.amountMinor === null || values.amountMinor <= 0) nextErrors.amountMinor = 'Enter an amount';
    if (!values.categoryId) nextErrors.categoryId = 'A category is required';
    if (values.spentOn > todayISO()) nextErrors.spentOn = "The date can't be in the future";
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    save.mutate();
  };

  const confirmDelete = async () => {
    const ok = await confirm(
      'Delete this expense?',
      'The expense and its receipt will be deleted permanently.',
      'Delete',
      { destructive: true },
    );
    if (ok) remove.mutate();
  };

  return (
    <Screen
      edges={['bottom']}
      footer={
        <Button
          title={expense ? 'Save changes' : 'Add expense'}
          onPress={submit}
          loading={save.isPending}
        />
      }
    >
      {formError ? <Banner message={formError} /> : null}

      <FormSection>
        <TextField
          label="Description"
          value={values.description}
          onChangeText={set('description')}
          error={errors.description}
          placeholder="e.g. Screws and fittings"
          maxLength={200}
        />
        <MoneyField
          label="Amount"
          value={values.amountMinor}
          onChange={set('amountMinor')}
          currency={expense?.currencyCode ?? organization.currencyCode}
          error={errors.amountMinor}
        />
        <DateField label="Date" value={values.spentOn} onChange={set('spentOn')} error={errors.spentOn} />
        <SelectField
          label="Category"
          value={values.categoryId}
          options={categoryOptions}
          onChange={set('categoryId')}
          placeholder={categories.isPending ? 'Loading…' : 'Choose a category'}
          error={errors.categoryId}
        />
        <SelectField
          label="Supplier (optional)"
          value={values.supplierId}
          options={supplierOptions}
          onChange={set('supplierId')}
          onClear={() => set('supplierId')(null)}
          placeholder="None"
          error={errors.supplierId}
        />
      </FormSection>

      <FormSection title="Paid with">
        <FilterChips options={methodOptions} value={values.paymentMethod} onChange={set('paymentMethod')} />
      </FormSection>

      <FormSection>
        <ReceiptPicker value={receipt} onChange={setReceipt} />
      </FormSection>

      <FormSection title="Notes">
        <TextField
          label="Internal notes"
          value={values.notes}
          onChangeText={set('notes')}
          error={errors.notes}
          multiline
          maxLength={2000}
        />
      </FormSection>

      {expense && canManage(role) ? (
        <Button
          title="Delete expense"
          variant="ghost"
          onPress={confirmDelete}
          loading={remove.isPending}
        />
      ) : null}
    </Screen>
  );
}
