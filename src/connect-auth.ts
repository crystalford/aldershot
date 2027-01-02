/**
 * CONNECTING AN APP TO SOMEBODY'S ALDERSHOT (decision 80).
 *
 * The owner, 24 and 25 Dec 2026: he builds his films in Claude chats and wants
 * Aldershot behind them ("a kind of server… best of both worlds"; "is that
 * MCP?… almost like a satellite where they could leverage the Aldershot
 * technology"). In Claude that is a connector: an address, and a sign-in.
 *
 * This file is the sign-in, as the protocol's own rules have it (OAuth 2.1 as
 * MCP's authorization spec profiles it): the app finds out where to send the
 * person, the person says yes on a page of ours while signed in, and the app
 * gets a key that is only for /mcp, lasts an hour, and renews itself.
 *
 * WHAT IS KEPT. Never a key or a code: their SHA-256, as the agent key and the
 * home downloader's are (src/agent.ts). A code is spent once. A renewing key
 * is replaced each time it is used, and one used twice a while apart is taken
 * as stolen: the connection is switched off and the person connects again.
 *
 * WHO AN APP IS. It says, and that is all anybody knows: a name and where it
 * will send the person back to. So the page that asks shows both, and the
 * address it sends back to must be one the app gave first, to the letter.
 */
import { ulid } from "./id.ts";
import { hmac, safeEqual, sha256 } from "./auth.ts";

export const MCP_PATH = "/mcp";
export const SCOPES = ["films", "offline_access"] as const;
const SCOPE_SAID = SCOPES.join(" ");
export const ACCESS_S = 3600, REFRESH_S = 90 * 86_400, CODE_S = 300;
/** A renewing key used again this soon after its first use is a request sent twice, and is answered again. Later, it is a copy. */
const TWICE_S = 60;
/** How long a client's own page about itself is believed before it is read again. */
const CLIENT_FRESH_MS = 3600_000;

export const resourceOf = (origin: string): string => `${origin}${MCP_PATH}`;
/** Where an app is told to look (RFC 9728). */
export const protectedResource = (origin: string) => ({ resource: resourceOf(origin), authorization_servers: [origin], scopes_supported: [...SCOPES], bearer_methods_supported: ["header"], resource_name: "Aldershot" });
/** How an app signs somebody in (RFC 8414). */
export const serverMetadata = (origin: string) => ({
  issuer: origin,
  authorization_endpoint: `${origin}/oauth/authorize`,
  token_endpoint: `${origin}/oauth/token`,
  registration_endpoint: `${origin}/oauth/register`,
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
  scopes_supported: [...SCOPES],
  client_id_metadata_document_supported: true,
  authorization_response_iss_parameter_supported: true,
});
/** What an app is told when it comes with no key, or one that no longer works: where to start. */
export const challenge = (origin: string, error?: string): string => `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource${MCP_PATH}", scope="films"${error ? `, error="${error}"` : ""}`;

// ── who an app is ───────────────────────────────────────────────────────

export interface Client { id: string; name: string; redirects: string[]; /** The SHA-256 of its secret, when it asked for one. */ secret: string | null }
export class OAuthError extends Error {
  readonly error: string;
  readonly status: 400 | 401;
  constructor(error: string, says: string, status: 400 | 401 = 400) { super(says); this.error = error; this.status = status; }
}

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max) : "");
const local = (host: string): boolean => host === "localhost" || host === "127.0.0.1" || host === "[::1]";
/** An address an app may send the person back to: https, or the person's own computer. */
export function redirectOk(uri: unknown): uri is string {
  if (typeof uri !== "string" || uri.length > 500) return false;
  try {
    const u = new URL(uri);
    return !u.hash && !u.username && !u.password && (u.protocol === "https:" || (u.protocol === "http:" && local(u.hostname)));
  } catch {
    return false;
  }
}
const random = (): string => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** An app registering itself (RFC 7591). What comes back is what it asked for, as kept. */
export async function registerClient(db: D1Database, body: unknown, now = Date.now()): Promise<Record<string, unknown>> {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const redirects = Array.isArray(b.redirect_uris) ? b.redirect_uris : [];
  if (!redirects.length || redirects.length > 10 || !redirects.every(redirectOk)) throw new OAuthError("invalid_redirect_uri", "redirect_uris must be one to ten https addresses, or http on localhost.");
  const method = b.token_endpoint_auth_method === "client_secret_post" || b.token_endpoint_auth_method === "client_secret_basic" ? b.token_endpoint_auth_method : "none";
  const id = `c_${ulid(now)}`, name = text(b.client_name, 80) || "An app", secret = method === "none" ? null : random();
  await db.prepare("INSERT INTO oauth_clients (id, name, redirect_uris, secret_hash, fetched_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)").bind(id, name, JSON.stringify(redirects), secret ? await sha256(secret) : null, now).run();
  return { client_id: id, client_id_issued_at: Math.floor(now / 1000), client_name: name, redirect_uris: redirects, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: method, ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}) };
}

