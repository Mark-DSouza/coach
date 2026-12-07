import type { Units } from "@coach/core";
import { readProfile } from "../profile";

/** What the Dashboard needs before it shows any data: units default and the Garmin key's expiry. */
export interface Status {
  /** The Athlete Profile's units setting; each device can override it. */
  units: Units;
  garminKey: {
    /** `YYYY-MM-DD`, or null when GARMIN_PERSONAL_API_KEY_EXPIRES_ON isn't set. */
    expiresOn: string | null;
    /** Whole days from today (UTC) to the expiry date; negative once it has passed. */
    daysLeft: number | null;
  };
}

const DAY_MS = 86_400_000;

function garminKey(expiresOn: string | undefined): Status["garminKey"] {
  const expiry = expiresOn?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || Number.isNaN(Date.parse(expiry))) {
    return { expiresOn: null, daysLeft: null };
  }
  const today = new Date().toISOString().slice(0, 10);
  return {
    expiresOn: expiry,
    daysLeft: Math.round((Date.parse(expiry) - Date.parse(today)) / DAY_MS),
  };
}

export async function status(env: Env): Promise<Status> {
  return {
    units: (await readProfile(env)).units,
    garminKey: garminKey(env.GARMIN_PERSONAL_API_KEY_EXPIRES_ON),
  };
}
