import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { api, getErrorMessage } from '@/lib/api';
import { countries, currencies } from '@/lib/regions';
import { useAuth } from '@/providers/AuthProvider';
import { colors, spacing, typography } from '@/theme';

interface FieldErrors {
  name?: string;
  countryCode?: string;
  currencyCode?: string;
}

export default function CreateOrganizationScreen() {
  const { refreshAccount } = useAuth();
  const [name, setName] = useState('');
  const [countryCode, setCountryCode] = useState<string | null>(null);
  const [currencyCode, setCurrencyCode] = useState<string | null>(null);
  const [vatNumber, setVatNumber] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

  const selectCountry = (code: string) => {
    setCountryCode(code);
    // Default the currency to the country's, but let the user override it.
    const country = countries.find((item) => item.code === code);
    if (country) setCurrencyCode(country.currency);
  };

  const submit = async () => {
    const nextErrors: FieldErrors = {};
    if (!name.trim()) nextErrors.name = 'Enter your business name';
    if (!countryCode) nextErrors.countryCode = 'Select a country';
    if (!currencyCode) nextErrors.currencyCode = 'Select a currency';
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0 || !countryCode || !currencyCode) return;

    setSubmitting(true);
    try {
      await api.createOrganization({
        name: name.trim(),
        countryCode,
        currencyCode,
        vatNumber: vatNumber.trim() || undefined,
      });
      // Switches the auth status to "ready", which routes into the app.
      await refreshAccount();
    } catch (error) {
      setFormError(getErrorMessage(error));
      setSubmitting(false);
    }
  };

  return (
    <Screen
      edges={['bottom']}
      footer={<Button title="Create organization" onPress={submit} loading={submitting} />}
    >
      <View style={styles.header}>
        <Text style={typography.title}>Your business</Text>
        <Text style={styles.subtitle}>
          These details appear on your quotes and invoices. You can change them later.
        </Text>
      </View>

      {formError ? <Banner message={formError} /> : null}

      <TextField
        label="Business name"
        value={name}
        onChangeText={setName}
        error={errors.name}
        placeholder="Acme ApS"
        autoCapitalize="words"
        autoComplete="organization"
        textContentType="organizationName"
        maxLength={120}
      />
      <SelectField
        label="Country"
        value={countryCode}
        options={countryOptions}
        onChange={selectCountry}
        placeholder="Select country"
        error={errors.countryCode}
      />
      <SelectField
        label="Currency"
        value={currencyCode}
        options={currencyOptions}
        onChange={setCurrencyCode}
        placeholder="Select currency"
        error={errors.currencyCode}
      />
      <TextField
        label="VAT / company number (optional)"
        value={vatNumber}
        onChangeText={setVatNumber}
        placeholder="e.g. DK12345678"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={40}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.textMuted,
  },
});
