/**
 * Parses a decimal typed by the user ("1,5", "2.25", " 3 ") with at most
 * `maxDecimals` decimals. Returns null for anything else.
 */
export function parseDecimal(text: string, maxDecimals = 2): number | null {
  const normalized = text.replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d*)?$/.test(normalized)) return null;

  const fraction = normalized.split('.')[1] ?? '';
  if (fraction.length > maxDecimals) return null;

  return Number(normalized);
}

/** A number as an input value without trailing zeros, e.g. 1.5 → "1.5". */
export const toDecimalInput = (value: number) => String(Number(value.toFixed(2)));
