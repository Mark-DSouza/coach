// The Training Summary (GLOSSARY.md): figures for a date range, computed from
// normalised Activities. Pure: callers fetch the Activities.

import { addDays, localDate, mondayOf } from "../garmin/dates";
import type { Activity, DateRange, Run, StrengthSession } from "../types";
import { loadRatio, loadRatioRange, type LoadRatio } from "./load";
import { paceFromSpeed } from "./units";

export interface TrainingSummary {
  range: DateRange;
  running: RunningSummary;
  strength: StrengthSummary;
  /** As of `range.end`. */
  loadRatio: LoadRatio;
}

export interface RunningSummary {
  runCount: number;
  distanceMeters: number;
  /** One entry per Monday-to-Sunday week touching the range, oldest first. Only in-range Runs count. */
  weekly: WeeklyRunning[];
  /** The longest Run in the range. */
  longRun: RunFigures | undefined;
  /** Easy Runs, oldest first, for pace and heart rate over time. */
  easyRuns: RunFigures[];
}

/** One Run's figures, as the summary reports them. */
export interface RunFigures {
  id: number;
  /** Local date, `YYYY-MM-DD`. */
  date: string;
  name: string | undefined;
  distanceMeters: number | undefined;
  durationSeconds: number | undefined;
  paceSecondsPerKm: number | undefined;
  averageHeartRate: number | undefined;
}

export interface StrengthSummary {
  strengthSessionCount: number;
  /** One entry per Monday-to-Sunday week touching the range, oldest first. */
  weekly: WeeklyStrength[];
  /** Sum of reps × weight over every exercise. */
  volumeKg: number;
  /**
   * One entry per exercise (Garmin category + subcategory), highest volume
   * first, so the main exercises lead. Only Strength Sessions from
   * `GarminClient.listActivities` carry exercise totals.
   */
  exercises: ExerciseVolume[];
}

export interface ExerciseVolume {
  /** Garmin exercise category, e.g. `SQUAT`. */
  category: string;
  /** Garmin exercise, e.g. `BARBELL_BACK_SQUAT`; `undefined` when Garmin gives only the category. */
  subCategory: string | undefined;
  /** Strength Sessions that included the exercise. */
  strengthSessionCount: number;
  sets: number;
  reps: number;
  volumeKg: number;
  /** Heaviest weight lifted, or `undefined` if no Strength Session reported one. */
  maxWeightKg: number | undefined;
}

export interface WeeklyRunning {
  /** The week's Monday, `YYYY-MM-DD`. It can fall before the range's start. */
  weekStart: string;
  runCount: number;
  distanceMeters: number;
  /** The week's longest Run, for the long-run trend; `undefined` in a week without Runs. */
  longRunMeters: number | undefined;
}

export interface WeeklyStrength {
  /** The week's Monday, `YYYY-MM-DD`. It can fall before the range's start. */
  weekStart: string;
  strengthSessionCount: number;
  /** Sum of reps × weight over the week's Strength Sessions. */
  volumeKg: number;
}

/** A Run is easy when Garmin's training effect says so. */
const EASY_LABELS = new Set(["AEROBIC_BASE", "RECOVERY"]);

const inRange = (date: string, { start, end }: DateRange) =>
  date >= start && date <= end;

/**
 * The dates to fetch Activities for before calling `trainingSummary(…, range)`:
 * the range itself, stretched back so the Load Ratio has its 28 days.
 */
export function trainingSummaryRange(range: DateRange): DateRange {
  const loadStart = loadRatioRange(range.end).start;
  return {
    start: loadStart < range.start ? loadStart : range.start,
    end: range.end,
  };
}

/** Pass every Activity from `trainingSummaryRange(range)`. */
export function trainingSummary(
  activities: Activity[],
  range: DateRange,
): TrainingSummary {
  const runs = activities.filter(
    (a): a is Run => a.kind === "run" && inRange(localDate(a), range),
  );
  const strengthSessions = activities.filter(
    (a): a is StrengthSession =>
      a.kind === "strength" && inRange(localDate(a), range),
  );
  return {
    range,
    running: runningSummary(runs, range),
    strength: strengthSummary(strengthSessions, range),
    loadRatio: loadRatio(activities, range.end),
  };
}

