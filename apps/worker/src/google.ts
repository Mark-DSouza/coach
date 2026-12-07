// Google as the identity step (ADR-0005): authorization code flow with PKCE, then the OIDC
// userinfo endpoint for the verified email.
import { base64url } from "./base64url";

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";

/** Where Google sends the browser back. Register it on the Google OAuth client (#7). */
export function googleRedirectUri(env: Env): string {
  return `${env.PUBLIC_ORIGIN}/callback`;
}

export function randomToken(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

async function s256(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return base64url(new Uint8Array(digest));
}

export async function googleSignInUrl(
  env: Env,
  state: string,
  verifier: string,
): Promise<string> {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", googleRedirectUri(env));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", await s256(verifier));
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

/** Exchange Google's code for the signed-in account's verified email, or null if that fails. */
export async function googleEmail(
  env: Env,
  code: string,
  verifier: string,
): Promise<string | null> {
  const tokenResponse = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: googleRedirectUri(env),
    }),
  });
  if (!tokenResponse.ok) return null;
  const { access_token } = await tokenResponse.json<{
    access_token?: string;
  }>();
  if (!access_token) return null;

  const userinfo = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${access_token}` },
  });
  if (!userinfo.ok) return null;
  const { email, email_verified } = await userinfo.json<{
    email?: string;
    email_verified?: boolean;
  }>();
  return email && email_verified ? email : null;
}
