// Throwaway spike for issue #4: probe the Garmin Personal API with a real key.
// Writes raw responses (personal data) to ./out/, which is git-ignored.
// Never prints the API key or the bearer token.
//
//   node --env-file=<path to .env.local> probe.ts
//
// Endpoints come from Garmin's official client (github.com/garmin/connect-personal-api-python).

import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
} from "node:fs";

const BASE_URL = "https://personal.connectapi.garmin.com";
const TOKEN_PATH =
  "/personalapitoken-service/personal-api/personal-api-key/token";
const OUT = new URL("./out/", import.meta.url).pathname;
const TOKEN_FILE = `${OUT}token.json`;
const CALLS_FILE = `${OUT}calls.jsonl`;

mkdirSync(`${OUT}json`, { recursive: true });
mkdirSync(`${OUT}fit`, { recursive: true });

type Call = {
  name: string;
  path: string;
  status: number;
  ms: number;
  bytes: number;
  limitHeaders: Record<string, string>;
  errorBody?: string;
};

const today = new Date();
const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (n: number) => iso(new Date(today.getTime() - n * 86_400_000));

function limitHeaders(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => {
    if (/rate|limit|retry|quota|throttl/i.test(key)) out[key] = value;
  });
  return out;
}

function decodeJwtClaims(jwt: string): Record<string, unknown> {
  const payload = jwt.split(".")[1] ?? "";
  return JSON.parse(
    Buffer.from(payload, "base64url").toString("utf8"),
  ) as Record<string, unknown>;
}

// ---- Token ----------------------------------------------------------------

async function exchangeKey(apiKey: string): Promise<string> {
  const started = performance.now();
  const res = await fetch(`${BASE_URL}${TOKEN_PATH}`, {
    method: "POST",
    headers: { Accept: "*/*", Authorization: `ApiKey ${apiKey}` },
  });
  const ms = Math.round(performance.now() - started);
  const text = (await res.text()).trim();
  const headerNames = [...res.headers.keys()];
  if (!res.ok) {
    throw new Error(
      `token exchange failed: HTTP ${res.status} ${text.slice(0, 500)}`,
    );
  }
  const claims = decodeJwtClaims(text);
  const iat = Number(claims.iat);
  const exp = Number(claims.exp);
  const report = {
    status: res.status,
    ms,
    contentType: res.headers.get("content-type"),
    headerNames,
    limitHeaders: limitHeaders(res.headers),
    claimNames: Object.keys(claims),
    iat: new Date(iat * 1000).toISOString(),
    exp: new Date(exp * 1000).toISOString(),
    lifetimeHours: (exp - iat) / 3600,
  };
  writeFileSync(`${OUT}token-report.json`, JSON.stringify(report, null, 2));
  writeFileSync(TOKEN_FILE, JSON.stringify({ token: text, exp }), {
    mode: 0o600,
  });
  console.log("token:", JSON.stringify(report));
  return text;
}

async function obtainToken(): Promise<string> {
  if (existsSync(TOKEN_FILE)) {
    const cached = JSON.parse(readFileSync(TOKEN_FILE, "utf8")) as {
      token: string;
      exp: number;
    };
    if (cached.exp * 1000 - Date.now() > 3_600_000) return cached.token;
  }
  const apiKey = process.env.GARMIN_PERSONAL_API_KEY;
  if (!apiKey) throw new Error("GARMIN_PERSONAL_API_KEY is not set");
  return exchangeKey(apiKey);
}

// ---- Calls ----------------------------------------------------------------

let bearer = "";

