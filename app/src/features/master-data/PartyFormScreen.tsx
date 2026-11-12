import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, type TextInputInstance } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { FormSection } from '@/components/ui/FormSection';
import { Screen } from '@/components/ui/Screen';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { useFormState } from '@/hooks/useFormState';
import { api, getErrorMessage, getFieldErrors } from '@/lib/api';
import { queryKeys } from '@/lib/queryClient';
import { countries } from '@/lib/regions';
import { canManage, type Party, type PartyInput, type PartyKind } from '@/lib/types';
import { isEmail } from '@/lib/validation';
import { useMembership } from '@/providers/AuthProvider';
import { partyLabels } from './partyLabels';
import { useArchiveRecord } from './useArchiveRecord';

type FormValues = {
  name: string;
  contactName: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  postalCode: string;
  city: string;
  countryCode: string | null;
  notes: string;
};

const toFormValues = (party?: Party, defaultCountry?: string): FormValues => ({
  name: party?.name ?? '',
  contactName: party?.contactName ?? '',
  email: party?.email ?? '',
  phone: party?.phone ?? '',
  addressLine1: party?.addressLine1 ?? '',
  addressLine2: party?.addressLine2 ?? '',
  postalCode: party?.postalCode ?? '',
  city: party?.city ?? '',
  countryCode: party ? party.countryCode : (defaultCountry ?? null),
  notes: party?.notes ?? '',
});

/** Create (no `id`) or edit a customer / supplier. */
export function PartyFormScreen({ kind, id }: { kind: PartyKind; id?: string }) {
  const { organization } = useMembership();
  const labels = partyLabels[kind];

  const query = useQuery({
    queryKey: [...queryKeys.parties(organization.id, kind), 'detail', id],
    queryFn: () => api.parties.get(organization.id, kind, id!),
    enabled: id !== undefined,
  });

  const title = id ? (query.data?.item.name ?? '') : `New ${labels.singular}`;

  return (
    <>
      <Stack.Screen options={{ title }} />
      {id === undefined ? (
        <PartyForm kind={kind} defaultCountry={organization.countryCode} />
      ) : query.data ? (
        <PartyForm kind={kind} party={query.data.item} />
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

function PartyForm({
  kind,
  party,
  defaultCountry,
}: {
  kind: PartyKind;
  party?: Party;
  defaultCountry?: string;
}) {
  const { organization, role } = useMembership();
  const labels = partyLabels[kind];
  const queryClient = useQueryClient();
  const { values, setField, errors, setErrors } = useFormState(
    toFormValues(party, defaultCountry),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const contactRef = useRef<TextInputInstance>(null);

  const countryOptions = useMemo(
    () => countries.map((country) => ({ value: country.code, label: country.name })),
    [],
  );

  const save = useMutation({
    mutationFn: (body: PartyInput) =>
      party
        ? api.parties.update(organization.id, kind, party.id, body)
        : api.parties.create(organization.id, kind, body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.parties(organization.id, kind) });
      router.back();
    },
    onError: (error) => {
      setErrors(getFieldErrors(error));
      setFormError(getErrorMessage(error));
    },
  });

  const archive = useArchiveRecord({
    label: labels.singular,
    name: party?.name ?? '',
    archived: party?.archivedAt != null,
    setArchived: (archived) => api.parties.setArchived(organization.id, kind, party!.id, archived),
    queryKey: queryKeys.parties(organization.id, kind),
  });

  const submit = () => {
    const nextErrors: Partial<Record<keyof FormValues, string>> = {};
    if (!values.name.trim()) nextErrors.name = 'Name is required';
    if (values.email.trim() && !isEmail(values.email)) nextErrors.email = 'Enter a valid email';
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    save.mutate(values);
  };

  return (
    <Screen
      edges={['bottom']}
      footer={
        <Button
          title={party ? 'Save changes' : `Add ${labels.singular}`}
          onPress={submit}
          loading={save.isPending}
        />
      }
    >
      {party?.archivedAt ? (
        <Banner tone="info" message={`This ${labels.singular} is archived.`} />
      ) : null}
      {formError ? <Banner message={formError} /> : null}

      <FormSection>
        <TextField
          label="Name"
          value={values.name}
          onChangeText={setField('name')}
          error={errors.name}
          placeholder={kind === 'customers' ? 'Customer or company name' : 'Supplier name'}
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={() => contactRef.current?.focus()}
          submitBehavior="submit"
        />
        <TextField
          ref={contactRef}
          label="Contact person"
          value={values.contactName}
          onChangeText={setField('contactName')}
          error={errors.contactName}
          autoCapitalize="words"
          autoComplete="name"
        />
      </FormSection>

      <FormSection title="Contact">
        <TextField
          label="Email"
          value={values.email}
          onChangeText={setField('email')}
          error={errors.email}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
        />
        <TextField
          label="Phone"
          value={values.phone}
          onChangeText={setField('phone')}
          error={errors.phone}
          autoComplete="tel"
          keyboardType="phone-pad"
        />
      </FormSection>

      <FormSection title="Address">
        <TextField
          label="Address"
          value={values.addressLine1}
          onChangeText={setField('addressLine1')}
          error={errors.addressLine1}
          autoComplete="street-address"
        />
        <TextField
          label="Address line 2"
          value={values.addressLine2}
          onChangeText={setField('addressLine2')}
          error={errors.addressLine2}
        />
        <TextField
          label="Postal code"
          value={values.postalCode}
          onChangeText={setField('postalCode')}
          error={errors.postalCode}
          autoComplete="postal-code"
        />
        <TextField
          label="City"
          value={values.city}
          onChangeText={setField('city')}
          error={errors.city}
        />
        <SelectField
          label="Country"
          value={values.countryCode}
          options={countryOptions}
          onChange={setField('countryCode')}
          onClear={() => setField('countryCode')(null)}
          placeholder="Not set"
          error={errors.countryCode}
        />
      </FormSection>

      <FormSection title="Notes">
        <TextField
          label="Internal notes"
          value={values.notes}
          onChangeText={setField('notes')}
          error={errors.notes}
          multiline
        />
      </FormSection>

      {party && canManage(role) ? (
        <Button
          title={party.archivedAt ? `Restore ${labels.singular}` : `Archive ${labels.singular}`}
          variant={party.archivedAt ? 'secondary' : 'danger'}
          onPress={archive.confirm}
          loading={archive.pending}
        />
      ) : null}
    </Screen>
  );
}
