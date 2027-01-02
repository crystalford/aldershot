/**
 * HOW EACH LINE WAS READ (decision 261). On the owner's list, 1 Jan 2027:
 * notes on his delivery, like "rushed" and "take 2 colder".
 *
 * AGAINST HIMSELF, and nobody else. Fast for one person is slow for another,
 * so each reading is held against the middle of his own readings in the same
 * video, and nothing is said until there are enough of them. What is said is
 * what was measured, in words: faster than usual, flatter than usual, a last
 * few words that drop away, a stop where the line has none. It is never
 * called good or bad: a flat line can be the right one.
 *
 * WHAT IS MEASURED is his voice's height and how loud it is, twenty times a
 * second, off the recording as it came; with the words where the aligner put
 * them (src/take.ts). It is arithmetic in this Worker, once a recording, kept
 * with the rest of what is known of its sound (film_sounds).
 */
import type { FilmTake } from "./film-takes.ts";

/** Raised when how it is measured changes: each recording is measured again. */
export const DELIVERY_MADE = 1;
export const STEP_S = 0.05;
/** His voice, every twentieth of a second: how loud in decibels, and how high in semitones over 55 Hz, or 0 where there is no note in it. */
export interface Curve { db: number[]; st: number[] }

/** The plain sound the recorder sends, one channel. Null for anything else. */
export function pcmIn(file: ArrayBuffer): { hz: number; x: Int16Array; channels: number } | null {
  const v = new DataView(file), tag = (o: number): string => (o + 4 <= v.byteLength ? String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)) : "");
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  for (let o = 12, hz = 0, channels = 0; o + 8 <= v.byteLength; ) {
    const size = v.getUint32(o + 4, true);
    if (tag(o) === "fmt " && v.getUint16(o + 8, true) === 1 && v.getUint16(o + 22, true) === 16) { channels = v.getUint16(o + 10, true); hz = v.getUint32(o + 12, true); }
    if (tag(o) === "data") return hz && channels ? { hz, channels, x: new Int16Array(file.slice(o + 8, o + 8 + Math.floor(Math.min(size, v.byteLength - o - 8) / 2) * 2)) } : null;
    o += 8 + size + (size % 2);
  }
  return null;
}
const LOW_HZ = 65, HIGH_HZ = 380, MOST_S = 120;
export function curveIn(file: ArrayBuffer): Curve | null {
  const got = pcmIn(file);
  if (!got) return null;
  /* Eight thousand a second is plenty for how high a voice is, and a sixth of the sums. */
  const every = Math.max(1, Math.round(got.hz / 8000)), hz = got.hz / every, n = Math.min(Math.floor(got.x.length / got.channels / every), Math.floor(MOST_S * hz)), x = new Float32Array(n);
  for (let i = 0; i < n; i++) { let t = 0; for (let k = 0; k < every; k++) t += got.x[(i * every + k) * got.channels]!; x[i] = t / every / 32768; }
  const hop = Math.round(hz * STEP_S), win = Math.round(hz * 0.04), low = Math.floor(hz / HIGH_HZ), high = Math.ceil(hz / LOW_HZ), db: number[] = [], st: number[] = [];
  for (let a = 0; a + win + high <= n; a += hop) {
    let e = 0;
    for (let i = 0; i < hop && a + i < n; i++) e += x[a + i]! * x[a + i]!;
    db.push(Math.round(10 * Math.log10(e / hop + 1e-9) * 10) / 10);
  }
  const top = [...db].sort((a, b) => b - a)[Math.floor(db.length * 0.1)] ?? -90;
  for (let k = 0; k < db.length; k++) {
    if (db[k]! < top - 22) { st.push(0); continue; }
    const a = k * hop;
    let best = 0, lag = 0, first = 0;
    for (let i = 0; i < win; i++) first += x[a + i]! * x[a + i]!;
    const all: number[] = [];
    for (let l = low; l <= high; l++) {
      let c = 0, s = 0;
      for (let i = 0; i < win; i++) { const y = x[a + i + l]!; c += x[a + i]! * y; s += y * y; }
      const r = c / Math.sqrt(first * s + 1e-12);
      all.push(r);
      if (r > best) { best = r; lag = l; }
    }
    /* The first strong one, not the strongest: twice as long a wave fits as well, and would be an octave under. */
    const early = all.findIndex((r, i) => r > best * 0.9 && r >= (all[i - 1] ?? 0) && r >= (all[i + 1] ?? 0));
    if (early >= 0) lag = low + early;
    st.push(best > 0.6 ? Math.round(12 * Math.log2(hz / lag / 55) * 10) / 10 : 0);
  }
  return { db, st };
}

const mid = (x: readonly number[], at = 0.5): number => { const s = [...x].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * at))]! : 0; };
/** How many beats a word has to be said in, near enough: the runs of vowels in it, and a number has about two. */
export const beats = (w: string): number => { const t = w.toLowerCase().replace(/[^a-z0-9]/g, ""); return /\d/.test(t) ? Math.max(2, t.length) : Math.max(1, (t.replace(/e$/, "").match(/[aeiouy]+/g) ?? []).length); };

