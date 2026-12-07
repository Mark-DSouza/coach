// Raw Garmin JSON → glossary types. Garmin's shapes are loose (fields go
// missing or come back `null`), so every read is defensive and anything absent
// becomes `undefined`.

import type { Activity, ExerciseSummary, Hrv, Sleep, Wellness } from "../types";

type Raw = Record<string, unknown>;

const isRaw = (v: unknown): v is Raw =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const obj = (v: unknown): Raw => (isRaw(v) ? v : {});
const num = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;
const str = (v: unknown): string | undefined =>
  typeof v === "string" && v !== "" ? v : undefined;
const div = (v: number | undefined, by: number) =>
  v === undefined ? undefined : v / by;

/** "2026-11-24 13:24:32" or "2026-11-24T13:24:32.0" → "2026-11-24T13:24:32". */
const isoSeconds = (v: unknown): string | undefined => {
  const s = str(v);
  const m = s?.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
  return m ? `${m[1]}T${m[2]}` : undefined;
};

const RUN_TYPE_ID = 1;
const STRENGTH_TYPE_KEY = "strength_training";

/**
 * Normalises one Activity from either the activity list (flat) or the
 * activity detail endpoint (`activityTypeDTO` + `summaryDTO`).
 */
export function toActivity(raw: unknown): Activity {
  const a = obj(raw);
  const summary = isRaw(a.summaryDTO) ? a.summaryDTO : a;
  const type = obj(a.activityType ?? a.activityTypeDTO);
  const sport = str(type.typeKey) ?? "unknown";
  const startTimeGmt = isoSeconds(summary.startTimeGMT);

  const base = {
    id: num(a.activityId) ?? 0,
    name: str(a.activityName),
    sport,
    startTime: startTimeGmt ? `${startTimeGmt}Z` : "",
    startTimeLocal: isoSeconds(summary.startTimeLocal) ?? "",
    durationSeconds: num(summary.duration),
    trainingLoad: num(summary.activityTrainingLoad),
    averageHeartRate: num(summary.averageHR),
    maxHeartRate: num(summary.maxHR),
  };

  if (type.typeId === RUN_TYPE_ID || type.parentTypeId === RUN_TYPE_ID) {
    return {
      kind: "run",
      ...base,
      distanceMeters: num(summary.distance),
      averageSpeedMetersPerSecond: num(summary.averageSpeed),
      elevationGainMeters: num(summary.elevationGain),
      averageCadenceStepsPerMinute: num(
        summary.averageRunningCadenceInStepsPerMinute ??
          summary.averageRunCadence,
      ),
      aerobicTrainingEffect: num(
        summary.aerobicTrainingEffect ?? summary.trainingEffect,
      ),
      trainingEffectLabel: str(summary.trainingEffectLabel),
      laps: undefined,
    };
  }

  if (sport === STRENGTH_TYPE_KEY) {
    const exercises = Array.isArray(summary.summarizedExerciseSets)
      ? summary.summarizedExerciseSets.filter(isRaw).map(toExerciseSummary)
      : undefined;
    return {
      kind: "strength",
      ...base,
      activeSets: num(summary.activeSets),
      totalReps: num(summary.totalExerciseReps),
      exercises,
      sets: undefined,
    };
  }

  return { kind: "other", ...base, distanceMeters: num(summary.distance) };
}

/** The raw Wellness answers for a range, as GarminClient fetches them. */
export interface RawWellness {
  /** `/usersummary-service/v2/dailysummaries`: `{ data: [...] }`. */
  dailySummaries: unknown;
  /** `/sleep-service/sleep/dailySleepSummariesByDate`, one answer per chunk. */
  sleepSummaries: unknown[];
  /** `/hrv-service/hrv/daily/{start}/{end}`: `{ hrvSummaries: [...] }`. */
  hrvSummaries: unknown;
}

/** One Wellness per date in `dates`. A day without data still appears, with `undefined` fields. */
export function toWellness(dates: string[], raw: RawWellness): Wellness[] {
  const byDate = (items: unknown): Map<string, Raw> => {
    const map = new Map<string, Raw>();
    for (const item of Array.isArray(items) ? items : []) {
      const date = isRaw(item) ? str(item.calendarDate) : undefined;
      if (date && isRaw(item)) map.set(date, item);
    }
    return map;
  };
  const daily = byDate(obj(raw.dailySummaries).data);
  const sleep = byDate(
    raw.sleepSummaries.flatMap((s) => (Array.isArray(s) ? s : [])),
  );
  const hrv = byDate(obj(raw.hrvSummaries).hrvSummaries);

  return dates.map((date) => ({
    date,
    restingHeartRate: num(obj(daily.get(date)?.heartRate).restingValue),
    sleep: toSleep(sleep.get(date)),
    hrv: toHrv(hrv.get(date)),
  }));
}

function toSleep(s: Raw | undefined): Sleep | undefined {
  const durationSeconds = num(s?.sleepTimeSeconds);
  if (!s || durationSeconds === undefined) return undefined;
  return {
    durationSeconds,
    deepSeconds: num(s.deepSleepSeconds),
    lightSeconds: num(s.lightSleepSeconds),
    remSeconds: num(s.remSleepSeconds),
    awakeSeconds: num(s.awakeSleepSeconds),
    score: num(obj(obj(s.sleepScores).overall).value),
    averageHeartRate: num(s.avgHeartRate),
  };
}

function toHrv(h: Raw | undefined): Hrv | undefined {
  if (!h) return undefined;
  const baseline = obj(h.baseline);
  return {
    lastNightAverageMs: num(h.lastNightAvg),
    weeklyAverageMs: num(h.weeklyAvg),
    status: str(h.status),
    baselineLowMs: num(baseline.balancedLow),
    baselineHighMs: num(baseline.balancedUpper),
  };
}

function toExerciseSummary(e: Raw): ExerciseSummary {
  return {
    category: str(e.category) ?? "UNKNOWN",
    subCategory: str(e.subCategory),
    sets: num(e.sets),
    reps: num(e.reps),
    // Garmin reports weights in grams.
    volumeKg: div(num(e.volume), 1000),
    maxWeightKg: div(num(e.maxWeight), 1000),
  };
}
