import { addDays, daysBetween, fromISODate, toISODate } from '@/lib/dates';
import { parseDecimal, toDecimalInput } from '@/lib/numbers';

describe('dates', () => {
  it('converts between Date and YYYY-MM-DD in local time', () => {
    expect(toISODate(new Date(2026, 9, 4, 23, 59))).toBe('2026-10-04');
    expect(toISODate(fromISODate('2026-02-28'))).toBe('2026-02-28');
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2026-10-04', 30)).toBe('2026-11-03');
    expect(addDays('2026-12-20', 14)).toBe('2027-01-03');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('counts days between dates, including across daylight saving changes', () => {
    expect(daysBetween('2026-10-04', '2026-11-03')).toBe(30);
    expect(daysBetween('2026-10-20', '2026-10-30')).toBe(10);
    expect(daysBetween('2026-10-04', '2026-10-01')).toBe(-3);
  });
});

describe('parseDecimal', () => {
  it.each([
    ['1', 1],
    ['1,5', 1.5],
    ['2.25', 2.25],
    [' 3 ', 3],
    ['10.', 10],
  ])('parses %j', (text, expected) => {
    expect(parseDecimal(text)).toBe(expected);
  });

  it.each(['', 'abc', '-1', '1.234', '1,2,3'])('rejects %j', (text) => {
    expect(parseDecimal(text)).toBeNull();
  });

  it('formats numbers for inputs without trailing zeros', () => {
    expect(toDecimalInput(1.5)).toBe('1.5');
    expect(toDecimalInput(2)).toBe('2');
    expect(toDecimalInput(12.5)).toBe('12.5');
  });
});
