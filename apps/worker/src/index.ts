import { OAuthProvider } from "@cloudflare/workers-oauth-provider";
import { app } from "./app";
import { mcpHandler } from "./mcp";

// ADR-0005: one Worker is its own OAuth authorization server (Google is the identity step) and
// the only resource it protects is /mcp. Everything else goes to the default handler.
function createProvider(origin: string): OAuthProvider<Env> {
  return new OAuthProvider<Env>({
    apiRoute: "/mcp",
    apiHandler: mcpHandler,
    defaultHandler: app,
    authorizeEndpoint: "/authorize",
    tokenEndpoint: "/token",
    // Claude registers itself: CIMD where it can, DCR otherwise. Both need the consent page.
    clientRegistrationEndpoint: "/register",
    clientIdMetadataDocumentEnabled: true,
    resourceMetadata: {
      resource: `${origin}/mcp`,
      authorization_servers: [origin],
      resource_name: "Coach",
    },
  });
}

let cached: { origin: string; provider: OAuthProvider<Env> } | undefined;

export default {
  fetch(request, env, ctx) {
    if (cached?.origin !== env.PUBLIC_ORIGIN) {
      cached = {
        origin: env.PUBLIC_ORIGIN,
        provider: createProvider(env.PUBLIC_ORIGIN),
      };
    }
    return cached.provider.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
