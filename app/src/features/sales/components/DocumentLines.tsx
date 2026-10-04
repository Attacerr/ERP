import { StyleSheet, Text, View } from 'react-native';
import { Card } from '@/components/ui/Card';
import { formatMoney } from '@/lib/money';
import { toDecimalInput } from '@/lib/numbers';
import { colors, spacing, typography } from '@/theme';
import type { DocumentLine } from '../types';

interface DocumentLinesProps {
  lines: DocumentLine[];
  currency: string;
  subtotalMinor: number;
  discountMinor: number;
  totalMinor: number;
}

/** Read-only lines and totals for the quote and invoice detail screens. */
export function DocumentLines({
  lines,
  currency,
  subtotalMinor,
  discountMinor,
  totalMinor,
}: DocumentLinesProps) {
  const money = (minor: number) => formatMoney(minor, currency);

  return (
    <Card>
      <Text style={typography.heading}>Lines</Text>
      {lines.map((line) => (
        <View key={line.id} style={styles.line}>
          <View style={styles.lineText}>
            <Text style={styles.description}>{line.description}</Text>
            <Text style={typography.caption}>
              {toDecimalInput(line.quantity)} {line.unit} × {money(line.unitPriceMinor)}
              {line.discountPercent > 0 ? ` · ${toDecimalInput(line.discountPercent)}% off` : ''}
            </Text>
          </View>
          <Text style={styles.amount}>{money(line.totalMinor)}</Text>
        </View>
      ))}
      <TotalsRows
        currency={currency}
        subtotalMinor={subtotalMinor}
        discountMinor={discountMinor}
        totalMinor={totalMinor}
      />
    </Card>
  );
}

export function TotalsRows({
  currency,
  subtotalMinor,
  discountMinor,
  totalMinor,
}: Omit<DocumentLinesProps, 'lines'>) {
  const money = (minor: number) => formatMoney(minor, currency);

  return (
    <View style={styles.totals}>
      {discountMinor > 0 ? (
        <>
          <Row label="Subtotal" value={money(subtotalMinor)} />
          <Row label="Discount" value={`−${money(discountMinor)}`} />
        </>
      ) : null}
      <Row label="Total" value={money(totalMinor)} strong />
    </View>
  );
}

export function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={strong ? styles.strongLabel : typography.caption}>{label}</Text>
      <Text style={strong ? styles.strongValue : styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  lineText: {
    flex: 1,
    gap: 2,
  },
  description: {
    fontSize: 15,
    color: colors.text,
  },
  amount: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.text,
  },
  totals: {
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  value: {
    fontSize: 15,
    color: colors.text,
  },
  strongLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  strongValue: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
});
