// Garmin Personal API client (docs/spikes/garmin-personal-api.md).
// `fetch` and the TokenStore are injected so core stays portable (ADR-0004).

import { unzipSync } from "fflate";
import type { Activity, DateRange, Wellness } from "../types";
import { chunkRange, datesIn } from "./dates";
import { GarminError } from "./errors";
import { readLaps, readSets } from "./fit";
import { toActivity, toWellness } from "./normalise";
import type { GarminToken, TokenStore } from "./token-store";

export const GARMIN_BASE_URL = "https://personal.connectapi.garmin.com";
/** Garmin tokens last 24 h; renew with an hour to spare, as Garmin's own client does. */
const REFRESH_MARGIN_MS = 3_600_000;
const TOKEN_PATH =
  "/personalapitoken-service/personal-api/personal-api-key/token";

/** The subset of the web `Response` that GarminClient uses. */
export interface FetchResponse {
  status: number;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** The subset of the web `fetch` that GarminClient uses. The global `fetch` satisfies it. */
export type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string> },
) => Promise<FetchResponse>;

export interface GarminClientOptions {
  /** The Athlete's Personal API key (`GARMIN_PERSONAL_API_KEY`). */
  apiKey: string;
  fetch: Fetch;
  tokenStore: TokenStore;
  /** Epoch-ms clock, for token expiry. Defaults to `Date.now`. */
  now?: () => number;
  baseUrl?: string;
  /** Activities requested per search page. Garmin's maximum is unknown; 1000 has always worked. */
  activityPageSize?: number;
}

type Query = Record<string, string | number>;

export class GarminClient {
  private readonly apiKey: string;
  private readonly fetch: Fetch;
  private readonly tokenStore: TokenStore;
  private readonly baseUrl: string;
  private readonly pageSize: number;
  private readonly now: () => number;
  private exchange: Promise<GarminToken> | undefined;

  constructor(options: GarminClientOptions) {
    this.apiKey = options.apiKey;
    this.fetch = options.fetch;
    this.tokenStore = options.tokenStore;
    this.baseUrl = options.baseUrl ?? GARMIN_BASE_URL;
    this.pageSize = options.activityPageSize ?? 1000;
    this.now = options.now ?? Date.now;
  }

  /** Activities that started on the range's days (Athlete's local dates), oldest last as Garmin returns them. */
  async listActivities(range: DateRange): Promise<Activity[]> {
    const raw: unknown[] = [];
    for (let start = 0; ; start += this.pageSize) {
      const page = await this.getJson(
        "/activitylist-service/activities/search/activities",
        {
          startDate: range.start,
          endDate: range.end,
          start,
          limit: this.pageSize,
        },
      );
      const items = Array.isArray(page) ? page : [];
      raw.push(...items);
      if (items.length < this.pageSize) break;
    }
    return raw.map(toActivity);
  }

  /**
   * One Wellness per day in the range, oldest first. Days Garmin has no data
   * for yet (e.g. before the watch syncs) are included with `undefined` fields.
   */
  async getWellness(range: DateRange): Promise<Wellness[]> {
    // Sleep summaries accept at most 32 days per call (the spike); 31 leaves a margin.
    const sleepChunks = chunkRange(range, 31);
    const [dailySummaries, hrvSummaries, ...sleepSummaries] = await Promise.all(
      [
        this.getJson("/usersummary-service/v2/dailysummaries", {
          startDate: range.start,
          endDate: range.end,
        }),
        this.getJson(`/hrv-service/hrv/daily/${range.start}/${range.end}`),
        ...sleepChunks.map((chunk) =>
          this.getJson("/sleep-service/sleep/dailySleepSummariesByDate", {
            startDate: chunk.start,
            endDate: chunk.end,
          }),
        ),
      ],
    );
    return toWellness(datesIn(range), {
      dailySummaries,
      hrvSummaries,
      sleepSummaries,
    });
  }

  /**
   * One Activity with its detail. A Run gets its laps and a Strength Session
   * its Sets, both read from the original .FIT file (one extra download).
   */
  async getActivity(id: number): Promise<Activity> {
    const activity = toActivity(
      await this.getJson(`/activity-service/activity/${id}`),
    );
    if (activity.kind === "other") return activity;
    const fit = await this.downloadFit(id);
    return activity.kind === "run"
      ? { ...activity, laps: readLaps(fit) }
      : { ...activity, sets: readSets(fit) };
  }

  /** The Activity's original .FIT file. Garmin serves it inside a zip. */
  private async downloadFit(id: number): Promise<Uint8Array> {
    const res = await this.get(
      `/download-service/files/activity/${id}`,
      {},
      "application/octet-stream",
    );
    const zip = new Uint8Array(await res.arrayBuffer());
    const entries = unzipSync(zip, {
      filter: (file) => file.name.toLowerCase().endsWith(".fit"),
    });
    const fit = Object.values(entries)[0];
    if (!fit) {
      throw new GarminError("request", `Activity ${id} has no .FIT file`);
    }
    return fit;
  }

