import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { exports } from "cloudflare:workers";
import { ORIGIN } from "./helpers";

type Fetcher = (request: Request) => Promise<Response>;

/** A real MCP client (what Claude's connector is) talking to `fetcher` at `${ORIGIN}/mcp`. */
export async function connectMcp(fetcher: Fetcher, token?: string) {
  const client = new Client({ name: "test-claude", version: "0.0.0" });
  const transport = new StreamableHTTPClientTransport(
    new URL(`${ORIGIN}/mcp`),
    {
      fetch: (url, init) => fetcher(new Request(url, init)),
      ...(token
        ? { requestInit: { headers: { Authorization: `Bearer ${token}` } } }
        : {}),
    },
  );
  await client.connect(transport);
  return client;
}

/** The deployed Worker, OAuth provider included. */
export const worker: Fetcher = (request) => exports.default.fetch(request);

/** Calls a tool and parses its JSON text result. */
export async function callJson<T = unknown>(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<{ isError: boolean; body: T; text: string }> {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as { type: string; text?: string }[];
  const text = content
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n");
  let body: T;
  try {
    body = JSON.parse(text) as T;
  } catch {
    body = undefined as T;
  }
  return { isError: result.isError === true, body, text };
}
