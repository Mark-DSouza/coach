import {
  GarminError,
  garminErrorMessage,
  type ApiErrorBody,
  type GarminErrorCode,
} from "@coach/core";
import { BadRequest } from "./range";

/**
 * The HTTP status for each Garmin failure. Garmin key problems are 502, never 401: 401 means
 * "sign in to the Dashboard". The wording comes from core's describeGarminError.
 */
const GARMIN_STATUS: Record<GarminErrorCode, number> = {
  "rate-limited": 429,
  auth: 502,
  unavailable: 503,
  request: 502,
};

export function errorResponse(body: ApiErrorBody, status: number): Response {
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
        message: garminErrorMessage(error.code, error.retryAfterSeconds),
        ...(error.retryAfterSeconds === undefined
          ? {}
          : { retryAfterSeconds: error.retryAfterSeconds }),
      },
      GARMIN_STATUS[error.code],
    );
  }
  throw error;
}
