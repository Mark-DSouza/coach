import { env, exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import { signedInBrowser } from "./dashboard-helpers";
import { ORIGIN, browse } from "./helpers";

const PROFILE_KEY = "profile/athlete-profile.md";

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await env.PROFILE_BUCKET.delete(PROFILE_KEY);
});

interface Status {
  units: string;
  garminKey: { expiresOn: string | null; daysLeft: number | null };
}

async function status(): Promise<Status> {
  const response = await browse(await signedInBrowser(), "/api/status");
  expect(response.status).toBe(200);
  return response.json<Status>();
}

describe("GET /api/status", () => {
  it("needs a Dashboard session", async () => {
    const response = await exports.default.fetch(`${ORIGIN}/api/status`);

    expect(response.status).toBe(401);
  });

  // GARMIN_PERSONAL_API_KEY_EXPIRES_ON is 2027-01-15 in vitest.config.ts.
  it("says when the Garmin key expires and how many days are left", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 20, 18) });

    expect((await status()).garminKey).toEqual({
      expiresOn: "2027-01-15",
      daysLeft: 26,
    });
  });

  it("counts an expired key's days as negative", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2027, 0, 17, 9) });

    expect((await status()).garminKey.daysLeft).toBe(-2);
  });

  it("defaults units to metric when there is no Athlete Profile", async () => {
    expect((await status()).units).toBe("metric");
  });

  it("takes units from the Athlete Profile", async () => {
    await env.PROFILE_BUCKET.put(
      PROFILE_KEY,
      "---\ngoal_race: Berlin Marathon\nunits: imperial\n---\n\n# Athlete Profile\n",
    );

    expect((await status()).units).toBe("imperial");
  });

  it("ignores a units setting outside the frontmatter", async () => {
    await env.PROFILE_BUCKET.put(
      PROFILE_KEY,
      "---\ngoal_race: Berlin\n---\n\nunits: imperial\n",
    );

    expect((await status()).units).toBe("metric");
  });
});
