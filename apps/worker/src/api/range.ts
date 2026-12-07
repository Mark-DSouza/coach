import {
  addDays,
  dateRangeProblem,
  isCalendarDate,
  type DateRange,
} from "@coach/core";

export class BadRequest extends Error {}

/**
 * Today as `YYYY-MM-DD` in UTC. The Worker doesn't know the Athlete's time zone (Garmin's lists
 * carry local times, not the zone, and there is no config for it), so a default range can end a
 * day early or late around midnight. The Dashboard always sends its own local dates.
 */
export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * The `start` and `end` query parameters (inclusive `YYYY-MM-DD`, the Athlete's local dates).
 * Missing `end` is today (UTC, see `todayUtc`); missing `start` is `defaultDays` back from `end`.
 */
export function dateRange(url: URL, defaultDays: number): DateRange {
  const end = url.searchParams.get("end") ?? todayUtc();
  const defaultStart = isCalendarDate(end) ? addDays(end, 1 - defaultDays) : "";
  const range = { start: url.searchParams.get("start") ?? defaultStart, end };
  const problem = dateRangeProblem(range);
  if (problem) throw new BadRequest(problem);
  return range;
}
