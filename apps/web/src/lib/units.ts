// Display formatting for the units toggle. Values arrive metric from /api; convert at the edge
// with core's conversions. A missing value shows as a dash: never a made-up number.
import { distance, formatMinutesSeconds, pace, weight } from "@coach/core";
import type { Units } from "@coach/core";
import { MISSING } from "./format";

export type { Units };

/** Kilometres or miles, one decimal: "21.1 km". */
export function formatDistance(
  meters: number | undefined,
  units: Units,
): string {
  if (meters === undefined) return MISSING;
  const { value, unit } = distance(meters, units);
  return `${value.toFixed(1)} ${unit}`;
}

/** Per kilometre or per mile: "5:00 /km". Takes core's seconds per kilometre. */
export function formatPace(
  secondsPerKm: number | undefined,
  units: Units,
): string {
  if (secondsPerKm === undefined) return MISSING;
  const { value, unit } = pace(secondsPerKm, units);
  return `${formatMinutesSeconds(value)} ${unit}`;
}

/** Lifting volume (reps × weight), whole kilograms or pounds with thousands separators: "3,900 kg". */
export function formatVolume(kg: number | undefined, units: Units): string {
  if (kg === undefined) return MISSING;
  const { value, unit } = weight(kg, units);
  return `${Math.round(value).toLocaleString("en-GB")} ${unit}`;
}

/** Whole kilograms or pounds: "100 kg". */
export function formatWeight(kg: number | undefined, units: Units): string {
  if (kg === undefined) return MISSING;
  const { value, unit } = weight(kg, units);
  return `${Math.round(value)} ${unit}`;
}
