/**
 * CLAUDE, CONNECTED (decision 80): the sign-in, the protocol, the tools.
 *
 * Acceptance in the person's terms: add Aldershot's address in Claude, press
 * Allow once, and a chat can start a film from a script, change it and put it
 * back, on that person's films and nobody else's. Switch it off in Settings
 * and it stops at once. Nothing here can be reached with a cookie, a code
 * used twice, a key somebody copied, or a name an app merely claims.
 */
import { sayRule } from "../src/own-style.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256 } from "../src/auth.ts";
import { ACCESS_S, allow, ASK_MS, askMark, askMarked, challenge, clientOf, connections, didLately, disconnect, fetchable, keyUser, nextCookie, nextFrom, OAuthError, protectedResource, readAsk, redirectOk, REFRESH_S, registerClient, serverMetadata, STOPS, token, type Asked } from "../src/connect-auth.ts";
import { E, headerValue, LEGACY, mcpAnswer, MODERN, type McpServer, type ToolResult } from "../src/connect-mcp.ts";
import { addPieces, materialOf, putPieceAway } from "../src/material.ts";
import { usePiece } from "../src/material-use.ts";
import { connectServer, INSTRUCTIONS, TOOLS } from "../src/connect-tools.ts";
import { getWide, WIDE_RULES } from "../src/film-wide.ts";
import { ALLOW, claudeBlock, renderAllow } from "../src/ui/pages/connect.ts";
import { getFilmPlan, filmNow, listFilms } from "../src/film-store.ts";
import { pilesOf } from "../src/pile-store.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const SITE = "https://aldershot.test", BACK = "https://claude.example/api/mcp/auth_callback";
const VERIFIER = "v".repeat(50);
function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  return { raw, db: fakeD1(raw) as unknown as D1Database };
}
const form = (o: Record<string, string>) => new URLSearchParams(o);
const refused = async (p: Promise<unknown>, error: string) => assert.equal(await p.then(() => "let through", (e) => (e instanceof OAuthError ? e.error : `threw ${e}`)), error);
async function connected(db: D1Database, user = "u1", now = Date.now()) {
  const reg = await registerClient(db, { client_name: "Claude", redirect_uris: [BACK] }, now), id = String(reg.client_id);
  const q = form({ response_type: "code", client_id: id, redirect_uri: BACK, state: "s1", code_challenge: await sha256(VERIFIER), code_challenge_method: "S256", resource: `${SITE}/mcp` });
  const asked = await readAsk(db, q, SITE, fetch, now);
  assert.ok("ok" in asked, JSON.stringify(asked));
  const code = await allow(db, user, (asked as { ok: Asked }).ok, now);
  const keys = await token(db, form({ grant_type: "authorization_code", client_id: id, code, redirect_uri: BACK, code_verifier: VERIFIER, resource: `${SITE}/mcp` }), null, SITE, fetch, now);
  return { id, q, code, access: String(keys.access_token), refresh: String(keys.refresh_token), keys };
}

test("an app is told where to start: the address is the site's one address, the key is only for /mcp, and renewing is offered", () => {
  assert.deepEqual(protectedResource(SITE), { resource: `${SITE}/mcp`, authorization_servers: [SITE], scopes_supported: ["films", "offline_access"], bearer_methods_supported: ["header"], resource_name: "Aldershot" });
  const m = serverMetadata(SITE);
  assert.deepEqual([m.issuer, m.authorization_endpoint, m.token_endpoint, m.registration_endpoint, m.code_challenge_methods_supported, m.client_id_metadata_document_supported, m.grant_types_supported], [SITE, `${SITE}/oauth/authorize`, `${SITE}/oauth/token`, `${SITE}/oauth/register`, ["S256"], true, ["authorization_code", "refresh_token"]]);
  assert.equal(challenge(SITE), `Bearer resource_metadata="${SITE}/.well-known/oauth-protected-resource/mcp", scope="films"`);
  assert.match(challenge(SITE, "invalid_token"), /error="invalid_token"$/);
});

test("where an app may send somebody back to, and which of an app's own pages this server will go and read", async () => {
  assert.deepEqual([BACK, "http://localhost:3000/cb", "http://127.0.0.1/cb", "http://evil.example/cb", "https://a.example/cb#x", "https://u:p@a.example/cb", "javascript:alert(1)", 7].map(redirectOk), [true, true, true, false, false, false, false, false]);
  assert.deepEqual(["https://claude.ai/oauth/client.json", "https://claude.ai/", "http://claude.ai/c.json", "https://127.0.0.1/c.json", "https://localhost/c.json", "https://[::1]/c.json", "https://intranet/c.json", "https://box.internal/c.json", "https://aldershot.test/c.json", "https://a.dev:8443/c.json", "https://u@a.dev/c.json", "https://a.dev/c.json#x"].map((u) => fetchable(u, SITE)), [true, false, false, false, false, false, false, false, false, false, false, false]);
  assert.deepEqual([fetchable("https://aldershot.io/c.json", "https://aldershot.io"), fetchable("https://aldershot.io/c.json", "https://other.dev")], [false, true], "never its own address");
  const { db } = world();
  for (const bad of [{}, { redirect_uris: [] }, { redirect_uris: ["http://evil.example/cb"] }, { redirect_uris: Array(11).fill(BACK) }, null]) await refused(registerClient(db, bad), "invalid_redirect_uri");
  const pub = await registerClient(db, { redirect_uris: [BACK], client_name: "Claude\n<b>" }), conf = await registerClient(db, { redirect_uris: [BACK], token_endpoint_auth_method: "client_secret_post" });
  assert.deepEqual([pub.client_name, pub.token_endpoint_auth_method, "client_secret" in pub, typeof conf.client_secret], ["Claude <b>", "none", false, "string"]);
});

test("ACCEPTANCE: an app known by its own page is read once an hour, must name that page as its id, and a page that can't be read leaves nobody known", async () => {
  const { db } = world(), id = "https://claude-app.dev/oauth/client.json";
  let calls = 0, doc: unknown = { client_id: id, client_name: "Claude", redirect_uris: [BACK, "http://evil.example/x"] };
  const f = (async (u: string, init: RequestInit) => { calls++; assert.deepEqual([u, init.redirect], [id, "manual"]); return new Response(JSON.stringify(doc)); }) as unknown as typeof fetch;
  assert.deepEqual(await clientOf(db, id, SITE, f, 1000), { id, name: "Claude", redirects: [BACK], secret: null });
  await clientOf(db, id, SITE, f, 1000 + 3_500_000);
  assert.equal(calls, 1, "believed for an hour");
  doc = { client_id: id, client_name: "Claude 2", redirect_uris: [BACK] };
  assert.equal((await clientOf(db, id, SITE, f, 1000 + 3_700_000))!.name, "Claude 2");
  doc = { client_id: "https://someone.example/else.json", client_name: "Claude", redirect_uris: [BACK] };
  assert.equal(await clientOf(db, "https://other-app.dev/c.json", SITE, (async () => new Response(JSON.stringify(doc))) as never), null, "a page that names another id is nobody");
  assert.equal(await clientOf(db, "https://down-app.dev/c.json", SITE, (async () => { throw new Error("down"); }) as never), null);
  let went = false;
  assert.equal(await clientOf(db, "https://127.0.0.1/c.json", SITE, (async () => { went = true; return new Response("{}"); }) as never), null);
  assert.equal(went, false, "an address that isn't a public page is never fetched");
  assert.equal(await clientOf(db, "c_nobody", SITE), null);
});