async function request(
  name: string,
  path: string,
  params: Record<string, string | number> = {},
  { accept = "application/json", auth = `Bearer ${bearer}`, save = true } = {},
): Promise<{ call: Call; body: unknown; raw: ArrayBuffer }> {
  const query = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)]),
  ).toString();
  const url = `${BASE_URL}${path}${query ? `?${query}` : ""}`;
  const started = performance.now();
  const res = await fetch(url, {
    headers: { Accept: accept, Authorization: auth },
  });
  const raw = await res.arrayBuffer();
  const ms = Math.round(performance.now() - started);
  const call: Call = {
    name,
    path: `${path}${query ? `?${query}` : ""}`,
    status: res.status,
    ms,
    bytes: raw.byteLength,
    limitHeaders: limitHeaders(res.headers),
  };
  let body: unknown = null;
  const text = new TextDecoder().decode(raw);
  if (!res.ok) call.errorBody = text.slice(0, 500);
  else if (accept === "application/json" && text) body = JSON.parse(text);
  appendFileSync(CALLS_FILE, `${JSON.stringify(call)}\n`);
  if (save && res.ok && body !== null) {
    writeFileSync(`${OUT}json/${name}.json`, JSON.stringify(body, null, 2));
  }
  console.log(
    `${String(call.status).padEnd(4)} ${String(ms).padStart(5)}ms ${String(call.bytes).padStart(8)}B  ${name}` +
      (call.errorBody ? `  ! ${call.errorBody.slice(0, 160)}` : "") +
      (Object.keys(call.limitHeaders).length
        ? `  ${JSON.stringify(call.limitHeaders)}`
        : ""),
  );
  return { call, body, raw };
}

const get = (
  name: string,
  path: string,
  params?: Record<string, string | number>,
) => request(name, path, params);

// ---- Probes ---------------------------------------------------------------

async function probeWellness() {
  const y = daysAgo(1);
  const w = daysAgo(7);
  await get("profile-settings", "/userprofile-service/userprofile/settings");
  await get("heart-rate-zones", "/biometric-service/heartRateZones/v2");
  await get("daily-summaries-7d", "/usersummary-service/v2/dailysummaries", {
    startDate: w,
    endDate: y,
  });
  await get("daily-heart-rate", "/wellness-service/wellness/dailyHeartRate", {
    date: y,
  });
  await get("sleep-daily", "/sleep-service/sleep/dailySleep", { date: y });
  await get(
    "sleep-summaries-7d",
    "/sleep-service/sleep/dailySleepSummariesByDate",
    { startDate: w, endDate: y },
  );
  await get("hrv-daily", `/hrv-service/hrv/${y}`);
  await get("hrv-summaries-7d", `/hrv-service/hrv/daily/${w}/${y}`);
  await get(
    "body-battery-7d",
    "/wellness-service/wellness/bodyBattery/reports/daily",
    { startDate: w, endDate: y },
  );
  await get(
    "vo2max-30d",
    `/metrics-service/metrics/maxmet/daily/${daysAgo(30)}/${y}`,
  );
  await get("stress-7d", `/usersummary-service/stats/stress/daily/${w}/${y}`);
  await get("fitness-age", `/fitnessage-service/fitnessage/v2/${y}`);
  await get(
    "wellness-activity-summaries-7d",
    `/wellnessactivity-service/activity/summary/range/${w}/${y}`,
  );
  await get(
    "spo2-daily",
    `/wellness-service/wellness/daily/spo2acclimation/${y}`,
  );

  // Not in Garmin's client: do Garmin Connect's own paths for these work with a Personal API token?
  await get(
    "x-training-readiness",
    `/metrics-service/metrics/trainingreadiness/${y}`,
  );
  await get(
    "x-training-status",
    `/metrics-service/metrics/trainingstatus/aggregated/${y}`,
  );
  await get(
    "x-acute-training-load",
    `/metrics-service/metrics/trainingloadbalance/latest/${y}`,
  );
  await get("x-endurance-score", "/metrics-service/metrics/endurancescore", {
    calendarDate: y,
  });
}

type ActivitySummary = {
  activityId: number;
  startTimeLocal?: string;
  activityType?: { typeKey?: string };
};

