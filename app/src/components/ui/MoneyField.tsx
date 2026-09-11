import { useEffect, useState } from 'react';
import { TextField } from '@/components/ui/TextField';
import { parseMoneyInput, toMoneyInput } from '@/lib/money';

interface MoneyFieldProps {
  label: string;
  /** Amount in minor units, or null when empty / invalid. */
  value: number | null;
  onChange: (minor: number | null) => void;
  currency: string;
  error?: string;
  hint?: string;
  editable?: boolean;
}

/**
 * Text input for an amount in the organization currency. Keeps the raw text
 * while typing and reports the parsed value in minor units.
 */
export function MoneyField({
  label,
  value,
  onChange,
  currency,
  error,
  hint,
  editable,
}: MoneyFieldProps) {
  const [text, setText] = useState(() => (value == null ? '' : toMoneyInput(value, currency)));

  // Sync when the value is replaced from outside (e.g. form reset / loaded).
  useEffect(() => {
    if (value !== parseMoneyInput(text, currency)) {
      setText(value == null ? '' : toMoneyInput(value, currency));
    }
    // Only react to outside changes of `value`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, currency]);

  const invalid = text.trim() !== '' && parseMoneyInput(text, currency) === null;

  return (
    <TextField
      label={`${label} (${currency})`}
      value={text}
      onChangeText={(next) => {
        setText(next);
        onChange(parseMoneyInput(next, currency));
      }}
      placeholder="0.00"
      keyboardType="decimal-pad"
      error={error ?? (invalid ? 'Enter a valid amount' : undefined)}
      hint={hint}
      editable={editable}
    />
  );
}
