// A fake Garmin Personal API for tests, served from the anonymised fixtures.
// It stands in for `fetch` at the HTTP boundary, so tests exercise GarminClient
// end to end: token exchange, paging, range splitting and normalisation.

import { zipSync } from "fflate";
import type { Fetch } from "../../src/index";
import { fixtureBytes, fixtureJson } from "./fixtures";

export const TOKEN_PATH =
  "/personalapitoken-service/personal-api/personal-api-key/token";

export interface FakeRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: Record<string, string>;
}

/** Returns a Response to override the fixture server, or `undefined` to fall through to it. */
export type Override = (req: FakeRequest) => Response | undefined;

/** An unsigned JWT whose `exp` claim is `expiresAtMs` (rounded down to seconds). */
export function jwt(expiresAtMs: number, id = "t"): string {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  const exp = Math.floor(expiresAtMs / 1000);
  return `${b64({ alg: "RS256" })}.${b64({ exp, iat: exp - 86_400, jti: id })}.sig`;
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const ACTIVITY_DETAIL: Record<string, string> = {
  "1000000006": "activity-run.json",
  "1000000003": "activity-strength.json",
};
const ACTIVITY_FILE: Record<string, string> = {
  "1000000006": "run.fit",
  "1000000003": "strength.fit",
};

interface RawActivity {
  startTimeLocal: string;
}

export interface FakeGarminOptions {
  apiKey?: string;
  /** Clock used for the `exp` of issued tokens. */
  now?: () => number;
  overrides?: Override[];
}

export function fakeGarmin({
  apiKey = "test-key",
  now = () => Date.UTC(2026, 11, 7),
  overrides = [],
}: FakeGarminOptions = {}) {
  const requests: FakeRequest[] = [];
  let tokensIssued = 0;

  const serve = (req: FakeRequest): Response => {
    for (const override of overrides) {
      const res = override(req);
      if (res) return res;
    }
    const { path, query } = req;

    if (path === TOKEN_PATH && req.method === "POST") {
      if (req.headers.Authorization !== `ApiKey ${apiKey}`)
        return new Response("", { status: 401 });
      tokensIssued += 1;
      return new Response(jwt(now() + 86_400_000, `t${tokensIssued}`), {
        headers: { "content-type": "text/plain" },
      });
    }
    if (!req.headers.Authorization?.startsWith("Bearer ")) {
      return json({ error: "Authentication missing", status: 400 }, 400);
    }

    if (path === "/activitylist-service/activities/search/activities") {
      const start = Number(query.get("start") ?? 0);
      const limit = Number(query.get("limit") ?? 1000);
      const from = query.get("startDate") ?? "0000-00-00";
      const to = query.get("endDate") ?? "9999-99-99";
      const all = fixtureJson("activities-search.json") as RawActivity[];
      const inRange = all.filter((a) => {
        const day = a.startTimeLocal.slice(0, 10);
        return day >= from && day <= to;
      });
      return json(inRange.slice(start, start + limit));
    }

    const detail = path.match(/^\/activity-service\/activity\/(\d+)$/);
    if (detail) {
      const file = ACTIVITY_DETAIL[detail[1] ?? ""];
      return file
        ? json(fixtureJson(file))
        : json({ error: "NOT_FOUND", status: 404 }, 404);
    }

    const download = path.match(/^\/download-service\/files\/activity\/(\d+)$/);
    if (download) {
      const id = download[1] ?? "";
      const file = ACTIVITY_FILE[id];
      if (!file) return json({ error: "NOT_FOUND", status: 404 }, 404);
      const zip = zipSync({ [`${id}_ACTIVITY.fit`]: fixtureBytes(file) });
      return new Response(zip, {
        headers: { "content-type": "application/octet-stream" },
      });
    }

    if (path === "/usersummary-service/v2/dailysummaries") {
      return json(fixtureJson("daily-summaries.json"));
    }
    if (path === "/sleep-service/sleep/dailySleepSummariesByDate") {
      return json(fixtureJson("sleep-summaries.json"));
    }
    if (path.startsWith("/hrv-service/hrv/daily/")) {
      return json(fixtureJson("hrv-summaries.json"));
    }

    return json({ error: "NOT_FOUND", status: 404 }, 404);
  };

  const fetch: Fetch = async (url, init) => {
    const u = new URL(url);
    const req: FakeRequest = {
      method: init.method,
      path: u.pathname,
      query: u.searchParams,
      headers: init.headers,
    };
    requests.push(req);
    return serve(req);
  };

  return {
    fetch,
    requests,
    /** Requests other than the token exchange. */
    apiRequests: () => requests.filter((r) => r.path !== TOKEN_PATH),
    tokenExchanges: () => requests.filter((r) => r.path === TOKEN_PATH).length,
  };
}
