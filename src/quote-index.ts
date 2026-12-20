/**
 * THE SHARED INDEX: where words were first said, kept for everyone.
 *
 * labs/DOSSIER.md's network effect — "this clip is a re-upload of [stream]
 * at 1:02:13, instantly, built from verification work users already do" —
 * and 12-DEFERRED's line for it: "A shared index of public-source pointers
 * (quote hashes → original) as the network effect; never briefs,
 * conclusions or which entity a user is investigating."
 *
 * WHAT GOES IN. A quote the verifier has checked, word for word, against a
 * public source that is not itself a copy — a stream, an interview, a
 * broadcast, an episode. Filed as a POINTER (the platform, the video's id,
 * the second, the channel, the title, the date) and as hashed five-word
 * stretches of its words. Nothing else: no user, no project, no brief, no
 * run, no beat, and nothing from a person's own recordings (a source whose
 * transcript is `yours` is never filed, however public the subject).
 *
 * WHY STRETCHES AND NOT THE QUOTE. A compilation trims: the clipper cuts in
 * late and out early, so the copy's quote is a stretch of the original's and
 * a hash of the whole would match nothing. Five words is src/scout-trace.ts's
 * TRACE_MIN_RUN, so a run of shared words long enough to count there is a run
 * of shared stretches here, and the rule for how many is the same one:
 * enough to cover six tenths of the shorter quote.
 */

import { normTokens } from "./scout-verify.ts";
import { TRACE_MIN_RUN, TRACE_SHARE } from "./scout-trace.ts";

/** One stretch of the quote, hashed. Sixteen hex characters of SHA-256. */
async function hash(words: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(words));
  return [...new Uint8Array(d)]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Every five-word stretch of a quote, hashed, each once. */
export async function shingles(quote: string): Promise<string[]> {
  const t = normTokens(quote);
  const out = new Set<string>();
  for (let i = 0; i + TRACE_MIN_RUN <= t.length; i++) out.add(await hash(t.slice(i, i + TRACE_MIN_RUN).join(" ")));
  return [...out];
}

/**
 * How many of a copy's stretches must point at one original. An unbroken run
 * of n shared words is n − 4 shared stretches, so six tenths of the shorter
 * quote, in words, is this many stretches.
 */
export function stretchesNeeded(copyWords: number, originalWords: number): number {
  return Math.max(1, Math.ceil(TRACE_SHARE * Math.min(copyWords, originalWords)) - (TRACE_MIN_RUN - 1));
}

export interface Pointer {
  adapter: string;
  externalId: string;
  url: string;
  tStartS: number;
  channel: string | null;
  title: string | null;
  publishedAt: number | null;
}

export const pointerId = (p: Pick<Pointer, "adapter" | "externalId" | "tStartS">): string =>
  `${p.adapter}:${p.externalId}:${Math.round(p.tStartS)}`;

/**
 * Files a verified quote from an original public source. Filed twice is filed
 * once. A quote under five words has no stretch and is not filed.
 */
export async function fileOriginal(db: D1Database, quote: string, p: Pointer, now = Date.now()): Promise<boolean> {
  const words = normTokens(quote).length;
  const hashes = await shingles(quote);
  if (!hashes.length) return false;
  const id = pointerId(p);
  await db.batch([
    db
      .prepare(
        "INSERT OR IGNORE INTO quote_pointers (id, adapter, external_id, url, t_start_s, channel, title, published_at, words_n, first_seen) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(id, p.adapter, p.externalId, p.url, p.tStartS, p.channel, p.title, p.publishedAt, words, now),
    ...hashes.map((h) => db.prepare("INSERT OR IGNORE INTO quote_index (shingle, pointer_id) VALUES (?, ?)").bind(h, id)),
  ]);
  return true;
}

export interface Found extends Pointer {
  id: string;
}

/**
 * Where a copy's words were first said, if anybody's verifier has checked
 * them at the source. Never the copy's own video. Among several, the one
 * sharing the most stretches, then the earliest published.
 */
export async function lookUp(
  db: D1Database,
  quote: string,
  own: { adapter: string; externalId: string },
): Promise<Found | null> {
  const hashes = await shingles(quote);
  if (!hashes.length) return null;
  const words = normTokens(quote).length;

  /* D1 takes a hundred bound values a statement; a long quote is asked in parts. */
  const hits = new Map<string, number>();
  for (let i = 0; i < hashes.length; i += 90) {
    const part = hashes.slice(i, i + 90);
    const { results } = await db
      .prepare(
        `SELECT pointer_id, COUNT(*) AS n FROM quote_index WHERE shingle IN (${part.map(() => "?").join(",")}) GROUP BY pointer_id`,
      )
      .bind(...part)
      .all<{ pointer_id: string; n: number }>();
    for (const r of results ?? []) hits.set(r.pointer_id, (hits.get(r.pointer_id) ?? 0) + Number(r.n));
  }
  if (!hits.size) return null;

  const ids = [...hits.keys()].slice(0, 90);
  const { results } = await db
    .prepare(`SELECT * FROM quote_pointers WHERE id IN (${ids.map(() => "?").join(",")})`)
    .bind(...ids)
    .all<Record<string, unknown>>();
  const found = (results ?? [])
    .filter((r) => !(r.adapter === own.adapter && r.external_id === own.externalId))
    .filter((r) => (hits.get(String(r.id)) ?? 0) >= stretchesNeeded(words, Number(r.words_n)))
    .sort(
      (a, b) =>
        (hits.get(String(b.id)) ?? 0) - (hits.get(String(a.id)) ?? 0) ||
        (a.published_at == null ? Infinity : Number(a.published_at)) - (b.published_at == null ? Infinity : Number(b.published_at)),
    );
  const r = found[0];
  if (!r) return null;
  return {
    id: String(r.id),
    adapter: String(r.adapter),
    externalId: String(r.external_id),
    url: String(r.url),
    tStartS: Number(r.t_start_s),
    channel: r.channel == null ? null : String(r.channel),
    title: r.title == null ? null : String(r.title),
    publishedAt: r.published_at == null ? null : Number(r.published_at),
  };
}
