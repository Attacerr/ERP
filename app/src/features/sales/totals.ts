// Live totals for the document editor. Mirrors compute_line_amounts() in
// backend/supabase/migrations/0003_quotes_invoices.sql; the database
// recalculates on save and its numbers are the ones stored.
//
// Quantities and discounts have at most 2 decimals, so they're scaled to
// whole hundredths first to keep the arithmetic exact.

export interface LineAmountsInput {
  quantity: number;
  unitPriceMinor: number;
  discountPercent: number;
}

export interface Amounts {
  subtotalMinor: number;
  discountMinor: number;
  totalMinor: number;
}

/** Rounds halves away from zero, like Postgres round(). */
const roundHalfAway = (value: number) => Math.sign(value) * Math.round(Math.abs(value));

export function lineAmounts({ quantity, unitPriceMinor, discountPercent }: LineAmountsInput): Amounts {
  const quantityHundredths = Math.round(quantity * 100);
  const discountHundredths = Math.round(discountPercent * 100);

  const subtotalMinor = roundHalfAway((quantityHundredths * unitPriceMinor) / 100);
  const discountMinor = roundHalfAway((subtotalMinor * discountHundredths) / 10000);

  return { subtotalMinor, discountMinor, totalMinor: subtotalMinor - discountMinor };
}

export function documentTotals(lines: LineAmountsInput[]): Amounts {
  return lines.reduce<Amounts>(
    (sum, line) => {
      const amounts = lineAmounts(line);
      return {
        subtotalMinor: sum.subtotalMinor + amounts.subtotalMinor,
        discountMinor: sum.discountMinor + amounts.discountMinor,
        totalMinor: sum.totalMinor + amounts.totalMinor,
      };
    },
    { subtotalMinor: 0, discountMinor: 0, totalMinor: 0 },
  );
}
