import { useMutation } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { FormSection } from '@/components/ui/FormSection';
import { Screen } from '@/components/ui/Screen';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { useFormState } from '@/hooks/useFormState';
import { api, getErrorMessage, getFieldErrors } from '@/lib/api';
import { countries, currencies } from '@/lib/regions';
import { canManage, type Organization } from '@/lib/types';
import { isEmail } from '@/lib/validation';
import { useAuth, useMembership } from '@/providers/AuthProvider';

type FormValues = {
  name: string;
  countryCode: string;
  currencyCode: string;
  addressLine1: string;
  addressLine2: string;
  postalCode: string;
  city: string;
  email: string;
  phone: string;
  paymentInstructions: string;
  defaultPaymentTermsDays: string;
  quoteValidityDays: string;
};

const toFormValues = (organization: Organization): FormValues => ({
  name: organization.name,
  countryCode: organization.countryCode,
  currencyCode: organization.currencyCode,
  addressLine1: organization.addressLine1 ?? '',
  addressLine2: organization.addressLine2 ?? '',
  postalCode: organization.postalCode ?? '',
  city: organization.city ?? '',
  email: organization.email ?? '',
  phone: organization.phone ?? '',
  paymentInstructions: organization.paymentInstructions ?? '',
  defaultPaymentTermsDays: String(organization.defaultPaymentTermsDays),
  quoteValidityDays: String(organization.quoteValidityDays),
});

const parseDays = (value: string, min: number) => {
  if (!/^\d+$/.test(value.trim())) return null;
  const days = Number(value);
  return days >= min && days <= 365 ? days : null;
};

export default function OrganizationSettingsScreen() {
  const { refreshAccount } = useAuth();
  const { organization, role } = useMembership();
  const editable = canManage(role);
  const { values, setField, errors, setErrors } = useFormState(toFormValues(organization));
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const countryOptions = useMemo(
    () => countries.map((country) => ({ value: country.code, label: country.name })),
    [],
  );
  const currencyOptions = useMemo(
    () =>
      currencies.map((currency) => ({
        value: currency.code,
        label: `${currency.code} · ${currency.name}`,
      })),
    [],
  );

  const save = useMutation({
    mutationFn: async () => {
      await api.updateOrganization(organization.id, {
        ...values,
        defaultPaymentTermsDays: Number(values.defaultPaymentTermsDays),
        quoteValidityDays: Number(values.quoteValidityDays),
      });
      // The organization in the auth context comes from /me.
      await refreshAccount();
    },
    onSuccess: () => setSaved(true),
    onError: (error) => {
      setErrors(getFieldErrors(error));
      setFormError(getErrorMessage(error));
    },
  });

  const submit = () => {
    const nextErrors: Partial<Record<keyof FormValues, string>> = {};
    if (!values.name.trim()) nextErrors.name = 'Name is required';
    if (values.email.trim() && !isEmail(values.email)) nextErrors.email = 'Enter a valid email';
    if (parseDays(values.defaultPaymentTermsDays, 0) === null) {
      nextErrors.defaultPaymentTermsDays = 'Enter 0–365 days';
    }
    if (parseDays(values.quoteValidityDays, 1) === null) {
      nextErrors.quoteValidityDays = 'Enter 1–365 days';
    }
    setErrors(nextErrors);
    setFormError(null);
    setSaved(false);
    if (Object.keys(nextErrors).length > 0) return;

    save.mutate();
  };

  // Show "Saved" until the next edit.
  const set = <K extends keyof FormValues>(key: K) => (value: FormValues[K]) => {
    setSaved(false);
    setField(key)(value);
  };

  return (
    <Screen
      edges={['bottom']}
      footer={
        editable ? <Button title="Save changes" onPress={submit} loading={save.isPending} /> : null
      }
    >
      {!editable ? (
        <Banner tone="info" message="Only owners and admins can change organization settings." />
      ) : null}
      {saved ? <Banner tone="success" message="Settings saved." /> : null}
      {formError ? <Banner message={formError} /> : null}

      <FormSection title="Company">
        <TextField
          label="Business name"
          value={values.name}
          onChangeText={set('name')}
          error={errors.name}
          editable={editable}
        />
        <SelectField
          label="Country"
          value={values.countryCode}
          options={countryOptions}
          onChange={set('countryCode')}
          error={errors.countryCode}
          disabled={!editable}
        />
        <SelectField
          label="Currency"
          value={values.currencyCode}
          options={currencyOptions}
          onChange={set('currencyCode')}
          error={errors.currencyCode}
          disabled={!editable}
        />
      </FormSection>

      <FormSection title="Address">
        <TextField
          label="Address"
          value={values.addressLine1}
          onChangeText={set('addressLine1')}
          error={errors.addressLine1}
          editable={editable}
        />
        <TextField
          label="Address line 2"
          value={values.addressLine2}
          onChangeText={set('addressLine2')}
          error={errors.addressLine2}
          editable={editable}
        />
        <TextField
          label="Postal code"
          value={values.postalCode}
          onChangeText={set('postalCode')}
          error={errors.postalCode}
          editable={editable}
        />
        <TextField
          label="City"
          value={values.city}
          onChangeText={set('city')}
          error={errors.city}
          editable={editable}
        />
      </FormSection>

      <FormSection title="Contact">
        <TextField
          label="Email"
          value={values.email}
          onChangeText={set('email')}
          error={errors.email}
          autoCapitalize="none"
          keyboardType="email-address"
          editable={editable}
        />
        <TextField
          label="Phone"
          value={values.phone}
          onChangeText={set('phone')}
          error={errors.phone}
          keyboardType="phone-pad"
          editable={editable}
        />
      </FormSection>

      <FormSection title="Quotes & invoices">
        <TextField
          label="Payment instructions"
          value={values.paymentInstructions}
          onChangeText={set('paymentInstructions')}
          error={errors.paymentInstructions}
          hint="Printed on invoices, e.g. bank name, account and reg. number."
          multiline
          editable={editable}
        />
        <TextField
          label="Payment terms (days)"
          value={values.defaultPaymentTermsDays}
          onChangeText={set('defaultPaymentTermsDays')}
          error={errors.defaultPaymentTermsDays}
          hint="Default time customers have to pay an invoice."
          keyboardType="number-pad"
          editable={editable}
        />
        <TextField
          label="Quote validity (days)"
          value={values.quoteValidityDays}
          onChangeText={set('quoteValidityDays')}
          error={errors.quoteValidityDays}
          hint="Default time a quote stays valid."
          keyboardType="number-pad"
          editable={editable}
        />
      </FormSection>
    </Screen>
  );
}
