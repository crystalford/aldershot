/**
 * ONE COPY OF EACH MOMENT — which moments in a cut's footage are the lesser
 * copy of a moment that is also there, fuller, in another video.
 *
 * WHERE IT COMES FROM. `src/same-sound-store.ts` keeps where two of a
 * person's videos have the same sound. A moment that sits inside such a
 * stretch is in both videos. The research's rule
 * (docs/research/raw/pass-4-choosing-and-composing.md, Q3): "Use one copy of
 * each moment: the one with the most lead-in" — the video where more comes
 * before the shared stretch is the fuller one, because what comes before is
 * the setup, and showing the setup is the duty to context.
 *
 * HOW IT REACHES A CUT. As a tag, `copy`, on the lesser moments, worked out
 * from the footage every time a cut is computed; and an ordinary drop rule
 * that names the tag (`ONE_COPY_RULE`). So the engine is untouched
 * (src/rules.ts is a port, and stays one), the rule is a sentence in the
 * pane that can be switched off, and a clip uploaded tomorrow is covered
 * without anybody recompiling anything.
 *
 * A MOMENT IS ONLY A LESSER COPY WHEN THE FULLER ONE IS IN THIS CUT'S
 * FOOTAGE. The tag is worked out over the cut's own pool. If the stream
 * isn't attached to this cut, its clip is the only copy the cut has, and it
 * is not tagged. And where copies stand behind each other in a ring with
 * nothing that stays behind any of them — three videos whose lead-ins are
 * within a second of each other in pairs, but not across all three — one of
 * them is left: the rule may never take out every copy.
 *
 * WHAT COUNTS, as numbers that are choices: a moment is "inside" a shared
 * stretch when four fifths of it is; the fuller video "has it" when its
 * moments cover half of the same span; and two lead-ins within a second of
 * each other are a tie, which the earlier upload wins (ids are in upload
 * order). The research's second and third tie-breaks — cleanest, then the
 * subject's own channel — need things nothing measures yet.
 */

import { momentTags } from "./moment-tags.ts";
import type { Rule } from "./rules.ts";
import { COPY_TAG } from "./copy-tag.ts";

export { COPY_TAG };

/** The rule, in the research's words. A drop rule like any other. */
export const ONE_COPY_RULE: Omit<Rule, "id"> = { kind: "drop", tag: COPY_TAG, on: true, text: "Use one copy of each moment: the one with the most lead-in." };

const INSIDE = 0.8;
const COVERED = 0.5;
const TIE_MS = 1000;

export interface SharedStretch {
  a_source: string;
  b_source: string;
  a_ms: number;
  b_ms: number;
  dur_ms: number;
}

export interface Spanned {
  id: string;
  source_id: string;
  start_ms: number;
  end_ms: number;
}

const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/** Why a moment is the lesser copy: the video that has it fuller, and how much more that video has before it. */
export interface CopyWhy {
  source: string;
  moreMs: number;
}

/** The ids of the pool's moments that are the lesser copy of something else in the pool. */
export function lesserCopies(pool: Spanned[], stretches: SharedStretch[]): Set<string> {
  return new Set(copyReasons(pool, stretches).keys());
}

/**
 * The lesser copies, each with the reason it is one. The reason is the
 * fuller video with the most lead-in over this one, so a moment that is in
 * three videos names the one the rule actually prefers.
 */
export function copyReasons(pool: Spanned[], stretches: SharedStretch[]): Map<string, CopyWhy> {
  const why = new Map<string, CopyWhy>();
  const bySource = new Map<string, Spanned[]>();
  for (const m of pool) bySource.set(m.source_id, [...(bySource.get(m.source_id) ?? []), m]);
  /* Each candidate, and the moments in the fuller video that hold the same sound. */
  const covers = new Map<string, Set<string>>();
  for (const s of stretches) {
    /* More before the shared stretch is more lead-in. Within a second, the earlier upload: `a`, by how a pair is written. */
    const aFuller = s.a_ms >= s.b_ms - TIE_MS;
    const [lesser, lAt, fuller, fAt] = aFuller ? [s.b_source, s.b_ms, s.a_source, s.a_ms] : [s.a_source, s.a_ms, s.b_source, s.b_ms];
    const theirs = bySource.get(fuller);
    if (!theirs) continue;
    for (const m of bySource.get(lesser) ?? []) {
      const len = m.end_ms - m.start_ms;
      const from = Math.max(m.start_ms, lAt), to = Math.min(m.end_ms, lAt + s.dur_ms);
      if (to - from < len * INSIDE) continue;
      /* The same span, in the fuller video's time. */
      const f0 = from - lAt + fAt, f1 = to - lAt + fAt;
      const holding = theirs.filter((k) => overlap(k.start_ms, k.end_ms, f0, f1) > 0);
      if (holding.reduce((n, k) => n + overlap(k.start_ms, k.end_ms, f0, f1), 0) < (f1 - f0) * COVERED) continue;
      const set = covers.get(m.id) ?? new Set<string>();
      for (const k of holding) set.add(k.id);
      covers.set(m.id, set);
      const had = why.get(m.id);
      if (!had || fAt - lAt > had.moreMs) why.set(m.id, { source: fuller, moreMs: fAt - lAt });
    }
  }
  /* A lesser copy stands behind something that stays: an untagged moment, or a tagged one that itself does. */
  const out = new Set<string>();
  for (let changed = true; changed; ) {
    changed = false;
    for (const [id, held] of covers) {
      if (out.has(id)) continue;
      if ([...held].some((k) => !covers.has(k) || out.has(k))) {
        out.add(id);
        changed = true;
      }
    }
  }
  /* What is left is a ring: copies each behind another, and nothing that stays behind any. One of them has to stay, so they are taken one at a time, last id first, each only while something it stands behind is still there — which leaves the first. */
  for (const id of [...covers.keys()].filter((k) => !out.has(k)).sort().reverse()) {
    if ([...covers.get(id)!].some((k) => !out.has(k))) out.add(id);
  }
  return new Map([...out].sort().map((id) => [id, why.get(id)!]));
}

