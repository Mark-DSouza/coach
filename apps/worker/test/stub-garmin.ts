// Stand-in for core's GarminClient: serves hand-made, already-normalised data and records calls.
import {
  GarminError,
  type Activity,
  type DateRange,
  type Run,
  type StrengthSession,
  type Wellness,
} from "@coach/core";
import type { CoachDeps } from "../src/mcp/server";

export function stubGarmin(data: {
  activities?: Activity[];
  wellness?: Wellness[];
  details?: Activity[];
  error?: GarminError;
}) {
  const calls: { method: string; arg: DateRange | number }[] = [];
  const fail = () => {
    if (data.error) throw data.error;
  };
  const garmin: CoachDeps["garmin"] = {
    async listActivities(range) {
      calls.push({ method: "listActivities", arg: range });
      fail();
      const dated = (a: Activity) => a.startTimeLocal.slice(0, 10);
      return (data.activities ?? []).filter(
        (a) => dated(a) >= range.start && dated(a) <= range.end,
      );
    },
    async getWellness(range) {
      calls.push({ method: "getWellness", arg: range });
      fail();
      return data.wellness ?? [];
    },
    async getActivity(id) {
      calls.push({ method: "getActivity", arg: id });
      fail();
      const found = data.details?.find((a) => a.id === id);
      if (!found)
        throw new GarminError(
          "request",
          `Garmin rejected activity ${String(id)}`,
          { status: 404 },
        );
      return found;
    },
  };
  return { garmin, calls };
}

export function run(
  fields: Partial<Run> & Pick<Run, "id" | "startTimeLocal">,
): Run {
  return {
    kind: "run",
    name: undefined,
    sport: "running",
    startTime: "",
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

export function strength(
  fields: Partial<StrengthSession> &
    Pick<StrengthSession, "id" | "startTimeLocal">,
): StrengthSession {
  return {
    kind: "strength",
    name: undefined,
    sport: "strength_training",
    startTime: "",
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
