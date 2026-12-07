import { describe, expect, test } from "vitest";
import {
  GarminClient,
  GarminError,
  MemoryTokenStore,
  type Fetch,
  type GarminClientOptions,
} from "../src/index";
import {
  fakeGarmin,
  json,
  jwt,
  type FakeGarminOptions,
} from "./support/fake-garmin";

const NOW = Date.UTC(2026, 11, 7, 9, 0, 0);

interface SetupOptions extends FakeGarminOptions {
  tokenStore?: MemoryTokenStore;
  client?: Partial<GarminClientOptions>;
}

function setup(options: SetupOptions = {}) {
  const garmin = fakeGarmin({ now: () => NOW, ...options });
  const tokenStore = options.tokenStore ?? new MemoryTokenStore();
  const client = new GarminClient({
    apiKey: "test-key",
    fetch: garmin.fetch,
    tokenStore,
    now: () => NOW,
    ...options.client,
  });
  return { garmin, client, tokenStore };
}

describe("listActivities", () => {
  test("returns the range's Activities as Runs, Strength Sessions and others", async () => {
    const { client } = setup();

    const activities = await client.listActivities({
      start: "2026-11-21",
      end: "2026-11-29",
    });

    expect(activities.map((a) => [a.id, a.kind])).toEqual([
      [1000000001, "other"],
      [1000000002, "run"],
      [1000000003, "strength"],
      [1000000004, "strength"],
      [1000000005, "run"],
      [1000000006, "run"],
      [1000000007, "run"],
    ]);
  });

  test("normalises a Run to metric glossary fields", async () => {
    const { client } = setup();

    const activities = await client.listActivities({
      start: "2026-11-24",
      end: "2026-11-24",
    });

    expect(activities).toEqual([
      {
        kind: "run",
        id: 1000000006,
        name: "City - Long Run Easy Pace",
        sport: "running",
        startTime: "2026-11-24T13:24:32Z",
        startTimeLocal: "2026-11-24T18:54:32",
        durationSeconds: 8919.712890625,
        trainingLoad: 56.86744689941406,
        averageHeartRate: 137,
        maxHeartRate: 150,
        distanceMeters: 13040.5498046875,
        averageSpeedMetersPerSecond: 1.4620000123977661,
        elevationGainMeters: 22,
        averageCadenceStepsPerMinute: 129.28125,
        aerobicTrainingEffect: 3.200000047683716,
        trainingEffectLabel: "AEROBIC_BASE",
        laps: undefined,
      },
    ]);
  });

  test("normalises a Strength Session's exercise totals to kilograms", async () => {
    const { client } = setup();

    const [leg] = await client.listActivities({
      start: "2026-11-26",
      end: "2026-11-26",
    });

    expect(leg).toMatchObject({
      kind: "strength",
      id: 1000000003,
      name: "Leg Workout",
      sport: "strength_training",
      startTime: "2026-11-26T12:07:01Z",
      trainingLoad: 1.245391845703125,
      activeSets: 13,
      // The activity list has no rep total; we don't add one up ourselves.
      totalReps: undefined,
      sets: undefined,
    });
    expect(leg?.kind === "strength" && leg.exercises?.slice(0, 2)).toEqual([
      {
        category: "CALF_RAISE",
        subCategory: undefined,
        sets: 3,
        reps: 24,
        volumeKg: 762,
        maxWeightKg: 31.75,
      },
      {
        category: "CRUNCH",
        subCategory: "WEIGHTED_CRUNCH",
        sets: 3,
        reps: 18,
        volumeKg: 1143,
        maxWeightKg: 63.5,
      },
    ]);
  });

  test("pages through the search until a short page", async () => {
    const { client, garmin } = setup({ client: { activityPageSize: 4 } });

    const activities = await client.listActivities({
      start: "2026-06-17",
      end: "2026-12-07",
    });

    expect(activities).toHaveLength(11);
    expect(
      garmin
        .apiRequests()
        .map((r) => [r.query.get("start"), r.query.get("limit")]),
    ).toEqual([
      ["0", "4"],
      ["4", "4"],
      ["8", "4"],
    ]);
  });

  test("keeps other sports with their Training Load", async () => {
    const { client } = setup();

    const [soccer] = await client.listActivities({
      start: "2026-11-29",
      end: "2026-11-29",
    });

    expect(soccer).toMatchObject({
      kind: "other",
      sport: "soccer",
      distanceMeters: 3149.39990234375,
      trainingLoad: 80.84223937988281,
    });
  });
});

