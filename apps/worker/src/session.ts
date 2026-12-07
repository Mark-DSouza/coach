// The Dashboard's session: a signed, HttpOnly cookie set after the Athlete signs in with Google.
// The cookie holds the email and an expiry, signed with HMAC-SHA256 under COOKIE_ENCRYPTION_KEY.
import { base64url, fromBase64url } from "./base64url";

export const SESSION_COOKIE = "__Host-coach-session";
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

export interface Session {
  email: string;
}

interface SessionPayload extends Session {
  exp: number;
}

const encoder = new TextEncoder();

function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function sessionCookie(
  session: Session,
  secret: string,
): Promise<string> {
  const payload: SessionPayload = {
    email: session.email,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const body = base64url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(secret),
    encoder.encode(body),
  );
  const value = `${body}.${base64url(new Uint8Array(signature))}`;
  return `${SESSION_COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}`;
}

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("Cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return undefined;
}

/** The signed-in Athlete, or null when the cookie is missing, forged, expired or for another account. */
export async function readSession(
  request: Request,
  env: Env,
): Promise<Session | null> {
  const value = readCookie(request, SESSION_COOKIE);
  const [body, signature] = value?.split(".") ?? [];
  if (!body || !signature) return null;
  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(env.COOKIE_ENCRYPTION_KEY),
      fromBase64url(signature),
      encoder.encode(body),
    );
    if (!valid) return null;
    const payload = JSON.parse(
      new TextDecoder().decode(fromBase64url(body)),
    ) as SessionPayload;
    if (payload.exp < Date.now() / 1000) return null;
    // Re-check the allowlist so changing ALLOWED_GOOGLE_EMAIL ends old sessions.
    if (!isAllowed(payload.email, env)) return null;
    return { email: payload.email };
  } catch {
    return null;
  }
}

export function isAllowed(email: string, env: Env): boolean {
  return email.toLowerCase() === env.ALLOWED_GOOGLE_EMAIL.trim().toLowerCase();
}