/** The Mondays of every week touching the range, oldest first. */
function weekStarts(range: DateRange): string[] {
  const mondays: string[] = [];
  for (
    let monday = mondayOf(range.start);
    monday <= range.end;
    monday = addDays(monday, 7)
  ) {
    mondays.push(monday);
  }
  return mondays;
}

/**
 * One entry per Monday-to-Sunday week touching the range, oldest first: each starts as
 * `empty(weekStart)` and gets `add` for every Activity on one of its days.
 */
function byWeek<A extends Activity, W extends { weekStart: string }>(
  activities: A[],
  range: DateRange,
  empty: (weekStart: string) => W,
  add: (week: W, activity: A) => void,
): W[] {
  const weeks = weekStarts(range).map(empty);
  const byStart = new Map(weeks.map((week) => [week.weekStart, week]));
  for (const activity of activities) {
    const week = byStart.get(mondayOf(localDate(activity)));
    if (week) add(week, activity);
  }
  return weeks;
}

function runningSummary(runs: Run[], range: DateRange): RunningSummary {
  const weekly = byWeek<Run, WeeklyRunning>(
    runs,
    range,
    (weekStart) => ({
      weekStart,
      runCount: 0,
      distanceMeters: 0,
      longRunMeters: undefined,
    }),
    (week, run) => {
      const meters = run.distanceMeters ?? 0;
      week.runCount++;
      week.distanceMeters += meters;
      week.longRunMeters = Math.max(week.longRunMeters ?? 0, meters);
    },
  );

  const longest = runs.reduce<Run | undefined>(
    (best, run) =>
      (run.distanceMeters ?? 0) > (best?.distanceMeters ?? 0) ? run : best,
    undefined,
  );

  return {
    runCount: runs.length,
    distanceMeters: runs.reduce(
      (sum, run) => sum + (run.distanceMeters ?? 0),
      0,
    ),
    weekly,
    longRun: longest && runFigures(longest),
    easyRuns: runs
      .filter((run) => EASY_LABELS.has(run.trainingEffectLabel ?? ""))
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map(runFigures),
  };
}

function runFigures(run: Run): RunFigures {
  const speed = run.averageSpeedMetersPerSecond;
  return {
    id: run.id,
    date: localDate(run),
    name: run.name,
    distanceMeters: run.distanceMeters,
    durationSeconds: run.durationSeconds,
    paceSecondsPerKm: speed ? paceFromSpeed(speed) : undefined,
    averageHeartRate: run.averageHeartRate,
  };
}

function strengthSummary(
  strengthSessions: StrengthSession[],
  range: DateRange,
): StrengthSummary {
  const weekly = byWeek<StrengthSession, WeeklyStrength>(
    strengthSessions,
    range,
    (weekStart) => ({ weekStart, strengthSessionCount: 0, volumeKg: 0 }),
    (week, session) => {
      week.strengthSessionCount++;
      for (const e of session.exercises ?? []) week.volumeKg += e.volumeKg ?? 0;
    },
  );
  const totals = new Map<string, ExerciseVolume>();
  for (const session of strengthSessions) {
    for (const e of session.exercises ?? []) {
      const key = `${e.category}/${e.subCategory ?? ""}`;
      const total = totals.get(key) ?? {
        category: e.category,
        subCategory: e.subCategory,
        strengthSessionCount: 0,
        sets: 0,
        reps: 0,
        volumeKg: 0,
        maxWeightKg: undefined,
      };
      total.strengthSessionCount++;
      total.sets += e.sets ?? 0;
      total.reps += e.reps ?? 0;
      total.volumeKg += e.volumeKg ?? 0;
      if (e.maxWeightKg !== undefined) {
        total.maxWeightKg = Math.max(total.maxWeightKg ?? 0, e.maxWeightKg);
      }
      totals.set(key, total);
    }
  }
  const ranked = [...totals.values()].sort((a, b) => b.volumeKg - a.volumeKg);
  return {
    strengthSessionCount: strengthSessions.length,
    weekly,
    volumeKg: ranked.reduce((sum, exercise) => sum + exercise.volumeKg, 0),
    exercises: ranked,
  };
}