async function probeActivities() {
  await get(
    "activity-types",
    "/activity-service/activity/activityTypes/simple",
  );
  const { body } = await get(
    "activities-search-100",
    "/activitylist-service/activities/search/activities",
    {
      start: 0,
      limit: 100,
    },
  );
  const list = (body ?? []) as ActivitySummary[];
  const typeCounts: Record<string, number> = {};
  for (const a of list) {
    const t = a.activityType?.typeKey ?? "?";
    typeCounts[t] = (typeCounts[t] ?? 0) + 1;
  }
  console.log("activity types in latest 100:", JSON.stringify(typeCounts));

  const run = list.find((a) => a.activityType?.typeKey === "running");
  const strength = list.find(
    (a) => a.activityType?.typeKey === "strength_training",
  );
  for (const [label, a] of [
    ["run", run],
    ["strength", strength],
  ] as const) {
    if (!a) {
      console.log(`no ${label} in latest 100`);
      continue;
    }
    const id = a.activityId;
    await get(`activity-${label}`, `/activity-service/activity/${id}`);
    await get(
      `activity-${label}-workouts`,
      `/activity-service/activity/${id}/workouts`,
    );
    // Not in Garmin's client: Garmin Connect's own detail paths.
    await get(
      `x-activity-${label}-details`,
      `/activity-service/activity/${id}/details`,
    );
    await get(
      `x-activity-${label}-splits`,
      `/activity-service/activity/${id}/splits`,
    );
    await get(
      `x-activity-${label}-exercise-sets`,
      `/activity-service/activity/${id}/exerciseSets`,
    );
    const { call, raw } = await request(
      `download-${label}`,
      `/download-service/files/activity/${id}`,
      {},
      {
        accept:
          "application/zip, application/x-zip-compressed, application/octet-stream",
        save: false,
      },
    );
    if (call.status === 200)
      writeFileSync(`${OUT}fit/${label}.zip`, Buffer.from(raw));
  }
}

async function probeHistory() {
  // Activities: binary-search the offset of the oldest activity (limit=1, newest first).
  const search = "/activitylist-service/activities/search/activities";
  let lo = 0;
  let hi = 1;
  const exists = async (start: number) => {
    const { body } = await request(
      `history-offset-${start}`,
      search,
      { start, limit: 1 },
      { save: false },
    );
    return Array.isArray(body) && body.length > 0;
  };
  while (await exists(hi)) {
    lo = hi;
    hi *= 2;
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (await exists(mid)) lo = mid;
    else hi = mid;
  }
  const { body } = await request("history-oldest-activity", search, {
    start: lo,
    limit: 1,
  });
  const oldest = (body as ActivitySummary[])[0];
  console.log(
    `total activities ≈ ${lo + 1}; oldest starts ${oldest?.startTimeLocal}`,
  );

  // Largest page size accepted.
  for (const limit of [200, 500, 1000, 5000]) {
    const { body: page } = await request(
      `activities-limit-${limit}`,
      search,
      { start: 0, limit },
      { save: false },
    );
    console.log(
      `limit ${limit} → ${Array.isArray(page) ? page.length : "?"} activities`,
    );
  }

  // Wellness depth: one-week windows of sleep and HRV, 1–10 years back.
  for (const years of [1, 2, 3, 5, 10]) {
    const end = daysAgo(365 * years);
    const start = daysAgo(365 * years + 6);
    await get(
      `history-sleep-${years}y`,
      "/sleep-service/sleep/dailySleepSummariesByDate",
      { startDate: start, endDate: end },
    );
    await get(
      `history-hrv-${years}y`,
      `/hrv-service/hrv/daily/${start}/${end}`,
    );
    await get(
      `history-summaries-${years}y`,
      "/usersummary-service/v2/dailysummaries",
      { startDate: start, endDate: end },
    );
  }
}

async function probeEarliest() {
  // The account's first activity is 2026-06-17: is wellness from that week still served?
  const [s, e] = ["2026-06-17", "2026-06-23"];
  await get(
    "earliest-sleep",
    "/sleep-service/sleep/dailySleepSummariesByDate",
    { startDate: s, endDate: e },
  );
  await get("earliest-hrv", `/hrv-service/hrv/daily/${s}/${e}`);
  await get("earliest-summaries", "/usersummary-service/v2/dailysummaries", {
    startDate: s,
    endDate: e,
  });
  await get(
    "earliest-body-battery",
    "/wellness-service/wellness/bodyBattery/reports/daily",
    { startDate: s, endDate: e },
  );
  await get(
    "earliest-activities",
    "/activitylist-service/activities/search/activities",
    { startDate: s, endDate: e, start: 0, limit: 20 },
  );
}

