import { isCalendarDate, type DashboardStatus } from "@coach/core";
import { readProfile } from "../profile";
import { todayUtc } from "./range";

const DAY_MS = 86_400_000;

function garminKey(
  expiresOn: string | undefined,
): DashboardStatus["garminKey"] {
  const expiry = expiresOn?.trim() ?? "";
  if (!isCalendarDate(expiry)) return { expiresOn: null, daysLeft: null };
  return {
    expiresOn: expiry,
    daysLeft: Math.round(
      (Date.parse(expiry) - Date.parse(todayUtc())) / DAY_MS,
    ),
  };
}

/** GET /api/status: the units default and the Garmin key's expiry. */
export async function status(env: Env): Promise<DashboardStatus> {
  return {
    units: (await readProfile(env)).units,
    garminKey: garminKey(env.GARMIN_PERSONAL_API_KEY_EXPIRES_ON),
  };
}