/** Whether an address is one this server will go and read: a public https page that isn't a bare number, a private name, or us. */
export function fetchable(url: string, self: string): boolean {
  try {
    const u = new URL(url), h = u.hostname.toLowerCase();
    if (u.protocol !== "https:" || u.username || u.password || u.port || u.pathname === "/" || u.hash) return false;
    if (h === new URL(self).hostname || /^[\d.]+$/.test(h) || h.includes(":") || h.startsWith("[") || !h.includes(".")) return false;
    return !/\.(?:local|localhost|internal|lan|home|corp|test|invalid|example)$/.test(h);
  } catch {
    return false;
  }
}

type Fetch = typeof fetch;
/**
 * The app a client id names. An id that is an https address is the app's own
 * page about itself (a Client ID Metadata Document): it is read, has to name
 * that same address as its id, and is believed for an hour. Any other id is
 * one this server gave out.
 */
export async function clientOf(db: D1Database, id: string, self: string, f: Fetch = fetch, now = Date.now()): Promise<Client | null> {
  if (!id || id.length > 500) return null;
  const row = await db.prepare("SELECT id, name, redirect_uris, secret_hash, fetched_at FROM oauth_clients WHERE id = ?").bind(id).first<{ id: string; name: string; redirect_uris: string; secret_hash: string | null; fetched_at: number | null }>();
  const kept = row ? { id: row.id, name: row.name, redirects: JSON.parse(row.redirect_uris) as string[], secret: row.secret_hash } : null;
  if (!/^https:\/\//i.test(id)) return kept;
  if (kept && row!.fetched_at !== null && now - row!.fetched_at < CLIENT_FRESH_MS) return kept;
  if (!fetchable(id, self)) return null;
  try {
    /* A page that sends us on is not that page: "manual" hands the redirect back unfollowed, and it isn't ok. A Worker has no "error", and throws at the word (27 Dec: nobody could connect). */
    const res = await f(id, { headers: { accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(5000) });
    if (!res.ok || Number(res.headers.get("content-length") ?? 0) > 65_536) {
      console.warn(`[connect] ${new URL(id).hostname} answered ${res.status} for its own page`);
      return kept;
    }
    const doc = JSON.parse((await res.text()).slice(0, 65_536)) as Record<string, unknown>;
    const redirects = Array.isArray(doc.redirect_uris) ? doc.redirect_uris.filter(redirectOk).slice(0, 20) : [];
    if (doc.client_id !== id || !redirects.length) return null;
    const name = text(doc.client_name, 80) || new URL(id).hostname;
    await db.prepare("INSERT INTO oauth_clients (id, name, redirect_uris, secret_hash, fetched_at, created_at) VALUES (?, ?, ?, NULL, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, redirect_uris = excluded.redirect_uris, fetched_at = excluded.fetched_at").bind(id, name, JSON.stringify(redirects), now, now).run();
    return { id, name, redirects, secret: null };
  } catch (e) {
    /* It couldn't be read just now. What was read before stands; with nothing read before, nobody is known by that id. */
    console.warn(`[connect] ${new URL(id).hostname}'s own page couldn't be read: ${e instanceof Error ? e.name : "failed"}`);
    return kept;
  }
}

// ── asking the person ───────────────────────────────────────────────────

export interface Asked { client: Client; redirect: string; challenge: string; state: string; }
export type AskRead = { ok: Asked } | { stop: string } | { back: string };
export const STOPS = {
  unknown: "The app that sent you here isn’t one Aldershot knows. Go back to it and connect again.",
  unread: "Aldershot couldn’t read that app’s own page about itself, so it can’t tell who is asking. In Claude, remove this connector and add it again, and where it asks how Claude identifies itself choose Automatic registration.",
  redirect: "The app that sent you here asked to send you back somewhere it didn’t say it would. Nothing was connected.",
} as const;

const sameResource = (given: string, origin: string): boolean => { const g = given.replace(/\/+$/, "").toLowerCase(), o = origin.toLowerCase(); return g === o || g === `${o}${MCP_PATH}`; };
/** Back to the app with why not. Only ever to an address that is the app's own. */
export function backWith(redirect: string, origin: string, more: Record<string, string>, state: string): string {
  const u = new URL(redirect);
  for (const [k, v] of Object.entries({ ...more, ...(state ? { state } : {}), iss: origin })) u.searchParams.set(k, v);
  return u.toString();
}

/**
 * What an app asked for, read. An app nobody knows, or an address to go back
 * to that isn't its own, stops on a page of ours (`stop`): sending the person
 * anywhere on that app's say-so is the thing not to do. Anything else wrong
 * goes back to the app with the reason (`back`).
 */
export async function readAsk(db: D1Database, q: URLSearchParams, origin: string, f: Fetch = fetch, now = Date.now()): Promise<AskRead> {
  const client = await clientOf(db, q.get("client_id") ?? "", origin, f, now);
  if (!client) return { stop: /^https:\/\//i.test(q.get("client_id") ?? "") ? STOPS.unread : STOPS.unknown };
  const given = q.get("redirect_uri"), redirect = given ?? (client.redirects.length === 1 ? client.redirects[0] : "");
  if (!redirect || !client.redirects.includes(redirect)) return { stop: STOPS.redirect };
  const state = (q.get("state") ?? "").slice(0, 1000), no = (error: string, says: string): AskRead => ({ back: backWith(redirect, origin, { error, error_description: says }, state) });
  if (q.get("response_type") !== "code") return no("unsupported_response_type", "Only response_type=code.");
  const ch = q.get("code_challenge") ?? "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(ch) || q.get("code_challenge_method") !== "S256") return no("invalid_request", "A code_challenge with code_challenge_method=S256 is required.");
  const resource = q.get("resource");
  if (resource && !sameResource(resource, origin)) return no("invalid_target", `This server only gives keys for ${resourceOf(origin)}.`);
  return { ok: { client, redirect, challenge: ch, state } };
}

/** The Allow page's own mark: that this person was shown this request, by us, in the last ten minutes. Without it a page elsewhere could press Allow for them. */
export const ASK_MS = 10 * 60_000;
export const askMark = (secret: string, userId: string, query: string, until: number): Promise<string> => hmac(secret, `connect\n${userId}\n${until}\n${query}`);
export async function askMarked(secret: string, userId: string, query: string, until: number, mark: string, now = Date.now()): Promise<boolean> {
  return Number.isFinite(until) && until > now && until - now <= ASK_MS && safeEqual(mark, await askMark(secret, userId, query, until));
}

/*
 * WHERE SOMEBODY WAS GOING WHEN THEY HAD TO SIGN IN FIRST. Kept in a cookie
 * for a quarter of an hour, and only ever the page that asks: a sign-in that
 * sent people on to whatever address a cookie named would send them anywhere.
 */
export const NEXT_COOKIE = "as_next";
export const nextCookie = (to: string, secure: boolean): string => `${NEXT_COOKIE}=${encodeURIComponent(to)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${to ? 900 : 0}${secure ? "; Secure" : ""}`;
export function nextFrom(cookies: string | null | undefined): string | null {
  const raw = String(cookies ?? "").split(";").map((p) => p.trim()).find((p) => p.startsWith(`${NEXT_COOKIE}=`))?.slice(NEXT_COOKIE.length + 1);
  let to = "";
  try { to = decodeURIComponent(raw ?? ""); } catch { /* not one of ours */ }
  return to.startsWith("/oauth/authorize?") ? to : null;
}

// ── a connection ────────────────────────────────────────────────────────

export interface Connection { id: string; client: string; name: string; madeAt: number; usedAt: number | null }

/** The person said yes: a connection, and a code for the app to turn into its keys. One connection per app per person, so connecting again replaces the last. */
export async function allow(db: D1Database, userId: string, a: Asked, now = Date.now()): Promise<string> {
  const grant = ulid(now), code = random();
  await db.batch([
    db.prepare("UPDATE oauth_grants SET revoked_at = ? WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL").bind(now, userId, a.client.id),
    db.prepare("INSERT INTO oauth_grants (id, user_id, client_id, client_name, created_at) VALUES (?, ?, ?, ?, ?)").bind(grant, userId, a.client.id, a.client.name, now),
    db.prepare("INSERT INTO oauth_codes (code_hash, grant_id, user_id, client_id, redirect_uri, challenge, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(await sha256(code), grant, userId, a.client.id, a.redirect, a.challenge, now + CODE_S * 1000),
    /* What has run out is cleared as new ones are made. */
    db.prepare("DELETE FROM oauth_codes WHERE user_id = ? AND expires_at < ?").bind(userId, now - 86_400_000),
    db.prepare("DELETE FROM oauth_tokens WHERE user_id = ? AND expires_at < ?").bind(userId, now - 86_400_000),
  ]);
  return code;
}

export async function connections(db: D1Database, userId: string): Promise<Connection[]> {
  const { results } = await db.prepare("SELECT id, client_id, client_name, created_at, last_used_at FROM oauth_grants WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 20").bind(userId).all<{ id: string; client_id: string; client_name: string; created_at: number; last_used_at: number | null }>();
  return (results ?? []).map((r) => ({ id: r.id, client: r.client_id, name: r.client_name, madeAt: r.created_at, usedAt: r.last_used_at }));
}
/** Switched off by the person. Its keys stop working at once. */
export async function disconnect(db: D1Database, userId: string, id: string, now = Date.now()): Promise<boolean> {
  const r = await db.batch([db.prepare("UPDATE oauth_grants SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL").bind(now, id, userId), db.prepare("DELETE FROM oauth_tokens WHERE grant_id = ? AND user_id = ?").bind(id, userId)]);
  return (r[0].meta?.changes ?? 0) > 0;
}

// ── keys ────────────────────────────────────────────────────────────────

const pkce = async (verifier: string): Promise<string> => sha256(verifier);
async function keysFor(db: D1Database, grant: string, userId: string, now: number): Promise<Record<string, unknown>> {
  const access = `al_at_${random()}`, refresh = `al_rt_${random()}`;
  await db.batch([
    db.prepare("INSERT INTO oauth_tokens (token_hash, grant_id, user_id, kind, expires_at, created_at) VALUES (?, ?, ?, 'access', ?, ?)").bind(await sha256(access), grant, userId, now + ACCESS_S * 1000, now),
    db.prepare("INSERT INTO oauth_tokens (token_hash, grant_id, user_id, kind, expires_at, created_at) VALUES (?, ?, ?, 'refresh', ?, ?)").bind(await sha256(refresh), grant, userId, now + REFRESH_S * 1000, now),
  ]);
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_S, refresh_token: refresh, scope: SCOPE_SAID };
}
const off = (db: D1Database, grant: string, now: number) => db.batch([db.prepare("UPDATE oauth_grants SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").bind(now, grant), db.prepare("DELETE FROM oauth_tokens WHERE grant_id = ?").bind(grant)]);

/** The app's own proof of who it is, where it was given a secret: in the form, or as HTTP Basic. */
export function clientSaid(form: URLSearchParams, authorization: string | null | undefined): { id: string; secret: string } {
  const basic = /^Basic ([A-Za-z0-9+/=]+)$/.exec(String(authorization ?? "").trim());
  if (basic) try { const [id, ...s] = atob(basic[1]).split(":"); return { id: decodeURIComponent(id), secret: decodeURIComponent(s.join(":")) }; } catch { /* as the form says */ }
  return { id: form.get("client_id") ?? "", secret: form.get("client_secret") ?? "" };
}

/** A code turned into keys, or a renewing key into new ones. Anything wrong is said in the protocol's own words (RFC 6749 §5.2). */
export async function token(db: D1Database, form: URLSearchParams, authorization: string | null | undefined, origin: string, f: Fetch = fetch, now = Date.now()): Promise<Record<string, unknown>> {
  const said = clientSaid(form, authorization), client = await clientOf(db, said.id, origin, f, now);
  if (!client) throw new OAuthError("invalid_client", "No such client.", 401);
  if (client.secret && !safeEqual(client.secret, await sha256(said.secret))) throw new OAuthError("invalid_client", "The client secret is wrong.", 401);
  const resource = form.get("resource");
  if (resource && !sameResource(resource, origin)) throw new OAuthError("invalid_target", `This server only gives keys for ${resourceOf(origin)}.`);
  const grantType = form.get("grant_type");
  if (grantType === "authorization_code") {
    const hash = await sha256(form.get("code") ?? ""), row = await db.prepare("SELECT c.grant_id, c.user_id, c.client_id, c.redirect_uri, c.challenge, c.expires_at, c.used_at, g.revoked_at FROM oauth_codes c JOIN oauth_grants g ON g.id = c.grant_id WHERE c.code_hash = ?").bind(hash).first<{ grant_id: string; user_id: string; client_id: string; redirect_uri: string; challenge: string; expires_at: number; used_at: number | null; revoked_at: number | null }>();
    if (!row || row.client_id !== client.id) throw new OAuthError("invalid_grant", "That code isn’t one this server gave this client.");
    /* A code is for once. Seen again, whoever has the keys it bought may not be who was meant to: the connection goes off. */
    if (row.used_at !== null) { await off(db, row.grant_id, now); throw new OAuthError("invalid_grant", "That code has been used."); }
    if (row.expires_at < now || row.revoked_at !== null) throw new OAuthError("invalid_grant", "That code has run out.");
    const redirect = form.get("redirect_uri");
    if (redirect !== null && redirect !== row.redirect_uri) throw new OAuthError("invalid_grant", "redirect_uri is not the one the code was given for.");
    const verifier = form.get("code_verifier") ?? "";
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || !safeEqual(await pkce(verifier), row.challenge)) throw new OAuthError("invalid_grant", "code_verifier doesn’t match the code_challenge.");
    const spent = await db.prepare("UPDATE oauth_codes SET used_at = ? WHERE code_hash = ? AND used_at IS NULL").bind(now, hash).run();
    if (!(spent.meta?.changes ?? 0)) throw new OAuthError("invalid_grant", "That code has been used.");
    return keysFor(db, row.grant_id, row.user_id, now);
  }
  if (grantType === "refresh_token") {
    const hash = await sha256(form.get("refresh_token") ?? ""), row = await db.prepare("SELECT t.grant_id, t.user_id, t.expires_at, t.used_at, g.client_id, g.revoked_at FROM oauth_tokens t JOIN oauth_grants g ON g.id = t.grant_id WHERE t.token_hash = ? AND t.kind = 'refresh'").bind(hash).first<{ grant_id: string; user_id: string; expires_at: number; used_at: number | null; client_id: string; revoked_at: number | null }>();
    if (!row || row.client_id !== client.id || row.revoked_at !== null || row.expires_at < now) throw new OAuthError("invalid_grant", "That refresh token no longer works. Connect again.");
    if (row.used_at !== null && now - row.used_at > TWICE_S * 1000) { await off(db, row.grant_id, now); throw new OAuthError("invalid_grant", "That refresh token was already used. The connection has been switched off; connect again."); }
    if (row.used_at === null) await db.prepare("UPDATE oauth_tokens SET used_at = ? WHERE token_hash = ?").bind(now, hash).run();
    return keysFor(db, row.grant_id, row.user_id, now);
  }
  throw new OAuthError("unsupported_grant_type", "Only authorization_code and refresh_token.");
}

/** Whose key this is, for /mcp and nothing else. Null for anything that isn't a working key of ours. */
export async function keyUser(db: D1Database, authorization: string | null | undefined, now = Date.now()): Promise<{ userId: string; grant: string } | null> {
  const key = /^Bearer (al_at_[A-Za-z0-9_-]{43})$/.exec(String(authorization ?? "").trim())?.[1];
  if (!key) return null;
  const row = await db.prepare("SELECT t.grant_id, t.user_id, g.last_used_at FROM oauth_tokens t JOIN oauth_grants g ON g.id = t.grant_id WHERE t.token_hash = ? AND t.kind = 'access' AND t.expires_at > ? AND g.revoked_at IS NULL").bind(await sha256(key), now).first<{ grant_id: string; user_id: string; last_used_at: number | null }>();
  if (!row) return null;
  if (now - (row.last_used_at ?? 0) > 60_000) await db.prepare("UPDATE oauth_grants SET last_used_at = ? WHERE id = ?").bind(now, row.grant_id).run();
  return { userId: row.user_id, grant: row.grant_id };
}

// ── what it did ─────────────────────────────────────────────────────────

export interface Did { says: string; projectId: string | null; at: number; grant: string }
/** Something a connected app changed, written down so the person can see it in Settings. */
export const wrote = (db: D1Database, userId: string, grant: string, tool: string, says: string, projectId: string | null, now = Date.now()) =>
  db.prepare("INSERT INTO connect_log (id, user_id, grant_id, tool, says, project_id, at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(ulid(now), userId, grant, tool, says.slice(0, 300), projectId, now).run();
export async function didLately(db: D1Database, userId: string): Promise<Did[]> {
  const { results } = await db.prepare("SELECT says, (SELECT id FROM v2_projects WHERE id = connect_log.project_id AND deleted_at IS NULL) AS project_id, at, grant_id FROM connect_log WHERE user_id = ? ORDER BY at DESC, rowid DESC LIMIT 12").bind(userId).all<{ says: string; project_id: string | null; at: number; grant_id: string }>();
  return (results ?? []).map((r) => ({ says: r.says, projectId: r.project_id, at: r.at, grant: r.grant_id }));
}
