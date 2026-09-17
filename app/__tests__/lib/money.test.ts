import { currencyDigits, formatMoney, parseMoneyInput, toMoneyInput } from '@/lib/money';

describe('currencyDigits', () => {
  it('knows how many decimals a currency uses', () => {
    expect(currencyDigits('DKK')).toBe(2);
    expect(currencyDigits('EUR')).toBe(2);
    expect(currencyDigits('ISK')).toBe(0);
  });

  it('falls back to 2 for unknown codes', () => {
    expect(currencyDigits('XYZ')).toBe(2);
  });
});

describe('parseMoneyInput', () => {
  it.each([
    ['125.50', 'DKK', 12550],
    ['125,50', 'DKK', 12550],
    ['1 250,5', 'DKK', 125050],
    ['0', 'DKK', 0],
    ['12.', 'EUR', 1200],
    ['1500', 'ISK', 1500],
  ])('parses %j %s as %d minor units', (text, currency, expected) => {
    expect(parseMoneyInput(text, currency)).toBe(expected);
  });

  it.each([
    ['', 'DKK'],
    ['abc', 'DKK'],
    ['-5', 'DKK'],
    ['1.2.3', 'DKK'],
    ['12.345', 'EUR'],
    ['15.5', 'ISK'],
  ])('rejects %j for %s', (text, currency) => {
    expect(parseMoneyInput(text, currency)).toBeNull();
  });
});

describe('toMoneyInput', () => {
  it('formats minor units for an input field', () => {
    expect(toMoneyInput(12550, 'DKK')).toBe('125.50');
    expect(toMoneyInput(0, 'DKK')).toBe('0.00');
    expect(toMoneyInput(1500, 'ISK')).toBe('1500');
  });

  it('round-trips with parseMoneyInput', () => {
    for (const minor of [0, 1, 99, 12550, 1234567]) {
      expect(parseMoneyInput(toMoneyInput(minor, 'DKK'), 'DKK')).toBe(minor);
    }
  });
});

describe('formatMoney', () => {
  it('shows the amount with the right number of decimals', () => {
    // Exact symbols and separators depend on the device locale.
    expect(formatMoney(12550, 'DKK')).toMatch(/125[.,]50/);
    expect(formatMoney(1500, 'ISK')).toMatch(/1[.,\s ]?500/);
    expect(formatMoney(1500, 'ISK')).not.toMatch(/[.,]\d{2}$/);
  });
});
