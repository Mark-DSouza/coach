import type { Wellness } from "@coach/core";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import { fakeGarmin, signedInBrowser } from "./dashboard-helpers";
import { browse } from "./helpers";

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await env.OAUTH_KV.delete("garmin:token");
});

describe("GET /api/wellness", () => {
  it("returns one Wellness per day of the range, oldest first", async () => {
    const jar = await signedInBrowser();
    fakeGarmin();

    const response = await browse(
      jar,
      "/api/wellness?start=2026-11-30&end=2026-12-05",
    );

    expect(response.status).toBe(200);
    const days = await response.json<Wellness[]>();
    expect(days.map((d) => d.date)).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]);
    expect(days[0]).toMatchObject({
      restingHeartRate: 40,
      sleep: { score: 96 },
      hrv: { lastNightAverageMs: 141 },
    });
  });

  it("defaults to the 14 days ending today", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 5, 12) });
    const jar = await signedInBrowser();
    fakeGarmin();

    const days = await (await browse(jar, "/api/wellness")).json<Wellness[]>();

    expect(days).toHaveLength(14);
    expect(days[0]?.date).toBe("2026-11-22");
    expect(days.at(-1)?.date).toBe("2026-12-05");
  });

  it("keeps the Garmin token between requests", async () => {
    const jar = await signedInBrowser();
    const garmin = fakeGarmin();

    await browse(jar, "/api/wellness?start=2026-12-01&end=2026-12-02");
    await browse(jar, "/api/wellness?start=2026-12-03&end=2026-12-04");

    expect(garmin.tokenExchanges()).toBe(1);
  });

  it.each([
    "start=2026-12-05&end=2026-12-01",
    "start=yesterday&end=2026-12-01",
    "start=2026-02-30&end=2026-03-01",
    "start=2024-01-01&end=2026-12-01",
  ])("rejects a bad range (%s) with 400", async (query) => {
    const jar = await signedInBrowser();
    const garmin = fakeGarmin();

    const response = await browse(jar, `/api/wellness?${query}`);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "bad_request" });
    expect(garmin.apiRequests()).toHaveLength(0);
  });
});

describe("Garmin failures on /api", () => {
  const WELLNESS = "/api/wellness?start=2026-12-01&end=2026-12-02";

  it("passes on Garmin's rate limit with when to retry", async () => {
    const jar = await signedInBrowser();
    fakeGarmin({
      override: (url) =>
        url.pathname.startsWith("/usersummary-service/")
          ? new Response("", { status: 429, headers: { "Retry-After": "120" } })
          : undefined,
    });

    const response = await browse(jar, WELLNESS);

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("120");
    expect(await response.json()).toMatchObject({
      error: "garmin",
      code: "rate-limited",
      retryAfterSeconds: 120,
    });
  });

  it("says the key needs replacing when Garmin rejects it", async () => {
    const jar = await signedInBrowser();
    fakeGarmin({
      override: (url) =>
        url.pathname.startsWith("/personalapitoken-service/")
          ? new Response("", { status: 401 })
          : undefined,
    });

    const response = await browse(jar, WELLNESS);

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({
      error: "garmin",
      code: "auth",
    });
  });

  it("says Garmin is down when it answers 5xx", async () => {
    const jar = await signedInBrowser();
    fakeGarmin({
      override: (url) =>
        url.pathname.startsWith("/hrv-service/")
          ? new Response("", { status: 503 })
          : undefined,
    });

    const response = await browse(jar, WELLNESS);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: "garmin",
      code: "unavailable",
    });
  });

  it("is never cached by the browser", async () => {
    const jar = await signedInBrowser();
    fakeGarmin();

    const response = await browse(jar, WELLNESS);

    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});
