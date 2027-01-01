/**
 * READ IT ALL IN ONE GO (decision 241). The owner, 1 Jan 2027: "Read it
 * straight through. One take, sorted into lines for you."
 *
 * The recorder goes line by line and turns the page for you (decision 213),
 * which needs you at this screen. This needs a recording: made on a phone in
 * a parked car, or here in one press with the whole script on the page. In it
 * you read, trip, say the line again, leave one out, and say something that
 * isn't in the script at all. What you said is listened to once and put
 * against what is written, and each line gets the part of the recording that
 * is it.
 *
 * NOTHING HERE ASKS A MODEL WHAT YOU MEANT. Finding a line is counting the
 * words that differ; a line said three times is three takes of it, and the
 * last is the one the video plays, because people stop when they have it.
 * Each then goes through the same aligner as any take, which places its words
 * to a hundredth of a second and says when it doesn't read the line.
 *
 * WHAT WASN'T FOUND IS SAID, and so is what was said and isn't in the script:
 * that is often the best of it.
 */
import { scriptWords } from "./take.ts";

/** A word as it was heard: when, in seconds into the recording. */
export interface HeardWord { w: string; s: number; e: number }
/** One line read once: which of the lines, from which word up to which, and how many words differ. */
export interface Reading { line: number; from: number; to: number; off: number }
/** Something said that isn't in the script. */
export interface Aside { text: string; s: number; e: number; /** After which line it was said, or null before the first. */ after: number | null }
export interface Sorted { readings: Reading[]; missed: number[]; asides: Aside[] }

/** How much of a line may differ and still be that line read: a third of its words, and none of two. */
export const mayDiffer = (n: number): number => (n <= 2 ? 0 : n <= 4 ? 1 : Math.floor(n * 0.34));
/** Fewer words than this and a line is said all day long: it is taken only where it belongs, beside its neighbours. */
const SHORT = 4;
/** An aside under this many words is an "okay" or a "sorry". */
const ASIDE_WORDS = 6;

/** How unlike two words are: nothing, half for one heard nearly right, one. */
function unlike(a: string, b: string): number {
  if (a === b) return 0;
  const x = a.replace(/'/g, ""), y = b.replace(/'/g, "");
  if (x === y) return 0;
  const n = Math.min(x.length, y.length);
  let k = 0;
  while (k < n && x[k] === y[k]) k++;
  return n >= 4 && k >= Math.max(3, Math.ceil(Math.max(x.length, y.length) * 0.6)) ? 0.5 : 1;
}

/** Every place in `said` where `line` is read, whole: the fewest words different, and the latest start that gives it, so a false start before it isn't part of it. */
export function readingsOf(line: readonly string[], said: readonly string[]): Array<{ from: number; to: number; off: number }> {
  const n = line.length, most = mayDiffer(n);
  if (!n) return [];
  /* cost[i] and start[i]: the first i words of the line, read by something that ends here. */
  let cost = Array.from({ length: n + 1 }, (_, i) => i), start = Array<number>(n + 1).fill(0);
  const ends: Array<{ from: number; to: number; off: number }> = [];
  for (let j = 1; j <= said.length; j++) {
    const c = [0], f = [j];
    for (let i = 1; i <= n; i++) {
      const same = cost[i - 1] + unlike(line[i - 1], said[j - 1]), more = cost[i] + 1, less = c[i - 1] + 1, best = Math.min(same, more, less);
      c.push(best);
      f.push(best === same ? start[i - 1] : best === less ? f[i - 1] : start[i]);
    }
    cost = c; start = f;
    if (c[n] <= most) ends.push({ from: f[n], to: j, off: c[n] });
  }
  /* The best of each place, and then of what is left. */
  const out: typeof ends = [];
  for (const e of ends.sort((a, b) => a.off - b.off || b.from - a.from || a.to - b.to)) if (e.to > e.from && !out.some((o) => e.from < o.to && o.from < e.to)) out.push(e);
  return out.sort((a, b) => a.from - b.from);
}

