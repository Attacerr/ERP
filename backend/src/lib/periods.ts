import { today } from "./documents";

export const dashboardPeriods = ["this_month", "last_month", "this_year"] as const;
export type DashboardPeriod = (typeof dashboardPeriods)[number];

const pad = (n: number) => String(n).padStart(2, "0");
const isoDate = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;
const lastDayOfMonth = (year: number, month: number) => new Date(year, month, 0).getDate();

/** First and last day (inclusive, YYYY-MM-DD) of a dashboard period. */
export function periodRange(period: DashboardPeriod, todayDate = today()) {
  const [year, month] = todayDate.split("-").map(Number);

  switch (period) {
    case "this_month":
      return { from: isoDate(year, month, 1), to: isoDate(year, month, lastDayOfMonth(year, month)) };
    case "last_month": {
      const y = month === 1 ? year - 1 : year;
      const m = month === 1 ? 12 : month - 1;
      return { from: isoDate(y, m, 1), to: isoDate(y, m, lastDayOfMonth(y, m)) };
    }
    case "this_year":
      return { from: isoDate(year, 1, 1), to: isoDate(year, 12, 31) };
  }
}