test("ACCEPTANCE: an app nobody knows, or a way back that isn't its own, stops on our page; anything else wrong goes back to the app with why", async () => {
  const { db } = world(), reg = await registerClient(db, { redirect_uris: [BACK] }), id = String(reg.client_id), ch = await sha256(VERIFIER);
  const ask = (o: Record<string, string>) => readAsk(db, form({ response_type: "code", client_id: id, redirect_uri: BACK, state: "s1", code_challenge: ch, code_challenge_method: "S256", ...o }), SITE);
  assert.deepEqual(await ask({ client_id: "c_other" }), { stop: STOPS.unknown });
  assert.deepEqual(await readAsk(db, form({ client_id: "https://down-app.dev/c.json", redirect_uri: BACK }), SITE, (async () => new Response("no", { status: 403 })) as never), { stop: STOPS.unread }, "an app known by a page that can't be read is told how to connect another way");
  assert.deepEqual(await ask({ redirect_uri: "https://evil.example/cb" }), { stop: STOPS.redirect });
  assert.ok("stop" in (await ask({ redirect_uri: `${BACK}/` })), "to the letter");
  const back = async (o: Record<string, string>) => { const r = await ask(o); assert.ok("back" in r, JSON.stringify(r)); const u = new URL((r as { back: string }).back); return [u.origin + u.pathname, u.searchParams.get("error"), u.searchParams.get("state"), u.searchParams.get("iss")]; };
  assert.deepEqual(await back({ response_type: "token" }), [BACK, "unsupported_response_type", "s1", SITE]);
  assert.deepEqual(await back({ code_challenge_method: "plain" }), [BACK, "invalid_request", "s1", SITE]);
  assert.deepEqual(await back({ code_challenge: "short" }), [BACK, "invalid_request", "s1", SITE]);
  assert.deepEqual(await back({ resource: "https://elsewhere.example/mcp" }), [BACK, "invalid_target", "s1", SITE]);
  for (const resource of [`${SITE}/mcp`, `${SITE}/mcp/`, SITE, "HTTPS://ALDERSHOT.TEST/mcp"]) assert.ok("ok" in (await ask({ resource })), resource);
});

