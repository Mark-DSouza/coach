import type { Activity, TrainingSummary } from "@coach/core";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import {
  RUN_ID,
  STRENGTH_ID,
  fakeGarmin,
  signedInBrowser,
} from "./dashboard-helpers";
import { browse } from "./helpers";

afterEach(async () => {
  vi.restoreAllMocks();
  await env.OAUTH_KV.delete("garmin/token");
});

describe("GET /api/activities", () => {
  it("lists the Activities in the range, newest first", async () => {
    const jar = await signedInBrowser();
    fakeGarmin();

    const response = await browse(
      jar,
      "/api/activities?start=2026-11-24&end=2026-11-27",
    );

    expect(response.status).toBe(200);
    const activities = await response.json<Activity[]>();
    expect(activities.map((a) => [a.id, a.kind])).toEqual([
      [1000000002, "run"],
      [1000000003, "strength"],
      [1000000004, "strength"],
      [1000000005, "run"],
      [1000000006, "run"],
    ]);
  });

  it("serves the Load view's longest range: 52 weeks plus the 28 days before them", async () => {
    const jar = await signedInBrowser();
    fakeGarmin();

    // 52 weeks ending 2026-11-29 start on 2025-12-01; that day's Load Ratio reaches back to 2025-11-04.
    const response = await browse(
      jar,
      "/api/activities?start=2025-11-04&end=2026-11-29",
    );

    expect(response.status).toBe(200);
    expect(await response.json<Activity[]>()).toHaveLength(11);
  });
});

describe("GET /api/activities/:id", () => {
  it("gives a Run with its laps", async () => {
    const jar = await signedInBrowser();
    fakeGarmin();

    const response = await browse(jar, `/api/activities/${RUN_ID}`);

    expect(response.status).toBe(200);
    const run = await response.json<Activity>();
    expect(run).toMatchObject({ id: RUN_ID, kind: "run" });
    expect(run.kind === "run" && run.laps?.length).toBeGreaterThan(0);
  });

  it("gives a Strength Session with its Sets", async () => {
    const jar = await signedInBrowser();
    fakeGarmin();

    const response = await browse(jar, `/api/activities/${STRENGTH_ID}`);

    const session = await response.json<Activity>();
    expect(session).toMatchObject({ id: STRENGTH_ID, kind: "strength" });
    expect(session.kind === "strength" && session.sets?.length).toBeGreaterThan(
      0,
    );
  });

  it("is 404 for an Activity Garmin doesn't have", async () => {
    const jar = await signedInBrowser();
    fakeGarmin();

    const response = await browse(jar, "/api/activities/42");

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: "not_found" });
  });

  it("is 404 for an id that isn't a number, without asking Garmin", async () => {
    const jar = await signedInBrowser();
    const garmin = fakeGarmin();

    const response = await browse(jar, "/api/activities/latest");

    expect(response.status).toBe(404);
    expect(garmin.apiRequests()).toHaveLength(0);
  });
});

describe("GET /api/summary", () => {
  it("gives the Training Summary for the range", async () => {
    const jar = await signedInBrowser();
    fakeGarmin();

    const response = await browse(
      jar,
      "/api/summary?start=2026-11-11&end=2026-11-29",
    );

    expect(response.status).toBe(200);
    const summary = await response.json<TrainingSummary>();
    expect(summary.range).toEqual({ start: "2026-11-11", end: "2026-11-29" });
    expect(summary.running.runCount).toBe(4);
    expect(summary.running.distanceMeters).toBeCloseTo(37796.12, 2);
    // The Load Ratio reaches back 28 days, before the range starts.
    expect(summary.loadRatio).toMatchObject({
      asOf: "2026-11-29",
      acuteLoad: expect.closeTo(330.91, 2),
      chronicLoad: expect.closeTo(88.549, 3),
    });
  });

  it("gives each week's long run and Strength Sessions, for the Dashboard's trends", async () => {
    const jar = await signedInBrowser();
    fakeGarmin();

    const response = await browse(
      jar,
      "/api/summary?start=2026-11-16&end=2026-11-29",
    );

    const summary = await response.json<TrainingSummary>();
    expect(
      summary.running.weekly.map((w) => [w.weekStart, w.longRunMeters]),
    ).toEqual([
      ["2026-11-16", expect.closeTo(5379.07, 2)],
      ["2026-11-23", expect.closeTo(13040.55, 2)],
    ]);
    expect(
      summary.strength.weekly.map((w) => [w.weekStart, w.strengthSessionCount]),
    ).toEqual([
      ["2026-11-16", 0],
      ["2026-11-23", 2],
    ]);
  });
});
