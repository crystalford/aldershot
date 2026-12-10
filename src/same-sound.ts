/**
 * THE SAME SOUND IN TWO VIDEOS — where, and for how long.
 *
 * A library collected over months holds the same moment more than once: the
 * stream, and five channels' clips of it. The research on choosing
 * (docs/research/raw/pass-4-choosing-and-composing.md, Q3) says to find them
 * by audio fingerprint, because a clip is an excerpt and a whole-file hash
 * misses excerpts nine times in ten. The fingerprint is already kept for
 * every video read since 4 Dec (src/sound.ts). This compares two of them.
 *
 * HOW. A fingerprint is about eight 32-bit values a second, each describing
 * a short stretch of sound; the same sound gives values that differ in a
 * few bits after a re-encode. So:
 *
 *   1. Where might they line up? Every value of one is looked up in the
 *      other by its top 14 bits, and each hit votes for the offset between
 *      them. Sound that is the same piles its votes on one offset.
 *   2. Is it really the same there, and from where to where? At the best
 *      offsets the two are laid over each other and compared bit by bit; the
 *      shared part is the longest stretch where they stay close.
 *
 * Step 1 is how AcoustID's matcher finds its offset. Step 2 differs from
 * it: AcoustID scores the whole overlap, which is right for two recordings
 * of one song and wrong here, where a thirty-second clip sits somewhere in
 * a three-hour stream and the answer wanted is the thirty seconds.
 *
 * WHAT IT IS NOT. It is the same *sound*: two cameras on one moment match,
 * and so does one song under two different videos. It says nothing about
 * the picture. And silence is not a match — a stretch that is the same
 * value over and over is how a fingerprint writes "nothing here", and two
 * nothings are not a shared moment.
 *
 * THE NUMBERS BELOW ARE CHOICES. Five seconds is the research's shortest
 * excerpt; the closeness is set where a re-encode passes and two different
 * voices don't, on made-up sound. The research's Experiment 3 — 200
 * hand-labelled pairs from a real library — is what sets them properly, and
 * it has not been run.
 */

import { PRINT_STEP_S } from "./sound.ts";

/** The shortest shared stretch worth calling the same, in seconds. */
export const SAME_MIN_S = 5;
/** Bits of a value that must agree for it to vote for an offset. */
const KEY_BITS = 14;
/** A value this common in one video (silence, a held tone) votes for nothing. */
const COMMON = 48;
/** Of 32 bits, how many may differ in a frame that still counts as the same. */
const FRAME_BITS = 10;
/** And how many on average across a stretch. Unrelated sound averages 16. */
const MEAN_BITS = 8;
/** How many frames in a row may fail before the stretch is over: about a second. */
const GAP = 8;
/** How many candidate offsets are laid over each other. */
const TRIES = 4;
/** A stretch needs this share of its values to be different from each other, or it is silence. */
const VARIED = 0.25;

export interface SameSpan {
  /** Where the shared sound starts in the first, and in the second, in seconds. */
  aS: number;
  bS: number;
  seconds: number;
}

const bits = (x: number): number => {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};

/** The offsets (a's index less b's) most voted for, best first. */
function offsets(a: Uint32Array, b: Uint32Array): number[] {
  const at = new Map<number, number[]>();
  for (let i = 0; i < a.length; i++) {
    const k = a[i] >>> (32 - KEY_BITS);
    const l = at.get(k);
    if (l) l.push(i);
    else at.set(k, [i]);
  }
  const votes = new Map<number, number>();
  for (let j = 0; j < b.length; j++) {
    const l = at.get(b[j] >>> (32 - KEY_BITS));
    if (!l || l.length > COMMON) continue;
    for (const i of l) votes.set(i - j, (votes.get(i - j) ?? 0) + 1);
  }
  /* A re-encode can shift a frame, so an offset is counted with its two neighbours. */
  const near = (d: number) => (votes.get(d) ?? 0) + (votes.get(d - 1) ?? 0) + (votes.get(d + 1) ?? 0);
  const best = [...votes.keys()].map((d) => [d, near(d)] as const).sort((p, q) => q[1] - p[1] || p[0] - q[0]);
  const out: number[] = [];
  for (const [near1] of best) {
    /* The neighbourhood finds the place; the offset itself is whichever of the three has the most votes of its own. */
    const d = [near1, near1 - 1, near1 + 1].reduce((p, q) => ((votes.get(q) ?? 0) > (votes.get(p) ?? 0) ? q : p));
    if (out.some((o) => Math.abs(o - d) <= 2)) continue;
    out.push(d);
    if (out.length === TRIES) break;
  }
  return out;
}

/** The longest stretch at one offset where the two stay close: [first index in a, frames], or null. */
function stretch(a: Uint32Array, b: Uint32Array, d: number): [number, number] | null {
  const from = Math.max(0, d), to = Math.min(a.length, b.length + d);
  let best: [number, number] | null = null;
  let start = -1, last = -1, miss = 0;
  const ok = (i: number) => bits(a[i] ^ b[i - d]) <= FRAME_BITS;
  /* An end is where the sound is solidly the same: a lone frame that agrees by luck, a second past the real end, is not it. */
  const solid = (i: number, step: 1 | -1) => ok(i) && ok(i + step) && ok(i + 2 * step);
  const close = () => {
    if (start < 0) return;
    while (last - start >= 2 && !solid(last, -1)) last--;
    while (last - start >= 2 && !solid(start, 1)) start++;
    const n = last - start + 1;
    if (!best || n > best[1]) {
      let sum = 0;
      const seen = new Set<number>();
      for (let i = start; i <= last; i++) {
        sum += bits(a[i] ^ b[i - d]);
        seen.add(a[i]);
      }
      if (sum / n <= MEAN_BITS && seen.size >= n * VARIED) best = [start, n];
    }
    start = -1;
  };
  for (let i = from; i < to; i++) {
    if (ok(i)) {
      if (start < 0) start = i;
      last = i;
      miss = 0;
    } else if (start >= 0 && ++miss > GAP) close();
  }
  close();
  return best;
}

/**
 * Where two videos have the same sound: the stretches, longest first, none
 * overlapping another in either video. Empty when they share nothing of
 * five seconds or more.
 */
export function sameSound(a: Uint32Array, b: Uint32Array): SameSpan[] {
  const need = Math.ceil(SAME_MIN_S / PRINT_STEP_S);
  const found: Array<{ ai: number; bi: number; n: number }> = [];
  for (const d of offsets(a, b)) {
    const s = stretch(a, b, d);
    if (s && s[1] >= need) found.push({ ai: s[0], bi: s[0] - d, n: s[1] });
  }
  found.sort((p, q) => q.n - p.n || p.ai - q.ai);
  const kept: typeof found = [];
  const over = (x: number, n: number, y: number, m: number) => x < y + m && y < x + n;
  for (const f of found) if (!kept.some((k) => over(f.ai, f.n, k.ai, k.n) || over(f.bi, f.n, k.bi, k.n))) kept.push(f);
  const s = (frames: number) => Math.round(frames * PRINT_STEP_S * 10) / 10;
  return kept.map((f) => ({ aS: s(f.ai), bS: s(f.bi), seconds: s(f.n) }));
}