async function probeRanges() {
  const y = daysAgo(1);
  const endpoints: [
    string,
    (start: string, end: string) => [string, Record<string, string>?],
  ][] = [
    [
      "daily-summaries",
      (s, e) => [
        "/usersummary-service/v2/dailysummaries",
        { startDate: s, endDate: e },
      ],
    ],
    [
      "sleep-summaries",
      (s, e) => [
        "/sleep-service/sleep/dailySleepSummariesByDate",
        { startDate: s, endDate: e },
      ],
    ],
    ["hrv-summaries", (s, e) => [`/hrv-service/hrv/daily/${s}/${e}`]],
    [
      "body-battery",
      (s, e) => [
        "/wellness-service/wellness/bodyBattery/reports/daily",
        { startDate: s, endDate: e },
      ],
    ],
    ["vo2max", (s, e) => [`/metrics-service/metrics/maxmet/daily/${s}/${e}`]],
    ["stress", (s, e) => [`/usersummary-service/stats/stress/daily/${s}/${e}`]],
    [
      "wellness-activity",
      (s, e) => [`/wellnessactivity-service/activity/summary/range/${s}/${e}`],
    ],
    [
      "activities-search",
      (s, e) => [
        "/activitylist-service/activities/search/activities",
        { startDate: s, endDate: e, start: "0", limit: "1000" },
      ],
    ],
  ];
  for (const [name, build] of endpoints) {
    for (const days of [28, 31, 32, 90, 366]) {
      const [path, params] = build(daysAgo(days), y);
      await request(`range-${name}-${days}d`, path, params ?? {}, {
        save: false,
      });
    }
  }
}

async function probeRefine() {
  const y = daysAgo(1);
  // Largest accepted sleep-summary range (32 days OK, 90 rejected).
  let ok = 32;
  let bad = 90;
  while (bad - ok > 1) {
    const mid = Math.floor((ok + bad) / 2);
    const { call } = await request(
      `refine-sleep-${mid}d`,
      "/sleep-service/sleep/dailySleepSummariesByDate",
      { startDate: daysAgo(mid), endDate: y },
      { save: false },
    );
    if (call.status === 200) ok = mid;
    else bad = mid;
  }
  // daysAgo(n)..daysAgo(1) spans n calendar days inclusive.
  console.log(
    `sleep summaries: largest accepted range ${ok} calendar days inclusive`,
  );
  for (const n of [29, 30]) {
    await request(
      `refine-stress-${n}d`,
      `/usersummary-service/stats/stress/daily/${daysAgo(n)}/${y}`,
      {},
      { save: false },
    );
  }

  // Are long ranges silently capped? Count the days actually returned.
  const days = (b: unknown) => {
    const arr = Array.isArray(b)
      ? b
      : ((b as { data?: unknown[]; hrvSummaries?: unknown[] }).data ??
        (b as { hrvSummaries?: unknown[] }).hrvSummaries ??
        []);
    const dates = arr
      .map(
        (x) =>
          (x as { calendarDate?: string; generic?: { calendarDate?: string } })
            .calendarDate ??
          (x as { generic?: { calendarDate?: string } }).generic?.calendarDate,
      )
      .filter(Boolean)
      .sort();
    return `${arr.length} entries, ${dates[0]} → ${dates.at(-1)}`;
  };
  const since = "2026-06-17";
  const { body: ds } = await request(
    "refine-daily-summaries-since-june",
    "/usersummary-service/v2/dailysummaries",
    { startDate: since, endDate: y },
    { save: false },
  );
  console.log("daily summaries since June:", days(ds));
  const { body: hrv } = await request(
    "refine-hrv-since-june",
    `/hrv-service/hrv/daily/${since}/${y}`,
    {},
    { save: false },
  );
  console.log("hrv since June:", days(hrv));
  const { body: vo2 } = await request(
    "refine-vo2max-since-june",
    `/metrics-service/metrics/maxmet/daily/${since}/${y}`,
    {},
    { save: false },
  );
  console.log("vo2max since June:", days(vo2));
  const { body: acts } = await request(
    "refine-activities-default-limit",
    "/activitylist-service/activities/search/activities",
    { startDate: since, endDate: y },
    { save: false },
  );
  console.log(
    "activities search with no start/limit:",
    Array.isArray(acts) ? acts.length : acts,
  );
}

