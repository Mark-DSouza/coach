import { GarminError, type Wellness } from "@coach/core";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { createCoachMcpHandler, type CoachDeps } from "../src/mcp/server";
import { callJson, connectMcp } from "./mcp-client";
import { run, strength, stubGarmin } from "./stub-garmin";

const NOW = new Date("2026-12-07T08:30:00.000Z");

function coach(garmin: CoachDeps["garmin"] = stubGarmin({}).garmin) {
  const handler = createCoachMcpHandler({ garmin, env, now: () => NOW });
  return connectMcp((request) => handler.fetch(request));
}

async function storedKeys(): Promise<string[]> {
  const listed = await env.PROFILE_BUCKET.list({ prefix: "profile/" });
  return listed.objects.map((o) => o.key).sort();
}

beforeEach(async () => {
  const keys = await storedKeys();
  if (keys.length) await env.PROFILE_BUCKET.delete(keys);
});

describe("get_profile", () => {
  it("returns the repo template with metric units until a profile is saved", async () => {
    const client = await coach();

    const { body } = await callJson<{
      units: string;
      markdown: string;
      note: string;
    }>(client, "get_profile");

    expect(body.units).toBe("metric");
    expect(body.markdown).toContain("# Athlete Profile");
    expect(body.markdown).toContain("## Goal race");
    expect(body.note).toMatch(/No Athlete Profile is saved yet/);
  });
});

describe("update_profile", () => {
  it("writes the current profile and a dated history copy, and get_profile then returns it", async () => {
    const client = await coach();

    const update = await callJson<{ units: string; savedCopy: string }>(
      client,
      "update_profile",
      {
        changes: [
          { find: "units: metric", replace: "units: imperial" },
          { find: "- Race:", replace: "- Race: Berlin Marathon" },
        ],
      },
    );

    expect(update.isError).toBe(false);
    expect(update.body.units).toBe("imperial");
    const historyKey = "profile/history/2026-12-07T08:30:00.000Z.md";
    expect(update.body.savedCopy).toBe(historyKey);
    expect(await storedKeys()).toEqual([
      "profile/athlete-profile.md",
      historyKey,
    ]);
    const current = await (
      await env.PROFILE_BUCKET.get("profile/athlete-profile.md")
    )?.text();
    const copy = await (await env.PROFILE_BUCKET.get(historyKey))?.text();
    expect(current).toContain("- Race: Berlin Marathon");
    expect(current).toMatch(/^units: imperial/m);
    expect(copy).toBe(current);

    const read = await callJson<{
      units: string;
      markdown: string;
      note?: string;
    }>(client, "get_profile");
    expect(read.body).toEqual({ units: "imperial", markdown: current });
  });

  it("rejects a change whose text is not in the profile and writes nothing", async () => {
    const client = await coach();

    const update = await callJson(client, "update_profile", {
      changes: [
        { find: "units: metric", replace: "units: imperial" },
        { find: "no such text", replace: "x" },
      ],
    });

    expect(update.isError).toBe(true);
    expect(update.text).toMatch(/exactly once/);
    expect(await storedKeys()).toEqual([]);
  });

  it("rejects units other than metric or imperial", async () => {
    const client = await coach();

    const update = await callJson(client, "update_profile", {
      changes: [{ find: "units: metric", replace: "units: furlongs" }],
    });

    expect(update.isError).toBe(true);
    expect(update.text).toMatch(/metric.*imperial/);
    expect(await storedKeys()).toEqual([]);
  });
});

function wellnessDay(date: string, fields: Partial<Wellness> = {}): Wellness {
  return {
    date,
    restingHeartRate: undefined,
    sleep: undefined,
    hrv: undefined,
    ...fields,
  };
}