/**
 * How many other videos each moment is also in: the videos with a shared
 * stretch of sound that holds most of the moment. Counted for every moment,
 * the fullest copy as much as the lesser ones — it is what the research
 * calls "clipped by the most channels", the sign a moment mattered to
 * people. Only moments in at least one other video are in the answer.
 */
export function sharedWith(pool: Spanned[], stretches: SharedStretch[]): Map<string, number> {
  const others = new Map<string, Set<string>>();
  const bySource = new Map<string, Spanned[]>();
  for (const m of pool) bySource.set(m.source_id, [...(bySource.get(m.source_id) ?? []), m]);
  const mark = (mine: string, at: number, dur: number, theirs: string) => {
    for (const m of bySource.get(mine) ?? []) {
      if (overlap(m.start_ms, m.end_ms, at, at + dur) < (m.end_ms - m.start_ms) * INSIDE) continue;
      others.set(m.id, (others.get(m.id) ?? new Set<string>()).add(theirs));
    }
  };
  for (const s of stretches) {
    if (s.a_source === s.b_source) continue;
    mark(s.a_source, s.a_ms, s.dur_ms, s.b_source);
    mark(s.b_source, s.b_ms, s.dur_ms, s.a_source);
  }
  return new Map([...others].map(([id, set]) => [id, set.size]));
}

/**
 * The reason, as the sentence on the moment's row. Seconds, because the
 * lead-in is what the rule weighs and a person can check it against the two
 * videos; inside a second the two are level and the earlier upload won.
 */
export function copySays(title: string, moreMs: number): string {
  const who = title.trim() ? "“" + title.trim() + "”" : "Another video here";
  if (moreMs < TIE_MS) return who + " has the same moment and was uploaded first.";
  const s = Math.round(moreMs / 1000);
  const more = s < 60 ? s + (s === 1 ? " second" : " seconds") : Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  return who + " has " + more + " more before this.";
}

/** What the offer says when a cut's footage has copies and no rule about them. */
export function copyOfferSays(n: number): string {
  return n === 1 ? "1 moment here is also in another of this cut’s videos." : n + " moments here are also in another of this cut’s videos.";
}

/** The sentence the offer's button types. `parseRules` reads it as ONE_COPY_RULE. */
export const ONE_COPY_ASK = "Use one copy of each moment";

/**
 * The tags for a cut's footage: what a moment's own words give it
 * (src/moment-tags.ts), and `copy` on the lesser copies. The one function
 * every place that builds a footage set passes to `toFootageSet`, so the
 * cut, its Footage lens, its ledger and its manifest agree about which
 * moments are copies.
 */
export async function copyTagger(db: D1Database, userId: string, pool: Spanned[]): Promise<(m: { id: string; quote: string; heat?: number | null }) => string[]> {
  return (await copyRead(db, userId, pool)).tags;
}

/** The tagger, the reason behind each `copy` tag it gives, and how many other videos each moment is also in. */
export async function copyRead(
  db: D1Database,
  userId: string,
  pool: Spanned[],
): Promise<{ tags: (m: { id: string; quote: string; heat?: number | null }) => string[]; why: Map<string, CopyWhy>; shared: Map<string, number> }> {
  const sources = new Set(pool.map((m) => m.source_id));
  /* A cut of one video has nothing to be a copy of. */
  if (sources.size < 2) return { tags: momentTags, why: new Map(), shared: new Map() };
  const { results } = await db
    .prepare("SELECT a_source, b_source, a_ms, b_ms, dur_ms FROM same_sound WHERE user_id = ? ORDER BY a_source, b_source, a_ms")
    .bind(userId)
    .all<SharedStretch>();
  const within = (results ?? []).filter((s) => sources.has(s.a_source) && sources.has(s.b_source));
  const why = copyReasons(pool, within);
  const shared = sharedWith(pool, within);
  if (!why.size) return { tags: momentTags, why, shared };
  return { tags: (m) => (why.has(m.id) ? [...momentTags(m), COPY_TAG] : momentTags(m)), why, shared };
}
