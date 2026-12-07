// Google sign-in for both doors (ADR-0005):
// - Dashboard: /login -> Google -> /callback sets the session cookie.
// - Claude connector: /authorize (consent) -> Google -> /callback completes the OAuth grant.
// Only ALLOWED_GOOGLE_EMAIL gets through; anyone else gets 403 after the Google step.
import {
  AuthorizationError,
  CimdFetchError,
  authorizationErrorRedirect,
  type ConsentDescription,
} from "@cloudflare/workers-oauth-provider";
import { googleEmail, googleSignInUrl, randomToken } from "./google";
import { isAllowed, readCookie, sessionCookie } from "./session";

// What a Coach access token carries into /mcp handlers as ctx.props.
export interface GrantProps {
  email: string;
}

const LOGIN_COOKIE = "__Host-coach-login";
const LOGIN_TTL_SECONDS = 600;

function html(body: string, status: number, headers = new Headers()): Response {
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>Coach</title>${body}`,
    {
      status,
      headers,
    },
  );
}

function forbidden(headers?: Headers): Response {
  return html(
    "<h1>Not allowed</h1><p>This Coach belongs to someone else.</p>",
    403,
    headers,
  );
}

async function startDashboardLogin(env: Env): Promise<Response> {
  const state = randomToken();
  const verifier = randomToken();
  const headers = new Headers({
    Location: await googleSignInUrl(env, state, verifier),
    "Cache-Control": "no-store",
  });
  headers.append(
    "Set-Cookie",
    `${LOGIN_COOKIE}=${state}.${verifier}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${LOGIN_TTL_SECONDS}`,
  );
  return new Response(null, { status: 302, headers });
}

/** The PKCE verifier of a Dashboard login this browser started, if `state` is its. */
function dashboardLoginVerifier(
  request: Request,
  state: string,
): string | undefined {
  const [cookieState, verifier] =
    readCookie(request, LOGIN_COOKIE)?.split(".") ?? [];
  return cookieState && verifier && cookieState === state
    ? verifier
    : undefined;
}

/** Headers that end the Dashboard login this browser started, however it went. */
function endDashboardLogin(): Headers {
  const headers = new Headers({ "Cache-Control": "no-store" });
  headers.append(
    "Set-Cookie",
    `${LOGIN_COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`,
  );
  return headers;
}

async function finishDashboardLogin(
  env: Env,
  code: string,
  verifier: string,
): Promise<Response> {
  const headers = endDashboardLogin();
  const email = await googleEmail(env, code, verifier);
  if (!email || !isAllowed(email, env)) return forbidden(headers);

  headers.append(
    "Set-Cookie",
    await sessionCookie({ email }, env.COOKIE_ENCRYPTION_KEY),
  );
  headers.set("Location", "/");
  return new Response(null, { status: 302, headers });
}

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function consentPage(details: ConsentDescription, handle: string): string {
  const name = escape(details.clientName);
  const origin = details.clientDomain
    ? `Published by <strong>${escape(details.clientDomain)}</strong>.`
    : "This app registered itself; its name is not verified.";
  const loopback = details.redirectIsLoopback
    ? "<p><strong>This sends access to an app on your computer.</strong> Continue only if you just started connecting from it.</p>"
    : "";
  return `<h1>Allow ${name} to use your Coach?</h1>
<p>${origin} Access will be sent to <strong>${escape(details.redirectHost)}</strong>.</p>
${loopback}
<form method="post">
  <input type="hidden" name="handle" value="${escape(handle)}">
  <p><button name="decision" value="approve">Allow</button> <button name="decision" value="deny">Deny</button></p>
</form>`;
}

function authorizationFailure(error: unknown): Response {
  if (error instanceof AuthorizationError && error.redirectTo) {
    return Response.redirect(error.redirectTo, 302);
  }
  if (error instanceof AuthorizationError || error instanceof CimdFetchError) {
    const message =
      error instanceof AuthorizationError
        ? error.description
        : "This app could not be verified.";
    return html(`<h1>Can't connect</h1><p>${escape(message)}</p>`, 400);
  }
  throw error;
}

// GET /authorize: the connector's consent page. Consent comes before Google, per client, because
// Claude registers itself (DCR/CIMD) and anyone could register a client with their own redirect.
async function showConsent(request: Request, env: Env): Promise<Response> {
  try {
    const oauth = env.OAUTH_PROVIDER;
    const authRequest = await oauth.parseAuthRequest(request);
    const details = await oauth.describeConsent(authRequest);
    const consent = await oauth.beginConsent(authRequest);
    return html(consentPage(details, consent.handle), 200, consent.headers);
  } catch (error) {
    return authorizationFailure(error);
  }
}

// POST /authorize: Allow sends the Athlete to Google; Deny goes back to the client.
async function answerConsent(request: Request, env: Env): Promise<Response> {
  try {
    const oauth = env.OAUTH_PROVIDER;
    const form = await request.formData();
    const handle = String(form.get("handle") ?? "");
    if (form.get("decision") !== "approve") {
      const denied = await oauth.denyConsent(request, handle);
      return new Response(null, { status: 302, headers: denied.headers });
    }
    const approved = await oauth.approveConsent(request, handle);
    const verifier = randomToken();
    const { state, headers } = await oauth.beginUpstream(approved.request, {
      data: { verifier },
      headers: approved.headers,
    });
    headers.set("Location", await googleSignInUrl(env, state, verifier));
    return new Response(null, { status: 302, headers });
  } catch (error) {
    return authorizationFailure(error);
  }
}

async function finishConnectorLogin(
  request: Request,
  env: Env,
): Promise<Response> {
  try {
    const oauth = env.OAUTH_PROVIDER;
    const upstream = await oauth.finishUpstream<{ verifier: string }>(request);
    const code = new URL(request.url).searchParams.get("code");
    if (!code) {
      upstream.headers.set(
        "Location",
        authorizationErrorRedirect(upstream.request, "access_denied"),
      );
      return new Response(null, { status: 302, headers: upstream.headers });
    }

    const email = await googleEmail(env, code, upstream.data.verifier);
    if (!email || !isAllowed(email, env)) return forbidden(upstream.headers);

    const props: GrantProps = { email };
    const { redirectTo } = await oauth.completeAuthorization({
      request: upstream.request,
      userId: encodeURIComponent(email),
      metadata: {},
      scope: upstream.request.scope,
      props,
    });
    upstream.headers.set("Location", redirectTo);
    return new Response(null, { status: 302, headers: upstream.headers });
  } catch (error) {
    return authorizationFailure(error);
  }
}

// GET /callback: Google's redirect for both doors. A Dashboard login is recognised by its state
// matching this browser's login cookie; anything else belongs to the connector flow.
async function callback(request: Request, env: Env): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const verifier = dashboardLoginVerifier(request, params.get("state") ?? "");
  if (!verifier) return finishConnectorLogin(request, env);

  const code = params.get("code");
  // Google sends no code when the Athlete cancels or Google fails.
  if (!code) return forbidden(endDashboardLogin());
  return finishDashboardLogin(env, code, verifier);
}

/** Sign-in routes, or null when the request is for something else. */
export function handleAuth(
  request: Request,
  env: Env,
): Promise<Response> | null {
  const { pathname } = new URL(request.url);
  const { method } = request;
  if (method === "GET" && pathname === "/login")
    return startDashboardLogin(env);
  if (method === "GET" && pathname === "/authorize")
    return showConsent(request, env);
  if (method === "POST" && pathname === "/authorize")
    return answerConsent(request, env);
  if (method === "GET" && pathname === "/callback")
    return callback(request, env);
  return null;
}
