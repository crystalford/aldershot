/**
 * YOUR OWN MODEL KEY — the canvas's "Your own keys" plan and its Connected
 * row (design/canvas/Settings.dc.html): "Reading and directing run on your
 * key; rendering and the engine stay on ours. A key that fails never falls
 * back to our bill." Doc 10 §BYOK and decision 39 are the rules.
 *
 * WHAT RUNS ON IT. The load-bearing jobs — judging what the footage backs,
 * classifying a line's move, directing the cut (src/models.ts,
 * `loadBearing`). With a key they go to Claude Opus 5.5, the same branch the
 * platform's own Anthropic key would take (resolveFor). Reading footage stays
 * on the 1M-window Workers AI model because of the window, and rendering,
 * the solver and the engine are ours. So the copy says "directing and
 * checking", which is what the key actually carries.
 *
 * ANTHROPIC ONLY, FOR NOW. The canvas offers Bedrock too. Bedrock is SigV4
 * signing and a region, which nothing here does yet, so the copy names
 * Anthropic and does not promise the other.
 *
 * CHECKED BEFORE IT IS SAVED (doc 10, "probe on save"). One real call, one
 * token, to the exact model the key will be used for. A key that saves is a
 * key that works, and the answer's rate-limit header says what it can carry.
 * The check costs the person a fraction of a cent on their own account.
 *
 * AT REST it is sealed (src/secretbox.ts), and only the last four
 * characters are ever shown. It comes out in exactly one place, `accountEnv`,
 * into a per-request copy of the environment that callReason reads. It is
 * never logged: src/llm.ts redacts it from any provider error.
 *
 * REMOVED MEANS GONE. Invariant 6 keeps work; a credential is not work, and
 * keeping a dead one would be a liability with no use. The row stays, so
 * there is a record that a key was connected and when it was taken off, and
 * the sealed secret in it is wiped.
 */

import { ANTHROPIC_BEST } from "./models.ts";
import { ulid } from "./id.ts";
import { forAccount } from "./call-ledger.ts";
import { open, seal } from "./secretbox.ts";
import type { Env } from "./env.ts";

const ANTHROPIC_VERSION = "2023-06-01";

export interface KeyCheck {
  ok: boolean;
  /** What to tell the person, as a sentence. On success, what the key carries. */
  says: string;
  /** Input tokens a minute Anthropic allows this key, when it said. */
  perMinute?: number;
}

/** "about 80,000" — a round figure, because the limit is a ceiling and not a promise. */
export function aboutTokens(n: number): string {
  const r = n >= 100_000 ? Math.round(n / 10_000) * 10_000 : n >= 10_000 ? Math.round(n / 1000) * 1000 : n;
  return `about ${r.toLocaleString("en-US")}`;
}

/** Whether it could be an Anthropic key at all, before anything is sent. */
export function keyShape(key: string): string | null {
  const k = key.trim();
  if (!k) return "Paste your key first.";
  if (!k.startsWith("sk-ant-")) return "That doesn’t look like an Anthropic key. They start sk-ant-.";
  if (k.length < 24) return "That doesn’t look like a whole key. It’s too short.";
  return null;
}

/**
 * Use the key once and say what happened. `fetchFn` is the network, passed
 * in so the copy for every answer can be tested without one.
 */
export async function checkKey(key: string, fetchFn: typeof fetch = fetch): Promise<KeyCheck> {
  const bad = keyShape(key);
  if (bad) return { ok: false, says: bad };
  let res: Response;
  try {
    res = await fetchFn("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key.trim(), "anthropic-version": ANTHROPIC_VERSION, "content-type": "application/json" },
      body: JSON.stringify({ model: ANTHROPIC_BEST, max_tokens: 1, messages: [{ role: "user", content: "Hi" }] }),
    });
  } catch {
    return { ok: false, says: "Anthropic didn’t answer. Try again in a minute." };
  }
  const body = await res.text().catch(() => "");
  const limit = Number(res.headers.get("anthropic-ratelimit-input-tokens-limit"));
  const perMinute = Number.isFinite(limit) && limit > 0 ? limit : undefined;
  const carries = perMinute ? ` Anthropic lets it send ${aboutTokens(perMinute)} tokens a minute.` : "";

  if (res.ok) return { ok: true, says: `It works.${carries}`, ...(perMinute ? { perMinute } : {}) };
  /* At its limit is still a key that works: it is saved, and says so. */
  if (res.status === 429) return { ok: true, says: `It works, and it’s at its limit right now. Anthropic resets that within a minute.${carries}`, ...(perMinute ? { perMinute } : {}) };
  if (res.status === 401) return { ok: false, says: "Anthropic doesn’t recognise that key." };
  if (res.status === 403) return { ok: false, says: "That key isn’t allowed to use Claude Opus 5.5." };
  if (res.status === 404) return { ok: false, says: "That key’s account can’t use Claude Opus 5.5 yet." };
  if (res.status === 400 && /credit balance/i.test(body)) {
    return { ok: false, says: "That key’s Anthropic account has no credit. Add some in the Anthropic console, then save it again." };
  }
  if (res.status === 529 || res.status >= 500) return { ok: false, says: "Anthropic is overloaded right now. Try again in a minute." };
  return { ok: false, says: "Anthropic turned that key down. Check it in the Anthropic console." };
}

