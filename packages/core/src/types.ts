// Glossary types (GLOSSARY.md). All values are metric. A field is `undefined`
// when Garmin doesn't provide it; we never make values up.

/** An inclusive range of calendar dates, as `YYYY-MM-DD`. */
export interface DateRange {
  start: string;
  end: string;
}

interface ActivityBase {
  id: number;
  name: string | undefined;
  /** Garmin's activity type key, e.g. `running`, `treadmill_running`, `strength_training`. */
  sport: string;
  /** UTC, ISO 8601 with `Z`. */
  startTime: string;
  /** The Athlete's local wall-clock time, ISO 8601 without an offset. */
  startTimeLocal: string;
  durationSeconds: number | undefined;
  /** Garmin's `activityTrainingLoad` (ADR-0008). */
  trainingLoad: number | undefined;
  averageHeartRate: number | undefined;
  maxHeartRate: number | undefined;
}

export interface Run extends ActivityBase {
  kind: "run";
  distanceMeters: number | undefined;
  averageSpeedMetersPerSecond: number | undefined;
  elevationGainMeters: number | undefined;
  averageCadenceStepsPerMinute: number | undefined;
  aerobicTrainingEffect: number | undefined;
  /** Garmin's primary training benefit, e.g. `AEROBIC_BASE`, `RECOVERY`, `TEMPO`. Picks Easy Runs. */
  trainingEffectLabel: string | undefined;
  /** From the .FIT file: only `GarminClient.getActivity` fills it. */
  laps: Lap[] | undefined;
}

export interface StrengthSession extends ActivityBase {
  kind: "strength";
  activeSets: number | undefined;
  totalReps: number | undefined;
  /** Garmin's per-exercise totals: only the activity list carries them. */
  exercises: ExerciseSummary[] | undefined;
  /** From the .FIT file: only `GarminClient.getActivity` fills it. */
  sets: StrengthSet[] | undefined;
}

/** Any Activity that is neither a Run nor a Strength Session, e.g. soccer. Kept for its Training Load. */
export interface OtherActivity extends ActivityBase {
  kind: "other";
  distanceMeters: number | undefined;
}

export type Activity = Run | StrengthSession | OtherActivity;

/** One lap of a Run, read from the .FIT file. */
export interface Lap {
  startTime: string | undefined;
  durationSeconds: number | undefined;
  distanceMeters: number | undefined;
  averageSpeedMetersPerSecond: number | undefined;
  averageHeartRate: number | undefined;
  maxHeartRate: number | undefined;
  elevationGainMeters: number | undefined;
}

/**
 * A Set (GLOSSARY.md): one active block of an exercise in a Strength Session.
 * Named `StrengthSet` so it doesn't shadow the built-in `Set`.
 */
export interface StrengthSet {
  startTime: string | undefined;
  durationSeconds: number | undefined;
  /** FIT exercise category in Garmin's JSON spelling, e.g. `SQUAT`, `CALF_RAISE`. */
  category: string | undefined;
  /** FIT exercise subtype number within the category (e.g. 0 is leg press under SQUAT). */
  categorySubtype: number | undefined;
  /** The exercise name shown on the watch, e.g. "Leg Press". */
  exerciseName: string | undefined;
  reps: number | undefined;
  weightKg: number | undefined;
}

/** Garmin's per-exercise totals for a Strength Session, from the activity list. */
export interface ExerciseSummary {
  category: string;
  subCategory: string | undefined;
  sets: number | undefined;
  reps: number | undefined;
  /** Sum of reps × weight. */
  volumeKg: number | undefined;
  maxWeightKg: number | undefined;
}

/** One day of Wellness (GLOSSARY.md). */
export interface Wellness {
  /** `YYYY-MM-DD`. */
  date: string;
  restingHeartRate: number | undefined;
  sleep: Sleep | undefined;
  hrv: Hrv | undefined;
}

/** The night that ends on the Wellness day. */
export interface Sleep {
  durationSeconds: number | undefined;
  deepSeconds: number | undefined;
  lightSeconds: number | undefined;
  remSeconds: number | undefined;
  awakeSeconds: number | undefined;
  /** Garmin's sleep score, 0–100. */
  score: number | undefined;
  averageHeartRate: number | undefined;
}

export interface Hrv {
  lastNightAverageMs: number | undefined;
  weeklyAverageMs: number | undefined;
  /** Garmin's status, e.g. `BALANCED`, `UNBALANCED`, `LOW`. */
  status: string | undefined;
  baselineLowMs: number | undefined;
  baselineHighMs: number | undefined;
}
