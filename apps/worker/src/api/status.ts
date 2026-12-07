import type { Units } from "@coach/core";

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

// Contract with #9: the current Athlete Profile lives at this R2 key, as Markdown with YAML
// frontmatter. Only `units` matters here, so a one-line read instead of a YAML parser.
const PROFILE_KEY = "profile/athlete-profile.md";
const DAY_MS = 86_400_000;

export async function profileUnits(env: Env): Promise<Units> {
  const object = await env.PROFILE_BUCKET.get(PROFILE_KEY);
  if (!object) return "metric";
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(await object.text());
  const units = /^units:\s*["']?(metric|imperial)["']?\s*$/m.exec(
    frontmatter?.[1] ?? "",
  );
  return units?.[1] === "imperial" ? "imperial" : "metric";
}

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
    units: await profileUnits(env),
    garminKey: garminKey(env.GARMIN_PERSONAL_API_KEY_EXPIRES_ON),
  };
}
