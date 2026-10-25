import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatMoney } from '@/lib/money';
import { colors, radius, spacing, typography } from '@/theme';

interface StatTileProps {
  label: string;
  value: string;
  /** Secondary line, e.g. "3 invoices". */
  detail?: string;
  /** Status tiles (overdue) carry an icon so state isn't shown by color alone. */
  status?: { icon: ComponentProps<typeof Ionicons>['name']; tone: 'danger' };
  onPress?: () => void;
}

/** One headline figure. Values stay in text colors; only status tints the tile. */
export function StatTile({ label, value, detail, status, onPress }: StatTileProps) {
  const content = (
    <>
      <View style={styles.tileLabelRow}>
        {status ? <Ionicons name={status.icon} size={14} color={colors.danger} /> : null}
        <Text style={[styles.tileLabel, status && styles.tileLabelDanger]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </Text>
      {detail ? <Text style={typography.caption}>{detail}</Text> : null}
    </>
  );

  const style = [styles.tile, status && styles.tileDanger];

  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}${detail ? `, ${detail}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [...style, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={style} accessible accessibilityLabel={`${label}: ${value}${detail ? `, ${detail}` : ''}`}>
      {content}
    </View>
  );
}

interface CategoryBarsProps {
  categories: { id: string; name: string; amountMinor: number }[];
  currency: string;
}

/**
 * Ranked horizontal bars (largest first, one hue), each row labelled with the
 * name and amount so the figures don't depend on reading bar lengths.
 */
export function CategoryBars({ categories, currency }: CategoryBarsProps) {
  const max = Math.max(...categories.map((category) => category.amountMinor), 1);

  return (
    <View style={styles.bars} accessibilityRole="list">
      {categories.map((category) => (
        <View
          key={category.id}
          style={styles.barRow}
          accessible
          accessibilityLabel={`${category.name}: ${formatMoney(category.amountMinor, currency)}`}
        >
          <View style={styles.barLabels}>
            <Text style={styles.barName} numberOfLines={1}>
              {category.name}
            </Text>
            <Text style={styles.barValue}>{formatMoney(category.amountMinor, currency)}</Text>
          </View>
          <View style={styles.barTrack}>
            <View style={[styles.bar, { width: `${(category.amountMinor / max) * 100}%` }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tileDanger: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  pressed: {
    opacity: 0.7,
  },
  tileLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  tileLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textMuted,
  },
  tileLabelDanger: {
    color: colors.danger,
  },
  tileValue: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  bars: {
    gap: spacing.md,
  },
  barRow: {
    gap: spacing.xs,
  },
  barLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  barName: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
  },
  barValue: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  bar: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
});
