import { GarminError, type GarminErrorCode } from "@coach/core";
import { BadRequest } from "./range";

/**
 * The body of every /api error. `garmin` errors carry core's GarminErrorCode so the Dashboard can
 * say what went wrong (rate limited, key expired, Garmin down) instead of drawing an empty chart.
 * Garmin key problems are 502, never 401: 401 means "sign in to the Dashboard".
 */
export type ApiError =
  | { error: "bad_request" | "not_found" | "unauthorized"; message?: string }
  | {
      error: "garmin";
      code: GarminErrorCode;
      message: string;
      retryAfterSeconds?: number;
    };

const GARMIN_STATUS: Record<GarminErrorCode, number> = {
  "rate-limited": 429,
  auth: 502,
  unavailable: 503,
  request: 502,
};

export function errorResponse(body: ApiError, status: number): Response {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (body.error === "garmin" && body.retryAfterSeconds !== undefined) {
    headers.set("Retry-After", String(body.retryAfterSeconds));
  }
  return Response.json(body, { status, headers });
}

/** Turns what a handler threw into an /api error, or rethrows what isn't ours. */
export function apiErrorResponse(error: unknown): Response {
  if (error instanceof BadRequest) {
    return errorResponse({ error: "bad_request", message: error.message }, 400);
  }
  if (error instanceof GarminError) {
    if (error.code === "request" && error.status === 404) {
      return errorResponse({ error: "not_found" }, 404);
    }
    return errorResponse(
      {
        error: "garmin",
        code: error.code,
        message: error.message,
        ...(error.retryAfterSeconds === undefined
          ? {}
          : { retryAfterSeconds: error.retryAfterSeconds }),
      },
      GARMIN_STATUS[error.code],
    );
  }
  throw error;
}
