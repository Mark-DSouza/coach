// Helpers for the Dashboard's /api tests: a signed-in browser and a fake Garmin Personal API.
import { zipSync } from "fflate";
import { expect, vi } from "vitest";
import activitiesSearch from "../../../packages/core/test/fixtures/garmin/activities-search.json";
import runDetail from "../../../packages/core/test/fixtures/garmin/activity-run.json";
import strengthDetail from "../../../packages/core/test/fixtures/garmin/activity-strength.json";
import dailySummaries from "../../../packages/core/test/fixtures/garmin/daily-summaries.json";
import hrvSummaries from "../../../packages/core/test/fixtures/garmin/hrv-summaries.json";
import runFit from "../../../packages/core/test/fixtures/garmin/run.fit?inline";
import sleepSummaries from "../../../packages/core/test/fixtures/garmin/sleep-summaries.json";
import strengthFit from "../../../packages/core/test/fixtures/garmin/strength.fit?inline";
import { ATHLETE_EMAIL, CookieJar, browse, fakeGoogle } from "./helpers";

/**
 * A browser that has signed in to the Dashboard as the Athlete. Restores all mocks afterwards
 * (fakeGoogle's fetch spy is done with), so call it before fakeGarmin.
 */
export async function signedInBrowser(): Promise<CookieJar> {
  const jar = new CookieJar();
  const google = fakeGoogle({ email: ATHLETE_EMAIL });
  const login = await browse(jar, "/login");
  const callback = await browse(
    jar,
    google.signIn(login.headers.get("Location") ?? ""),
  );
  expect(callback.status).toBe(302);
  vi.restoreAllMocks();
  return jar;
}

const GARMIN_ORIGIN = "https://personal.connectapi.garmin.com";
const TOKEN_PATH =
  "/personalapitoken-service/personal-api/personal-api-key/token";
export const GARMIN_API_KEY = "test-garmin-key"; // GARMIN_PERSONAL_API_KEY in vitest.config.ts

/** The fixtures with detail and a .FIT file: a Run and a Strength Session. */
export const RUN_ID = 1000000006;
export const STRENGTH_ID = 1000000003;
const DETAIL: Record<string, { json: unknown; fit: string }> = {
  [RUN_ID]: { json: runDetail, fit: runFit },
  [STRENGTH_ID]: { json: strengthDetail, fit: strengthFit },
};

function bytesOf(dataUrl: string): Uint8Array {
  return Uint8Array.from(atob(dataUrl.split(",")[1] ?? ""), (c) =>
    c.charCodeAt(0),
  );
}

/** Garmin's answer for a request path, or undefined to use the fixture server. */
export type GarminOverride = (url: URL) => Response | undefined;

function unsignedJwt(expiresAtMs: number): string {
  const b64 = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, "");
  return `${b64({ alg: "RS256" })}.${b64({ exp: Math.floor(expiresAtMs / 1000) })}.sig`;
}

/**
 * Stands in for Garmin's Personal API by intercepting the Worker's outbound fetch, serving
 * core's anonymised fixtures. Other URLs go to the real fetch. Don't combine with fakeGoogle
 * (both spy on the same fetch): sign in with signedInBrowser first.
 */
export function fakeGarmin({ override }: { override?: GarminOverride } = {}) {
  const requests: URL[] = [];
  const previous = globalThis.fetch;

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.origin !== GARMIN_ORIGIN) return previous(input, init);
    requests.push(url);

    const custom = override?.(url);
    if (custom) return custom;

    if (url.pathname === TOKEN_PATH) {
      if (request.headers.get("Authorization") !== `ApiKey ${GARMIN_API_KEY}`)
        return new Response("", { status: 401 });
      return new Response(unsignedJwt(Date.now() + 86_400_000));
    }
    if (!request.headers.get("Authorization")?.startsWith("Bearer "))
      return Response.json(
        { error: "Authentication missing" },
        { status: 400 },
      );

    if (url.pathname === "/activitylist-service/activities/search/activities") {
      const from = url.searchParams.get("startDate") ?? "";
      const to = url.searchParams.get("endDate") ?? "";
      const start = Number(url.searchParams.get("start") ?? 0);
      const limit = Number(url.searchParams.get("limit") ?? 1000);
      const inRange = activitiesSearch.filter((a) => {
        const day = a.startTimeLocal.slice(0, 10);
        return day >= from && day <= to;
      });
      return Response.json(inRange.slice(start, start + limit));
    }
    const detail = /^\/activity-service\/activity\/(\d+)$/.exec(url.pathname);
    const detailFixture = DETAIL[detail?.[1] ?? ""];
    if (detailFixture) return Response.json(detailFixture.json);

    const download = /^\/download-service\/files\/activity\/(\d+)$/.exec(
      url.pathname,
    );
    const id = download?.[1] ?? "";
    const fitFixture = DETAIL[id];
    if (download && fitFixture) {
      const zip = zipSync({ [`${id}_ACTIVITY.fit`]: bytesOf(fitFixture.fit) });
      return new Response(zip);
    }

    if (url.pathname === "/usersummary-service/v2/dailysummaries")
      return Response.json(dailySummaries);
    if (url.pathname === "/sleep-service/sleep/dailySleepSummariesByDate")
      return Response.json(sleepSummaries);
    if (url.pathname.startsWith("/hrv-service/hrv/daily/"))
      return Response.json(hrvSummaries);

    return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  });

  return {
    /** Requests to Garmin other than the token exchange. */
    apiRequests: () => requests.filter((url) => url.pathname !== TOKEN_PATH),
    tokenExchanges: () =>
      requests.filter((url) => url.pathname === TOKEN_PATH).length,
  };
}
