// Amounts are stored as integers in minor units (øre, cents) to avoid
// floating point rounding. These helpers convert to and from what users see.

const digitsCache = new Map<string, number>();

/** Number of decimals a currency uses, e.g. 2 for DKK, 0 for ISK. */
export function currencyDigits(currency: string): number {
  let digits = digitsCache.get(currency);
  if (digits === undefined) {
    try {
      digits =
        new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
          .maximumFractionDigits ?? 2;
    } catch {
      digits = 2;
    }
    digitsCache.set(currency, digits);
  }
  return digits;
}

export function formatMoney(minor: number, currency: string): string {
  const digits = currencyDigits(currency);
  const amount = minor / 10 ** digits;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(amount);
  } catch {
    return `${amount.toFixed(digits)} ${currency}`;
  }
}

/** Value for a money text input, e.g. 12550 DKK → "125.50". */
export function toMoneyInput(minor: number, currency: string): string {
  const digits = currencyDigits(currency);
  return (minor / 10 ** digits).toFixed(digits);
}

/**
 * Parses what the user typed into minor units. Accepts "." or "," as the
 * decimal separator and ignores spaces, e.g. "1 250,5" DKK → 125050.
 * Returns null when the input isn't a valid non-negative amount.
 */
export function parseMoneyInput(text: string, currency: string): number | null {
  const digits = currencyDigits(currency);
  const normalized = text.replace(/\s/g, '').replace(',', '.');

  if (!/^\d+(\.\d*)?$/.test(normalized)) return null;

  const [whole, fraction = ''] = normalized.split('.');
  if (fraction.length > digits) return null;

  return Number(whole) * 10 ** digits + Number(fraction.padEnd(digits, '0') || 0);
}
