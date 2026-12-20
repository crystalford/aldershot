/**
 * KINDS: the pool's moments grouped by what they say, for a Pattern cut
 * (docs/research/raw/pass-4-choosing-and-composing.md, Question 1): "one of
 * each kind", and the closer that is "furthest from every kind".
 *
 * The research asks for the transcript before each moment, its vector, and a
 * model to name each kind. This is the version with none of the three, which
 * is free and the same every time: each moment's own words that carry
 * meaning (src/retold.ts), weighted by how rare they are in the pool, and
 * moments joined into a kind while the average likeness between two groups
 * is at least KIND_LIKE. A kind is named by the words its moments share most.
 * It reads words, so two moments making one point in different words are two
 * kinds; vectors are the step after this one.
 *
 * Bounded: a pool larger than KIND_MOST (200) is not grouped (every moment is its
 * own kind), because the grouping compares every pair.
 */
import { meaningWords } from "./retold.ts";

export const KIND_LIKE = 0.2;
export const KIND_MOST = 200;
/** The tag on every moment of a kind but its best, and the rule that takes them out. */
export const SAME_KIND_TAG = "same-kind";
export const ONE_OF_EACH = { kind: "drop", tag: SAME_KIND_TAG, on: true, text: "One of each kind." } as const;
export const ONE_OF_EACH_SAID = /\bone of each (kind|sort|type)\b|\bone (example|instance) of each\b/i;

export interface Kinds {
  /** Each moment's kind, by id: an index into `names`. */
  of: Map<string, number>;
  /** What each kind's moments share, said in up to three of their words. */
  names: string[];
  /** How like each other moment of the pool each moment is, at most (0 to 1): low is a moment unlike the rest. */
  nearest: Map<string, number>;
}

type Vec = Map<string, number>;

/** Enough of a word to match its forms: "asking" and "asks" are "ask". The shortest form seen is how a kind's name says it (`said`, one pool's). */
function stem(w: string, said: Map<string, string>): string {
  const s = w.length > 5 && w.endsWith("ing") ? w.slice(0, -3) : w.length > 4 && w.endsWith("ed") ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;
  const was = said.get(s);
  if (!was || w.length < was.length) said.set(s, w);
  return s;
}
const dot = (a: Vec, b: Vec) => {
  let s = 0;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const [w, x] of small) s += x * (big.get(w) ?? 0);
  return s;
};

/** Each moment's words that carry meaning, weighed by how rare they are in the pool, at unit length so a dot is a cosine. */
function vectorsOf(pool: Array<{ quote: string }>): { vecs: Vec[]; words: Set<string>[]; df: Map<string, number>; said: Map<string, string> } {
  const said = new Map<string, string>();
  const words = pool.map((m) => new Set([...meaningWords(m.quote)].map((w) => stem(w, said))));
  const df = new Map<string, number>();
  for (const ws of words) for (const w of ws) df.set(w, (df.get(w) ?? 0) + 1);
  const n = pool.length;
  const vecs: Vec[] = words.map((ws) => {
    const v: Vec = new Map();
    /* Gentle: a word half the pool shares still counts, since a kind can be half the pool. */
    for (const w of ws) v.set(w, Math.log(1 + n / (df.get(w) ?? 1)));
    const len = Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0)) || 1;
    for (const [w, x] of v) v.set(w, x / len);
    return v;
  });
  return { vecs, words, df, said };
}

/**
 * A THREAD, AT A GLANCE (the research's thread map): the three moments most
 * like the rest of it, and the one least like them. A thread of fewer than
 * five has no outlier: four moments have no "rest" to stand apart from.
 * Up to KIND_MOST moments; past that the first ones stand for it.
 */
export function typicalOf(moments: Array<{ id: string; quote: string }>): { typical: string[]; outlier: string | null } {
  const ms = moments.slice(0, KIND_MOST);
  const { vecs } = vectorsOf(ms);
  const centre = ms.map((_, i) => (ms.length > 1 ? ms.reduce((s, _m, j) => (j === i ? s : s + dot(vecs[i], vecs[j])), 0) / (ms.length - 1) : 0));
  const order = ms.map((_, i) => i).sort((a, b) => centre[b] - centre[a] || a - b);
  const typical = order.slice(0, 3).map((i) => ms[i].id);
  const last = order.at(-1);
  const outlier = ms.length >= 5 && last !== undefined ? ms[last].id : null;
  return { typical, outlier };
}

