/**
 * WHERE A CLIP GOES QUIET (decision 100): the gaps between words in a clip
 * heard in its own sound, so its sound can stop on a finished word.
 *
 * A clip is cut to whole seconds, and nobody's sentence ends on one. The
 * joins (src/film-joins.ts) let the sound run on under the next shot, and
 * what ran on was the start of the next sentence, chopped: the owner heard
 * "the end of another clip playing right before it gets cut off".
 *
 * MEASURED ONCE, from the file, in the browser of whoever opens the film
 * (src/ui/pages/film-quiet.ts): how loud each fiftieth of a second is, and
 * from that the stretches that are quiet FOR THIS CLIP. Kept on the clip's
 * row as where they are, and nothing else; what a film does with them is
 * worked out every time. It is a level and not a transcript: it can't tell
 * speech from any other sound, only where there is a gap.
 */

/** Seconds a level is taken over. */
export const QUIET_STEP_S = 0.02;
/** The least a gap is. */
export const QUIET_LEAST_S = 0.1;
export const QUIET_MOST = 400;

/** From levels in decibels, one every `QUIET_STEP_S`: the quiet stretches, in seconds. None when the sound never lets up, as music or a crowd doesn't. */
export function quietIn(db: readonly number[]): Array<[number, number]> {
  if (db.length < 10) return [];
  const sorted = [...db].sort((a, b) => a - b), at = (q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const floor = at(0.05), loud = at(0.85);
  /* Well under its usual level, and near its quietest: a sound that hardly varies has nothing that is both. */
  const under = Math.min(floor + (loud - floor) * 0.4, loud - 9);
  const out: Array<[number, number]> = [];
  let from = -1;
  for (let i = 0; i <= db.length; i++) {
    const q = i < db.length && db[i] <= under;
    if (q && from < 0) from = i;
    if (!q && from >= 0) {
      if ((i - from) * QUIET_STEP_S >= QUIET_LEAST_S - 1e-9) out.push([Math.round(from * QUIET_STEP_S * 100) / 100, Math.round(i * QUIET_STEP_S * 100) / 100]);
      from = -1;
    }
  }
  return out.slice(0, QUIET_MOST);
}

/** What a browser sent, or what a row holds: stretches in order, or null when it isn't that. */
export function parseQuiet(v: unknown): Array<[number, number]> | null {
  let x = v;
  if (typeof x === "string") { try { x = JSON.parse(x); } catch { return null; } }
  if (!Array.isArray(x) || x.length > QUIET_MOST) return null;
  let last = 0;
  const out: Array<[number, number]> = [];
  for (const q of x) {
    if (!Array.isArray(q) || q.length !== 2 || !q.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
    const [a, b] = q as [number, number];
    if (a < last - 1e-6 || b <= a || b > 7200) return null;
    out.push([a, b]); last = b;
  }
  return out;
}

/** How far from where a clip was cut its sound may go to finish a word, or to drop one that had only started. */
export const END_LATER_S = 0.8, END_SOONER_S = 0.5;
/** How long a sound takes to go once its last word is out, where its gap is long enough. */
export const GOING_S = 0.25;

/**
 * Where the sound ends, in the file's seconds, for a clip cut at `out`: in
 * the gap it was cut in; else at the next gap, when a word was still being
 * said; else back at the last one, when the next had only just started. `by`
 * is when it has to be gone: a fade that is still going as the next word
 * starts lets it be heard. Null when there is no gap near enough.
 */
export function endsAt(quiet: ReadonlyArray<readonly [number, number]>, out: number): { at: number; by: number } | null {
  const r = (n: number): number => Math.round(n * 1000) / 1000;
  const inside = quiet.find(([a, b]) => a <= out && out <= b);
  /* As late in the gap as leaves time to go, and never before the word is out. */
  const goIn = ([a, b]: readonly [number, number], by: number): { at: number; by: number } => ({ at: r(Math.max(a + 0.02, Math.min(by, b - GOING_S))), by: r(b - 0.01) });
  if (inside) return goIn(inside, out);
  const next = quiet.find(([a]) => a > out && a - out <= END_LATER_S);
  const last = quiet.filter(([, b]) => b < out && out - b <= END_SOONER_S).at(-1);
  /* Nearer the gap behind it than the one ahead: the word after that gap had only started. */
  if (last && (!next || out - last[1] < (next[0] - out) * 0.6)) return goIn(last, out);
  return next ? goIn(next, out) : null;
}

/** Where the sound starts, for a clip that comes in at `from`: at the gap before the word that was being said, or after the tail of one that was finishing. Null with no gap near. */
export function startsAt(quiet: ReadonlyArray<readonly [number, number]>, from: number): number | null {
  const r = (n: number): number => Math.round(n * 1000) / 1000;
  if (from <= 0) return 0;
  const inside = quiet.find(([a, b]) => a <= from && from <= b);
  if (inside) return r(Math.max(inside[0] + 0.02, Math.min(from, inside[1] - 0.05)));
  const last = quiet.filter(([, b]) => b < from && from - b <= END_LATER_S).at(-1);
  const next = quiet.find(([a]) => a > from && a - from <= END_SOONER_S);
  if (next && (!last || next[0] - from < (from - last[1]) * 0.6)) return r(next[0] + 0.05);
  return last ? r(Math.max(last[0] + 0.02, last[1] - 0.08)) : null;
}
