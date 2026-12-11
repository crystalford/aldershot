/**
 * CALM TO HEATED — the order half of the Pattern selector
 * (docs/research/raw/pass-4-choosing-and-composing.md, Question 1):
 *
 *   "Code orders by an intensity rank: the mean of each instance's ranks on
 *    loudness, pitch range and speech rate."
 *
 * The research's evidence is that arousal can be ordered from a voice —
 * louder, higher-ranging, faster — and that nothing else can: not how bad
 * what is said is, and not whether a viewer will feel it build. So this
 * orders by what was measured and says so, and the sentence on each moment
 * names the measures ("slower and quieter than the five after it"), never a
 * score (invariant 3).
 *
 * RANKS, NOT VALUES, because the three are in different units and a mean of
 * dB, semitones and words a second means nothing. Each moment's rank on a
 * measure is its place among the moments that have that measure, from 0
 * (least) to 1 (most), ties sharing a place. Its heat is the mean of the
 * ranks it has. A moment with none of the three measured has no heat, and
 * is never placed as if it were calm.
 *
 * AMONG THE MOMENTS BEING ORDERED, not the library: the research ranks the
 * instances it picked. So the same moment can be the calmest of one cut and
 * mid-way in another, which is what "calmest first" means.
 */

export interface MomentSound {
  /** dB louder than its own video's usual speech (src/sound.ts, `spanSound`). Against its own video, so it compares across videos. */
  loud: number | null;
  /** How far the voice ranges, in semitones. */
  pitch: number | null;
  /** Words a second. */
  rate: number | null;
}

export const MEASURES = ["loud", "pitch", "rate"] as const;
export type Measure = (typeof MEASURES)[number];

/** Each value's place among the values given, 0 to 1, ties sharing the middle of their places. One value alone is in the middle. */
export function ranks(values: number[]): number[] {
  const n = values.length;
  if (n === 1) return [0.5];
  const order = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const out = new Array<number>(n);
  for (let a = 0; a < n; ) {
    let b = a;
    while (b + 1 < n && order[b + 1].v === order[a].v) b++;
    const place = (a + b) / 2 / (n - 1);
    for (let k = a; k <= b; k++) out[order[k].i] = place;
    a = b + 1;
  }
  return out;
}

/** How heated each moment is among these: the mean of its ranks on what was measured of it. No entry for a moment with nothing measured. */
export function heatAmong<T extends { id: string | number; sound?: MomentSound | null }>(items: T[]): Map<string, number> {
  const sum = new Map<string, { total: number; n: number }>();
  for (const m of MEASURES) {
    const have = items.filter((x) => typeof x.sound?.[m] === "number" && Number.isFinite(x.sound[m] as number));
    if (!have.length) continue;
    const r = ranks(have.map((x) => x.sound![m] as number));
    have.forEach((x, k) => {
      const s = sum.get(String(x.id)) ?? { total: 0, n: 0 };
      s.total += r[k];
      s.n += 1;
      sum.set(String(x.id), s);
    });
  }
  return new Map([...sum].map(([id, s]) => [id, s.total / s.n]));
}

/**
 * Calmest first. The measured ones by heat; equal heat falls back to
 * `tie` (the engine passes time order, so the order never depends on how
 * the moments were handed over). The unmeasured follow, in `tie` order.
 */
export function calmFirst<T extends { id: string | number; sound?: MomentSound | null }>(items: T[], tie: (a: T, b: T) => number): { seq: T[]; measured: number } {
  const heat = heatAmong(items);
  const has = items.filter((x) => heat.has(String(x.id))).sort((a, b) => heat.get(String(a.id))! - heat.get(String(b.id))! || tie(a, b));
  const not = items.filter((x) => !heat.has(String(x.id))).sort(tie);
  return { seq: [...has, ...not], measured: has.length };
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const ORDINALS = ["", "", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth"];
export const count = (n: number): string => WORDS[n] ?? String(n);

/** What a measure is called when a moment has less of it, and more. */
const LESS: Record<Measure, string> = { rate: "slower", loud: "quieter", pitch: "flatter" };
const MORE: Record<Measure, string> = { rate: "faster", loud: "louder", pitch: "higher-ranging" };
/** The order the research's sentence names them in: "slower and quieter". */
const SAID: Measure[] = ["rate", "loud", "pitch"];

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const join = (w: string[]) => (w.length <= 1 ? w.join("") : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`);

/**
 * Why a moment sits where it does in a calmest-first run, in the research's
 * sentence: "Third-calmest of the eight: slower and quieter than the five
 * after it." `seq` is the measured moments in their order, `i` this one's
 * place from 0.
 *
 * The comparison is against the moments after it (the ones before it, for
 * the last), measure by measure, and names only the measures on which it
 * really is less: a moment placed third by its mean rank can be faster than
 * what follows and is not called slower.
 */
export function placeSays<T extends { sound?: MomentSound | null }>(seq: T[], i: number): string {
  const n = seq.length;
  if (n < 2) return "";
  const last = i === n - 1;
  const where = last ? `The most heated of the ${count(n)}` : i === 0 ? `The calmest of the ${count(n)}` : `${ORDINALS[i + 1] ?? `${i + 1}th`}-calmest of the ${count(n)}`;
  const rest = last ? seq.slice(0, i) : seq.slice(i + 1);
  const me = seq[i].sound;
  const how = SAID.filter((m) => {
    const mine = me?.[m];
    const theirs = rest.map((x) => x.sound?.[m]).filter((v): v is number => typeof v === "number");
    if (typeof mine !== "number" || !theirs.length) return false;
    return last ? mine > mean(theirs) : mine < mean(theirs);
  }).map((m) => (last ? MORE[m] : LESS[m]));
  if (!how.length) return `${where}.`;
  const others = `the ${count(rest.length)} ${last ? "before" : "after"} it`;
  return `${where}: ${join(how)} than ${others}.`;
}

/** On a moment whose sound was never measured, in a calmest-first run. */
export const UNMEASURED_SAYS = "Its sound hasn’t been measured, so it runs after the ones that have.";
