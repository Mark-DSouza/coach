// Training Load and Load Ratio (GLOSSARY.md).

import { addDays, localDate } from "../garmin/dates";
import type { Activity, DateRange } from "../types";

/** Load Ratio windows: the last 7 days against the last 28 (both end on `asOf`). */
export const ACUTE_DAYS = 7;
export const CHRONIC_DAYS = 28;

/**
 * An Activity's Training Load: Garmin's `activityTrainingLoad` (ADR-0008).
 * `undefined` when Garmin has none; we never estimate one. Swap this function
 * to change how load is measured.
 */
export function trainingLoad(activity: Activity): number | undefined {
  return activity.trainingLoad;
}

export interface LoadRatio {
  /** The last day of both windows, `YYYY-MM-DD`. */
  asOf: string;
  acuteDays: typeof ACUTE_DAYS;
  chronicDays: typeof CHRONIC_DAYS;
  /** Total Training Load over the last 7 days. */
  acuteLoad: number;
  /** Average weekly Training Load over the last 28 days (total ÷ 4). */
  chronicLoad: number;
  /** `acuteLoad ÷ chronicLoad`; above 1 means load is ramping up. `undefined` with no 28-day load. */
  ratio: number | undefined;
  /** Activities in the 28-day window with no Training Load; they count as 0. */
  activitiesWithoutLoad: number;
}

/** The dates whose Activities `loadRatio(…, asOf)` needs: the 28 days ending on `asOf`. */
export function loadRatioRange(asOf: string): DateRange {
  return { start: addDays(asOf, 1 - CHRONIC_DAYS), end: asOf };
}

/**
 * The Load Ratio as of `asOf`. Pass every Activity from
 * `loadRatioRange(asOf)`; others are ignored.
 */
export function loadRatio(activities: Activity[], asOf: string): LoadRatio {
  const acuteStart = addDays(asOf, 1 - ACUTE_DAYS);
  const chronicStart = loadRatioRange(asOf).start;
  let acuteLoad = 0;
  let chronicTotal = 0;
  let activitiesWithoutLoad = 0;

  for (const activity of activities) {
    const date = localDate(activity);
    if (date < chronicStart || date > asOf) continue;
    const load = trainingLoad(activity);
    if (load === undefined) {
      activitiesWithoutLoad++;
      continue;
    }
    chronicTotal += load;
    if (date >= acuteStart) acuteLoad += load;
  }

  const chronicLoad = chronicTotal / (CHRONIC_DAYS / ACUTE_DAYS);
  return {
    asOf,
    acuteDays: ACUTE_DAYS,
    chronicDays: CHRONIC_DAYS,
    acuteLoad,
    chronicLoad,
    ratio: chronicLoad > 0 ? acuteLoad / chronicLoad : undefined,
    activitiesWithoutLoad,
  };
}
