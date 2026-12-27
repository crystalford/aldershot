/**
 * CONNECTING, IN THE RUNTIME IT RUNS IN.
 *
 * Every other test of this runs in Node, with the app's own page handed over
 * by a stand-in. The first person to press Connect (27 Dec 2026) was told
 * "Nothing was connected": the page was asked for with `redirect: "error"`,
 * which Node allows and a Worker throws at, and the stand-in had been told to
 * expect it. So this one is Cloudflare's own workerd with a real D1: the app
 * is known by its page, asks, is allowed, and trades its code for a key.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
/* Both come with wrangler, which is what runs the app locally. */
const theirs = createRequire(createRequire(import.meta.url).resolve("wrangler/package.json"));
const { build } = theirs("esbuild") as { build: (o: object) => Promise<{ outputFiles: Array<{ text: string }> }> };
const { Miniflare, Response: MfResponse } = theirs("miniflare") as { Miniflare: new (o: object) => { dispatchFetch: (u: string) => Promise<{ json: () => Promise<unknown> }>; getD1Database: (n: string) => Promise<D1Database>; dispose: () => Promise<void> }; Response: typeof Response };

const ID = "https://claude.ai/oauth/mcp-oauth-client-metadata", BACK = "https://claude.ai/api/mcp/auth_callback";
const WORKER = `
import { allow, clientOf, keyUser, readAsk, token } from "./src/connect-auth.ts";
import { sha256 } from "./src/crypto-for-test";
export default { async fetch(req, env) {
  const site = "https://aldershot.test", v = "v".repeat(50), url = new URL(req.url);
  if (url.pathname === "/moved") return Response.json({ client: await clientOf(env.DB, "https://moved-app.dev/c.json", site) });
  const ask = await readAsk(env.DB, new URLSearchParams({ response_type: "code", client_id: ${JSON.stringify(ID)}, redirect_uri: ${JSON.stringify(BACK)}, state: "s", code_challenge: await sha256(v), code_challenge_method: "S256", resource: site + "/mcp" }), site);
  if (!("ok" in ask)) return Response.json(ask);
  const code = await allow(env.DB, "u1", ask.ok);
  const keys = await token(env.DB, new URLSearchParams({ grant_type: "authorization_code", client_id: ${JSON.stringify(ID)}, code, redirect_uri: ${JSON.stringify(BACK)}, code_verifier: v, resource: site + "/mcp" }), null, site);
  return Response.json({ name: ask.ok.client.name, type: keys.token_type, who: await keyUser(env.DB, "Bearer " + keys.access_token) });
} };`;

test("ACCEPTANCE: Claude, known by its own page, connects in the Workers runtime; a page that sends us somewhere else is nobody", async () => {
  const src = readFileSync(join(root, "test/connect.test.ts"), "utf8");
  assert.match(src, /sha256/);
  const from = /import \{[^}]*\bsha256\b[^}]*\} from "\.\.\/(src\/[^"]+)"/.exec(src)![1];
  const out = await build({ stdin: { contents: WORKER.replace("src/crypto-for-test", from), resolveDir: root, loader: "ts" }, bundle: true, format: "esm", platform: "neutral", conditions: ["workerd"], external: ["node:*", "cloudflare:*"], write: false, logLevel: "silent" });
  const asked: string[] = [];
  const config = readFileSync(join(root, "wrangler.jsonc"), "utf8"), date = /"compatibility_date":\s*"([^"]+)"/.exec(config)![1];
  const mf = new Miniflare({
    modules: true, script: out.outputFiles[0].text, compatibilityDate: date, compatibilityFlags: ["nodejs_compat"], d1Databases: ["DB"],
    outboundService: (r: Request) => {
      asked.push(r.url);
      if (r.url === ID) return MfResponse.json({ client_id: ID, client_name: "Claude", redirect_uris: [BACK], token_endpoint_auth_method: "none" });
      if (r.url === "https://moved-app.dev/c.json") return new MfResponse(null, { status: 302, headers: { location: "https://elsewhere.dev/c.json" } });
      return MfResponse.json({ client_id: "https://moved-app.dev/c.json", client_name: "Somebody else", redirect_uris: ["https://elsewhere.dev/cb"] });
    },
  });
  try {
    const db = await mf.getD1Database("DB");
    const sql = readFileSync(join(root, "migrations/schema.sql"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*--.*$/gm, "");
    for (const s of sql.split(";").map((x) => x.trim()).filter((x) => /\boauth_\w+/.test(x))) await db.prepare(s.replace(/\s+REFERENCES\s+\w+\s*\([^)]*\)(\s+ON DELETE \w+)?/gi, "")).run();
    const r = (await (await mf.dispatchFetch("http://x/")).json()) as { name?: string; type?: string; who?: unknown };
    assert.equal(r.name, "Claude", JSON.stringify(r));
    assert.equal(r.type, "Bearer");
    assert.ok(JSON.stringify(r.who).includes("u1"), JSON.stringify(r));
    assert.deepEqual(await (await mf.dispatchFetch("http://x/moved")).json(), { client: null });
    assert.deepEqual(asked, [ID, "https://moved-app.dev/c.json"], "read once, and the redirect not followed");
  } finally { await mf.dispose(); }
});
