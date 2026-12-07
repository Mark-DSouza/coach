/**
 * Why a Garmin call failed:
 * - `auth`: the API key is invalid or expired. The Athlete must issue a new one.
 * - `rate-limited`: Garmin answered 429. `retryAfterSeconds` says when to retry, if Garmin said.
 * - `unavailable`: Garmin is down or unreachable (5xx or a network error).
 * - `request`: Garmin rejected the request (another 4xx), e.g. a range too long for the endpoint.
 */
export type GarminErrorCode =
  "auth" | "rate-limited" | "unavailable" | "request";

export class GarminError extends Error {
  override readonly name = "GarminError";
  readonly code: GarminErrorCode;
  /** HTTP status, when Garmin answered. */
  readonly status: number | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(
    code: GarminErrorCode,
    message: string,
    details: {
      status?: number;
      retryAfterSeconds?: number;
      cause?: unknown;
    } = {},
  ) {
    super(message, { cause: details.cause });
    this.code = code;
    this.status = details.status;
    this.retryAfterSeconds = details.retryAfterSeconds;
  }
}
