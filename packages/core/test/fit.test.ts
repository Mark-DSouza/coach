import { describe, expect, test } from "vitest";
import { Decoder, Stream } from "@garmin/fitsdk";
import { readLaps, readSets } from "../src/index";
import { fixtureBytes } from "./support/fixtures";

// ADR-0009: the lean reader is checked against Garmin's SDK, our oracle.
function sdkDecode(fit: Uint8Array) {
  const { messages } = new Decoder(Stream.fromByteArray(fit)).read();
  return messages as Record<string, Record<string, unknown>[] | undefined>;
}

describe("readLaps", () => {
  const fit = fixtureBytes("run.fit");

  test("matches the SDK's laps", () => {
    const sdkLaps = sdkDecode(fit).lapMesgs ?? [];

    const laps = readLaps(fit);

    expect(laps).toHaveLength(10);
    laps.forEach((lap, i) => {
      const sdk = sdkLaps[i] ?? {};
      expect(lap).toEqual({
        startTime: (sdk.startTime as Date).toISOString(),
        durationSeconds: sdk.totalTimerTime,
        distanceMeters: sdk.totalDistance,
        averageSpeedMetersPerSecond: sdk.enhancedAvgSpeed,
        averageHeartRate: sdk.avgHeartRate,
        maxHeartRate: sdk.maxHeartRate,
        elevationGainMeters: sdk.totalAscent,
      });
    });
  });

  test("reads the first mile lap of the long run", () => {
    expect(readLaps(fit)[0]).toEqual({
      startTime: "2026-11-24T13:24:32.000Z",
      durationSeconds: 876.566,
      distanceMeters: 1609.34,
      averageSpeedMetersPerSecond: 1.836,
      averageHeartRate: 136,
      maxHeartRate: 146,
      elevationGainMeters: 5,
    });
  });
});

describe("readSets", () => {
  const fit = fixtureBytes("strength.fit");

  test("matches the SDK's active sets: reps, weight, duration, start time", () => {
    const sdkActive = (sdkDecode(fit).setMesgs ?? []).filter(
      (s) => s.setType === "active",
    );

    const sets = readSets(fit);

    expect(sets).toHaveLength(sdkActive.length);
    sets.forEach((set, i) => {
      const sdk = sdkActive[i] ?? {};
      expect(set.reps).toBe(sdk.repetitions);
      expect(set.weightKg).toBe(sdk.weight);
      expect(set.durationSeconds).toBe(sdk.duration);
      expect(set.startTime).toBe((sdk.startTime as Date).toISOString());
    });
  });

  test("names the exercise from the Athlete's titles and the category", () => {
    const sets = readSets(fit);

    // Third active set in the file: 8 calf raises at 31.75 kg (70 lb).
    expect(sets[2]).toEqual({
      startTime: "2026-11-26T12:07:18.000Z",
      durationSeconds: 492.127,
      category: "CALF_RAISE",
      categorySubtype: undefined,
      exerciseName: "Calf Raise",
      reps: 8,
      weightKg: 31.75,
    });
    // Leg press logged with weight but no reps.
    expect(sets[0]).toMatchObject({
      category: "SQUAT",
      categorySubtype: 0,
      exerciseName: "Leg Press",
      reps: undefined,
      weightKg: 83.9375,
    });
  });
});
