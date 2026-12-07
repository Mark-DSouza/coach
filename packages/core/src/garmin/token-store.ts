/** A Garmin bearer token and when it expires. */
export interface GarminToken {
  accessToken: string;
  /** Epoch milliseconds, read from the JWT's `exp` claim. */
  expiresAt: number;
}

/** Where GarminClient caches its bearer token: KV in the Worker, memory in tests. */
export interface TokenStore {
  get(): Promise<GarminToken | undefined>;
  set(token: GarminToken): Promise<void>;
}

export class MemoryTokenStore implements TokenStore {
  private token: GarminToken | undefined;

  constructor(token?: GarminToken) {
    this.token = token;
  }

  async get(): Promise<GarminToken | undefined> {
    return this.token;
  }

  async set(token: GarminToken): Promise<void> {
    this.token = token;
  }
}