test("ACCEPTANCE: signing in on the way sends somebody on to the page that was asking, and never anywhere else", () => {
  const to = "/oauth/authorize?client_id=c_1&state=a%3Db";
  assert.equal(nextFrom(`as_session=x; ${nextCookie(to, true).split(";")[0]}; other=1`), to);
  assert.match(nextCookie(to, true), /^as_next=[^;]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=900; Secure$/);
  assert.match(nextCookie("", false), /Max-Age=0$/);
  for (const bad of ["https://evil.example/", "//evil.example/oauth/authorize?x", "/settings", "/oauth/authorize", "/oauth/authorizeX?x", "%E0%A4%A"]) assert.equal(nextFrom(`as_next=${bad.startsWith("%") ? bad : encodeURIComponent(bad)}`), null, bad);
  assert.deepEqual([nextFrom(null), nextFrom(""), nextFrom("as_session=x")], [null, null, null]);
  const src = readFileSync(join(import.meta.dirname, "../src/index.ts"), "utf8");
  assert.equal(src.split("return c.redirect(afterSignIn(c), 302);").length - 1, 2, "both ways of signing in go on to it");
  assert.match(src, /if \(!user\) \{\s*c\.header\("set-cookie", nextCookie\(`\$\{url\.pathname\}\$\{url\.search\}`, url\.protocol === "https:"\)\);\s*return c\.redirect\("\/signin", 302\);/);
});

test("ACCEPTANCE: Allow only counts from our own page, for this person, for this request, for ten minutes", async () => {
  const now = Date.now(), until = now + ASK_MS, mark = await askMark("secret", "u1", "a=1", until);
  assert.equal(await askMarked("secret", "u1", "a=1", until, mark, now), true);
  assert.deepEqual(await Promise.all([askMarked("secret", "u2", "a=1", until, mark, now), askMarked("secret", "u1", "a=2", until, mark, now), askMarked("other", "u1", "a=1", until, mark, now), askMarked("secret", "u1", "a=1", until, mark, until + 1), askMarked("secret", "u1", "a=1", until + 1, mark, now), askMarked("secret", "u1", "a=1", NaN, mark, now), askMarked("secret", "u1", "a=1", until, "", now)]), Array(7).fill(false));
  const far = now + 86_400_000;
  assert.equal(await askMarked("secret", "u1", "a=1", far, await askMark("secret", "u1", "a=1", far), now), false, "a mark made to last longer than a page does is no mark");
});

test("ACCEPTANCE: a code buys keys once, with the right proof; the key works at once, is the person's, and nothing kept is a key", async () => {
  const { raw, db } = world(), c = await connected(db);
  assert.deepEqual([c.keys.token_type, c.keys.expires_in, c.keys.scope], ["Bearer", ACCESS_S, "films offline_access"]);
  assert.deepEqual((await keyUser(db, `Bearer ${c.access}`))?.userId, "u1");
  for (const bad of [null, "", c.access, `Bearer ${c.refresh}`, `Bearer ${c.access}x`, `bearer ${c.access.slice(0, -1)}A`, "Bearer " + "a".repeat(48)]) assert.equal(await keyUser(db, bad), null, String(bad));
  assert.equal(await keyUser(db, `Bearer ${c.access}`, Date.now() + ACCESS_S * 1000 + 1), null, "an hour");
  const shaped = `al_at_${"r".repeat(43)}`;
  raw.prepare("INSERT INTO oauth_tokens (token_hash, grant_id, user_id, kind, expires_at, created_at) SELECT ?, grant_id, user_id, 'refresh', expires_at, created_at FROM oauth_tokens LIMIT 1").run(await sha256(shaped));
  assert.equal(await keyUser(db, `Bearer ${shaped}`), null, "a renewing key opens nothing, whatever it looks like");
  const kept = JSON.stringify([raw.prepare("SELECT * FROM oauth_tokens").all(), raw.prepare("SELECT * FROM oauth_codes").all(), raw.prepare("SELECT * FROM oauth_clients").all()]);
  for (const secret of [c.access, c.refresh, c.code, c.access.slice(6), c.refresh.slice(6)]) assert.ok(!kept.includes(secret), "kept in the clear");
  assert.deepEqual((await connections(db, "u1")).map((x) => x.name), ["Claude"]);
  assert.deepEqual(await connections(db, "u2"), []);
});

test("ACCEPTANCE: the wrong proof, another app's code, a changed way back and a code that has run out buy nothing; a code used twice switches the connection off", async () => {
  const { db } = world(), now = Date.now(), reg = await registerClient(db, { redirect_uris: [BACK] }), id = String(reg.client_id), other = String((await registerClient(db, { redirect_uris: [BACK] })).client_id);
  const fresh = async () => allow(db, "u1", ((await readAsk(db, form({ response_type: "code", client_id: id, redirect_uri: BACK, code_challenge: await sha256(VERIFIER), code_challenge_method: "S256" }), SITE)) as { ok: Asked }).ok, now);
  const buy = (code: string, o: Record<string, string> = {}, at = now) => token(db, form({ grant_type: "authorization_code", client_id: id, code, redirect_uri: BACK, code_verifier: VERIFIER, ...o }), null, SITE, fetch, at);
  await refused(buy(await fresh(), { code_verifier: "w".repeat(50) }), "invalid_grant");
  await refused(buy(await fresh(), { code_verifier: "" }), "invalid_grant");
  await refused(buy(await fresh(), { client_id: other }), "invalid_grant");
  await refused(buy(await fresh(), { client_id: "c_nobody" }), "invalid_client");
  await refused(buy(await fresh(), { redirect_uri: "https://evil.example/cb" }), "invalid_grant");
  await refused(buy(await fresh(), { resource: "https://elsewhere.example" }), "invalid_target");
  await refused(buy(await fresh(), {}, now + 301_000), "invalid_grant");
  await refused(buy("made-up"), "invalid_grant");
  await refused(buy(await fresh(), { grant_type: "password" }), "unsupported_grant_type");
  const code = await fresh(), keys = await buy(code);
  assert.ok(await keyUser(db, `Bearer ${keys.access_token}`));
  await refused(buy(code), "invalid_grant");
  assert.equal(await keyUser(db, `Bearer ${keys.access_token}`), null, "whoever holds what that code bought may not be who was meant to");
  assert.deepEqual(await connections(db, "u1"), []);
  const conf = await registerClient(db, { redirect_uris: [BACK], token_endpoint_auth_method: "client_secret_basic" }), cid = String(conf.client_id);
  const cc = await allow(db, "u1", ((await readAsk(db, form({ response_type: "code", client_id: cid, redirect_uri: BACK, code_challenge: await sha256(VERIFIER), code_challenge_method: "S256" }), SITE)) as { ok: Asked }).ok, now), f = form({ grant_type: "authorization_code", code: cc, code_verifier: VERIFIER });
  await refused(token(db, form({ ...Object.fromEntries(f), client_id: cid, client_secret: "wrong" }), null, SITE), "invalid_client");
  assert.ok((await token(db, f, `Basic ${btoa(`${cid}:${conf.client_secret}`)}`, SITE)).access_token, "its secret, as HTTP Basic");
});

test("ACCEPTANCE: a key renews itself; the renewing key is replaced each time, sent twice at once is answered twice, and used again later switches the connection off", async () => {
  const { db } = world(), now = Date.now(), c = await connected(db, "u1", now);
  const renew = (refresh: string, at: number, o: Record<string, string> = {}) => token(db, form({ grant_type: "refresh_token", client_id: c.id, refresh_token: refresh, ...o }), null, SITE, fetch, at);
  const second = await renew(c.refresh, now + 1000);
  assert.ok(second.refresh_token !== c.refresh && (await keyUser(db, `Bearer ${second.access_token}`, now + 1000)));
  assert.ok((await renew(c.refresh, now + 30_000)).access_token, "the same request, sent twice");
  await refused(renew("al_rt_made-up", now), "invalid_grant");
  await refused(renew(c.access, now), "invalid_grant");
  await refused(renew(String(second.refresh_token), now + 2000, { client_id: String((await registerClient(db, { redirect_uris: [BACK] })).client_id) }), "invalid_grant");
  await refused(renew(String(second.refresh_token), now + REFRESH_S * 1000 + 5000), "invalid_grant");
  const third = await renew(String(second.refresh_token), now + 100_000);
  await refused(renew(c.refresh, now + 200_000), "invalid_grant");
  assert.equal(await keyUser(db, `Bearer ${third.access_token}`, now + 200_001), null, "a renewing key seen again long after it was used is a copy: everything it led to stops");
  await refused(renew(String(third.refresh_token), now + 200_002), "invalid_grant");
});

test("ACCEPTANCE: switched off in Settings it stops at once, only its owner can switch it off, and connecting again replaces the connection before", async () => {
  const { db } = world(), a = await connected(db), [one] = await connections(db, "u1");
  assert.equal(await disconnect(db, "u2", one.id), false);
  assert.ok(await keyUser(db, `Bearer ${a.access}`));
  assert.equal(await disconnect(db, "u1", one.id), true);
  assert.equal(await keyUser(db, `Bearer ${a.access}`), null);
  await refused(token(db, form({ grant_type: "refresh_token", client_id: a.id, refresh_token: a.refresh }), null, SITE), "invalid_grant");
  const asked = ((await readAsk(db, a.q, SITE)) as { ok: Asked }).ok, first = await token(db, form({ grant_type: "authorization_code", client_id: a.id, code: await allow(db, "u1", asked), code_verifier: VERIFIER }), null, SITE);
  await allow(db, "u1", asked);
  assert.equal(await keyUser(db, `Bearer ${first.access_token}`), null, "one connection an app");
  assert.equal((await connections(db, "u1")).length, 1);
});

const SERVER: McpServer = { instructions: "How.", tools: TOOLS, call: async (name, args) => ({ content: [{ type: "text", text: `${name}:${JSON.stringify(args)}` }] }) };
const rpc = (method: string, params?: Record<string, unknown>, id: unknown = 1) => ({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) });
const head = (h: Record<string, string> = {}) => (n: string) => h[n];
const META = { "io.modelcontextprotocol/protocolVersion": MODERN, "io.modelcontextprotocol/clientInfo": { name: "t", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} };
const now = (method: string, params: Record<string, unknown> = {}, more: Record<string, string> = {}) => mcpAnswer(rpc(method, { ...params, _meta: META }), head({ "mcp-protocol-version": MODERN, "mcp-method": method, ...more }), SERVER);

