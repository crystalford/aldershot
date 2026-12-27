/**
 * WHAT A CONNECTED APP SAYS TO ALDERSHOT, AND WHAT IT HEARS BACK (decision 80).
 *
 * The Model Context Protocol over one address, /mcp: each request is a POST
 * with one JSON-RPC message, each answer one JSON object. Tools only; nothing
 * is streamed and nothing is kept between requests.
 *
 * TWO WAYS OF OPENING, both answered here, as the protocol's own page on
 * versions allows a server to do. An app on the July 2026 revision sends its
 * version with every request and shakes no hands; an earlier one opens with
 * `initialize`. Which it is, is read off the request: a version in `_meta` is
 * the new way. Claude may be on either, and which one is its business.
 *
 * No model is called here and nothing is decided: a message is read by its
 * shape, and a tool is a function in src/connect-tools.ts.
 */

export const MODERN = "2026-07-28";
export const LEGACY = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;
const VERSION_KEY = "io.modelcontextprotocol/protocolVersion", SERVER_KEY = "io.modelcontextprotocol/serverInfo";
export const SERVER = { name: "aldershot", title: "Aldershot", version: "1.0.0" } as const;

/** The protocol's own error numbers. */
export const E = { parse: -32700, request: -32600, method: -32601, params: -32602, headers: -32020, version: -32022 } as const;

export interface ToolDef { name: string; title: string; description: string; inputSchema: Record<string, unknown>; annotations: { title: string; readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean } }
export interface ToolResult { content: Array<{ type: "text"; text: string } | { type: "image"; data: string; mimeType: string }>; isError?: boolean }
export interface McpReply { status: number; body?: unknown }
export interface McpServer { instructions: string; tools: readonly ToolDef[]; call(name: string, args: Record<string, unknown>): Promise<ToolResult> }

const obj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** A header that mirrors a name in the body, as sent: plain, or the protocol's base64 wrapping for a name that isn't plain ASCII. */
export function headerValue(v: string | undefined): string | undefined {
  const m = v === undefined ? null : /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(v);
  if (!m) return v;
  try { return new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))); } catch { return undefined; }
}

/** One message in, one reply out. `header` reads a request header by its lower-case name. */
export async function mcpAnswer(body: unknown, header: (name: string) => string | undefined, server: McpServer): Promise<McpReply> {
  const fail = (status: number, id: unknown, code: number, message: string, data?: unknown): McpReply => ({ status, body: { jsonrpc: "2.0", id: id ?? null, error: { code, message, ...(data === undefined ? {} : { data }) } } });
  if (Array.isArray(body)) return fail(400, null, E.request, "One message to a request.");
  if (!obj(body) || body.jsonrpc !== "2.0") return fail(400, null, E.request, "Not a JSON-RPC 2.0 message.");
  /* An answer to something this server never asked, or a notice: taken, and nothing said back. */
  if (typeof body.method !== "string") return "result" in body || "error" in body ? { status: 202 } : fail(400, body.id, E.request, "A message needs a method.");
  if (!("id" in body) || body.id === null || body.id === undefined) return { status: 202 };
  const id = body.id, method = body.method, params = obj(body.params) ? body.params : {}, meta = obj(params._meta) ? params._meta : {}, said = meta[VERSION_KEY], at = header("mcp-protocol-version");
  const modern = typeof said === "string";
  const done = (result: Record<string, unknown>): McpReply => ({ status: 200, body: { jsonrpc: "2.0", id, result: modern ? { resultType: "complete", ...result, _meta: { [SERVER_KEY]: SERVER } } : result } });

  if (modern) {
    if (said !== MODERN) return fail(400, id, E.version, "Unsupported protocol version", { supported: [MODERN, ...LEGACY], requested: said });
    /* What the headers say must be what the body says: a thing between the two that routes by one is otherwise told something else. */
    if (at !== said) return fail(400, id, E.headers, `Header mismatch: MCP-Protocol-Version is ${at === undefined ? "missing" : `'${at}'`} and the body says '${said}'`);
    if (header("mcp-method") !== method) return fail(400, id, E.headers, `Header mismatch: Mcp-Method is ${header("mcp-method") === undefined ? "missing" : `'${header("mcp-method")}'`} and the body says '${method}'`);
    if (method === "tools/call" && headerValue(header("mcp-name")) !== params.name) return fail(400, id, E.headers, `Header mismatch: Mcp-Name does not match the tool named in the body`);
    if (method === "server/discover") return done({ supportedVersions: [MODERN, ...LEGACY], capabilities: { tools: {} }, instructions: server.instructions, ttlMs: 3_600_000, cacheScope: "public" });
  } else if (method === "initialize") {
    const asked = params.protocolVersion;
    return done({ protocolVersion: (LEGACY as readonly string[]).includes(String(asked)) ? asked : LEGACY[0], capabilities: { tools: { listChanged: false } }, serverInfo: SERVER, instructions: server.instructions });
  } else {
    /* After the handshake an earlier app names its version in the header; one from before that header says nothing. A header for the new way with nothing in the body is a request put together wrong. */
    if (at === MODERN) return fail(400, id, E.headers, `Header mismatch: MCP-Protocol-Version is '${MODERN}' and the body carries no ${VERSION_KEY}`);
    if (at !== undefined && !(LEGACY as readonly string[]).includes(at)) return fail(400, id, E.version, "Unsupported protocol version", { supported: [MODERN, ...LEGACY], requested: at });
    if (method === "ping") return done({});
  }

  if (method === "tools/list") return done({ tools: server.tools, ...(modern ? { ttlMs: 300_000, cacheScope: "public" } : {}) });
  if (method === "tools/call") {
    const name = params.name;
    if (typeof name !== "string" || !server.tools.some((t) => t.name === name)) return fail(modern ? 400 : 200, id, E.params, `Unknown tool: ${String(name).slice(0, 80)}`);
    if (params.arguments !== undefined && !obj(params.arguments)) return fail(modern ? 400 : 200, id, E.params, "arguments must be an object.");
    return done({ ...(await server.call(name, (params.arguments ?? {}) as Record<string, unknown>)) });
  }
  /* A method this server doesn't have: said as the new way wants it, found by its status, and as the old way had it. */
  return fail(modern ? 404 : 200, id, E.method, `Method not found: ${method.slice(0, 80)}`);
}
