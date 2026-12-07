import type { OAuthResourceContext } from "@cloudflare/workers-oauth-provider";
import type { GrantProps } from "./auth";

// Stub MCP endpoint. The OAuth provider only lets requests through with a valid access token
// for the Athlete; #9 replaces this with the MCP server and its tools.
export const mcpHandler = {
  async fetch(
    _request: Request,
    _env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    // The provider sets ctx.props (what /callback stored) and ctx.auth (the verified token).
    const { props } = ctx as OAuthResourceContext<GrantProps>;
    return Response.json({ coach: "mcp", email: props.email });
  },
} satisfies ExportedHandler<Env>;
