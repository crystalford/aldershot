/**
 * A WEBHOOK WHEN A PIECE FINISHES (the design's FAQ: "set a webhook and
 * every finished piece POSTs to it — Zapier, Make, n8n, or your own
 * endpoint").
 *
 * One address per person, set in Settings. When a render of theirs comes
 * out ready — a cut, a film, a short — Aldershot POSTs a small JSON
 * account of it there: what finished, which project, how long it runs,
 * where its page is. It says a thing is done; it does not carry the file,
 * and the pages it links to still ask who is asking.
 *
 * WHAT MAKES IT SAFE TO POINT AT SOMETHING:
 *   - https only, to a public host by name. No address on this machine or a
 *     private network, no bare IP, no port, no credentials in it. Checked
 *     when it is saved and again before every send.
 *   - Signed. Each address has its own secret, made here, shown once in
 *     Settings so the receiving end can check it, and kept sealed
 *     (src/secretbox.ts). The signature is HMAC-SHA256 over
 *     "<timestamp>.<body>", so a captured body can't be replayed later
 *     under a new time.
 *   - Redirects are not followed: an address that answers "go elsewhere"
 *     has not received it.
 *
 * WHAT IT IS NOT. Two tries, a few seconds each, and the result written
 * down (when, and what the other end answered). No queue of its own and no
 * dead letters: a receiver that is down for both tries misses that event,
 * and Settings says so in the last line. A failure here never fails the
 * render it is about. `deliverWebhook` is the name the `claims` fidelity
 * check looks for before the landing page may say "webhook" again.
 */
import type { Env } from "./env.ts";
import { open, seal } from "./secretbox.ts";

export const WEBHOOK_URL_MAX = 400;
export const WEBHOOK_TIMEOUT_MS = 6_000;
export const WEBHOOK_TRIES = 2;

/** Why an address can't be used, or null when it can. A sentence for the page. */
export function webhookProblem(typed: string): string | null {
  const t = typed.trim();
  if (!t) return "Type the address to send to.";
  if (t.length > WEBHOOK_URL_MAX) return "That address is too long.";
  let u: URL;
  try { u = new URL(t); } catch { return "That isn’t a web address."; }
  if (u.protocol !== "https:") return "The address has to start with https://.";
  if (u.username || u.password) return "Leave the name and password out of the address.";
  if (u.port) return "Leave the port out of the address.";
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  /* A name, with a dot in it, that isn't one of this machine's or a private network's. A bare IP is refused outright (the parser writes a v6 one with no dot in it, and a v4 one, however it was typed, as digits and dots): there is no honest reason to send a finished film's account to a number. */
  if (!host.includes(".") || /^[\d.]+$/.test(host)) return "The address has to be a public site’s name.";
  if (/(^|\.)(localhost|local|internal|lan|home|intranet|corp|test|invalid|example)$/.test(host)) return "The address has to be a public site’s name.";
  return null;
}

/** The address as kept: what the URL parser makes of it, without a fragment. */
export function webhookUrl(typed: string): string | null {
  if (webhookProblem(typed)) return null;
  const u = new URL(typed.trim());
  u.hash = "";
  return u.toString();
}

const hex = (buf: ArrayBuffer): string => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** A new secret: 32 random bytes, as hex, with a prefix that says whose it is. */
export function newSecret(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return `whsec_${hex(b.buffer)}`;
}

