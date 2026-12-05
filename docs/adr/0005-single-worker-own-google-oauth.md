# One Worker, with its own Google sign-in for both the coach and the PWA

A single Worker serves `coach.markdsouza.dev`: the PWA at `/`, the dashboard API at `/api/*`, and the MCP server at `/mcp`. The Worker is its own OAuth authorization server and delegates sign-in to Google. Only the owner's Google account is allowed through. Claude's custom connector uses the full OAuth flow (PKCE, discovery metadata). The PWA uses a session cookie set after the same Google sign-in.

## Considered Options

- **Cloudflare Access in front of the PWA.** Less code, but putting Access in front of `/mcp` breaks Claude's connector OAuth flow, so we'd end up running two login systems.
- **Separate `mcp.` subdomain.** Adds nothing over a path.
- **Static bearer token for the connector.** Claude supports custom headers only as a limited beta.
