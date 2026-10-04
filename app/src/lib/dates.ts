// The API uses plain dates (YYYY-MM-DD) without a time or time zone.
// These helpers convert between those strings and local Date objects.

const pad = (value: number) => String(value).padStart(2, '0');

/** Local calendar date of a Date, e.g. 2026-10-04. */
export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Midnight local time on the given YYYY-MM-DD date. */
export function fromISODate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function addDays(value: string, days: number): string {
  const date = fromISODate(value);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const ms = fromISODate(to).getTime() - fromISODate(from).getTime();
  return Math.round(ms / 86_400_000);
}

/** Readable date in the device's locale, e.g. "4 Oct 2026". */
export function formatDate(value: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(fromISODate(value));
  } catch {
    return value;
  }
}
