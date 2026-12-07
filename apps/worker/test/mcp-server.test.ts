import { LOAD_RATIO_BANDS } from "@coach/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import { athleteMcpToken } from "./helpers";
import { callJson, connectMcp, worker } from "./mcp-client";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the Coach at /mcp, as Claude's connector sees it", () => {
  it("offers the Coach's tools and puts the Coaching Principles in its instructions", async () => {
    const client = await connectMcp(worker, await athleteMcpToken());

    const { tools } = await client.listTools();

    expect(tools.map((t) => t.name).sort()).toEqual([
      "get_activity",
      "get_profile",
      "get_training_summary",
      "get_wellness",
      "list_activities",
      "update_profile",
    ]);
    const instructions = client.getInstructions() ?? "";
    expect(instructions).toContain("# Coaching Principles");
    expect(instructions).toMatch(/80\/20/);
    expect(instructions).toMatch(/Load Ratio/);
    // The Dashboard draws core's Load Ratio bands; the Coach must read the same ones.
    const { steadyLow, risingFast, rampingTooFast } = LOAD_RATIO_BANDS;
    expect(instructions).toContain(`About ${steadyLow} to ${risingFast}`);
    expect(instructions).toContain(`Above ${risingFast}, load is rising fast`);
    expect(instructions).toContain(`Above ${rampingTooFast}, recommend`);
  });

  it("reads the Athlete Profile from R2", async () => {
    const client = await connectMcp(worker, await athleteMcpToken());

    const { body } = await callJson<{ units: string; markdown: string }>(
      client,
      "get_profile",
    );

    expect(body.units).toBe("metric");
    expect(body.markdown).toContain("# Athlete Profile");
  });
});
