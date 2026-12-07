// Date ranges asked for by the Dashboard (/api) and the Coach (MCP tools): one check for both.

import { CHRONIC_DAYS } from "./summary/load";
import type { DateRange } from "./types";

const DAY_MS = 86_400_000;

/**
 * The longest range one request may ask for: a year (leap or not) of days, plus the
 * Load Ratio's chronic window before its first day, so 52 weeks of daily Load Ratio fit.
 */
export const MAX_RANGE_DAYS = 366 + CHRONIC_DAYS - 1;

/** `YYYY-MM-DD` naming a real calendar day: 2026-02-30 is not one. */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  // Date rolls 2026-02-30 over into March, so compare the round trip.
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

/** What is wrong with an inclusive range of local dates, or `undefined` if nothing is. */
export function dateRangeProblem({
  start,
  end,
}: DateRange): string | undefined {
  if (!isCalendarDate(start) || !isCalendarDate(end)) {
    return "start and end must be real dates as YYYY-MM-DD";
  }
  if (start > end) return "start must not be after end";
  if (Date.parse(end) - Date.parse(start) >= MAX_RANGE_DAYS * DAY_MS) {
    return `A range can be at most ${String(MAX_RANGE_DAYS)} days`;
  }
  return undefined;
}
