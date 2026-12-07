import { describe, expect, test } from "vitest";
import { trainingSummary, trainingSummaryRange } from "../src/index";
import { fixtureActivities, strength } from "./support/activities";

// Fixture Runs in November 2026 (local dates):
//   11-21 Sat  easy        5379.070 m  AEROBIC_BASE
//   11-24 Tue  long easy  13040.550 m  AEROBIC_BASE
//   11-25 Wed  easy        9543.410 m  AEROBIC_BASE (treadmill)
//   11-27 Fri  tempo       9833.090 m  TEMPO (treadmill)
const NOVEMBER = { start: "2026-11-11", end: "2026-11-29" };

describe("trainingSummary running", () => {
  test("totals running distance and splits it into Monday-to-Sunday weeks, each with its long run", async () => {
    const summary = trainingSummary(await fixtureActivities(), NOVEMBER);

    // 5379.070 + 13040.550 + 9543.410 + 9833.090 = 37796.120
    expect(summary.running.runCount).toBe(4);
    expect(summary.running.distanceMeters).toBeCloseTo(37796.12, 2);
    // The range starts on Wednesday 11-11; its week is still labelled by its Monday.
    expect(summary.running.weekly).toEqual([
      {
        weekStart: "2026-11-09",
        runCount: 0,
        distanceMeters: 0,
        longRunMeters: undefined,
      },
      {
        weekStart: "2026-11-16",
        runCount: 1,
        distanceMeters: 5379.06982421875,
        longRunMeters: 5379.06982421875,
      },
      // 13040.550 + 9543.410 + 9833.090 = 32417.050; the long run is 13040.550
      {
        weekStart: "2026-11-23",
        runCount: 3,
        distanceMeters: 32417.0498046875,
        longRunMeters: 13040.5498046875,
      },
    ]);
  });

  test("picks the longest Run as the long run", async () => {
    const summary = trainingSummary(await fixtureActivities(), NOVEMBER);

    // 13040.550 m in 8919.713 s at 1.462 m/s: 1000 ÷ 1.462 = 683.99 s/km (11:24/km)
    expect(summary.running.longRun).toEqual({
      id: 1000000006,
      date: "2026-11-24",
      name: "City - Long Run Easy Pace",
      distanceMeters: 13040.5498046875,
      durationSeconds: 8919.712890625,
      paceSecondsPerKm: expect.closeTo(683.99, 2),
      averageHeartRate: 137,
    });
  });

  test("lists Easy Runs' pace and heart rate oldest first, leaving out harder Runs", async () => {
    const summary = trainingSummary(await fixtureActivities(), NOVEMBER);

    // Easy = Garmin's training effect is AEROBIC_BASE or RECOVERY: not the 11-27 tempo run.
    expect(
      summary.running.easyRuns.map((r) => [
        r.date,
        r.paceSecondsPerKm,
        r.averageHeartRate,
      ]),
    ).toEqual([
      ["2026-11-21", expect.closeTo(669.79, 2), 137], // 1000 ÷ 1.493 m/s
      ["2026-11-24", expect.closeTo(683.99, 2), 137], // 1000 ÷ 1.462 m/s
      ["2026-11-25", expect.closeTo(379.94, 2), 137], // 1000 ÷ 2.632 m/s
    ]);
  });

  test("has no long run without Runs", async () => {
    const summary = trainingSummary(await fixtureActivities(), {
      start: "2026-11-28",
      end: "2026-11-29",
    });

    expect(summary.running.runCount).toBe(0);
    expect(summary.running.longRun).toBeUndefined();
  });
});

