import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card } from '@/components/ui/Card';
import { MoneyField } from '@/components/ui/MoneyField';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { formatMoney } from '@/lib/money';
import { parseDecimal } from '@/lib/numbers';
import { units } from '@/lib/units';
import { colors, spacing, typography } from '@/theme';
import { lineAmounts } from '../totals';

/** A line while it's being edited: numbers are kept as typed text. */
export interface EditableLine {
  key: string;
  productId: string | null;
  description: string;
  quantity: string;
  unit: string;
  unitPriceMinor: number | null;
  discountPercent: string;
}

export type LineErrors = Partial<Record<'description' | 'quantity' | 'unitPriceMinor' | 'discountPercent', string>>;

export function validateLine(line: EditableLine): LineErrors {
  const errors: LineErrors = {};
  const quantity = parseDecimal(line.quantity);
  const discount = line.discountPercent.trim() === '' ? 0 : parseDecimal(line.discountPercent);

  if (!line.description.trim()) errors.description = 'Enter a description';
  if (quantity === null || quantity <= 0) errors.quantity = 'Enter a quantity above 0';
  if (line.unitPriceMinor === null) errors.unitPriceMinor = 'Enter a price';
  if (discount === null || discount > 100) errors.discountPercent = 'Enter 0–100';
  return errors;
}

/** Amounts for a line, or null while its numbers aren't valid yet. */
export function editableLineAmounts(line: EditableLine) {
  const quantity = parseDecimal(line.quantity);
  const discount = line.discountPercent.trim() === '' ? 0 : parseDecimal(line.discountPercent);
  if (quantity === null || line.unitPriceMinor === null || discount === null || discount > 100) {
    return null;
  }
  return lineAmounts({ quantity, unitPriceMinor: line.unitPriceMinor, discountPercent: discount });
}

interface LineEditorProps {
  index: number;
  line: EditableLine;
  errors?: LineErrors;
  currency: string;
  onChange: (line: EditableLine) => void;
  onRemove: () => void;
}

export function LineEditor({ index, line, errors = {}, currency, onChange, onRemove }: LineEditorProps) {
  const set = <K extends keyof EditableLine>(key: K) => (value: EditableLine[K]) =>
    onChange({ ...line, [key]: value });

  const unitOptions = useMemo(() => {
    const known = units.some((unit) => unit.value === line.unit);
    return known ? units : [{ value: line.unit, label: line.unit }, ...units];
  }, [line.unit]);

  const amounts = editableLineAmounts(line);

  return (
    <Card>
      <View style={styles.header}>
        <Text style={styles.title}>Line {index + 1}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove line ${index + 1}`}
          onPress={onRemove}
          hitSlop={12}
        >
          <Ionicons name="trash-outline" size={20} color={colors.danger} />
        </Pressable>
      </View>

      <TextField
        label="Description"
        value={line.description}
        onChangeText={set('description')}
        error={errors.description}
        multiline
        style={styles.description}
      />

      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField
            label="Quantity"
            value={line.quantity}
            onChangeText={set('quantity')}
            error={errors.quantity}
            keyboardType="decimal-pad"
          />
        </View>
        <View style={styles.flex}>
          <SelectField label="Unit" value={line.unit} options={unitOptions} onChange={set('unit')} />
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.price}>
          <MoneyField
            label="Price"
            value={line.unitPriceMinor}
            onChange={set('unitPriceMinor')}
            currency={currency}
            error={errors.unitPriceMinor}
          />
        </View>
        <View style={styles.discount}>
          <TextField
            label="Discount %"
            value={line.discountPercent}
            onChangeText={set('discountPercent')}
            error={errors.discountPercent}
            placeholder="0"
            keyboardType="decimal-pad"
          />
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={typography.caption}>Line total</Text>
        <Text style={styles.total}>
          {amounts ? formatMoney(amounts.totalMinor, currency) : '—'}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  description: {
    minHeight: 64,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex: {
    flex: 1,
  },
  price: {
    flex: 3,
  },
  discount: {
    flex: 2,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  total: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
});