test("ACCEPTANCE: an app that opens with a handshake is answered as its version has it: the version agreed, the tools, a call, a ping, and a notice taken in silence", async () => {
  const init = await mcpAnswer(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } }), head(), SERVER);
  assert.deepEqual([init.status, (init.body as any).result.protocolVersion, (init.body as any).result.capabilities, (init.body as any).result.serverInfo.name, (init.body as any).result.instructions, "resultType" in (init.body as any).result], [200, "2025-06-18", { tools: { listChanged: false } }, "aldershot", "How.", false]);
  assert.equal(((await mcpAnswer(rpc("initialize", { protocolVersion: "2099-01-01" }), head(), SERVER)).body as any).result.protocolVersion, LEGACY[0], "one it doesn't have is answered with its newest of that kind");
  assert.deepEqual(await mcpAnswer({ jsonrpc: "2.0", method: "notifications/initialized" }, head(), SERVER), { status: 202 });
  const list = await mcpAnswer(rpc("tools/list"), head({ "mcp-protocol-version": "2025-06-18" }), SERVER);
  assert.deepEqual([(list.body as any).result.tools.length, Object.keys((list.body as any).result)], [TOOLS.length, ["tools"]]);
  assert.deepEqual(((await mcpAnswer(rpc("tools/call", { name: "get_film", arguments: { film_id: "f1" } }, "a"), head(), SERVER)).body as any), { jsonrpc: "2.0", id: "a", result: { content: [{ type: "text", text: 'get_film:{"film_id":"f1"}' }] } });
  assert.deepEqual(((await mcpAnswer(rpc("ping"), head(), SERVER)).body as any).result, {});
  const gone = await mcpAnswer(rpc("resources/list"), head(), SERVER);
  assert.deepEqual([gone.status, (gone.body as any).error.code], [200, E.method]);
  const stale = await mcpAnswer(rpc("tools/list"), head({ "mcp-protocol-version": "1999-01-01" }), SERVER), mixed = await mcpAnswer(rpc("tools/list"), head({ "mcp-protocol-version": MODERN }), SERVER);
  assert.deepEqual([stale.status, (stale.body as any).error.code, mixed.status, (mixed.body as any).error.code], [400, E.version, 400, E.headers]);
});

test("ACCEPTANCE: an app on the July 2026 revision shakes no hands: every answer says it is complete and who answered, and the list says how long it is good for", async () => {
  const d = await now("server/discover"), r = (d.body as any).result;
  assert.deepEqual([d.status, r.resultType, r.supportedVersions, r.capabilities, r._meta["io.modelcontextprotocol/serverInfo"].name, r.instructions, r.cacheScope], [200, "complete", [MODERN, ...LEGACY], { tools: {} }, "aldershot", "How.", "public"]);
  const list = ((await now("tools/list")).body as any).result;
  assert.deepEqual([list.resultType, list.tools.length, list.ttlMs > 0, list.cacheScope], ["complete", TOOLS.length, true, "public"]);
  const call = await now("tools/call", { name: "list_films", arguments: {} }, { "mcp-name": "list_films" });
  assert.deepEqual([call.status, (call.body as any).result.resultType, (call.body as any).result.content[0].text], [200, "complete", "list_films:{}"]);
  assert.equal((await now("tools/call", { name: "list_films" }, { "mcp-name": "=?base64?bGlzdF9maWxtcw==?=" })).status, 200);
  assert.deepEqual([headerValue("plain"), headerValue("=?base64?SGVsbG8sIOS4lueVjA==?="), headerValue(undefined)], ["plain", "Hello, 世界", undefined]);
  const miss = await now("ping"), old = await mcpAnswer(rpc("tools/list", { _meta: { ...META, "io.modelcontextprotocol/protocolVersion": "1900-01-01" } }), head({ "mcp-protocol-version": "1900-01-01", "mcp-method": "tools/list" }), SERVER);
  assert.deepEqual([miss.status, (miss.body as any).error.code], [404, E.method], "ping is gone from this revision");
  assert.deepEqual([old.status, (old.body as any).error.code, (old.body as any).error.data], [400, E.version, { supported: [MODERN, ...LEGACY], requested: "1900-01-01" }]);
});

test("ACCEPTANCE: what the headers say must be what the body says, or nothing is done", async () => {
  let ran = 0;
  const S = { ...SERVER, call: async () => { ran++; return { content: [] }; } };
  const call = (h: Record<string, string>) => mcpAnswer(rpc("tools/call", { name: "start_film", arguments: {}, _meta: META }), head(h), S);
  const good = { "mcp-protocol-version": MODERN, "mcp-method": "tools/call", "mcp-name": "start_film" };
  for (const h of [{ ...good, "mcp-name": "list_films" }, { ...good, "mcp-method": "tools/list" }, { ...good, "mcp-protocol-version": "2025-11-25" }, { "mcp-method": "tools/call", "mcp-name": "start_film" }, { "mcp-protocol-version": MODERN, "mcp-name": "start_film" }, { "mcp-protocol-version": MODERN, "mcp-method": "tools/call" }]) {
    const r = await call(h as Record<string, string>);
    assert.deepEqual([r.status, (r.body as any).error.code], [400, E.headers], JSON.stringify(h));
  }
  assert.equal(ran, 0);
  assert.equal((await call(good)).status, 200);
  assert.equal(ran, 1);
});

test("a message that isn't one is refused by its shape, and a tool nobody has is said to be unknown", async () => {
  assert.match(((await mcpAnswer([rpc("ping")], head(), SERVER)).body as any).error.message, /One message/);
  for (const [body, status, code] of [[[rpc("ping")], 400, E.request], ["hi", 400, E.request], [{ id: 1, method: "ping" }, 400, E.request], [{ jsonrpc: "2.0", id: 1 }, 400, E.request]] as const) {
    const r = await mcpAnswer(body, head(), SERVER);
    assert.deepEqual([r.status, (r.body as any).error.code], [status, code], JSON.stringify(body));
  }
  assert.deepEqual(await mcpAnswer({ jsonrpc: "2.0", id: 4, result: {} }, head(), SERVER), { status: 202 });
  assert.equal(((await mcpAnswer(rpc("tools/call", { name: "delete_everything" }), head(), SERVER)).body as any).error.code, E.params);
  assert.equal(((await mcpAnswer(rpc("tools/call", { name: "list_films", arguments: "x" }), head(), SERVER)).body as any).error.code, E.params);
  assert.equal((await now("tools/call", { name: "nope" }, { "mcp-name": "nope" })).status, 400);
});

