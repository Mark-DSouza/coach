import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import "../src/index";
import { ORIGIN } from "./helpers";

describe("the Dashboard as an installable PWA", () => {
  it("serves the web app manifest", async () => {
    const response = await exports.default.fetch(
      `${ORIGIN}/manifest.webmanifest`,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      name: "Coach",
      display: "standalone",
      start_url: "/",
    });
  });

  it("serves the service worker", async () => {
    const response = await exports.default.fetch(`${ORIGIN}/sw.js`);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/javascript/);
  });

  it("serves the app shell for a view's URL", async () => {
    const response = await exports.default.fetch(`${ORIGIN}/running`);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('<div id="root">');
  });

  it("leaves unknown /api paths to the Worker", async () => {
    const response = await exports.default.fetch(`${ORIGIN}/api/nope`);

    expect(response.status).toBe(401);
  });
});
