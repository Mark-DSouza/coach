// Builds the Garmin client from the Worker's secrets, caching the bearer token in KV.
import { GarminClient, type GarminToken, type TokenStore } from "@coach/core";

const TOKEN_KEY = "garmin/token";

type GarminEnv = Pick<Env, "GARMIN_PERSONAL_API_KEY" | "OAUTH_KV">;

export class KvTokenStore implements TokenStore {
  constructor(private readonly kv: KVNamespace) {}

  async get(): Promise<GarminToken | undefined> {
    return (await this.kv.get<GarminToken>(TOKEN_KEY, "json")) ?? undefined;
  }

  async set(token: GarminToken): Promise<void> {
    // Let KV drop it once it has expired (KV needs at least 60 s ahead).
    const expiration = Math.max(
      Math.floor(token.expiresAt / 1000),
      Math.floor(Date.now() / 1000) + 60,
    );
    await this.kv.put(TOKEN_KEY, JSON.stringify(token), { expiration });
  }
}

export function garminClient(env: GarminEnv): GarminClient {
  return new GarminClient({
    apiKey: env.GARMIN_PERSONAL_API_KEY,
    fetch: (url, init) => fetch(url, init),
    tokenStore: new KvTokenStore(env.OAUTH_KV),
  });
}
