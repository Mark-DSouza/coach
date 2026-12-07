import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import {
  ATHLETE_EMAIL,
  CLAUDE_CALLBACK,
  CookieJar,
  ORIGIN,
  approveInBrowser,
  browse,
  claudeConnector,
} from "./helpers";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("/mcp as a Claude custom connector", () => {
  it("challenges a request without a token with 401 and the protected-resource metadata URL", async () => {
    const response = await exports.default.fetch(`${ORIGIN}/mcp`, {
      method: "POST",
    });

    expect(response.status).toBe(401);
    const challenge = response.headers.get("WWW-Authenticate") ?? "";
    expect(challenge).toMatch(/^Bearer /);
    expect(challenge).toContain(
      `resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp"`,
    );
  });

  it("publishes protected-resource metadata whose resource is exactly the connector URL", async () => {
    const response = await exports.default.fetch(
      `${ORIGIN}/.well-known/oauth-protected-resource/mcp`,
    );

    expect(response.status).toBe(200);
    const metadata = await response.json<{
      resource: string;
      authorization_servers: string[];
    }>();
    expect(metadata.resource).toBe(`${ORIGIN}/mcp`);
    expect(metadata.authorization_servers).toEqual([ORIGIN]);
  });

  it("advertises PKCE S256, Dynamic Client Registration and Client ID Metadata Documents", async () => {
    const response = await exports.default.fetch(
      `${ORIGIN}/.well-known/oauth-authorization-server`,
    );

    expect(response.status).toBe(200);
    const metadata = await response.json<Record<string, unknown>>();
    expect(metadata).toMatchObject({
      issuer: ORIGIN,
      authorization_endpoint: `${ORIGIN}/authorize`,
      token_endpoint: `${ORIGIN}/token`,
      registration_endpoint: `${ORIGIN}/register`,
      code_challenge_methods_supported: ["S256"],
      client_id_metadata_document_supported: true,
    });
  });

  it("gives Claude a token for /mcp once the allowlisted Athlete consents and signs in", async () => {
    const claude = await claudeConnector();

    const callback = await approveInBrowser(claude.authorizeUrl, ATHLETE_EMAIL);

    expect(callback.status).toBe(302);
    const location = callback.headers.get("Location") ?? "";
    expect(location.startsWith(`${CLAUDE_CALLBACK}?`)).toBe(true);
    expect(new URL(location).searchParams.get("state")).toBe("claude-state");

    const token = await claude.redeem(location);
    const mcp = await exports.default.fetch(`${ORIGIN}/mcp`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(mcp.status).toBe(200);
  });

  it("rejects any other Google account with 403 and never redirects to Claude", async () => {
    const claude = await claudeConnector();

    const callback = await approveInBrowser(
      claude.authorizeUrl,
      "someone.else@example.com",
    );

    expect(callback.status).toBe(403);
    expect(callback.headers.get("Location")).toBeNull();
  });

  it("sends Claude access_denied when the Athlete declines on the consent page", async () => {
    const claude = await claudeConnector();
    const browser = new CookieJar();
    const consent = await browse(browser, claude.authorizeUrl);
    const handle =
      /name="handle" value="([^"]+)"/.exec(await consent.text())?.[1] ?? "";

    const deny = await browse(browser, claude.authorizeUrl, {
      method: "POST",
      body: new URLSearchParams({ handle, decision: "deny" }),
    });

    expect(deny.status).toBe(302);
    const location = new URL(deny.headers.get("Location") ?? "");
    expect(location.origin + location.pathname).toBe(CLAUDE_CALLBACK);
    expect(location.searchParams.get("error")).toBe("access_denied");
  });
});
