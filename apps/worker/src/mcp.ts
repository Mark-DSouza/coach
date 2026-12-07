import { garminClient } from "./garmin";
import { createCoachMcpHandler } from "./mcp/server";

// The OAuth provider only lets requests through with a valid access token for the Athlete
// (ctx.props holds their email), so every request here is the Athlete's.
export const mcpHandler = {
  fetch(request: Request, env: Env): Promise<Response> {
    return createCoachMcpHandler({ garmin: garminClient(env), env }).fetch(
      request,
    );
  },
} satisfies ExportedHandler<Env>;