async function probeDateFilter() {
  // Does activity search's startDate/endDate narrow results, or only accept them?
  const start = daysAgo(28);
  const { body } = await request(
    "date-filter-28d",
    "/activitylist-service/activities/search/activities",
    { startDate: start, endDate: daysAgo(1), start: 0, limit: 1000 },
    { save: false },
  );
  const list = (body ?? []) as ActivitySummary[];
  const dates = list.map((a) => a.startTimeLocal?.slice(0, 10) ?? "?").sort();
  const outside = dates.filter((d) => d < start).length;
  console.log(
    `28-day search: ${list.length} activities, ${dates[0]} → ${dates.at(-1)}, ${outside} before ${start}`,
  );
}

async function probeDetailsResolution() {
  // /details returned ~272 of 8923 points by default. Does Garmin Connect's maxChartSize work here?
  const search = await get(
    "details-latest-run",
    "/activitylist-service/activities/search/activities",
    {
      start: 0,
      limit: 1,
      activityType: "running",
    },
  );
  const id = (search.body as ActivitySummary[])[0]?.activityId;
  for (const size of [2000, 100_000]) {
    const { body } = await request(
      `details-max-${size}`,
      `/activity-service/activity/${id}/details`,
      { maxChartSize: size },
      { save: false },
    );
    const d = body as {
      metricsCount?: number;
      totalMetricsCount?: number;
    } | null;
    console.log(
      `maxChartSize=${size}: ${d?.metricsCount} of ${d?.totalMetricsCount} points`,
    );
  }
}

async function probeAuthErrors() {
  const [h, p] = bearer.split(".");
  await request(
    "auth-tampered-token",
    "/userprofile-service/userprofile/settings",
    {},
    {
      auth: `Bearer ${h}.${p}.invalidsignature`,
      save: false,
    },
  );
  await request(
    "auth-no-token",
    "/userprofile-service/userprofile/settings",
    {},
    { auth: "", save: false },
  );
}

async function probeExpired() {
  // Run after the cached token's exp (see out/token-report.json) to see the expired-token error.
  const cached = JSON.parse(readFileSync(TOKEN_FILE, "utf8")) as {
    token: string;
    exp: number;
  };
  console.log(
    `cached token exp ${new Date(cached.exp * 1000).toISOString()}, now ${new Date().toISOString()}`,
  );
  await request(
    "auth-expired-token",
    "/userprofile-service/userprofile/settings",
    {},
    {
      auth: `Bearer ${cached.token}`,
      save: false,
    },
  );
}

async function probeBurst() {
  // 30 back-to-back cheap calls: look for 429s or rate-limit headers.
  for (let i = 0; i < 30; i++) {
    await request(
      `burst-${i}`,
      "/userprofile-service/userprofile/settings",
      {},
      { save: false },
    );
  }
}

// ---- Main -----------------------------------------------------------------

const sections: Record<string, () => Promise<void>> = {
  wellness: probeWellness,
  activities: probeActivities,
  history: probeHistory,
  earliest: probeEarliest,
  ranges: probeRanges,
  refine: probeRefine,
  details: probeDetailsResolution,
  "date-filter": probeDateFilter,
  auth: probeAuthErrors,
  burst: probeBurst,
};

// `expired` must only be run on its own: other sections replace the cached token.
const wanted = process.argv.slice(2);
if (wanted.join() === "expired") {
  await probeExpired();
  process.exit(0);
}
bearer = await obtainToken();
for (const [name, run] of Object.entries(sections)) {
  if (wanted.length && !wanted.includes(name)) continue;
  console.log(`\n== ${name} ==`);
  await run();
}
