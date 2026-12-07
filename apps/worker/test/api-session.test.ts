import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import {
  ATHLETE_EMAIL,
  CookieJar,
  ORIGIN,
  browse,
  fakeGoogle,
} from "./helpers";

afterEach(() => {
  vi.restoreAllMocks();
});

/** The Dashboard's sign-in: /login, Google, /callback. Returns the final /callback response. */
async function signInToDashboard(
  jar: CookieJar,
  email: string,
): Promise<Response> {
  const google = fakeGoogle({ email });
  const login = await browse(jar, "/login");
  expect(login.status).toBe(302);
  return browse(jar, google.signIn(login.headers.get("Location") ?? ""));
}

describe("/api session for the Dashboard", () => {
  it("rejects a request without a session with 401", async () => {
    const response = await exports.default.fetch(`${ORIGIN}/api/status`);

    expect(response.status).toBe(401);
  });

  it("rejects a forged session cookie with 401", async () => {
    const response = await exports.default.fetch(`${ORIGIN}/api/status`, {
      headers: {
        Cookie:
          "__Host-coach-session=eyJlbWFpbCI6ImF0aGxldGVAZXhhbXBsZS5jb20ifQ.forged",
      },
    });

    expect(response.status).toBe(401);
  });

  it("lets the allowlisted Athlete into /api after signing in with Google", async () => {
    const jar = new CookieJar();

    const callback = await signInToDashboard(jar, ATHLETE_EMAIL);

    expect(callback.status).toBe(302);
    expect(callback.headers.get("Location")).toBe("/");
    const setCookie = callback.headers.getSetCookie().join("\n");
    expect(setCookie).toMatch(/__Host-coach-session=[^;]+;.*Secure/);
    expect(setCookie).toMatch(/__Host-coach-session=[^;]+;.*HttpOnly/);

    const status = await browse(jar, "/api/status");
    expect(status.status).toBe(200);
  });

  it("rejects any other Google account with 403 and no session", async () => {
    const jar = new CookieJar();

    const callback = await signInToDashboard(jar, "someone.else@example.com");

    expect(callback.status).toBe(403);
    expect(jar.has("__Host-coach-session")).toBe(false);
    expect((await browse(jar, "/api/status")).status).toBe(401);
  });

  it("forgets the login when Google comes back without a code", async () => {
    const jar = new CookieJar();
    const login = await browse(jar, "/login");
    const state = new URL(login.headers.get("Location") ?? "").searchParams.get(
      "state",
    );
    expect(jar.has("__Host-coach-login")).toBe(true);

    const callback = await browse(
      jar,
      `/callback?state=${state ?? ""}&error=access_denied`,
    );

    expect(callback.status).toBe(403);
    expect(jar.has("__Host-coach-login")).toBe(false);
    expect(jar.has("__Host-coach-session")).toBe(false);
  });

  it("refuses a callback whose state was not issued to this browser", async () => {
    const google = fakeGoogle({ email: ATHLETE_EMAIL });
    const login = await browse(new CookieJar(), "/login");
    const callbackUrl = google.signIn(login.headers.get("Location") ?? "");

    const otherBrowser = new CookieJar();
    const callback = await browse(otherBrowser, callbackUrl);

    expect(callback.status).toBe(400);
    expect(otherBrowser.has("__Host-coach-session")).toBe(false);
  });
});
