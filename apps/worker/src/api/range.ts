import type { DateRange } from "@coach/core";

const DAY_MS = 86_400_000;
/** The longest range one request may ask Garmin for. */
export const MAX_RANGE_DAYS = 366;

export class BadRequest extends Error {}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  // Rejects dates like 2026-02-30, which Date rolls over into March.
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The `start` and `end` query parameters (inclusive `YYYY-MM-DD`, the Athlete's local dates).
 * Missing `end` is today (UTC); missing `start` is `defaultDays` back from `end`.
 */
export function dateRange(url: URL, defaultDays: number): DateRange {
  const end =
    url.searchParams.get("end") ?? new Date().toISOString().slice(0, 10);
  const start = url.searchParams.get("start") ?? addDays(end, 1 - defaultDays);
  if (!isDate(start) || !isDate(end)) {
    throw new BadRequest("start and end must be dates as YYYY-MM-DD");
  }
  if (start > end) throw new BadRequest("start must not be after end");
  if (Date.parse(end) - Date.parse(start) >= MAX_RANGE_DAYS * DAY_MS) {
    throw new BadRequest(`A range can be at most ${MAX_RANGE_DAYS} days`);
  }
  return { start, end };
}
