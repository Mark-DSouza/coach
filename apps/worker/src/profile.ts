// The Athlete Profile (GLOSSARY.md), stored as markdown in R2. R2 has no object versioning, so
// every update also writes a dated copy under profile/history/.
import type { Units } from "@coach/core";
import template from "../../../profile/athlete-profile.example.md";

export const PROFILE_KEY = "profile/athlete-profile.md";
export const HISTORY_PREFIX = "profile/history/";

type ProfileEnv = Pick<Env, "PROFILE_BUCKET">;

export interface Profile {
  markdown: string;
  units: Units;
  /** True when nothing is stored yet and this is the template from the repo. */
  isTemplate: boolean;
}

/** One exact text replacement: `find` must occur exactly once in the profile. */
export interface ProfileEdit {
  find: string;
  replace: string;
}

export class ProfileEditError extends Error {
  override readonly name = "ProfileEditError";
}

/** The stored Athlete Profile, or the repo template (units metric) when none is stored yet. */
export async function readProfile(env: ProfileEnv): Promise<Profile> {
  const stored = await env.PROFILE_BUCKET.get(PROFILE_KEY);
  const markdown = stored ? await stored.text() : template;
  return { markdown, units: unitsOf(markdown), isTemplate: !stored };
}

/**
 * Applies `edits` in order and stores the result as the current profile and as a dated copy
 * (`profile/history/<ISO timestamp>.md`). Nothing is written if any edit fails.
 */
export async function updateProfile(
  env: ProfileEnv,
  edits: readonly ProfileEdit[],
  now: Date = new Date(),
): Promise<Profile & { historyKey: string }> {
  const current = await readProfile(env);
  let markdown = current.markdown;
  for (const { find, replace } of edits) {
    const count = markdown.split(find).length - 1;
    if (find === "" || count !== 1) {
      throw new ProfileEditError(
        `The text to replace must occur exactly once in the Athlete Profile; ${JSON.stringify(find)} occurs ${String(count)} times.`,
      );
    }
    markdown = markdown.replace(find, () => replace);
  }
  const declared = declaredUnits(markdown);
  if (
    declared !== undefined &&
    declared !== "metric" &&
    declared !== "imperial"
  ) {
    throw new ProfileEditError(
      `units must be "metric" or "imperial", not ${JSON.stringify(declared)}.`,
    );
  }

  const historyKey = `${HISTORY_PREFIX}${now.toISOString()}.md`;
  const options = {
    httpMetadata: { contentType: "text/markdown; charset=utf-8" },
  };
  await env.PROFILE_BUCKET.put(historyKey, markdown, options);
  await env.PROFILE_BUCKET.put(PROFILE_KEY, markdown, options);
  return { markdown, units: unitsOf(markdown), isTemplate: false, historyKey };
}

/** `units` from the YAML frontmatter; metric unless it says imperial. */
export function unitsOf(markdown: string): Units {
  return declaredUnits(markdown) === "imperial" ? "imperial" : "metric";
}

function declaredUnits(markdown: string): string | undefined {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1];
  const value = frontmatter && /^units:[ \t]*(.*)$/m.exec(frontmatter)?.[1];
  return value
    ? value
        .replace(/#.*$/, "")
        .trim()
        .replace(/^["']|["']$/g, "")
    : undefined;
}