export function kindsOf(pool: Array<{ id: string; quote: string }>): Kinds {
  const { vecs, words, df, said } = vectorsOf(pool);
  const n = pool.length;

  const nearest = new Map<string, number>();
  const like: number[][] = vecs.map(() => []);
  /* The one bound: past it nothing is compared, and every moment is its own kind. */
  const compare = n <= KIND_MOST;
  if (compare) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const s = dot(vecs[i], vecs[j]);
        like[i][j] = s;
        like[j][i] = s;
      }
    }
    pool.forEach((m, i) => nearest.set(m.id, n > 1 ? Math.max(...pool.map((_, j) => (j === i ? 0 : like[i][j]))) : 0));
  }

  /* Average-link: join the two most alike groups while they are alike enough. The likeness of a joined group to
     each other is the size-weighted mean of its halves', so no pair is summed twice. A pool too big to compare has
     nothing compared, so nothing joins. */
  let groups: number[][] = pool.map((_, i) => [i]);
  const sim: number[][] = compare ? pool.map((_, i) => pool.map((_, j) => (i === j ? -1 : like[i][j]))) : [];
  const alive = pool.map(() => true);
  while (compare) {
    let best = -1, a = -1, b = -1;
    for (let x = 0; x < n; x++) {
      if (!alive[x]) continue;
      const row = sim[x];
      for (let y = x + 1; y < n; y++) if (alive[y] && row[y] > best) (best = row[y]), (a = x), (b = y);
    }
    if (best < KIND_LIKE || a < 0) break;
    const na = groups[a].length, nb = groups[b].length;
    for (let y = 0; y < n; y++) {
      if (!alive[y] || y === a || y === b) continue;
      const v = (na * sim[a][y] + nb * sim[b][y]) / (na + nb);
      sim[a][y] = v;
      sim[y][a] = v;
    }
    groups[a] = [...groups[a], ...groups[b]];
    groups[b] = [];
    alive[b] = false;
  }
  groups = groups.filter((g) => g.length);
  /* In the order their first moment comes in the pool, so kind 0 is the first the pool shows. */
  groups.sort((x, y) => Math.min(...x) - Math.min(...y));

  const of = new Map<string, number>();
  const names = groups.map((g, k) => {
    for (const i of g) of.set(pool[i].id, k);
    const weight = new Map<string, number>();
    /* The words most of the kind's moments say come first, the rarer of those before the commoner. */
    for (const i of g) for (const w of words[i]) weight.set(w, (weight.get(w) ?? 0) + 1);
    const rare = (w: string) => Math.log(1 + n / (df.get(w) ?? 1));
    return [...weight.entries()].sort((p, q) => q[1] - p[1] || rare(q[0]) - rare(p[0]) || (p[0] < q[0] ? -1 : 1)).slice(0, 3).map(([w]) => said.get(w) ?? w).join(", ");
  });
  return { of, names, nearest };
}

/** Every moment of a kind but its best, the hottest then the longest then the earliest: what "One of each kind" takes out. */
export function seconds(pool: Array<{ id: string; heat?: number | null; start_ms: number; end_ms: number }>, kinds: Kinds): Set<string> {
  const best = new Map<number, (typeof pool)[number]>();
  const better = (a: (typeof pool)[number], b: (typeof pool)[number]) =>
    (b.heat ?? 0) - (a.heat ?? 0) || (b.end_ms - b.start_ms) - (a.end_ms - a.start_ms) || a.start_ms - b.start_ms || (a.id < b.id ? -1 : 1);
  for (const m of pool) {
    const k = kinds.of.get(m.id);
    if (k === undefined) continue;
    const was = best.get(k);
    if (!was || better(m, was) < 0) best.set(k, m);
  }
  return new Set(pool.filter((m) => kinds.of.has(m.id) && best.get(kinds.of.get(m.id)!)?.id !== m.id).map((m) => m.id));
}
