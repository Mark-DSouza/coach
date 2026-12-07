// The Worker's GarminClient: the Personal API key from secrets, the bearer token cached in KV.
import { GarminClient, type GarminToken, type TokenStore } from "@coach/core";

const TOKEN_KEY = "garmin:token";
/** KV's shortest allowed TTL. */
const MIN_TTL_SECONDS = 60;

export class KvTokenStore implements TokenStore {
  constructor(private readonly kv: KVNamespace) {}

  async get(): Promise<GarminToken | undefined> {
    return (await this.kv.get<GarminToken>(TOKEN_KEY, "json")) ?? undefined;
  }

  async set(token: GarminToken): Promise<void> {
    const ttl = Math.floor((token.expiresAt - Date.now()) / 1000);
    // A token too short-lived for KV is used for this request only.
    if (ttl < MIN_TTL_SECONDS) return;
    await this.kv.put(TOKEN_KEY, JSON.stringify(token), {
      expirationTtl: ttl,
    });
  }
}

export function garminClient(env: Env): GarminClient {
  return new GarminClient({
    apiKey: env.GARMIN_PERSONAL_API_KEY,
    // Not the bare global: it must be called unbound, and late-bound so tests can intercept it.
    fetch: (url, init) => fetch(url, init),
    tokenStore: new KvTokenStore(env.OAUTH_KV),
  });
}