// ── stored ───────────────────────────────────────────────────────────────

export interface OwnKey {
  /** The last four characters, which is all that is ever shown. */
  tail: string;
  /** What the check said it carries, when it said. */
  perMinute: number | null;
  /** Saved under a secret this deployment can no longer open: it has to be saved again. */
  unreadable: boolean;
}

interface Row {
  key_sealed: string;
  tail: string;
  per_minute: number | null;
}

/* By provider: the same table holds the keys for the picture makers
   (src/maker-keys.ts), and they are separate credentials. Before those
   existed this read "the account's key", and would have sent an OpenAI key
   to Anthropic and wiped both when one was taken off. */

async function current(db: D1Database, userId: string): Promise<Row | null> {
  return db
    .prepare("SELECT key_sealed, tail, per_minute FROM own_keys WHERE user_id = ? AND provider = 'anthropic' AND removed_at IS NULL ORDER BY created_at DESC, rowid DESC LIMIT 1")
    .bind(userId)
    .first<Row>();
}

/** The key this account has connected, as Settings shows it, or null. */
export async function ownKey(env: Env, userId: string): Promise<OwnKey | null> {
  const row = await current(env.DB, userId).catch(() => null);
  if (!row) return null;
  return { tail: row.tail, perMinute: row.per_minute, unreadable: (await open(env, row.key_sealed)) === null };
}

/** Take the key off. The secret is wiped; the row says when. True when there was one. */
export async function removeOwnKey(db: D1Database, userId: string, now = Date.now()): Promise<boolean> {
  const out = await db
    .prepare("UPDATE own_keys SET key_sealed = '', removed_at = ? WHERE user_id = ? AND provider = 'anthropic' AND removed_at IS NULL")
    .bind(now, userId)
    .run();
  return (out.meta?.changes ?? 0) > 0;
}

/**
 * Check a key and, when it works, save it in place of any before it. The
 * check comes first: nothing is written for a key that doesn't work.
 */
export async function saveOwnKey(env: Env, userId: string, key: string, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<KeyCheck & { tail?: string }> {
  const checked = await checkKey(key, fetchFn);
  if (!checked.ok) return checked;
  const k = key.trim();
  await removeOwnKey(env.DB, userId, now);
  await env.DB
    .prepare("INSERT INTO own_keys (id, user_id, provider, key_sealed, tail, per_minute, created_at, removed_at) VALUES (?, ?, 'anthropic', ?, ?, ?, ?, NULL)")
    .bind(ulid(now), userId, await seal(env, k), k.slice(-4), checked.perMinute ?? null, now)
    .run();
  return { ...checked, tail: k.slice(-4) };
}

/**
 * THE ENVIRONMENT FOR ONE ACCOUNT'S WORK — a copy carrying its key, when it
 * has one, as OWN_ANTHROPIC_KEY. resolveFor reads it to send the
 * load-bearing jobs to Claude, and callReason reads it to pay with it.
 *
 * A COPY, NEVER THE ORIGINAL. A Worker's env is shared by every request the
 * isolate serves; writing one person's key onto it would hand it to the
 * next person's request. That is why this returns a new object and why
 * there is a test that the original is untouched.
 *
 * Anything that goes wrong reading it — no table yet, a secret that no
 * longer opens — leaves the work on the platform's models, which is where it
 * would be without a key. Settings is where an unreadable key says so.
 */
export async function accountEnv<E extends Env>(env: E, userId: string | null | undefined, jobId?: string | null): Promise<E> {
  if (!userId) return env;
  /* Whose work this is, for the call ledger (src/call-ledger.ts), key or no key. */
  const mine = forAccount(env, userId, jobId);
  try {
    const row = await current(env.DB, userId);
    if (!row || !row.key_sealed) return mine;
    const key = await open(env, row.key_sealed);
    return key ? { ...mine, OWN_ANTHROPIC_KEY: key } : mine;
  } catch {
    return mine;
  }
}
