import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { FormSection } from '@/components/ui/FormSection';
import { MoneyField } from '@/components/ui/MoneyField';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { useFormState } from '@/hooks/useFormState';
import { api, getErrorMessage, getFieldErrors } from '@/lib/api';
import { queryKeys } from '@/lib/queryClient';
import { canManage, type Product, type ProductKind } from '@/lib/types';
import { defaultUnit, units } from '@/lib/units';
import { useMembership } from '@/providers/AuthProvider';
import { useArchiveRecord } from './useArchiveRecord';

const kindOptions = [
  { value: 'product', label: 'Product' },
  { value: 'service', label: 'Service' },
] as const;

type FormValues = {
  kind: ProductKind;
  name: string;
  description: string;
  unit: string;
  unitPriceMinor: number | null;
  sku: string;
};

const toFormValues = (product?: Product): FormValues => ({
  kind: product?.kind ?? 'product',
  name: product?.name ?? '',
  description: product?.description ?? '',
  unit: product?.unit ?? defaultUnit.product,
  unitPriceMinor: product?.unitPriceMinor ?? null,
  sku: product?.sku ?? '',
});

/** Create (no `id`) or edit a product / service. */
export function ProductFormScreen({ id }: { id?: string }) {
  const { organization } = useMembership();

  const query = useQuery({
    queryKey: [...queryKeys.products(organization.id), 'detail', id],
    queryFn: () => api.products.get(organization.id, id!),
    enabled: id !== undefined,
  });

  const title = id ? (query.data?.item.name ?? '') : 'New product or service';

  return (
    <>
      <Stack.Screen options={{ title }} />
      {id === undefined ? (
        <ProductForm />
      ) : query.data ? (
        <ProductForm product={query.data.item} />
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

function ProductForm({ product }: { product?: Product }) {
  const { organization, role } = useMembership();
  const queryClient = useQueryClient();
  const { values, setValues, setField, errors, setErrors } = useFormState(toFormValues(product));
  const [formError, setFormError] = useState<string | null>(null);

  const unitOptions = useMemo(() => {
    // Keep a custom unit from the API selectable even if it isn't in our list.
    const known = units.some((unit) => unit.value === values.unit);
    return known ? units : [{ value: values.unit, label: values.unit, kind: values.kind }, ...units];
  }, [values.unit, values.kind]);

  const save = useMutation({
    mutationFn: (body: FormValues & { unitPriceMinor: number }) =>
      product
        ? api.products.update(organization.id, product.id, body)
        : api.products.create(organization.id, body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.products(organization.id) });
      router.back();
    },
    onError: (error) => {
      setErrors(getFieldErrors(error));
      setFormError(getErrorMessage(error));
    },
  });

  const archive = useArchiveRecord({
    label: product?.kind ?? 'product',
    name: product?.name ?? '',
    archived: product?.archivedAt != null,
    setArchived: (archived) => api.products.setArchived(organization.id, product!.id, archived),
    queryKey: queryKeys.products(organization.id),
  });

  const changeKind = (kind: ProductKind) => {
    setValues((current) => ({
      ...current,
      kind,
      // Switch to a sensible default unit unless the user picked one.
      unit: current.unit === defaultUnit[current.kind] ? defaultUnit[kind] : current.unit,
    }));
  };

  const submit = () => {
    const nextErrors: Partial<Record<keyof FormValues, string>> = {};
    if (!values.name.trim()) nextErrors.name = 'Name is required';
    if (values.unitPriceMinor === null) nextErrors.unitPriceMinor = 'Enter a price';
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0 || values.unitPriceMinor === null) return;

    save.mutate({ ...values, unitPriceMinor: values.unitPriceMinor });
  };

  const noun = values.kind === 'service' ? 'service' : 'product';

  return (
    <Screen
      edges={['bottom']}
      footer={
        <Button
          title={product ? 'Save changes' : `Add ${noun}`}
          onPress={submit}
          loading={save.isPending}
        />
      }
    >
      {product?.archivedAt ? <Banner tone="info" message={`This ${noun} is archived.`} /> : null}
      {formError ? <Banner message={formError} /> : null}

      <SegmentedControl options={kindOptions} value={values.kind} onChange={changeKind} />

      <FormSection>
        <TextField
          label="Name"
          value={values.name}
          onChangeText={setField('name')}
          error={errors.name}
          placeholder={values.kind === 'service' ? 'e.g. Consulting' : 'e.g. Office chair'}
          autoCapitalize="sentences"
        />
        <TextField
          label="Description"
          value={values.description}
          onChangeText={setField('description')}
          error={errors.description}
          hint="Shown on quotes and invoices."
          multiline
        />
      </FormSection>

      <FormSection title="Pricing">
        <MoneyField
          label="Price"
          value={values.unitPriceMinor}
          onChange={setField('unitPriceMinor')}
          currency={organization.currencyCode}
          error={errors.unitPriceMinor}
        />
        <SelectField
          label="Unit"
          value={values.unit}
          options={unitOptions}
          onChange={setField('unit')}
          error={errors.unit}
        />
      </FormSection>

      <FormSection title="Details">
        <TextField
          label="SKU / item number"
          value={values.sku}
          onChangeText={setField('sku')}
          error={errors.sku}
          autoCapitalize="characters"
          autoCorrect={false}
        />
      </FormSection>

      {product && canManage(role) ? (
        <Button
          title={product.archivedAt ? `Restore ${noun}` : `Archive ${noun}`}
          variant={product.archivedAt ? 'secondary' : 'danger'}
          onPress={archive.confirm}
          loading={archive.pending}
        />
      ) : null}
    </Screen>
  );
}