describe("getWellness", () => {
  test("returns one Wellness per day, with sleep, resting HR and HRV where they exist", async () => {
    const { client } = setup();

    const days = await client.getWellness({
      start: "2026-11-30",
      end: "2026-12-05",
    });

    expect(days.map((d) => d.date)).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]);
    expect(days[0]).toEqual({
      date: "2026-11-30",
      restingHeartRate: 40,
      sleep: {
        durationSeconds: 27540,
        deepSeconds: 7500,
        lightSeconds: 13260,
        remSeconds: 6780,
        awakeSeconds: 120,
        score: 96,
        averageHeartRate: 42,
      },
      hrv: {
        lastNightAverageMs: 141,
        weeklyAverageMs: 121,
        status: "BALANCED",
        baselineLowMs: 114,
        baselineHighMs: 134,
      },
    });
    // Synced resting HR, but Garmin's all-null sleep and no HRV reading.
    expect(days[2]).toEqual({
      date: "2026-12-02",
      restingHeartRate: 36,
      sleep: undefined,
      hrv: undefined,
    });
    // Not synced yet.
    expect(days[5]).toEqual({
      date: "2026-12-05",
      restingHeartRate: undefined,
      sleep: undefined,
      hrv: undefined,
    });
  });

  test("splits sleep requests to Garmin's 32-day limit and asks for the rest once", async () => {
    const { client, garmin } = setup();

    await client.getWellness({ start: "2026-10-01", end: "2026-12-09" });

    const calls = garmin
      .apiRequests()
      .map((r) =>
        [r.path, r.query.get("startDate"), r.query.get("endDate")].join(" "),
      )
      .sort();
    expect(calls).toEqual([
      "/hrv-service/hrv/daily/2026-10-01/2026-12-09  ",
      "/sleep-service/sleep/dailySleepSummariesByDate 2026-10-01 2026-10-31",
      "/sleep-service/sleep/dailySleepSummariesByDate 2026-11-01 2026-12-01",
      "/sleep-service/sleep/dailySleepSummariesByDate 2026-12-02 2026-12-09",
      "/usersummary-service/v2/dailysummaries 2026-10-01 2026-12-09",
    ]);
  });

  test("treats Garmin's empty answers (204, []) as missing data", async () => {
    const { client } = setup({
      overrides: [
        (req) =>
          req.path.startsWith("/hrv-service/")
            ? new Response(null, { status: 204 })
            : undefined,
        (req) =>
          req.path.startsWith("/sleep-service/") ||
          req.path.startsWith("/usersummary-service/")
            ? json([])
            : undefined,
      ],
    });

    const days = await client.getWellness({
      start: "2026-11-30",
      end: "2026-11-30",
    });

    expect(days).toEqual([
      {
        date: "2026-11-30",
        restingHeartRate: undefined,
        sleep: undefined,
        hrv: undefined,
      },
    ]);
  });
});

describe("getActivity", () => {
  test("adds a Run's laps from its .FIT file", async () => {
    const { client } = setup();

    const run = await client.getActivity(1000000006);

    expect(run).toMatchObject({
      kind: "run",
      name: "City - Long Run Easy Pace",
      startTime: "2026-11-24T13:24:32Z",
      startTimeLocal: "2026-11-24T18:54:32",
      distanceMeters: 13040.55,
      averageCadenceStepsPerMinute: 129.28125,
      trainingLoad: 56.86744689941406,
    });
    expect(run.kind === "run" && run.laps).toHaveLength(10);
    expect(run.kind === "run" && run.laps?.[0]).toMatchObject({
      distanceMeters: 1609.34,
      durationSeconds: 876.566,
    });
  });

  test("adds a Strength Session's Sets from its .FIT file", async () => {
    const { client } = setup();

    const session = await client.getActivity(1000000003);

    expect(session).toMatchObject({
      kind: "strength",
      name: "Leg Workout",
      activeSets: 13,
      totalReps: 60,
      // Only the activity list carries Garmin's per-exercise totals.
      exercises: undefined,
    });
    const sets = session.kind === "strength" ? (session.sets ?? []) : [];
    expect(sets).toHaveLength(13);
    expect(
      sets
        .filter((s) => s.exerciseName === "Weighted Leg Curl")
        .map((s) => [s.reps, s.weightKg]),
    ).toEqual([
      [6, 45.375],
      [6, 45.375],
      [6, 45.375],
    ]);
  });

  test("reports an unknown Activity as a request error", async () => {
    const { client } = setup();

    await expect(client.getActivity(42)).rejects.toMatchObject({
      name: "GarminError",
      code: "request",
      status: 404,
    });
  });
});

const ONE_WEEK = { start: "2026-11-24", end: "2026-11-30" };
const HOUR = 3_600_000;

