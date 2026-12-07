// The Dashboard's client for the Worker's /api. The session cookie goes along automatically
// (same origin); a 401 means it is missing or expired, so the Athlete is sent to sign in.

/** core's GarminErrorCode, as the Worker passes it on. */
export type GarminErrorCode =
  "auth" | "rate-limited" | "unavailable" | "request";

/** The JSON body of an /api error (apps/worker/src/api/errors.ts). */
export type ApiErrorBody =
  | { error: "bad_request" | "not_found" | "unauthorized"; message?: string }
  | {
      error: "garmin";
      code: GarminErrorCode;
      message: string;
      retryAfterSeconds?: number;
    };

/** An /api request that failed. `status` 0 means the Worker couldn't be reached. */
export class ApiError extends Error {
  override readonly name = "ApiError";

  constructor(
    readonly status: number,
    readonly body: ApiErrorBody | undefined,
    options?: { cause?: unknown },
  ) {
    super(body?.message ?? `Request failed (${status})`, options);
  }

  get unauthorized(): boolean {
    return this.status === 401;
  }
}

export interface Api {
  /** GETs an /api path and returns its JSON, or throws an ApiError. */
  get<T>(path: string): Promise<T>;
}

export interface ApiOptions {
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  /** Called on 401. Defaults to the Worker's Google sign-in, which comes back to `/`. */
  onUnauthorized?: () => void;
}

export function signIn(): void {
  window.location.assign("/login");
}

export function createApi({
  fetch = (input, init) => globalThis.fetch(input, init),
  onUnauthorized = signIn,
}: ApiOptions = {}): Api {
  return {
    async get<T>(path: string): Promise<T> {
      let response: Response;
      try {
        response = await fetch(path, {
          headers: { Accept: "application/json" },
          credentials: "same-origin",
        });
      } catch (cause) {
        throw new ApiError(0, undefined, { cause });
      }
      if (response.ok) return (await response.json()) as T;

      if (response.status === 401) onUnauthorized();
      const body = (await response.json().catch(() => undefined)) as
        ApiErrorBody | undefined;
      throw new ApiError(response.status, body);
    },
  };
}
