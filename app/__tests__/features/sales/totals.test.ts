import { documentTotals, lineAmounts } from '@/features/sales/totals';

// Same cases as the compute_line_amounts() database test, so the live totals
// in the editor match what the database stores.
describe('lineAmounts', () => {
  it.each([
    // quantity, unit price, discount % → subtotal, discount, total
    [2, 12550, 10, 25100, 2510, 22590],
    [1.5, 333, 0, 500, 0, 500], // 499.5 rounds up
    [1, 5, 50, 5, 3, 2], // 2.5 rounds up
    [3, 0, 0, 0, 0, 0],
    [1, 9999, 100, 9999, 9999, 0],
    [0.1, 3, 0, 0, 0, 0], // 0.3 rounds down
    [2.35, 1999, 12.5, 4698, 587, 4111],
  ])('%d × %d at %d%% off', (quantity, unitPriceMinor, discountPercent, subtotal, discount, total) => {
    expect(lineAmounts({ quantity, unitPriceMinor, discountPercent })).toEqual({
      subtotalMinor: subtotal,
      discountMinor: discount,
      totalMinor: total,
    });
  });

  it('avoids floating point errors on decimal quantities', () => {
    // 1.15 * 100 is 114.99999999999999 in floating point.
    expect(lineAmounts({ quantity: 1.15, unitPriceMinor: 100, discountPercent: 0 }).totalMinor).toBe(115);
  });
});

describe('documentTotals', () => {
  it('adds up the lines', () => {
    expect(
      documentTotals([
        { quantity: 2, unitPriceMinor: 12550, discountPercent: 10 },
        { quantity: 1, unitPriceMinor: 5000, discountPercent: 0 },
      ]),
    ).toEqual({ subtotalMinor: 30100, discountMinor: 2510, totalMinor: 27590 });
  });

  it('is zero for no lines', () => {
    expect(documentTotals([])).toEqual({ subtotalMinor: 0, discountMinor: 0, totalMinor: 0 });
  });
});