describe("trainingSummary strength", () => {
  test("counts Strength Sessions and ranks exercises by volume", async () => {
    // Leg Workout and Pull Workout, both on 11-26.
    const summary = trainingSummary(await fixtureActivities(), NOVEMBER);

    expect(summary.strength.strengthSessionCount).toBe(2);
    // Leg 762 + 1143 + 0 + 0 + 816.75 = 2721.75; Pull 1252.488 + 494.802
    //   + 939.366 + 490.5 + 476.427 + 408.366 = 4061.949; together 6783.699
    expect(summary.strength.volumeKg).toBeCloseTo(6783.699, 3);
    expect(summary.strength.exercises).toHaveLength(11);
    expect(summary.strength.exercises.slice(0, 3)).toEqual([
      {
        category: "ROW",
        subCategory: "SEATED_CABLE_ROW",
        strengthSessionCount: 1,
        sets: 3,
        reps: 24,
        volumeKg: 1252.488,
        maxWeightKg: 52.187,
      },
      {
        category: "CRUNCH",
        subCategory: "WEIGHTED_CRUNCH",
        strengthSessionCount: 1,
        sets: 3,
        reps: 18,
        volumeKg: 1143,
        maxWeightKg: 63.5,
      },
      {
        category: "PULL_UP",
        subCategory: "LAT_PULLDOWN",
        strengthSessionCount: 1,
        sets: 3,
        reps: 18,
        volumeKg: 939.366,
        maxWeightKg: 52.187,
      },
    ]);
  });

  test("counts Strength Sessions and volume per Monday-to-Sunday week", async () => {
    const summary = trainingSummary(await fixtureActivities(), NOVEMBER);

    // Both sessions are on Thursday 11-26; volume as above.
    expect(summary.strength.weekly).toEqual([
      { weekStart: "2026-11-09", strengthSessionCount: 0, volumeKg: 0 },
      { weekStart: "2026-11-16", strengthSessionCount: 0, volumeKg: 0 },
      {
        weekStart: "2026-11-23",
        strengthSessionCount: 2,
        volumeKg: expect.closeTo(6783.699, 3),
      },
    ]);
  });

  test("adds up an exercise across Strength Sessions", () => {
    const squat = {
      category: "SQUAT",
      subCategory: "BARBELL_BACK_SQUAT",
    };
    const summary = trainingSummary(
      [
        strength({
          id: 1,
          startTimeLocal: "2026-11-23T07:00:00",
          exercises: [
            { ...squat, sets: 3, reps: 15, volumeKg: 1500, maxWeightKg: 100 },
          ],
        }),
        strength({
          id: 2,
          startTimeLocal: "2026-11-26T07:00:00",
          exercises: [
            { ...squat, sets: 4, reps: 20, volumeKg: 2400, maxWeightKg: 120 },
          ],
        }),
        // Fetched with getActivity: no per-exercise totals.
        strength({ id: 3, startTimeLocal: "2026-11-27T07:00:00" }),
      ],
      NOVEMBER,
    );

    expect(summary.strength).toMatchObject({
      strengthSessionCount: 3,
      volumeKg: 3900,
      exercises: [
        {
          ...squat,
          strengthSessionCount: 2,
          sets: 7,
          reps: 35,
          volumeKg: 3900,
          maxWeightKg: 120,
        },
      ],
    });
  });
});

describe("trainingSummary Load Ratio", () => {
  test("is the Load Ratio as of the range's last day", async () => {
    const summary = trainingSummary(await fixtureActivities(), NOVEMBER);

    // As in load-ratio.test.ts: 330.910 over 7 days vs 354.194 ÷ 4 = 88.549 a week.
    expect(summary.loadRatio).toMatchObject({
      asOf: "2026-11-29",
      acuteLoad: expect.closeTo(330.91, 2),
      chronicLoad: expect.closeTo(88.549, 3),
      ratio: expect.closeTo(3.737, 3),
    });
  });
});

describe("trainingSummaryRange", () => {
  test("reaches back 28 days from the end for the Load Ratio", () => {
    expect(trainingSummaryRange(NOVEMBER)).toEqual({
      start: "2026-11-02",
      end: "2026-11-29",
    });
  });

  test("keeps a range that already covers those 28 days", () => {
    const range = { start: "2026-06-01", end: "2026-11-29" };
    expect(trainingSummaryRange(range)).toEqual(range);
  });
});
