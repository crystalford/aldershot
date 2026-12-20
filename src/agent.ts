/**
 * AN ENDPOINT FOR AGENTS (12-DEFERRED, "Elastic length and liquid video";
 * docs/decisions/claude-skill.md). Read-only tools over a person's own
 * library and cuts, for an agent the person runs — Claude with a skill, a
 * script — with a key they make in Settings.
 *
 * WHAT IT IS, in the decision's order and with its limits:
 *
 *   - `get_receipts` — a cut's receipts, ONLY as its published receipts page:
 *     the page's address and its JSON. A cut whose page isn't published says
 *     so and gives nothing, because a receipt an agent can quote without its
 *     link is a receipt that can be dropped (the decision's "thing that
 *     actually blocks it"); publishing is the person's act, on the cut.
 *   - `search_moments` — the person's own moments for some words, as the cut
 *     room's search finds them (`findMaterial`: meaning and words fused by
 *     rank), each with its quote rebuilt from the transcript, its video and
 *     its place in it. No score: how it was found is said instead.
 *   - `explain_cut` — a cut's rules, each with what it did to the current
 *     footage, and what the cut runs. The thing no agentic editor has.
 *
 * WHAT IT IS NOT: anything that edits (the model proposes timeline edits if
 * let; a rule is the only way a cut changes, and a person makes it), anything
 * that downloads (invariant 9), anything with a score (invariant 3), and
 * `get_clip`, which waits behind the receipt-URL decision. A key reaches its
 * person's own things and nothing else; it is kept as its SHA-256, shown once,
 * and replaced or removed in Settings — the home downloader's pattern
 * (src/home-fetch.ts), the one bearer path this codebase already had.
 */
import { sha256 } from "./auth.ts";

/** Who a key is for, when it was made and last used, and its last four characters, so Settings can say which one. */
export interface AgentKey {
  tail: string;
  madeAt: number;
  seenAt: number | null;
}

/** A new key for the person, replacing any they had: 48 hex characters, shown once. */
export async function newAgentKey(db: D1Database, userId: string, now = Date.now()): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const key = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  await db
    .prepare("INSERT INTO agent_keys (user_id, token_hash, tail, made_at, seen_at) VALUES (?, ?, ?, ?, NULL) ON CONFLICT(user_id) DO UPDATE SET token_hash = excluded.token_hash, tail = excluded.tail, made_at = excluded.made_at, seen_at = NULL")
    .bind(userId, await sha256(key), key.slice(-4), now)
    .run();
  return key;
}

/** The person a request's key is for, from `Authorization: Bearer <key>`; null for anything else. Marks the key seen. */
export async function agentUser(db: D1Database, authorization: string | null | undefined, now = Date.now()): Promise<string | null> {
  const key = /^Bearer ([0-9a-f]{48})$/.exec(String(authorization ?? "").trim())?.[1];
  if (!key) return null;
  const row = await db.prepare("SELECT user_id FROM agent_keys WHERE token_hash = ?").bind(await sha256(key)).first<{ user_id: string }>();
  if (!row) return null;
  await db.prepare("UPDATE agent_keys SET seen_at = ? WHERE user_id = ?").bind(now, row.user_id).run();
  return row.user_id;
}

export async function agentKeyOf(db: D1Database, userId: string): Promise<AgentKey | null> {
  const r = await db.prepare("SELECT tail, made_at, seen_at FROM agent_keys WHERE user_id = ?").bind(userId).first<{ tail: string; made_at: number; seen_at: number | null }>();
  return r ? { tail: r.tail, madeAt: r.made_at, seenAt: r.seen_at } : null;
}

export async function dropAgentKey(db: D1Database, userId: string): Promise<void> {
  await db.prepare("DELETE FROM agent_keys WHERE user_id = ?").bind(userId).run();
}

/** "1:05" from seconds. */
const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** One moment as an agent gets it: words, where they are, and how they were found. Never a score. */
export interface AgentMoment {
  id: string;
  quote: string;
  video: { id: string; title: string };
  at: string;
  startS: number;
  endS: number;
}

/** The answer to `search_moments`. */
/** The answer to `search_moments`, from the library's moments as `findMaterial` gives them (src/library.ts). */
export function momentsAnswer(
  q: string,
  found: { moments: Array<{ id: string; quote: string; source_id: string; source_title?: string | null; start_ms: number; end_ms: number }>; how: "meaning" | "words" | "recent" },
  most = AGENT_MOMENTS,
): { q: string; found: string; moments: AgentMoment[] } {
  return {
    q,
    found: found.how === "meaning" ? "by meaning and by words, fused by rank" : found.how === "words" ? "by the words alone" : "nothing was asked for: the newest moments",
    moments: found.moments.slice(0, most).map((m) => ({
      id: String(m.id),
      quote: m.quote,
      video: { id: m.source_id, title: m.source_title || "Untitled" },
      at: clock(m.start_ms / 1000),
      startS: Math.round(m.start_ms / 100) / 10,
      endS: Math.round(m.end_ms / 100) / 10,
    })),
  };
}
export const AGENT_MOMENTS = 20;

/** What `get_receipts` answers for a cut whose page is published, or isn't. */
export function receiptsAnswer(origin: string, token: string | null, page: unknown): Record<string, unknown> {
  if (!token || !page) return { published: false, says: AGENT_UNPUBLISHED };
  return { published: true, url: `${origin}/r/${token}`, json: `${origin}/r/${token}.json`, page };
}
export const AGENT_UNPUBLISHED = "This cut's receipts page isn't published. Its receipts are given only with the page's link, so they can't be quoted without it: publish the page from the cut, then ask again.";

/** What Settings says. */
export const AGENT_HEAD = "Agents";
export const AGENT_SAYS = "A key for an agent you run, such as Claude with a skill or a script of your own, to search your moments, read why a cut is what it is, and fetch a cut's published receipts. It can read; it can't change, download or publish anything.";
export const AGENT_MAKE = "Make a key";
export const AGENT_REMAKE = "Make a new key";
export const AGENT_DROP = "Remove the key";
export const AGENT_ONCE = "This is the only time the key is shown. Keep it where your agent can read it; anyone who has it can read your library.";
