// Display formatting that doesn't depend on the units toggle. Missing values show as a dash.

export const MISSING = "–";

/** Hours and minutes: "7h 05m"; under an hour "45m". */
export function formatHours(seconds: number | undefined): string {
  if (seconds === undefined) return MISSING;
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m}m` : `${h}h ${String(m).padStart(2, "0")}m`;
}

/** A clock duration: "1:02:03", or "45:10" under an hour. */
export function formatDuration(seconds: number | undefined): string {
  if (seconds === undefined) return MISSING;
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h === 0 ? `${m}:${s}` : `${h}:${String(m).padStart(2, "0")}:${s}`;
}

/** A Garmin enum such as `BARBELL_BACK_SQUAT` or `UNBALANCED`, as words: "Barbell back squat". */
export function humanize(key: string): string {
  const words = key.toLowerCase().replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "Mon 7 Dec" style short date from `YYYY-MM-DD`, read as a calendar date (no time zone shift). */
export function formatDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1)).toLocaleDateString(
    "en-GB",
    { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" },
  );
}

/** "7 Dec" from `YYYY-MM-DD`, for chart axes. */
export function formatShortDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1)).toLocaleDateString(
    "en-GB",
    { day: "numeric", month: "short", timeZone: "UTC" },
  );
}

/** The mean of the values that exist, or `undefined` if none do. */
export function mean(values: (number | undefined)[]): number | undefined {
  const present = values.filter((v): v is number => v !== undefined);
  if (present.length === 0) return undefined;
  return present.reduce((a, b) => a + b, 0) / present.length;
}
