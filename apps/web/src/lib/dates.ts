import type { DateRange } from "@coach/core";

/** A Date as `YYYY-MM-DD` in the browser's time zone (the Athlete's local date). */
export function calendarDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The `days` days ending on `end` (default today), inclusive. */
export function lastDays(days: number, end: Date = new Date()): DateRange {
  const start = new Date(end);
  start.setDate(start.getDate() - (days - 1));
  return { start: calendarDate(start), end: calendarDate(end) };
}

/** The `weeks` weeks ending on `end` (default today), e.g. 12 for trends. */
export function lastWeeks(weeks: number, end: Date = new Date()): DateRange {
  return lastDays(weeks * 7, end);
}
