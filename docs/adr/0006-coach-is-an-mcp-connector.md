# The Coach is an MCP connector used from Claude, not chat built into the app

The Coach is a remote MCP server used through the owner's existing Claude subscription. It's added once as a custom connector on claude.ai and then works on web, desktop and, mainly, the Claude mobile app. The PWA only shows charts. An embedded chat calling the Claude API was rejected because API calls are billed per use and the owner already does their thinking in Claude.

General Coaching Principles live in the MCP server's instructions, so they're versioned with the code and apply in every chat. Personal context lives in the Athlete Profile (stored in R2), which the Coach can read and update.

**Consequences:** the Coach can only do what its MCP tools allow. Tools return computed summaries rather than raw Garmin dumps, which keeps answers accurate and API calls few (see ADR-0003).
