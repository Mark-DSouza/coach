// Placeholder. Routing, sign-in and the MCP server arrive with the Worker issues (ADR-0005).
export default {
  async fetch() {
    return new Response("coach", { headers: { "content-type": "text/plain" } });
  },
} satisfies ExportedHandler;