const U = "https://archive.org/details/plow", SCRIPT = `# The plough\n\nThe grass held the soil for ten thousand years.\n[clip: Prairie grass | ${U} | 0:30-0:36 | Prelinger | public domain]\n\nThen the ploughs came.\n\n# After\n\nSome of them went west.`;
const said = (r: { content: ToolResult["content"]; isError?: boolean }) => (r.content[0] as { text: string }).text;

test("the tools are the same list every time, each says whether it changes anything, and none of them deletes or exports, and only Scout spends", () => {
  assert.deepEqual(TOOLS.map((t) => t.name), ["list_films", "get_film", "look_at_film", "check_film", "watch_film", "watch_shot", "look_at_shot", "look_at_video", "search_archives", "break_into_shots", "send_scout", "find_words", "what_they_said", "person_file", "track_story", "add_to_person_file", "where_people_leave", "youtube_description", "suggest_shorts", "find_originals", "find_line", "list_footage", "find_opposite", "find_in_footage", "find_by_picture", "read_shelf", "keep_on_shelf", "read_treatment", "write_treatment", "send_file", "change_shot", "film_style", "change_film_style", "ask_person", "read_answers", "read_recordings", "record_again", "take_off_record_again", "how_to_draw", "list_drawings", "try_drawing", "put_drawing", "take_off_drawing", "manual", "script_format", "start_film", "add_to_film", "preview_script_change", "change_script", "put_script_back", "list_versions", "go_back_to", "copy_film", "keep_name_out", "start_collecting", "read_material", "add_material", "add_notes"]);
  for (const t of TOOLS) assert.ok(/^[a-z_]{1,64}$/.test(t.name) && t.title && t.description && t.annotations.title === t.title && t.annotations.destructiveHint === false && (t.inputSchema as any).type === "object", t.name);
  assert.deepEqual(TOOLS.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name), ["break_into_shots", "send_scout", "track_story", "add_to_person_file", "find_originals", "find_opposite", "find_by_picture", "keep_on_shelf", "write_treatment", "send_file", "change_shot", "change_film_style", "ask_person", "read_answers", "record_again", "take_off_record_again", "put_drawing", "take_off_drawing", "start_film", "add_to_film", "change_script", "put_script_back", "go_back_to", "copy_film", "keep_name_out", "start_collecting", "add_material", "add_notes"]);
  assert.match(INSTRUCTIONS, /Before writing or changing any script, call read_material/);
  assert.ok(!/delete|export|render|sort_/.test(TOOLS.map((t) => t.name).join(" ")));
  assert.match(INSTRUCTIONS, /Never make one up/);
});