/** The signature a receiver checks: HMAC-SHA256 of "<timestamp>.<body>" under the secret, as hex. */
export async function signWebhook(secret: string, timestamp: number, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`)));
}

export interface WebhookRow { url: string; on: boolean; lastAt: number | null; lastOk: boolean | null; lastSays: string | null }

/** This person's webhook as Settings shows it. The secret is not in it. */
export async function webhookOf(db: D1Database, userId: string): Promise<WebhookRow | null> {
  const r = await db.prepare("SELECT url, on_, last_at, last_ok, last_says FROM webhooks WHERE user_id = ?").bind(userId).first<{ url: string; on_: number; last_at: number | null; last_ok: number | null; last_says: string | null }>();
  return r ? { url: r.url, on: Number(r.on_) === 1, lastAt: r.last_at === null ? null : Number(r.last_at), lastOk: r.last_ok === null ? null : Number(r.last_ok) === 1, lastSays: r.last_says } : null;
}

/**
 * Save the address. A new address gets a new secret, which is returned
 * once for the page to show; saving the same address again keeps the
 * secret it has and returns none. A problem with the address saves nothing.
 */
export async function saveWebhook(env: Env, userId: string, typed: string, now = Date.now()): Promise<{ ok: true; secret: string | null } | { ok: false; says: string }> {
  const says = webhookProblem(typed);
  if (says) return { ok: false, says };
  const url = webhookUrl(typed) as string;
  const was = await env.DB.prepare("SELECT url FROM webhooks WHERE user_id = ?").bind(userId).first<{ url: string }>();
  if (was && was.url === url) {
    await env.DB.prepare("UPDATE webhooks SET on_ = 1, changed_at = ? WHERE user_id = ?").bind(now, userId).run();
    return { ok: true, secret: null };
  }
  const secret = newSecret();
  const sealed = await seal(env, secret);
  await env.DB
    .prepare("INSERT INTO webhooks (user_id, url, secret, on_, changed_at) VALUES (?, ?, ?, 1, ?) ON CONFLICT(user_id) DO UPDATE SET url = excluded.url, secret = excluded.secret, on_ = 1, changed_at = excluded.changed_at, last_at = NULL, last_ok = NULL, last_says = NULL")
    .bind(userId, url, sealed, now)
    .run();
  return { ok: true, secret };
}

/** The secret, for the person's own Settings page to show when they ask to see it. Null when there is no webhook or it can't be read. */
export async function webhookSecret(env: Env, userId: string): Promise<string | null> {
  const r = await env.DB.prepare("SELECT secret FROM webhooks WHERE user_id = ?").bind(userId).first<{ secret: string }>();
  return r ? await open(env, r.secret) : null;
}

/** A new secret for the same address: what was signed with the old one stops checking out. False when there is no webhook. */
export async function newWebhookSecret(env: Env, userId: string, now = Date.now()): Promise<boolean> {
  const r = await env.DB.prepare("UPDATE webhooks SET secret = ?, changed_at = ? WHERE user_id = ?").bind(await seal(env, newSecret()), now, userId).run();
  return (r.meta?.changes ?? 0) > 0;
}

/** Switch it off. The address and its secret are kept, so switching back on is the same webhook. */
export async function setWebhookOn(db: D1Database, userId: string, on: boolean, now = Date.now()): Promise<void> {
  await db.prepare("UPDATE webhooks SET on_ = ?, changed_at = ? WHERE user_id = ?").bind(on ? 1 : 0, now, userId).run();
}

export interface Finished {
  /** "render.finished", or "test" from Settings. */
  event: "render.finished" | "test";
  render?: { id: string; kind: string; seconds: number | null };
  project?: { id: string; title: string; page: string } | null;
}

/** What the other end is sent. Small, and nothing in it that the person's own pages wouldn't show them. */
export function webhookBody(what: Finished, at: number): string {
  return JSON.stringify({ event: what.event, at: new Date(at).toISOString(), ...(what.render ? { render: what.render } : {}), ...(what.project ? { project: what.project } : {}) });
}

export type Delivered = "sent" | "off" | "none" | "unsafe" | "failed";

/**
 * Send one event to this person's webhook, if they have one switched on.
 * Never throws. Writes down what happened, in a sentence of ours: the other
 * end's status number, never its words.
 */
export async function deliverWebhook(env: Env, userId: string, what: Finished, opts: { fetchFn?: typeof fetch; now?: number } = {}): Promise<Delivered> {
  const now = opts.now ?? Date.now();
  const doFetch = opts.fetchFn ?? fetch;
  try {
    const row = await env.DB.prepare("SELECT url, secret, on_ FROM webhooks WHERE user_id = ?").bind(userId).first<{ url: string; secret: string; on_: number }>();
    if (!row) return "none";
    if (Number(row.on_) !== 1) return "off";
    const note = async (ok: boolean, says: string) => {
      await env.DB.prepare("UPDATE webhooks SET last_at = ?, last_ok = ?, last_says = ? WHERE user_id = ?").bind(now, ok ? 1 : 0, says, userId).run();
    };
    /* Checked again: a row written before a rule was tightened is held to the rule as it is now. */
    if (webhookProblem(row.url)) { await note(false, "The address is no longer one Aldershot will send to. Save it again."); return "unsafe"; }
    const secret = await open(env, row.secret);
    if (!secret) { await note(false, "The secret couldn’t be read. Save the address again to make a new one."); return "failed"; }
    const body = webhookBody(what, now);
    const ts = Math.floor(now / 1000);
    const signature = await signWebhook(secret, ts, body);
    let last = "It didn’t answer in time.";
    for (let n = 0; n < WEBHOOK_TRIES; n++) {
      try {
        const res = await doFetch(row.url, {
          method: "POST",
          redirect: "manual",
          headers: { "content-type": "application/json", "user-agent": "Aldershot-Webhook/1", "x-aldershot-event": what.event, "x-aldershot-timestamp": String(ts), "x-aldershot-signature": `sha256=${signature}` },
          body,
          signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
        });
        if (res.status >= 200 && res.status < 300) { await note(true, `Delivered. It answered ${res.status}.`); return "sent"; }
        last = res.status >= 300 && res.status < 400 ? `It answered ${res.status}, a redirect, which isn’t followed.` : `It answered ${res.status}.`;
        /* The other end said no to this request as it is: asking again is the same request. */
        if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) break;
      } catch (err) {
        last = err instanceof Error && /timeout|abort/i.test(err.name) ? "It didn’t answer in time." : "It couldn’t be reached.";
      }
    }
    await note(false, last);
    return "failed";
  } catch (err) {
    console.log(`[webhook] the send for user ${userId} was not tried: ${err instanceof Error ? err.name : "error"}`);
    return "failed";
  }
}

/** After a render job: if the render came out ready, say so to the person's webhook. Never the render's failure. */
export async function tellRenderFinished(env: Env, userId: string, renderId: string, origin: string | undefined, opts: { fetchFn?: typeof fetch; now?: number } = {}): Promise<Delivered | "not ready"> {
  try {
    const r = await env.DB
      .prepare("SELECT r.id, r.kind, r.state, r.duration_s, r.project_id, p.title FROM renders r LEFT JOIN v2_projects p ON p.id = r.project_id WHERE r.id = ? AND r.user_id = ?")
      .bind(renderId, userId)
      .first<{ id: string; kind: string; state: string; duration_s: number | null; project_id: string | null; title: string | null }>();
    if (!r || r.state !== "ready") return "not ready";
    const base = (origin ?? "").replace(/\/+$/, "");
    return await deliverWebhook(env, userId, {
      event: "render.finished",
      render: { id: r.id, kind: r.kind, seconds: r.duration_s === null ? null : Number(r.duration_s) },
      project: r.project_id ? { id: r.project_id, title: r.title ?? "", page: `${base}/p/${r.project_id}` } : null,
    }, opts);
  } catch (err) {
    console.log(`[webhook] render ${renderId}: not told — ${err instanceof Error ? err.name : "error"}`);
    return "failed";
  }
}
