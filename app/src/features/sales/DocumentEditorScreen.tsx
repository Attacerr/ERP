import { useMutation, useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateField } from '@/components/ui/DateField';
import { FormSection } from '@/components/ui/FormSection';
import { Screen } from '@/components/ui/Screen';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { api, getErrorMessage, getFieldErrors } from '@/lib/api';
import { addDays, daysBetween, todayISO } from '@/lib/dates';
import { parseDecimal, toDecimalInput } from '@/lib/numbers';
import { queryKeys } from '@/lib/queryClient';
import type { Product } from '@/lib/types';
import { defaultUnit } from '@/lib/units';
import { useMembership } from '@/providers/AuthProvider';
import { spacing } from '@/theme';
import { invoicesApi, quotesApi } from './api';
import { TotalsRows } from './components/DocumentLines';
import {
  editableLineAmounts,
  LineEditor,
  validateLine,
  type EditableLine,
  type LineErrors,
} from './components/LineEditor';
import { useInvalidateSales, useInvoice, useQuote } from './hooks';
import { documentTotals } from './totals';
import type { DocumentLine, Invoice, LineInput, Quote } from './types';

type Kind = 'quote' | 'invoice';

interface FormValues {
  customerId: string | null;
  issueDate: string;
  /** Valid until (quote) or due date (invoice). */
  secondDate: string;
  notes: string;
  lines: EditableLine[];
}

let lineKey = 0;
const nextKey = () => `line-${++lineKey}`;

const blankLine = (): EditableLine => ({
  key: nextKey(),
  productId: null,
  description: '',
  quantity: '1',
  unit: defaultUnit.product,
  unitPriceMinor: null,
  discountPercent: '',
});

const lineFromProduct = (product: Product): EditableLine => ({
  key: nextKey(),
  productId: product.id,
  description: product.name,
  quantity: '1',
  unit: product.unit,
  unitPriceMinor: product.unitPriceMinor,
  discountPercent: '',
});

const lineFromDocument = (line: DocumentLine): EditableLine => ({
  key: nextKey(),
  productId: line.productId,
  description: line.description,
  quantity: toDecimalInput(line.quantity),
  unit: line.unit,
  unitPriceMinor: line.unitPriceMinor,
  discountPercent: line.discountPercent > 0 ? toDecimalInput(line.discountPercent) : '',
});

const toLineInput = (line: EditableLine): LineInput => ({
  productId: line.productId,
  description: line.description.trim(),
  quantity: parseDecimal(line.quantity) ?? 0,
  unit: line.unit,
  unitPriceMinor: line.unitPriceMinor ?? 0,
  discountPercent: line.discountPercent.trim() === '' ? 0 : (parseDecimal(line.discountPercent) ?? 0),
});

const labels = {
  quote: { noun: 'quote', secondDate: 'Valid until', create: 'Create quote' },
  invoice: { noun: 'invoice', secondDate: 'Due date', create: 'Create draft invoice' },
};

/** Create (no `id`) or edit a quote or draft invoice. */
export function DocumentEditorScreen({ kind, id }: { kind: Kind; id?: string }) {
  return kind === 'quote' ? <QuoteEditor id={id} /> : <InvoiceEditor id={id} />;
}

function QuoteEditor({ id }: { id?: string }) {
  const quote = useQuote(id);
  return (
    <EditorLoader kind="quote" id={id} loading={id !== undefined && quote.isPending} error={quote.error}>
      {id === undefined ? <DocumentForm kind="quote" /> : quote.data ? <DocumentForm kind="quote" quote={quote.data} /> : null}
    </EditorLoader>
  );
}

function InvoiceEditor({ id }: { id?: string }) {
  const invoice = useInvoice(id);
  return (
    <EditorLoader kind="invoice" id={id} loading={id !== undefined && invoice.isPending} error={invoice.error}>
      {id === undefined ? (
        <DocumentForm kind="invoice" />
      ) : invoice.data ? (
        <DocumentForm kind="invoice" invoice={invoice.data} />
      ) : null}
    </EditorLoader>
  );
}

function EditorLoader({
  kind,
  id,
  loading,
  error,
  children,
}: {
  kind: Kind;
  id?: string;
  loading: boolean;
  error: Error | null;
  children: ReactNode;
}) {
  const title = id ? `Edit ${labels[kind].noun}` : `New ${labels[kind].noun}`;
  return (
    <>
      <Stack.Screen options={{ title }} />
      {id !== undefined && error ? (
        <Screen edges={['bottom']}>
          <Banner message={getErrorMessage(error)} />
        </Screen>
      ) : loading ? (
        <ActivityIndicator style={{ marginTop: 48 }} />
      ) : (
        children
      )}
    </>
  );
}