describe("get_wellness", () => {
  it("returns each day with missing values as null and says which days lack data", async () => {
    const sleep = {
      durationSeconds: 27000,
      deepSeconds: 5400,
      lightSeconds: 14400,
      remSeconds: 6300,
      awakeSeconds: 900,
      score: 82,
      averageHeartRate: 48,
    };
    const hrv = {
      lastNightAverageMs: 62,
      weeklyAverageMs: 60,
      status: "BALANCED",
      baselineLowMs: 55,
      baselineHighMs: 70,
    };
    const stub = stubGarmin({
      wellness: [
        wellnessDay("2026-12-05", { restingHeartRate: 45, sleep, hrv }),
        wellnessDay("2026-12-06", { restingHeartRate: 47, sleep }),
      ],
    });
    const client = await coach(stub.garmin);

    const { body } = await callJson<{
      days: Record<string, unknown>[];
      missing: string[];
    }>(client, "get_wellness", {
      range: { start: "2026-12-05", end: "2026-12-06" },
    });

    expect(stub.calls).toEqual([
      {
        method: "getWellness",
        arg: { start: "2026-12-05", end: "2026-12-06" },
      },
    ]);
    expect(body.days).toEqual([
      { date: "2026-12-05", restingHeartRate: 45, sleep, hrv },
      { date: "2026-12-06", restingHeartRate: 47, sleep, hrv: null },
    ]);
    expect(body.missing).toEqual(["No HRV from Garmin for 2026-12-06."]);
  });

  it("rejects a range whose start is after its end", async () => {
    const client = await coach();

    const result = await client.callTool({
      name: "get_wellness",
      arguments: { range: { start: "2026-12-06", end: "2026-12-05" } },
    });

    expect(result.isError).toBe(true);
  });

  it.each([
    { start: "2026-02-30", end: "2026-03-01" },
    { start: "2024-01-01", end: "2026-12-01" },
  ])(
    "rejects a range /api would reject ($start to $end) without asking Garmin",
    async (range) => {
      const stub = stubGarmin({});
      const client = await coach(stub.garmin);

      const result = await client.callTool({
        name: "get_wellness",
        arguments: { range },
      });

      expect(result.isError).toBe(true);
      expect(stub.calls).toHaveLength(0);
    },
  );
});

describe("list_activities", () => {
  const activities = [
    run({
      id: 3,
      startTimeLocal: "2026-12-06T08:00:00",
      distanceMeters: 21100,
      trainingLoad: 180,
    }),
    strength({ id: 2, startTimeLocal: "2026-12-04T18:00:00", trainingLoad: 5 }),
    run({ id: 1, startTimeLocal: "2026-12-02T07:00:00", distanceMeters: 8000 }),
  ];

  it("returns the range's Activities, newest first", async () => {
    const client = await coach(stubGarmin({ activities }).garmin);

    const { body } = await callJson<{
      activities: { id: number; kind: string }[];
    }>(client, "list_activities", {
      range: { start: "2026-12-01", end: "2026-12-07" },
    });

    expect(body.activities.map((a) => [a.id, a.kind])).toEqual([
      [3, "run"],
      [2, "strength"],
      [1, "run"],
    ]);
  });

  it("filters by kind and says which Activities have no Training Load", async () => {
    const client = await coach(stubGarmin({ activities }).garmin);

    const { body } = await callJson<{
      activities: {
        id: number;
        distanceMeters: number;
        trainingLoad: number | null;
      }[];
      missing: string[];
    }>(client, "list_activities", {
      range: { start: "2026-12-01", end: "2026-12-07" },
      kind: "run",
    });

    expect(body.activities).toMatchObject([
      { id: 3, distanceMeters: 21100, trainingLoad: 180 },
      { id: 1, distanceMeters: 8000, trainingLoad: null },
    ]);
    expect(body.missing).toEqual([
      "No Training Load from Garmin for Activities 1.",
    ]);
  });
});