export interface Delivery { /** Beats a second while talking, his stops left out. */ pace: number; /** How high, in semitones over 55 Hz, and how far it moves. */ high: number; moves: number; /** How much quieter the last words are than the rest, in decibels. */ drops: number; /** His longest stop where the line has none. */ stop: { secs: number; after: string } | null }
export const WORDS_LEAST = 5, STOP_S = 0.75;
/** One reading, off its curve and its words. Null for one too short to say anything of, or whose words weren't placed. */
export function deliveryOf(t: Pick<FilmTake, "words">, line: string, c: Curve | null | undefined): Delivery | null {
  const w = t.words ?? [];
  if (!c || w.length < WORDS_LEAST) return null;
  const within = (xs: readonly number[], a: number, b: number): number[] => xs.slice(Math.max(0, Math.floor(a / STEP_S)), Math.max(0, Math.ceil(b / STEP_S)));
  const said = line.split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)), same = said.length === w.length;
  let quiet = 0, stop: Delivery["stop"] = null;
  for (let i = 1; i < w.length; i++) {
    const gap = w[i]!.s - w[i - 1]!.e;
    if (gap > 0.25) quiet += gap;
    if (same && gap >= STOP_S && !/[.,;:!?…—–)"”]$/.test(said[i - 1]!) && gap > (stop?.secs ?? 0)) stop = { secs: Math.round(gap * 10) / 10, after: said[i - 1]!.replace(/[^\p{L}\p{N}'’-]/gu, "") };
  }
  const from = w[0]!.s, to = w.at(-1)!.e, talking = to - from - quiet, st = within(c.st, from, to).filter((x) => x > 0);
  if (talking < 1 || st.length < 12) return null;
  const turn = w[Math.max(1, Math.floor(w.length * 0.8))]!.s, loud = (a: number, b: number): number => { const high = within(c.st, a, b); return mid(within(c.db, a, b).filter((_, k) => high[k]! > 0)); };
  return { pace: w.reduce((n, x) => n + beats(x.w), 0) / talking, high: mid(st), moves: mid(st, 0.88) - mid(st, 0.12), drops: loud(from, turn) - loud(turn, to), stop };
}

/** What is usual for him in this video: the middle of each. Null until there are enough readings to say. */
export const ENOUGH = 6;
export function usualOf(all: readonly Delivery[]): Pick<Delivery, "pace" | "high" | "moves" | "drops"> | null {
  return all.length < ENOUGH ? null : { pace: mid(all.map((d) => d.pace)), high: mid(all.map((d) => d.high)), moves: mid(all.map((d) => d.moves)), drops: mid(all.map((d) => d.drops)) };
}
export interface Note { says: string; /** How far from usual, to put the furthest first. */ far: number }
/** What stands out in one, the furthest from usual first, two at most. */
export function notesOn(d: Delivery, u: NonNullable<ReturnType<typeof usualOf>>): Note[] {
  const out: Note[] = [], fast = d.pace / u.pace;
  if (fast >= 1.22) out.push({ says: `Rushed: about ${Math.round((fast - 1) * 100)}% faster than you usually read in this video.`, far: fast / 1.22 });
  if (fast <= 0.78) out.push({ says: `Slow: about ${Math.round((1 - fast) * 100)}% slower than you usually read in this video.`, far: 0.78 / fast });
  if (u.moves >= 2.5 && d.moves <= u.moves * 0.58) out.push({ says: "Flat: your voice hardly goes up or down, and it usually does.", far: (u.moves * 0.58) / Math.max(0.5, d.moves) });
  if (d.high - u.high >= 3) out.push({ says: "Higher than you usually sound, the way a voice goes when it’s tense or excited.", far: (d.high - u.high) / 3 });
  if (u.high - d.high >= 3) out.push({ says: "Lower than you usually sound, the way a voice goes when it’s tired or cold.", far: (u.high - d.high) / 3 });
  if (d.drops >= 7 && d.drops - u.drops >= 4.5) out.push({ says: "It trails off: the last few words are much quieter than the rest.", far: (d.drops - u.drops) / 4.5 });
  if (d.stop) out.push({ says: `A stop of ${d.stop.secs} seconds after “${d.stop.after}”, where the line doesn’t have one.`, far: d.stop.secs / STOP_S });
  return out.sort((a, b) => b.far - a.far).slice(0, 2);
}
/** Two readings of one line, the later said against the earlier: "slower and lower". Null where there is nothing to tell them apart. */
export function againstOf(was: Delivery, is: Delivery): string | null {
  const fast = is.pace / was.pace, up = is.high - was.high, more = is.moves / Math.max(0.5, was.moves);
  const words = [fast >= 1.1 ? "faster" : fast <= 0.9 ? "slower" : "", up >= 1 ? "higher" : up <= -1 ? "lower" : "", more >= 1.35 ? "livelier" : more <= 0.74 ? "flatter" : ""].filter(Boolean);
  return !words.length ? null : words.length === 1 ? words[0]! : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** Every line he has read, with what stands out in it: put together from what is known of each recording. */
export interface ReadLine { at: string; line: string; takes: FilmTake[] }
export interface ToldLine { at: string; line: string; take: FilmTake; notes: string[]; takes: Array<{ n: number; take: FilmTake; says: string }> }
export function tellAll(lines: readonly ReadLine[], curves: ReadonlyMap<string, Curve>): { told: ToldLine[]; enough: boolean } {
  const of = (t: FilmTake, line: string): Delivery | null => deliveryOf(t, line, curves.get(t.r2Key)), now = lines.map((l) => ({ l, d: l.takes.length ? of(l.takes.at(-1)!, l.line) : null }));
  const usual = usualOf(now.flatMap((x) => x.d ?? []));
  const told = now.filter((x) => x.l.takes.length).map(({ l, d }) => {
    const some = l.takes.slice(-3), first = l.takes.length - some.length;
    return {
      at: l.at, line: l.line, take: l.takes.at(-1)!, notes: d && usual ? notesOn(d, usual).map((n) => n.says) : [],
      takes: some.map((t, k) => { const was = k ? of(some[k - 1]!, l.line) : null, is = k ? of(t, l.line) : null, says = was && is ? againstOf(was, is) : null; return { n: first + k + 1, take: t, says: says ? `${says[0]!.toUpperCase()}${says.slice(1)} than take ${first + k}.` : "" }; }),
    };
  });
  return { told, enough: Boolean(usual) };
}
