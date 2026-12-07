import type { DateRange } from "../types";

const DAY_MS = 86_400_000;

const toMs = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Every `YYYY-MM-DD` in the inclusive range. */
export function datesIn({ start, end }: DateRange): string[] {
  const dates: string[] = [];
  for (let ms = toMs(start); ms <= toMs(end); ms += DAY_MS) {
    dates.push(toDate(ms));
  }
  return dates;
}

/** Splits an inclusive range into consecutive ranges of at most `maxDays` days. */
export function chunkRange(range: DateRange, maxDays: number): DateRange[] {
  const dates = datesIn(range);
  const chunks: DateRange[] = [];
  for (let i = 0; i < dates.length; i += maxDays) {
    const slice = dates.slice(i, i + maxDays);
    chunks.push({ start: slice[0] ?? "", end: slice.at(-1) ?? "" });
  }
  return chunks;
}
