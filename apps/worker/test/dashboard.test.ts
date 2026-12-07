import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import "../src/index";
import { ORIGIN } from "./helpers";

describe("Dashboard static assets", () => {
  it("serves the apps/web build at /", async () => {
    const response = await exports.default.fetch(`${ORIGIN}/`);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/^text\/html/);
    expect(await response.text()).toContain("<title>Coach</title>");
  });
});
