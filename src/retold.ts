/**
 * "SAY IT ONCE": the same thing said more than once, kept in its best
 * telling.
 *
 * A moment that says most of what another moment says is a retelling of it.
 * Of each group of tellings, the one the scorer rated hottest stays (then the
 * longer, then the earlier); the rest carry RETOLD_TAG, and the rule that
 * names the tag takes them out (`SAY_IT_ONCE`) — the same shape as one copy
 * of each moment (src/copies.ts), so the engine is untouched and switching
 * the rule off brings every telling back.
 *
 * Measured on the words that carry meaning: lower case, short words and the
 * commonest ones dropped. Two moments are tellings of one thing when the
 * shorter's words are mostly (OVERLAP) in the longer, and there are enough
 * of them (LEAST) that a shared phrase isn't taken for a retelling.
 * Deterministic and free; it reads words, not meaning, so the same point in
 * other words is two moments.
 */
import type { Rule } from "./rules.ts";

export const RETOLD_TAG = "retold";
export const SAY_IT_ONCE: Omit<Rule, "id"> = { kind: "drop", tag: RETOLD_TAG, on: true, text: "Say it once: keep the best telling." };
/** "Say it once", and the sentence its button types. */
export const SAY_IT_ONCE_SAID = /\b(say|said) (it|that|things?) once\b|\bsame thing more than once\b|\b(best|one) telling\b/i;

/** How much of the shorter telling's words must be in the longer. */
export const OVERLAP = 0.7;
/** The fewest words that carry meaning a telling needs before it can be another's. */
export const LEAST = 4;

const STOP = new Set(
  "the a an and or but so of to in on at for with is are was were be been it its it's this that these those i you he she we they me my our your his her their them us not no yes do did does just really very like what which who when where how there here then than as if about up out over into from by had have has will would can could should all any some more most one two".split(" "),
);

export function meaningWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[’']/g, "")
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
}

/**
 * The retellings in a pool: each moment that says most of what a better
 * telling of it says, by id. Each group keeps one.
 */
export function retellings(pool: Array<{ id: string; quote: string; heat?: number | null; start_ms: number; end_ms: number }>): Set<string> {
  const words = pool.map((m) => meaningWords(m.quote));
  const better = (i: number, j: number) => {
    const a = pool[i], b = pool[j];
    return (b.heat ?? 0) - (a.heat ?? 0) || (b.end_ms - b.start_ms) - (a.end_ms - a.start_ms) || a.start_ms - b.start_ms || (a.id < b.id ? -1 : 1);
  };
  /* Best first, so each telling is measured against the ones that outrank it. */
  const order = pool.map((_, i) => i).sort(better);
  /* The kept tellings by the words they hold, so each is measured only against those it shares a word with: a library is thousands of moments. */
  const byWord = new Map<string, number[]>();
  const out = new Set<string>();
  for (const i of order) {
    const wi = words[i];
    const near = new Set<number>();
    for (const w of wi) for (const k of byWord.get(w) ?? []) near.add(k);
    const same = [...near].some((k) => {
      const wk = words[k];
      const [small, big] = wi.size <= wk.size ? [wi, wk] : [wk, wi];
      if (small.size < LEAST) return false;
      let shared = 0;
      for (const w of small) if (big.has(w)) shared++;
      return shared / small.size >= OVERLAP;
    });
    if (same) out.add(pool[i].id);
    else for (const w of wi) byWord.set(w, [...(byWord.get(w) ?? []), i]);
  }
  return out;
}