describe("access token", () => {
  test("exchanges the key once and caches the token until it expires", async () => {
    const { client, garmin, tokenStore } = setup();

    await client.listActivities(ONE_WEEK);
    await client.listActivities(ONE_WEEK);

    expect(garmin.tokenExchanges()).toBe(1);
    expect(await tokenStore.get()).toEqual({
      accessToken: jwt(NOW + 24 * HOUR, "t1"),
      expiresAt: NOW + 24 * HOUR,
    });
    expect(garmin.apiRequests()[1]?.headers.Authorization).toBe(
      `Bearer ${jwt(NOW + 24 * HOUR, "t1")}`,
    );
  });

  test("uses a token already in the store", async () => {
    const stored = { accessToken: "stored-token", expiresAt: NOW + 5 * HOUR };
    const { client, garmin } = setup({
      tokenStore: new MemoryTokenStore(stored),
    });

    await client.listActivities(ONE_WEEK);

    expect(garmin.tokenExchanges()).toBe(0);
    expect(garmin.apiRequests()[0]?.headers.Authorization).toBe(
      "Bearer stored-token",
    );
  });

  test("exchanges the key again when the token has less than an hour left", async () => {
    const stored = { accessToken: "old", expiresAt: NOW + HOUR - 1 };
    const { client, garmin, tokenStore } = setup({
      tokenStore: new MemoryTokenStore(stored),
    });

    await client.listActivities(ONE_WEEK);

    expect(garmin.tokenExchanges()).toBe(1);
    expect((await tokenStore.get())?.accessToken).not.toBe("old");
  });

  test("exchanges once for concurrent calls", async () => {
    const { client, garmin } = setup();

    await client.getWellness({ start: "2026-10-01", end: "2026-12-09" });

    expect(garmin.tokenExchanges()).toBe(1);
  });

  test("on a 401, exchanges the key again once and retries", async () => {
    const stored = { accessToken: "revoked", expiresAt: NOW + 5 * HOUR };
    const { client, garmin } = setup({
      tokenStore: new MemoryTokenStore(stored),
      overrides: [
        (req) =>
          req.headers.Authorization === "Bearer revoked"
            ? new Response("", { status: 401 })
            : undefined,
      ],
    });

    const activities = await client.listActivities(ONE_WEEK);

    expect(activities).toHaveLength(6);
    expect(garmin.tokenExchanges()).toBe(1);
  });

  test("a second 401 means the key no longer works", async () => {
    const { client, garmin } = setup({
      overrides: [
        (req) =>
          req.path.startsWith("/activitylist-service/")
            ? new Response("", { status: 401 })
            : undefined,
      ],
    });

    await expect(client.listActivities(ONE_WEEK)).rejects.toMatchObject({
      name: "GarminError",
      code: "auth",
      status: 401,
    });
    expect(garmin.tokenExchanges()).toBe(2);
  });

  test("an invalid or expired key is an auth error", async () => {
    const { client } = setup({ apiKey: "a-different-key" });

    const error = await client
      .listActivities(ONE_WEEK)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GarminError);
    expect(error).toMatchObject({ code: "auth", status: 401 });
    expect((error as Error).message).toMatch(/key/i);
  });
});

test("the platform's global fetch can be injected as-is", () => {
  // A type-level check: this file fails typecheck if Fetch drifts from fetch.
  const platformFetch: Fetch = globalThis.fetch;
  expect(platformFetch).toBeTypeOf("function");
});

describe("errors", () => {
  const onActivities =
    (res: () => Response) =>
    (req: { path: string }): Response | undefined =>
      req.path.startsWith("/activitylist-service/") ? res() : undefined;

  test("a 429 is rate limiting, with Garmin's Retry-After in seconds", async () => {
    const { client } = setup({
      overrides: [
        onActivities(
          () =>
            new Response("", {
              status: 429,
              headers: { "Retry-After": "120" },
            }),
        ),
      ],
    });

    await expect(client.listActivities(ONE_WEEK)).rejects.toMatchObject({
      name: "GarminError",
      code: "rate-limited",
      status: 429,
      retryAfterSeconds: 120,
    });
  });

  test("a Retry-After date becomes seconds from now", async () => {
    const { client } = setup({
      overrides: [
        onActivities(
          () =>
            new Response("", {
              status: 429,
              headers: { "Retry-After": new Date(NOW + 90_000).toUTCString() },
            }),
        ),
      ],
    });

    await expect(client.listActivities(ONE_WEEK)).rejects.toMatchObject({
      code: "rate-limited",
      retryAfterSeconds: 90,
    });
  });

  test("a 429 without Retry-After leaves the wait unknown", async () => {
    const { client } = setup({
      overrides: [onActivities(() => new Response("", { status: 429 }))],
    });

    await expect(client.listActivities(ONE_WEEK)).rejects.toMatchObject({
      code: "rate-limited",
      retryAfterSeconds: undefined,
    });
  });

  test("a 5xx means Garmin is unavailable", async () => {
    const { client } = setup({
      overrides: [onActivities(() => new Response("", { status: 503 }))],
    });

    await expect(client.listActivities(ONE_WEEK)).rejects.toMatchObject({
      code: "unavailable",
      status: 503,
    });
  });

  test("a network failure means Garmin is unavailable", async () => {
    const client = new GarminClient({
      apiKey: "test-key",
      fetch: () => Promise.reject(new TypeError("fetch failed")),
      tokenStore: new MemoryTokenStore(),
      now: () => NOW,
    });

    await expect(client.listActivities(ONE_WEEK)).rejects.toMatchObject({
      name: "GarminError",
      code: "unavailable",
      status: undefined,
    });
  });

  test("the token exchange reports outages and rate limits too", async () => {
    const { client } = setup({
      overrides: [
        (req) =>
          req.method === "POST" ? new Response("", { status: 502 }) : undefined,
      ],
    });

    await expect(client.listActivities(ONE_WEEK)).rejects.toMatchObject({
      code: "unavailable",
      status: 502,
    });
  });
});