  private async getJson(path: string, query: Query = {}): Promise<unknown> {
    const res = await this.get(path, query, "application/json");
    if (res.status === 204) return null;
    const text = await res.text();
    return text.trim() === "" ? null : JSON.parse(text);
  }

  private async get(
    path: string,
    query: Query,
    accept: string,
  ): Promise<FetchResponse> {
    const qs = Object.entries(query)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join("&");
    const url = `${this.baseUrl}${path}${qs ? `?${qs}` : ""}`;
    const send = (token: GarminToken) =>
      this.send(url, {
        method: "GET",
        headers: {
          Accept: accept,
          Authorization: `Bearer ${token.accessToken}`,
        },
      });

    const token = await this.token();
    let res = await send(token);
    if (res.status === 401) {
      // The token was revoked or expired early: get a new one and retry once.
      res = await send(await this.refreshToken(token));
    }
    if (res.status === 401 || res.status === 403) {
      throw new GarminError(
        "auth",
        "Garmin no longer accepts the API key. It may have expired; issue a new one.",
        { status: res.status },
      );
    }
    if (res.status >= 400) {
      throw new GarminError("request", `Garmin rejected ${path}`, {
        status: res.status,
      });
    }
    return res;
  }

  /** Fetches, turning network failures, rate limits and outages into GarminErrors. */
  private async send(
    url: string,
    init: Parameters<Fetch>[1],
  ): Promise<FetchResponse> {
    let res: FetchResponse;
    try {
      res = await this.fetch(url, init);
    } catch (cause) {
      throw new GarminError("unavailable", "Couldn't reach Garmin.", {
        cause,
      });
    }
    if (res.status === 429) {
      const retryAfterSeconds = parseRetryAfter(
        res.headers.get("Retry-After"),
        this.now(),
      );
      throw new GarminError(
        "rate-limited",
        "Garmin is rate limiting requests. Try again later.",
        {
          status: 429,
          ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
        },
      );
    }
    if (res.status >= 500) {
      throw new GarminError("unavailable", "Garmin is unavailable.", {
        status: res.status,
      });
    }
    return res;
  }

  /** A token with at least an hour left: the stored one, or a fresh exchange. */
  private async token(): Promise<GarminToken> {
    const stored = await this.tokenStore.get();
    if (stored && stored.expiresAt - this.now() > REFRESH_MARGIN_MS) {
      return stored;
    }
    return this.exchangeKey();
  }

  /** Replaces a token Garmin refused, unless a concurrent call already has. */
  private async refreshToken(refused: GarminToken): Promise<GarminToken> {
    const stored = await this.tokenStore.get();
    if (
      stored &&
      stored.accessToken !== refused.accessToken &&
      stored.expiresAt - this.now() > REFRESH_MARGIN_MS
    ) {
      return stored;
    }
    return this.exchangeKey();
  }

  /** Exchanges the API key for a bearer token. Concurrent callers share one exchange. */
  private exchangeKey(): Promise<GarminToken> {
    this.exchange ??= this.doExchangeKey().finally(() => {
      this.exchange = undefined;
    });
    return this.exchange;
  }

  private async doExchangeKey(): Promise<GarminToken> {
    const res = await this.send(`${this.baseUrl}${TOKEN_PATH}`, {
      method: "POST",
      headers: { Accept: "*/*", Authorization: `ApiKey ${this.apiKey}` },
    });
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      throw new GarminError(
        "auth",
        "Garmin rejected the API key: it is invalid or has expired. Issue a new one.",
        { status: res.status },
      );
    }
    const accessToken = (await res.text()).trim();
    // Without an `exp` claim, use the token for this call only.
    const token = {
      accessToken,
      expiresAt: jwtExpiry(accessToken) ?? this.now(),
    };
    await this.tokenStore.set(token);
    return token;
  }
}

/** `Retry-After` as seconds from now. It is either seconds or an HTTP date. */
function parseRetryAfter(
  header: string | null,
  now: number,
): number | undefined {
  if (header === null || header.trim() === "") return undefined;
  if (/^\d+$/.test(header.trim())) return Number(header.trim());
  const at = Date.parse(header);
  return Number.isNaN(at)
    ? undefined
    : Math.max(0, Math.round((at - now) / 1000));
}

/** Reads a JWT's `exp` claim as epoch ms. Garmin sends no `expires_in`. */
function jwtExpiry(jwt: string): number | undefined {
  try {
    const payload = jwt.split(".")[1] ?? "";
    const b64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const { atob } = globalThis as unknown as { atob(s: string): string };
    const claims: unknown = JSON.parse(atob(b64));
    const exp =
      typeof claims === "object" && claims !== null && "exp" in claims
        ? claims.exp
        : undefined;
    return typeof exp === "number" ? exp * 1000 : undefined;
  } catch {
    return undefined;
  }
}
