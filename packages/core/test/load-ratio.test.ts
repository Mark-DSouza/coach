import { describe, expect, test } from "vitest";
import { loadRatio, loadRatioRange } from "../src/index";
import { fixtureActivities, run } from "./support/activities";

describe("loadRatio", () => {
  test("compares the last 7 days' Training Load with the 28-day weekly average", async () => {
    const activities = await fixtureActivities();

    // 7 days 2026-11-23..29: soccer 80.842 + tempo 147.037 + leg 1.245
    //   + pull 1.286 + easy 43.632 + long 56.867 = 330.910
    // 28 days 2026-11-02..29 adds the easy run on 11-21 (23.284) = 354.194,
    //   so 88.549 a week. The 10-23 tempo run is outside both windows.
    const result = loadRatio(activities, "2026-11-29");

    expect(result.asOf).toBe("2026-11-29");
    expect(result.acuteDays).toBe(7);
    expect(result.chronicDays).toBe(28);
    expect(result.acuteLoad).toBeCloseTo(330.91, 2);
    expect(result.chronicLoad).toBeCloseTo(88.549, 3);
    expect(result.ratio).toBeCloseTo(3.737, 3);
    expect(result.activitiesWithoutLoad).toBe(0);
  });

  test("counts both windows by the Athlete's local date, inclusive", async () => {
    const activities = await fixtureActivities();

    // 7 days 11-13..19: nothing. 28 days 10-23..11-19 starts on the day of
    // the 10-23 tempo run (63.935), so 15.984 a week.
    const result = loadRatio(activities, "2026-11-19");

    expect(result.acuteLoad).toBe(0);
    expect(result.chronicLoad).toBeCloseTo(15.984, 3);
    expect(result.ratio).toBe(0);
  });

  test("counts an Activity without Training Load as 0 and reports it", () => {
    const result = loadRatio(
      [
        run({ id: 1, startTimeLocal: "2026-11-25T07:00:00", trainingLoad: 40 }),
        run({ id: 2, startTimeLocal: "2026-11-27T07:00:00" }),
      ],
      "2026-11-29",
    );

    // 40 in 7 days; 40 ÷ 4 = 10 a week over 28 days.
    expect(result).toMatchObject({
      acuteLoad: 40,
      chronicLoad: 10,
      ratio: 4,
      activitiesWithoutLoad: 1,
    });
  });

  test("has no ratio without any Training Load in 28 days", async () => {
    const activities = await fixtureActivities();

    const result = loadRatio(activities, "2026-10-01");

    expect(result).toMatchObject({
      acuteLoad: 0,
      chronicLoad: 0,
      ratio: undefined,
    });
  });
});

describe("loadRatioRange", () => {
  test("is the 28 days ending on asOf", () => {
    expect(loadRatioRange("2026-11-29")).toEqual({
      start: "2026-11-02",
      end: "2026-11-29",
    });
  });
});
