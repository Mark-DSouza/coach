// Real, normalised Activities from the fixtures, read through GarminClient so
// summary tests use exactly what the Coach and the Dashboard will get.

import {
  GarminClient,
  MemoryTokenStore,
  type Activity,
  type DateRange,
  type Run,
  type StrengthSession,
} from "../../src/index";
import { fakeGarmin } from "./fake-garmin";

export async function fixtureActivities(
  range: DateRange = { start: "2026-01-01", end: "2026-12-31" },
): Promise<Activity[]> {
  const now = () => Date.UTC(2026, 11, 7);
  const client = new GarminClient({
    apiKey: "test-key",
    fetch: fakeGarmin({ now }).fetch,
    tokenStore: new MemoryTokenStore(),
    now,
  });
  return client.listActivities(range);
}

/** A hand-made Run for edge cases the fixtures don't cover. */
export function run(fields: Partial<Run> & Pick<Run, "id">): Run {
  return {
    kind: "run",
    name: undefined,
    sport: "running",
    startTime: "",
    startTimeLocal: "2026-11-25T07:00:00",
    durationSeconds: undefined,
    trainingLoad: undefined,
    averageHeartRate: undefined,
    maxHeartRate: undefined,
    distanceMeters: undefined,
    averageSpeedMetersPerSecond: undefined,
    elevationGainMeters: undefined,
    averageCadenceStepsPerMinute: undefined,
    aerobicTrainingEffect: undefined,
    trainingEffectLabel: undefined,
    laps: undefined,
    ...fields,
  };
}

/** A hand-made Strength Session for edge cases the fixtures don't cover. */
export function strength(
  fields: Partial<StrengthSession> & Pick<StrengthSession, "id">,
): StrengthSession {
  return {
    kind: "strength",
    name: undefined,
    sport: "strength_training",
    startTime: "",
    startTimeLocal: "2026-11-25T07:00:00",
    durationSeconds: undefined,
    trainingLoad: undefined,
    averageHeartRate: undefined,
    maxHeartRate: undefined,
    activeSets: undefined,
    totalReps: undefined,
    exercises: undefined,
    sets: undefined,
    ...fields,
  };
}
