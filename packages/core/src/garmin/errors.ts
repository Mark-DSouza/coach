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

/** What to tell the Athlete (and the Coach) about a failed Garmin call. */
export interface GarminProblem {
  title: string;
  detail: string;
}

function minutes(seconds: number): string {
  const n = Math.max(1, Math.ceil(seconds / 60));
  return n === 1 ? "1 minute" : `${String(n)} minutes`;
}

/**
 * The one wording for each GarminErrorCode, used by the Dashboard and the Coach alike.
 * HTTP statuses are the Worker's business, not this.
 */
export function describeGarminError(
  code: GarminErrorCode,
  retryAfterSeconds?: number,
): GarminProblem {
  switch (code) {
    case "rate-limited":
      return {
        title: "Garmin is rate limiting requests",
        detail:
          retryAfterSeconds === undefined
            ? "Try again in a few minutes."
            : `Try again in about ${minutes(retryAfterSeconds)}.`,
      };
    case "auth":
      return {
        title: "Garmin no longer accepts the Personal API key",
        detail:
          "It has probably expired. Create a new Personal API key in Garmin Connect and update the Worker's secret.",
      };
    case "unavailable":
      return {
        title: "Garmin is unavailable",
        detail: "Garmin is down or not answering. Try again later.",
      };
    case "request":
      return {
        title: "Garmin couldn't answer that request",
        detail: "Try a shorter date range.",
      };
  }
}

/** `describeGarminError` as plain text: "<title>. <detail>". */
export function garminErrorMessage(
  code: GarminErrorCode,
  retryAfterSeconds?: number,
): string {
  const { title, detail } = describeGarminError(code, retryAfterSeconds);
  return `${title}. ${detail}`;
}
