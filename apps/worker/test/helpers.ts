import { exports } from "cloudflare:workers";
import { expect, vi } from "vitest";

export const ORIGIN = "https://coach.markdsouza.dev";
export const ATHLETE_EMAIL = "athlete@example.com"; // ALLOWED_GOOGLE_EMAIL in vitest.config.ts

/** A browser's cookies, carried between requests to the Worker by hand. */
export class CookieJar {
  #cookies = new Map<string, string>();

  store(response: Response): void {
    for (const header of response.headers.getSetCookie()) {
      const [pair = "", ...attributes] = header.split(";");
      const [name = "", ...value] = pair.split("=");
      const expired = attributes.some((a) => /^\s*max-age=0\s*$/i.test(a));
      if (expired) this.#cookies.delete(name.trim());
      else this.#cookies.set(name.trim(), value.join("="));
    }
  }

  has(name: string): boolean {
    return this.#cookies.has(name);
  }

  header(): string {
    return [...this.#cookies]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }
}

/** Fetch from the Worker as a browser with `jar`, never following redirects. */
export async function browse(
  jar: CookieJar,
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (jar.header()) headers.set("Cookie", jar.header());
  const response = await exports.default.fetch(
    new URL(url, ORIGIN).toString(),
    {
      ...init,
      headers,
      redirect: "manual",
    },
  );
  jar.store(response);
  return response;
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

async function s256(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return base64url(new Uint8Array(digest));
}

/**
 * Stands in for Google's OAuth endpoints by intercepting the Worker's outbound fetch. The Athlete
 * "signs in" as `email`; the token endpoint checks the client secret and the PKCE verifier.
 */
export function fakeGoogle({ email }: { email: string }) {
  const issued = new Map<string, { challenge: string; redirectUri: string }>();
  const realFetch = globalThis.fetch;

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);

    if (url.href === "https://oauth2.googleapis.com/token") {
      const form = new URLSearchParams(await request.text());
      const grant = issued.get(form.get("code") ?? "");
      const ok =
        grant &&
        form.get("client_id") === "test-google-client-id" &&
        form.get("client_secret") === "test-google-client-secret" &&
        form.get("redirect_uri") === grant.redirectUri &&
        (await s256(form.get("code_verifier") ?? "")) === grant.challenge;
      if (!ok)
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      return Response.json({
        access_token: "google-access-token",
        token_type: "Bearer",
      });
    }

    if (url.href === "https://openidconnect.googleapis.com/v1/userinfo") {
      if (
        request.headers.get("Authorization") !== "Bearer google-access-token"
      ) {
        return new Response(null, { status: 401 });
      }
      return Response.json({
        sub: "google-sub-1",
        email,
        email_verified: true,
      });
    }

    return realFetch(input, init);
  });

  return {
    /** The Athlete approves on Google's page: returns the URL Google redirects back to. */
    signIn(authorizeUrl: string): string {
      const url = new URL(authorizeUrl);
      if (
        url.origin + url.pathname !==
        "https://accounts.google.com/o/oauth2/v2/auth"
      ) {
        throw new Error(`Not a Google sign-in URL: ${authorizeUrl}`);
      }
      if (url.searchParams.get("code_challenge_method") !== "S256")
        throw new Error("No PKCE");
      const code = crypto.randomUUID();
      const redirectUri = url.searchParams.get("redirect_uri") ?? "";
      issued.set(code, {
        challenge: url.searchParams.get("code_challenge") ?? "",
        redirectUri,
      });
      const back = new URL(redirectUri);
      back.searchParams.set("code", code);
      back.searchParams.set("state", url.searchParams.get("state") ?? "");
      return back.toString();
    },
  };
}

export const CLAUDE_CALLBACK = "https://claude.ai/api/mcp/auth_callback";

/** Claude's side of the connector: registers, sends the Athlete to /authorize, redeems the code. */
export async function claudeConnector() {
  const registration = await exports.default.fetch(`${ORIGIN}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Claude",
      redirect_uris: [CLAUDE_CALLBACK],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  expect(registration.status).toBe(201);
  const { client_id } = await registration.json<{ client_id: string }>();

  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = await s256(verifier);

  const authorizeUrl = new URL("/authorize", ORIGIN);
  authorizeUrl.search = new URLSearchParams({
    response_type: "code",
    client_id,
    redirect_uri: CLAUDE_CALLBACK,
    state: "claude-state",
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: `${ORIGIN}/mcp`,
  }).toString();

  return {
    authorizeUrl: authorizeUrl.toString(),
    async redeem(callbackLocation: string): Promise<string> {
      const code = new URL(callbackLocation).searchParams.get("code") ?? "";
      const response = await exports.default.fetch(`${ORIGIN}/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: CLAUDE_CALLBACK,
          client_id,
          code_verifier: verifier,
          resource: `${ORIGIN}/mcp`,
        }),
      });
      expect(response.status).toBe(200);
      return (await response.json<{ access_token: string }>()).access_token;
    },
  };
}

/** The Athlete's browser: consent page, Allow, Google. Returns the final /callback response. */
export async function approveInBrowser(
  authorizeUrl: string,
  email: string,
): Promise<Response> {
  const google = fakeGoogle({ email });
  const browser = new CookieJar();

  const consent = await browse(browser, authorizeUrl);
  expect(consent.status).toBe(200);
  const page = await consent.text();
  expect(page).toContain("Claude");
  expect(page).toContain("claude.ai");
  const handle = /name="handle" value="([^"]+)"/.exec(page)?.[1] ?? "";

  const approve = await browse(browser, authorizeUrl, {
    method: "POST",
    body: new URLSearchParams({ handle, decision: "approve" }),
  });
  expect(approve.status).toBe(302);

  return browse(browser, google.signIn(approve.headers.get("Location") ?? ""));
}

/** A valid /mcp access token for the allowlisted Athlete, via the full connector flow. */
export async function athleteMcpToken(): Promise<string> {
  const claude = await claudeConnector();
  const callback = await approveInBrowser(claude.authorizeUrl, ATHLETE_EMAIL);
  return claude.redeem(callback.headers.get("Location") ?? "");
}
