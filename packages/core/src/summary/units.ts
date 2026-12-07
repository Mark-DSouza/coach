// Display conversions. Everything is stored and computed in metric; convert
// only at the edge, for the units in the Athlete Profile.

export type Units = "metric" | "imperial";

export interface Measure<Unit extends string> {
  value: number;
  unit: Unit;
}

const METERS_PER_MILE = 1609.344;
const KG_PER_POUND = 0.45359237;

export function distance(meters: number, units: Units): Measure<"km" | "mi"> {
  return units === "metric"
    ? { value: meters / 1000, unit: "km" }
    : { value: meters / METERS_PER_MILE, unit: "mi" };
}

/** Pace is seconds per kilometer in core; this gives it per kilometer or per mile. */
export function pace(
  secondsPerKm: number,
  units: Units,
): Measure<"/km" | "/mi"> {
  return units === "metric"
    ? { value: secondsPerKm, unit: "/km" }
    : { value: (secondsPerKm * METERS_PER_MILE) / 1000, unit: "/mi" };
}

export function paceFromSpeed(metersPerSecond: number): number {
  return 1000 / metersPerSecond;
}

export function weight(kg: number, units: Units): Measure<"kg" | "lb"> {
  return units === "metric"
    ? { value: kg, unit: "kg" }
    : { value: kg / KG_PER_POUND, unit: "lb" };
}

/** Seconds per unit as `m:ss`, e.g. 482.8 → "8:03". */
export function formatMinutesSeconds(seconds: number): string {
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, "0")}`;
}
