import type { Session } from "./session";

// Dashboard API. Only reached with a valid session (see app.ts); #11 adds the real routes.
export async function handleApi(
  request: Request,
  _env: Env,
  session: Session,
): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (request.method === "GET" && pathname === "/api/me") {
    return Response.json({ email: session.email });
  }
  return Response.json({ error: "not_found" }, { status: 404 });
}