function DocumentForm({ kind, quote, invoice }: { kind: Kind; quote?: Quote; invoice?: Invoice }) {
  const { organization } = useMembership();
  const invalidate = useInvalidateSales();
  const existing = quote ?? invoice;
  const currency = existing?.currencyCode ?? organization.currencyCode;
  const defaultDays =
    kind === 'quote' ? organization.quoteValidityDays : organization.defaultPaymentTermsDays;

  const [values, setValues] = useState<FormValues>(() => {
    const issueDate = existing?.issueDate ?? todayISO();
    return {
      customerId: existing?.customerId ?? null,
      issueDate,
      secondDate: quote?.validUntil ?? invoice?.dueDate ?? addDays(issueDate, defaultDays),
      notes: existing?.notes ?? '',
      lines: existing ? existing.lines.map(lineFromDocument) : [blankLine()],
    };
  });
  const [errors, setErrors] = useState<{ customerId?: string; lines?: string; secondDate?: string }>(
    {},
  );
  const [lineErrors, setLineErrors] = useState<Record<string, LineErrors>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Up to 100 active customers and products; the pickers search within them.
  const customers = useQuery({
    queryKey: [...queryKeys.parties(organization.id, 'customers'), 'picker'],
    queryFn: () => api.parties.list(organization.id, 'customers', { status: 'active', limit: 100 }),
  });
  const products = useQuery({
    queryKey: [...queryKeys.products(organization.id), 'picker'],
    queryFn: () => api.products.list(organization.id, { status: 'active', limit: 100 }),
  });

  const customerOptions = useMemo(() => {
    const options = (customers.data?.items ?? []).map((customer) => ({
      value: customer.id,
      label: customer.name,
      description: [customer.contactName, customer.city].filter(Boolean).join(' · ') || undefined,
    }));
    // Keep the current (possibly archived) customer selectable when editing.
    if (existing && !options.some((option) => option.value === existing.customerId)) {
      options.unshift({ value: existing.customerId, label: existing.customer.name, description: undefined });
    }
    return options;
  }, [customers.data, existing]);

  const productOptions = useMemo(
    () =>
      (products.data?.items ?? []).map((product) => ({
        value: product.id,
        label: product.name,
        description: `${product.kind === 'service' ? 'Service' : 'Product'} · per ${product.unit}`,
      })),
    [products.data],
  );

  // Hidden while any line has numbers that aren't valid yet.
  const totals = useMemo(
    () =>
      values.lines.every((line) => editableLineAmounts(line) !== null)
        ? documentTotals(values.lines.map(toLineInput))
        : null,
    [values.lines],
  );

  const save = useMutation({
    mutationFn: async () => {
      const body = {
        customerId: values.customerId!,
        issueDate: values.issueDate,
        notes: values.notes,
        lines: values.lines.map(toLineInput),
      };
      if (kind === 'quote') {
        const result = quote
          ? await quotesApi.update(organization.id, quote.id, { ...body, validUntil: values.secondDate })
          : await quotesApi.create(organization.id, { ...body, validUntil: values.secondDate });
        return result.quote.id;
      }
      const result = invoice
        ? await invoicesApi.update(organization.id, invoice.id, { ...body, dueDate: values.secondDate })
        : await invoicesApi.create(organization.id, { ...body, dueDate: values.secondDate });
      return result.invoice.id;
    },
    onSuccess: async (savedId) => {
      await invalidate();
      if (existing) {
        router.back();
      } else {
        router.replace(kind === 'quote' ? `/quotes/${savedId}` : `/invoices/${savedId}`);
      }
    },
    onError: (error) => {
      const fieldErrors = getFieldErrors(error);
      setErrors({
        customerId: fieldErrors.customerId,
        secondDate: fieldErrors.validUntil ?? fieldErrors.dueDate,
      });
      setFormError(getErrorMessage(error));
    },
  });

  const updateLine = (key: string, line: EditableLine) => {
    setValues((current) => ({
      ...current,
      lines: current.lines.map((item) => (item.key === key ? line : item)),
    }));
    setLineErrors((current) => (current[key] ? { ...current, [key]: {} } : current));
  };

  const removeLine = (key: string) =>
    setValues((current) => ({ ...current, lines: current.lines.filter((line) => line.key !== key) }));

  const addLine = (line: EditableLine) => {
    setValues((current) => ({ ...current, lines: [...current.lines, line] }));
    setErrors((current) => ({ ...current, lines: undefined }));
  };

  // Moving the issue date keeps the same number of days to the second date.
  const changeIssueDate = (issueDate: string) =>
    setValues((current) => ({
      ...current,
      issueDate,
      secondDate: addDays(issueDate, daysBetween(current.issueDate, current.secondDate)),
    }));

  const submit = () => {
    const nextErrors: typeof errors = {};
    if (!values.customerId) nextErrors.customerId = 'A customer is required';
    if (values.lines.length === 0) nextErrors.lines = 'Add at least one line';
    if (values.secondDate < values.issueDate) {
      nextErrors.secondDate = `${labels[kind].secondDate} can't be before the issue date`;
    }
    const nextLineErrors = Object.fromEntries(
      values.lines.map((line) => [line.key, validateLine(line)]),
    );
    const linesValid = Object.values(nextLineErrors).every((e) => Object.keys(e).length === 0);

    setErrors(nextErrors);
    setLineErrors(nextLineErrors);
    setFormError(
      Object.keys(nextErrors).length > 0 || !linesValid ? 'Check the highlighted fields.' : null,
    );
    if (Object.keys(nextErrors).length > 0 || !linesValid) return;

    save.mutate();
  };

  return (
    <Screen
      edges={['bottom']}
      footer={
        <Button
          title={existing ? 'Save changes' : labels[kind].create}
          onPress={submit}
          loading={save.isPending}
        />
      }
    >
      {formError ? <Banner message={formError} /> : null}

      <FormSection>
        <SelectField
          label="Customer"
          value={values.customerId}
          options={customerOptions}
          onChange={(customerId) => {
            setValues((current) => ({ ...current, customerId }));
            setErrors((current) => ({ ...current, customerId: undefined }));
          }}
          placeholder={customers.isPending ? 'Loading customers…' : 'Choose a customer'}
          error={errors.customerId}
        />
        {customers.isSuccess && customerOptions.length === 0 ? (
          <Button
            title="Add a customer first"
            variant="ghost"
            compact
            onPress={() => router.push('/customers/new')}
          />
        ) : null}
        <View style={styles.row}>
          <View style={styles.flex}>
            <DateField label="Issue date" value={values.issueDate} onChange={changeIssueDate} />
          </View>
          <View style={styles.flex}>
            <DateField
              label={labels[kind].secondDate}
              value={values.secondDate}
              minimumDate={values.issueDate}
              onChange={(secondDate) => {
                setValues((current) => ({ ...current, secondDate }));
                setErrors((current) => ({ ...current, secondDate: undefined }));
              }}
              error={errors.secondDate}
            />
          </View>
        </View>
      </FormSection>

      {values.lines.map((line, index) => (
        <LineEditor
          key={line.key}
          index={index}
          line={line}
          errors={lineErrors[line.key]}
          currency={currency}
          onChange={(updated) => updateLine(line.key, updated)}
          onRemove={() => removeLine(line.key)}
        />
      ))}

      {errors.lines ? <Banner message={errors.lines} /> : null}

      <Card>
        <SelectField
          label="Add from products & services"
          value={null}
          options={productOptions}
          onChange={(productId) => {
            const product = products.data?.items.find((item) => item.id === productId);
            if (product) addLine(lineFromProduct(product));
          }}
          placeholder={products.isPending ? 'Loading…' : 'Choose a product or service'}
        />
        <Button title="Add blank line" variant="secondary" compact onPress={() => addLine(blankLine())} />
        {totals ? (
          <TotalsRows
            currency={currency}
            subtotalMinor={totals.subtotalMinor}
            discountMinor={totals.discountMinor}
            totalMinor={totals.totalMinor}
          />
        ) : null}
      </Card>

      <FormSection title="Notes">
        <TextField
          label={kind === 'quote' ? 'Notes for the customer' : 'Notes on the invoice'}
          value={values.notes}
          onChangeText={(notes) => setValues((current) => ({ ...current, notes }))}
          multiline
          maxLength={2000}
        />
      </FormSection>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex: {
    flex: 1,
  },
});