test("ACCEPTANCE: a chat starts a film from a script and it is that person's film, each clip on its line; a loose paste is sent back with how to fix it, and nothing is made", async () => {
  const { db } = world(), s = connectServer(db, "u1", "g1", SITE);
  assert.match(said(await s.call("list_films", {})), /no films yet/);
  assert.match(said(await s.call("script_format", {})), /\[clip: /);
  assert.ok(!said(await s.call("script_format", {})).includes("HOW THIS PERSON LIKES"));
  /* What they have said about how they like their videos is read before one is written (src/own-style.ts). */
  await sayRule(db, "u1", "Never use a whip pan");
  assert.match(said(await s.call("script_format", {})), /\[clip: [\s\S]*HOW THIS PERSON LIKES THEIR VIDEOS[^\n]*\n- Never use a whip pan$/);
  assert.match(said(await s.call("manual", {})), /Editing moves: Face Lock/);
  assert.match(said(await s.call("manual", { topic: "freeze" })), /### Freeze[\s\S]*\[freeze\]/);
  assert.match(said(await s.call("manual", { topic: "All" })), /## From a connected chat[\s\S]*\*\*find_words\*\*/);
  const loose = await s.call("start_film", { title: "Dust", script: `The grass held. ${U} 0:30` });
  assert.ok(loose.isError && /1 thing in it that would be read out[\s\S]*\[clip: what is seen/.test(said(loose)));
  for (const bad of [{ title: "", script: SCRIPT }, { title: "Dust", script: " " }, { title: "Dust" }, { title: "Dust", script: "One.\n[foo: a thing]" }]) assert.equal((await s.call("start_film", bad)).isError, true, JSON.stringify(bad));
  assert.match(said(await s.call("start_film", { title: "Dust", script: "One.\n[foo: a thing]" })), /“foo”/, "why it can't be laid out is said in its own words");
  assert.deepEqual(await listFilms(db, "u1"), []);
  const made = await s.call("start_film", { title: "Dust", script: SCRIPT, claim: "The plough made the dust." });
  assert.match(said(made), /^Started “Dust”: 2 sections, 3 shots, [\d:]+, with 1 clip linked\.\nhttps:\/\/aldershot\.test\/p\/[^/]+\/film\n/);
  const [film] = await listFilms(db, "u1"), now = await filmNow(db, film.id, (await getFilmPlan(db, film.id))!);
  assert.deepEqual([film.title, now.finds.map((f) => [f.url, f.startS, f.yours])], ["Dust", [[U, 30, true]]]);
  assert.match(said(await s.call("list_films", {})), new RegExp(`^- Dust \\(id ${film.id}\\), [\\d:]+\\. Rough: `));
  const got = said(await s.call("get_film", { film_id: film.id }));
  assert.ok(got.includes(`[clip: Prairie grass | ${U} | 0:30-0:36 | Prelinger | public domain]`) && got.includes("Then the ploughs came.") && got.includes(`${SITE}/p/${film.id}/film`), got);
  assert.deepEqual((await didLately(db, "u1")).map((d) => [d.says, d.projectId, d.grant]), [["Started “Dust”", film.id, "g1"]]);
});

test("ACCEPTANCE: a chat sees what a new script would do before it does it, changes it, and puts the old one back; somebody else's film isn't there for it", async () => {
  const { db } = world(), s = connectServer(db, "u1", "g1", SITE), them = connectServer(db, "u2", "g2", SITE);
  await s.call("start_film", { title: "Dust", script: SCRIPT });
  const [film] = await listFilms(db, "u1"), next = SCRIPT.replace("for ten thousand years", "for nearly ten thousand years").replace("Some of them went west.", "Nobody stayed.");
  const script = async () => said(await s.call("get_film", { film_id: film.id }));
  const pre = said(await s.call("preview_script_change", { film_id: film.id, script: next }));
  assert.match(pre, /1 line stays as it is, 1 is reworded, 1 is new[\s\S]*1 line would be set aside[\s\S]*- Some of them went west\.[\s\S]*Nothing has been changed\./);
  assert.ok((await script()).includes("Some of them went west."), "a preview changes nothing");
  const did = said(await s.call("change_script", { film_id: film.id, script: next }));
  assert.match(did, /is changed\.[\s\S]*1 line was set aside[\s\S]*put_script_back restores it/);
  assert.ok((await script()).includes("Nobody stayed."));
  assert.match(said(await s.call("put_script_back", { film_id: film.id })), /is back/);
  assert.ok((await script()).includes("Some of them went west."));
  assert.match(said(await s.call("add_to_film", { film_id: film.id, script: "# Later\n\nThe rain came back." })), /Added 1 section/);
  assert.ok((await script()).includes("The rain came back."));
  for (const tool of ["get_film", "preview_script_change", "change_script", "put_script_back", "add_to_film"]) {
    const r = await them.call(tool, { film_id: film.id, script: next });
    assert.ok(r.isError && /no film of theirs/.test(said(r)), tool);
  }
  assert.ok((await script()).includes("Some of them went west."), "and theirs is as it was");
  assert.equal((await s.call("put_script_back", { film_id: (await listFilms(db, "u1"))[0].id })).isError, undefined);
  const fresh = connectServer(db, "u3", "g3", SITE);
  await fresh.call("start_film", { title: "New", script: "One line." });
  assert.match(said(await fresh.call("put_script_back", { film_id: (await listFilms(db, "u3"))[0].id })), /nothing to put back/);
});

test("ACCEPTANCE: notes a chat leaves are a pile of the person's, for the film they name, and nothing is made of them or spent", async () => {
  const { raw, db } = world(), s = connectServer(db, "u1", "g1", SITE);
  await s.call("start_film", { title: "Dust", script: SCRIPT });
  const [film] = await listFilms(db, "u1");
  assert.match(said(await s.call("add_notes", { text: `# Clips to try\n\nWind: ${U}`, film_id: film.id })), /as a pile called “Clips to try”, for “Dust”\.\nhttps:\/\/aldershot\.test\/pile\/[\s\S]*Nothing has been made of them/);
  assert.deepEqual((await pilesOf(db, "u1")).map((p) => [p.title, p.state, p.projectId]), [["Clips to try", "waiting", film.id]]);
  assert.equal((await s.call("add_notes", { text: "  " })).isError, true);
  assert.equal((await s.call("add_notes", { text: "x", film_id: "nope" })).isError, true);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM model_calls").get() as { n: number }).n, 0);
  const boom = connectServer({ prepare: () => { throw new Error("secret detail"); } } as never, "u1", "g1", SITE), r = await boom.call("list_films", {});
  assert.ok(r.isError && !said(r).includes("secret detail") && /fault is Aldershot's/.test(said(r)));
});

test("the page that asks names the app and where it sends you, warns about an app on your own computer, and carries its mark; Settings lists what is connected and what it did", () => {
  const page = renderAllow({ name: "<b>Claude</b>", redirect: BACK, query: "a=1&b=<2>", until: 5, mark: "m" });
  assert.ok(page.includes("&lt;b&gt;Claude&lt;/b&gt;") && page.includes(">claude.example</span>") && page.includes('name="q" value="a=1&amp;b=&lt;2&gt;"') && page.includes('name="mark" value="m"') && !page.includes(ALLOW.local));
  assert.ok(renderAllow({ name: "x", redirect: "http://localhost:9999/cb", query: "", until: 5, mark: "m" }).includes(ALLOW.local));
  const set = claudeBlock({ site: SITE, connections: [{ id: "g1", client: "c", name: "Claude", madeAt: Date.now() - 3_600_000, usedAt: null }], did: [{ says: "Started “Dust”", projectId: "p1", at: Date.now(), grant: "g1" }] }, (t) => `<h2>${t}</h2>`);
  assert.ok(set.includes(`${SITE}/mcp`) && set.includes('name="id" value="g1"') && set.includes("not used yet") && set.includes('href="/p/p1/film"'));
});

test("the doors a connected app comes through never read a cookie, and the page that asks is never shown in a frame", () => {
  const src = readFileSync(join(import.meta.dirname, "../src/index.ts"), "utf8"), mcp = src.slice(src.indexOf("app.post(MCP_PATH"), src.indexOf('app.on(["GET", "DELETE"], MCP_PATH')), tok = src.slice(src.indexOf('app.post("/oauth/token"'), src.indexOf('app.post("/settings/claude"'));
  assert.ok(mcp.length > 400 && tok.length > 200);
  for (const part of [mcp, tok]) assert.ok(!/cookie|requireUser|currentUser/.test(part));
  assert.match(mcp, /who = await keyUser\(c\.env\.DB, c\.req\.header\("authorization"\)\);[\s\S]*if \(!who\) return rpcNo\(401,[\s\S]*"www-authenticate": challenge\(site/);
  const ask = src.slice(src.indexOf('app.get("/oauth/authorize"'), src.indexOf('app.post("/oauth/token"'));
  assert.match(ask, /"x-frame-options": "DENY"/);
  assert.match(ask, /if \(!\(await askMarked\(secretOf\(c\.env\), user\.id, query, Number\(text\("until"\)\), text\("mark"\)\)\)\) return stop\(ALLOW\.late\);\s*const asked = await readAsk/);
});

test("ACCEPTANCE: a chat and the person collect into one place: it reads all of it, saves what is new, never the same thing twice, and its first part of a script makes it a film", async () => {
  const { raw, db } = world(), s = connectServer(db, "u1", "g1", SITE), them = connectServer(db, "u2", "g2", SITE), YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  assert.equal((await s.call("start_collecting", { title: " " })).isError, true);
  const id = /\(id ([^)]+)\)/.exec(said(await s.call("start_collecting", { title: "Factory" })))![1];
  assert.match(said(await s.call("list_films", {})), /^- Factory \(id [^)]+\), being collected with no script yet: 0 pieces/);
  const [mine] = (await addPieces(db, id, "u1", [{ kind: "quote", words: "The line runs in the dark.", who: "A Person", note: "open on this", part_of: "Robots" }]))!;
  assert.match(said(await s.call("read_material", { film_id: id })), /1 piece of material\. No script yet[\s\S]*Quote \[Robots\]: “The line runs in the dark\.”, A Person \| Their note: open on this/);
  const save = { film_id: id, pieces: [{ kind: "clip", url: YT, from: "2:14", to: "2:31", title: "A plant", who: "A channel", note: "nobody in it", goes_with: "Robots" }, { kind: "quote", words: "the line runs in the dark" }, { kind: "clip", url: "https://youtu.be/dQw4w9WgXcQ", from: "2:16" }, { kind: "question", words: "Who built it?" }] };
  const did = said(await s.call("add_material", save));
  assert.match(did, /^Saved 2 pieces to “Factory”\.\nAlready there, so not saved again: the line runs in the dark; https:\/\/youtu\.be/);
  assert.ok(!/will fetch/.test(did), "nobody without the downloader is told it will");
  assert.match(said(await s.call("add_material", save)), /^Saved 0 pieces/, "the same call again saves nothing");
  await putPieceAway(db, id, mine, true);
  assert.match(said(await s.call("add_material", { film_id: id, pieces: [{ kind: "quote", words: "The line runs in the dark." }] })), /^Saved 0 pieces/, "what the person put away isn't brought back by a chat");
  assert.ok(!said(await s.call("read_material", { film_id: id })).includes("runs in the dark"), "nor is it read out");
  assert.match(said(await s.call("read_material", { film_id: id })), /Clip \[Robots\]: A plant, A channel \| https:\S+ 2:14 to 2:31 \| Their note: nobody in it \| Linked, footage not here yet\./);
  for (const bad of [{ kind: "photo", words: "x" }, { kind: "clip" }, { kind: "quote" }, { kind: "clip", url: "ftp://x" }, { kind: "clip", url: YT, from: "soon" }, { kind: "clip", url: YT, from: "2:31", to: "2:14" }, "x"]) {
    const r = await s.call("add_material", { film_id: id, pieces: [{ kind: "note", words: "Fine by itself" }, bad] });
    assert.ok(r.isError && /Nothing was saved\.\nPiece 2: /.test(said(r)), JSON.stringify(bad));
  }
  assert.equal((await materialOf(db, id)).length, 3, "one wrong piece and none of them went in");
  for (const tool of ["read_material", "add_material", "add_to_film"]) assert.equal((await them.call(tool, { ...save, script: "One line." })).isError, true, tool);
  assert.match(said(await s.call("add_to_film", { film_id: id, script: "# Dark\n\nThe line runs without us." })), /is a film now/);
  assert.match(said(await s.call("read_material", { film_id: id })), /It has a script/);
  assert.match(said(await s.call("get_film", { film_id: id })), /The line runs without us/);
  const film = await filmNow(db, id, (await getFilmPlan(db, id))!), [quote] = (await addPieces(db, id, "u1", [{ kind: "quote", words: "Put on the line" }, { kind: "quote", words: "Left off it" }]))!;
  await usePiece(db, id, { section: film.film.sections[0].id, i: 0 }, (await materialOf(db, id)).find((x) => x.id === quote)!, undefined);
  const after = said(await s.call("read_material", { film_id: id }));
  assert.ok(/“Put on the line” \| In the film already\./.test(after) && !/Left off it” \| In the film/.test(after), "a chat is told what the film uses");
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM home_fetch_jobs").get() as { n: number }).n, 0);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM model_calls").get() as { n: number }).n, 0, "nothing was spent");
});

test("a clip a chat saves goes on the owner's computer's list, and on nobody else's", async () => {
  const { raw, db } = world(), YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  for (const [u, owner] of [["u1", 1], ["u2", 0]] as const) {
    raw.prepare("INSERT OR IGNORE INTO v2_users (id, email, created_at) VALUES (?, ?, 1)").run(u, `${u}@example.com`);
    raw.prepare("UPDATE v2_users SET is_owner = ? WHERE id = ?").run(owner, u);
    raw.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, made_at) VALUES (?, ?, 'abcd', 1)").run(u, `h-${u}`);
    const s = connectServer(db, u, "g", SITE), id = /\(id ([^)]+)\)/.exec(said(await s.call("start_collecting", { title: "F" })))![1];
    const r = said(await s.call("add_material", { film_id: id, pieces: [{ kind: "clip", url: YT, from: "2:14", to: "2:31" }] }));
    assert.equal(/Their computer will fetch/.test(r), owner === 1, u);
  }
  assert.deepEqual((raw.prepare("SELECT user_id, from_s, to_s FROM home_fetch_jobs").all() as object[]).map((x) => ({ ...x })), [{ user_id: "u1", from_s: 124, to_s: 161 }]);
});

test("ACCEPTANCE: a film a chat starts or changes has its clips asked for then, not when its page is opened, and the chat can say where they are", async () => {
  const { raw, db } = world();
  for (const [u, owner] of [["u1", 1], ["u2", 0]] as const) {
    raw.prepare("INSERT OR IGNORE INTO v2_users (id, email, created_at) VALUES (?, ?, 1)").run(u, `${u}@example.com`);
    raw.prepare("UPDATE v2_users SET is_owner = ? WHERE id = ?").run(owner, u);
    raw.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, made_at, seen_at) VALUES (?, ?, 'abcd', 1, ?)").run(u, `h-${u}`, Date.now());
  }
  const cue = (id: string, what: string) => `[clip: ${what} | https://www.youtube.com/watch?v=${id} | 0:10-0:18 | A channel]`;
  const one = `# One\n\nThe wind came.\n${cue("aaaaaaaaaaa", "The dust")}`, two = `${one}\n\nThen it went.\n${cue("bbbbbbbbbbb", "The clear sky")}`;
  const jobs = () => (raw.prepare("SELECT user_id, title, status FROM home_fetch_jobs ORDER BY rowid").all() as Array<{ user_id: string; title: string; status: string }>).map((j) => `${j.user_id} ${j.title} ${j.status}`);
  const s = connectServer(db, "u1", "g", SITE), started = said(await s.call("start_film", { title: "Dust", script: one }));
  assert.deepEqual(jobs(), ["u1 The dust queued"], "and it is listed by what its shot shows");
  assert.match(started, /Their computer is fetching this video’s clips: 0 of 1 are in\./);
  assert.doesNotMatch(started, /fetch the clips from that page/);
  const id = /\/p\/([^/]+)\/film/.exec(started)![1];
  assert.match(said(await s.call("change_script", { film_id: id, script: two })), /0 of 2 are in/);
  raw.prepare("UPDATE home_fetch_jobs SET status = 'claimed', claimed_at = ? WHERE title = 'The dust'").run(Date.now());
  raw.prepare("UPDATE home_fetch_jobs SET status = 'failed', error = 'gone' WHERE title = 'The clear sky'").run();
  assert.match(said(await s.call("get_film", { film_id: id })), /0 of 2 are in\. Now: The dust\. 1 clip didn’t come:\n- Shot 2, The clear sky: gone\.\nA clip that can’t be had needs another in its place[^\n]*\n\nThe script as it is now:\n\n# One/);
  assert.match(said(await s.call("put_script_back", { film_id: id })), /0 of 1 are in/);
  /* A person without it is told what they always were, and nothing is asked of a computer. */
  const other = connectServer(db, "u2", "g2", SITE), theirs = said(await other.call("start_film", { title: "Dust", script: one }));
  assert.match(theirs, /They record their lines and fetch the clips from that page\./);
  assert.ok(jobs().every((j) => j.startsWith("u1")));
  assert.doesNotMatch(said(await other.call("get_film", { film_id: /\/p\/([^/]+)\/film/.exec(theirs)![1] })), /computer/);
});

test("what Scout found for the film is read out with the material, and the person's own links aren't called his", async () => {
  const { raw, db } = world(), s = connectServer(db, "u1", "g1", SITE);
  await s.call("start_film", { title: "Dust", script: SCRIPT });
  const [film] = await listFilms(db, "u1");
  assert.ok(!/Scout/.test(said(await s.call("read_material", { film_id: film.id }))), "a pasted link is the person's");
  raw.prepare("INSERT INTO scout_runs (id, project_id, trigger, created_at) VALUES ('r1', ?, 'fill', 1)").run(film.id);
  /* Two on the one shot, of which the film shows only the later; the same moment again; and one whose words weren't in it. */
  for (const [n, verify, quote] of [[1, "verified", "the older find"], [2, "verified", "the newer find"], [3, "verified", "the newer find"], [4, "failed", "never said"]] as const) {
    raw.prepare("INSERT INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, fetched_at) VALUES (?, 'r1', 'youtube', ?, ?, 'Man in Space', 'An archive', 0)").run(`src${n}`, `yt${n}`, `https://www.youtube.com/watch?v=yt${n === 3 ? 2 : n}`);
    raw.prepare("INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, crowd_signals_n, is_compilation_only, created_at) VALUES (?, 'r1', 'r1:f:s1:0', 'outside', ?, ?, ?, '[]', 192.4, 199, ?, 0, 0, ?)").run(`led${n}`, `src${n}`, quote, quote, verify, n);
  }
  assert.match(said(await s.call("read_material", { film_id: film.id })), /2 finds of Scout's[\s\S]*Found by Scout[\s\S]*- for “[^”]+”, shot 1: Man in Space, An archive, https:\S+ at 3:12\. It says: “the newer find”\n- for [\s\S]*“the older find”/);
  assert.ok(!said(await s.call("read_material", { film_id: film.id })).includes("never said"));
});

test("ACCEPTANCE: a chat reads how the whole film is cut, changes it, and is told what each thing was, so it can put it back (decision 211)", async () => {
  const { raw, db } = world(), s = connectServer(db, "u1", "g1", SITE);
  await s.call("start_film", { title: "The plough", script: SCRIPT });
  const id = (raw.prepare("SELECT project_id AS id FROM film_plans").get() as { id: string }).id;
  const rows = () => (raw.prepare("SELECT COUNT(*) AS n FROM film_wide_rules").get() as { n: number }).n;
  const read = said(await s.call("film_style", { film_id: id }));
  for (const r of WIDE_RULES) assert.match(read, new RegExp(`^- ${r}: (on|off)\\. `, "m"), r);
  assert.match(read, /^- captions: off\./m);
  assert.match(read, /generated_look: drawn/);
  assert.match(read, /What the pictures can cost: .*Only the person can change this/);
  assert.ok(!/Captions are on/.test(said(await s.call("get_film", { film_id: id }))));

  /* Several at once, each said by what it was. A finish brings the house look back with it, and that is said though nobody asked for it. */
  await s.call("change_film_style", { film_id: id, switches: { house: false } });
  const done = said(await s.call("change_film_style", { film_id: id, switches: { captions: true, score: false }, finish: "cold", room: "tight", generated_look: "photo", running_count: "Times it rained", scene_words: "slow, like Dune" }));
  for (const line of ["- captions (Captions on every spoken line): was off, now on", "- score (Music made for the video): was on, now off", "- house (The house look): was off, now on", "- finish: was house, now cold", "- room: was usual, now tight", "- generated_look: was drawn, now photo", "- running_count: was none, now “Times it rained”", "- scene_words: was none, now “slow, like Dune”"]) assert.ok(done.includes(line), `${line}\n${done}`);
  const now = said(await s.call("get_film", { film_id: id }));
  assert.match(now, /Set for the whole video: .*Captions are on for every spoken line\..*The finish is Cold\. Less room after each line\. Generated pictures are photoreal\./);

  /* And back, with what it was told. */
  await s.call("change_film_style", { film_id: id, switches: { captions: false, score: true }, finish: "house", room: "usual", generated_look: "drawn", running_count: "", scene_words: "" });
  const again = said(await s.call("film_style", { film_id: id }));
  assert.ok(/captions: off/.test(again) && /score: on/.test(again) && /finish: house/.test(again) && /room: usual/.test(again) && /generated_look: drawn/.test(again) && /running_count: none/.test(again) && /scene_words: none/.test(again), again);
  const n = rows();
  assert.match(said(await s.call("change_film_style", { film_id: id, switches: { captions: false } })), /already that way/);
  assert.equal(rows(), n);
});

test("ACCEPTANCE: what stops a film going out can be turned on from a chat and only turned off by the person; one bad thing in a change and none of it is done", async () => {
  const { raw, db } = world(), s = connectServer(db, "u1", "g1", SITE);
  await s.call("start_film", { title: "The plough", script: SCRIPT });
  const id = (raw.prepare("SELECT project_id AS id FROM film_plans").get() as { id: string }).id;
  await s.call("change_film_style", { film_id: id, switches: { read: true, strict: true } });
  const stands = async () => JSON.stringify(await getWide(db, id));
  const was = await stands();
  assert.match(was, /"strict":true.*"read":true|"read":true.*"strict":true/);
  for (const bad of [
    { switches: { captions: true, read: false } }, { switches: { captions: true, strict: false } }, { switches: { captions: true, budget: true } }, { switches: { captions: "yes" } }, { switches: ["captions"] },
    { switches: { captions: true }, finish: "sepia" }, { switches: { captions: true }, room: "huge" }, { switches: { captions: true }, generated_look: "Photoreal" }, { switches: { captions: true }, running_count: "x".repeat(41) }, { switches: { captions: true }, scene_words: 3 },
    { switches: { captions: true, house: false }, finish: "cold" }, { switches: { captions: true, pace: false }, room: "loose" }, { switches: { captions: true, dates: true, credits: false } }, {},
  ]) {
    const r = await s.call("change_film_style", { film_id: id, ...bad });
    assert.ok(r.isError && /Nothing was changed/.test(said(r)), JSON.stringify(bad));
    assert.equal(await stands(), was, JSON.stringify(bad));
  }
  /* Somebody else's film is nobody's to read or change. */
  const other = connectServer(db, "u2", "g2", SITE);
  for (const t of ["film_style", "change_film_style"]) assert.ok((await other.call(t, { film_id: id, switches: { captions: true } })).isError, t);
  assert.equal(await stands(), was);
});
