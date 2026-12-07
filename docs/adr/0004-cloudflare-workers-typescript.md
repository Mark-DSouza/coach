# Host on Cloudflare Workers, all in TypeScript

Everything runs on Cloudflare's free tier: one Worker, KV for OAuth state and the Garmin token, R2 for the Athlete Profile, and Worker secrets for credentials. Everything is written in TypeScript in a pnpm monorepo (`packages/core`, `apps/worker`, `apps/web`) and deployed with Wrangler from GitHub Actions. The domain (markdsouza.dev) is already on Cloudflare. Cloudflare's MCP and OAuth tooling also avoids the problems we found with AWS Lambda: OAuth state is lost between cold starts unless we add a DynamoDB table, and cold starts risk Claude's 10-second limit on token requests.

## Considered Options

- **AWS Lambda + Python + CDK** (plus DynamoDB for OAuth state). Would let us use Garmin's official Python client. Rejected because it needs more setup and adds cold-start risk.
- **Always-on container** (Lightsail or Fly). No cold starts, but not free.

**Consequences:** we call the Personal API's REST endpoints directly instead of using Garmin's Python client, and read .FIT files with Garmin's JavaScript FIT SDK (amended by ADR-0009: Sets are read with a lean reader). R2 has no object versioning, so Athlete Profile history is kept as dated copies. `packages/core` must not depend on Cloudflare, so it stays portable if we move off Workers.
