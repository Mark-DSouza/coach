// The Dashboard's /api contract (served by apps/worker/src/api). Types only, so the Dashboard can
// `import type` them; the Worker decides HTTP statuses.
import type { GarminErrorCode } from "./garmin/errors";
import type { Units } from "./summary/units";

/**
 * The body of every /api error. `garmin` errors carry the GarminErrorCode so the Dashboard can
 * say what went wrong (rate limited, key expired, Garmin down) instead of drawing an empty chart.
 */
export type ApiErrorBody =
  | { error: "bad_request" | "not_found" | "unauthorized"; message?: string }
  | {
      error: "garmin";
      code: GarminErrorCode;
      message: string;
      retryAfterSeconds?: number;
    };

/** GET /api/status: what the Dashboard needs before it shows any data. */
export interface DashboardStatus {
  /** The Athlete Profile's units setting; each device can override it. */
  units: Units;
  garminKey: {
    /** `YYYY-MM-DD`, or null when GARMIN_PERSONAL_API_KEY_EXPIRES_ON isn't set. */
    expiresOn: string | null;
    /** Whole days from today (UTC) to the expiry date; negative once it has passed. */
    daysLeft: number | null;
  };
}
