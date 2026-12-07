import { handleApi } from "./api";
import { handleAuth } from "./auth";
import { readSession } from "./session";

// Everything that isn't /mcp or an OAuth endpoint the provider owns.
export const app = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);

    const auth = handleAuth(request, env);
    if (auth) return auth;

    if (pathname.startsWith("/api/")) {
      if (!(await readSession(request, env)))
        return Response.json({ error: "unauthorized" }, { status: 401 });
      return handleApi(request, env);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