describe("get_activity", () => {
  it("returns a Run with its laps", async () => {
    const lap = {
      startTime: "2026-12-06T08:00:00Z",
      durationSeconds: 300,
      distanceMeters: 1000,
      averageSpeedMetersPerSecond: 3.33,
      averageHeartRate: 140,
      maxHeartRate: 150,
      elevationGainMeters: 4,
    };
    const detail = run({
      id: 3,
      startTimeLocal: "2026-12-06T08:00:00",
      trainingLoad: 180,
      laps: [lap, lap],
    });
    const client = await coach(stubGarmin({ details: [detail] }).garmin);

    const { body } = await callJson<{
      activity: { kind: string; laps: unknown[] };
      missing: string[];
    }>(client, "get_activity", { id: 3 });

    expect(body.activity.kind).toBe("run");
    expect(body.activity.laps).toEqual([lap, lap]);
    expect(body.missing).toEqual([]);
  });

  it("returns a Strength Session with its Sets", async () => {
    const set = {
      startTime: "2026-12-04T18:05:00Z",
      durationSeconds: 40,
      category: "SQUAT",
      categorySubtype: 0,
      exerciseName: "Back Squat",
      reps: 5,
      weightKg: 100,
    };
    const detail = strength({
      id: 2,
      startTimeLocal: "2026-12-04T18:00:00",
      trainingLoad: 5,
      sets: [set],
    });
    const client = await coach(stubGarmin({ details: [detail] }).garmin);

    const { body } = await callJson<{
      activity: { kind: string; sets: unknown[] };
    }>(client, "get_activity", { id: 2 });

    expect(body.activity.kind).toBe("strength");
    expect(body.activity.sets).toEqual([set]);
  });

  it("says when a Run has no laps", async () => {
    const detail = run({
      id: 4,
      startTimeLocal: "2026-12-06T08:00:00",
      trainingLoad: 50,
    });
    const client = await coach(stubGarmin({ details: [detail] }).garmin);

    const { body } = await callJson<{ missing: string[] }>(
      client,
      "get_activity",
      { id: 4 },
    );

    expect(body.missing).toEqual(["No laps (splits) for this Run."]);
  });
});

describe("get_training_summary", () => {
  it("fetches the 28 days the Load Ratio needs and returns the Training Summary", async () => {
    const stub = stubGarmin({
      activities: [
        run({
          id: 4,
          startTimeLocal: "2026-12-06T08:00:00",
          distanceMeters: 20000,
          trainingLoad: 100,
        }),
        run({
          id: 3,
          startTimeLocal: "2026-12-03T07:00:00",
          distanceMeters: 8000,
          trainingLoad: 50,
        }),
        strength({ id: 2, startTimeLocal: "2026-12-02T18:00:00" }),
        run({
          id: 1,
          startTimeLocal: "2026-11-20T07:00:00",
          distanceMeters: 15000,
          trainingLoad: 90,
        }),
      ],
    });
    const client = await coach(stub.garmin);

    const { body } = await callJson<{
      summary: {
        running: { runCount: number; distanceMeters: number };
        strength: { strengthSessionCount: number };
        loadRatio: {
          acuteLoad: number;
          chronicLoad: number;
          ratio: number;
          activitiesWithoutLoad: number;
        };
      };
      missing: string[];
    }>(client, "get_training_summary", {
      range: { start: "2026-12-01", end: "2026-12-07" },
    });

    // 28 days ending 2026-12-07 start on 2026-11-10.
    expect(stub.calls).toEqual([
      {
        method: "listActivities",
        arg: { start: "2026-11-10", end: "2026-12-07" },
      },
    ]);
    expect(body.summary.running).toMatchObject({
      runCount: 2,
      distanceMeters: 28000,
    });
    expect(body.summary.strength).toMatchObject({ strengthSessionCount: 1 });
    // Acute: 100 + 50 = 150. Chronic: (150 + 90) / 4 = 60. Ratio 2.5.
    expect(body.summary.loadRatio).toMatchObject({
      acuteLoad: 150,
      chronicLoad: 60,
      ratio: 2.5,
      activitiesWithoutLoad: 1,
    });
    expect(body.missing).toEqual([
      "1 Activities in the Load Ratio windows have no Training Load from Garmin and count as 0.",
    ]);
  });

  it("says there is no Load Ratio when the 28 days carry no Training Load", async () => {
    const client = await coach(stubGarmin({}).garmin);

    const { body } = await callJson<{
      summary: { loadRatio: { ratio: null } };
      missing: string[];
    }>(client, "get_training_summary", {
      range: { start: "2026-12-01", end: "2026-12-07" },
    });

    expect(body.summary.loadRatio.ratio).toBeNull();
    expect(body.missing).toEqual([
      "No Load Ratio: there is no Training Load in the 28 days. Don't estimate one.",
    ]);
  });
});

describe("when Garmin fails", () => {
  it("tells the Coach the key has expired instead of returning data", async () => {
    const error = new GarminError("auth", "Garmin rejected the key", {
      status: 401,
    });
    const client = await coach(stubGarmin({ error }).garmin);

    const result = await callJson(client, "list_activities", {
      range: { start: "2026-12-01", end: "2026-12-07" },
    });

    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/Personal API key.*expired/);
  });
});