/** What was said, sorted onto the lines. */
export function sortReading(lines: readonly string[], heard: readonly HeardWord[]): Sorted {
  /* A heard word can be two of the script's ("twenty-six"), or none. */
  const said: string[] = [], at: number[] = [];
  heard.forEach((h, k) => { for (const w of scriptWords(h.w)) { said.push(w); at.push(k); } });
  const words = lines.map((l) => scriptWords(l)), all: Reading[] = [], same = new Map<string, number[]>();
  words.forEach((w, k) => { if (w.length) same.set(w.join(" "), [...(same.get(w.join(" ")) ?? []), k]); });
  for (const [, ks] of same) for (const r of readingsOf(words[ks[0]], said)) all.push({ line: ks[0], ...r });
  /* The surest first: a word said belongs to one line. */
  all.sort((a, b) => a.off / words[a.line].length - b.off / words[b.line].length || words[b.line].length - words[a.line].length || a.from - b.from);
  const taken = Array<boolean>(said.length).fill(false), sure: Reading[] = [], unsure: Reading[] = [];
  const many = (r: Reading): boolean => (same.get(words[r.line].join(" "))?.length ?? 1) > 1;
  const free = (r: Reading): boolean => { for (let i = r.from; i < r.to; i++) if (taken[i]) return false; return true; };
  const take = (r: Reading): void => { for (let i = r.from; i < r.to; i++) taken[i] = true; sure.push(r); };
  for (const r of all) {
    if (many(r) || words[r.line].length < SHORT) unsure.push(r);
    else if (free(r)) take(r);
  }
  /* A short line, or one written more than once: the one that belongs between what was read before it and after it. */
  for (const r of unsure.sort((a, b) => a.from - b.from)) {
    if (!free(r)) continue;
    const before = sure.filter((x) => x.to <= r.from).sort((a, b) => b.to - a.to)[0]?.line ?? -1, after = sure.filter((x) => x.from >= r.to).sort((a, b) => a.from - b.from)[0]?.line ?? lines.length;
    const ks = same.get(words[r.line].join(" "))!, mine = ks.find((k) => k > before && k < after) ?? ks.find((k) => k === before || k === after);
    if (mine !== undefined) take({ ...r, line: mine });
  }
  const readings = sure.sort((a, b) => a.from - b.from), got = new Set(readings.map((r) => r.line));
  const asides: Aside[] = [];
  for (let i = 0; i < said.length; ) {
    if (taken[i]) { i++; continue; }
    let j = i;
    while (j < said.length && !taken[j]) j++;
    const mine = heard.slice(at[i], at[j - 1] + 1), text = mine.map((h) => h.w.trim()).join(" ").replace(/\s+/g, " ").trim();
    /* A go at a line that was given up on is that, and not something new. */
    const run = said.slice(i, j), tries = words.some((w) => w.length >= SHORT && run.length <= w.length && run.filter((x) => w.includes(x)).length >= run.length * 0.6);
    if (j - i >= ASIDE_WORDS && !tries) asides.push({ text, s: mine[0].s, e: mine.at(-1)!.e, after: readings.filter((r) => r.to <= i).at(-1)?.line ?? null });
    i = j;
  }
  return { readings: readings.map((r) => ({ line: r.line, from: at[r.from], to: at[r.to - 1] + 1, off: r.off })), missed: lines.flatMap((_, k) => (words[k].length && !got.has(k) ? [k] : [])), asides };
}

/** The room left round a reading, in seconds, where the quiet beside it allows: half of a shorter quiet. */
export const ROOM_BEFORE = 0.4, ROOM_AFTER = 0.6;
/** Which stretch of the recording is a reading's, and where the voice is in it. */
export function pieceOf(r: Pick<Reading, "from" | "to">, heard: readonly HeardWord[], longS: number): { from: number; to: number; in: number; out: number } {
  const a = heard[r.from], b = heard[r.to - 1], was = heard[r.from - 1]?.e ?? 0, next = heard[r.to]?.s ?? longS, ms = (x: number): number => Math.round(x * 1000) / 1000;
  const from = ms(Math.max(0, a.s - Math.min(ROOM_BEFORE, Math.max(0, (a.s - was) / 2)))), to = ms(Math.min(longS, b.e + Math.min(ROOM_AFTER, Math.max(0, (next - b.e) / 2))));
  return { from, to, in: ms(a.s - from), out: ms(b.e - from) };
}
