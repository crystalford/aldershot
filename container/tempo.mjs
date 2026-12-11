// THE BEAT OF A TRACK, MEASURED ONCE — how fast it is, and when its first
// beat falls.
//
// A film's montage can cut on the music (src/film-montage.ts, the canvas's
// "Cut to music": "cuts land on the downbeats of the score instead of the
// words"). For that the film has to know where the beats are, and a person
// shouldn't be asked to count them. This reads them off the track.
//
// HOW, IN THREE STEPS, all arithmetic on the audio and no model:
//
//   1. THE ONSETS. The track is read as 8 kHz mono. A hundred times a
//      second, how much louder that hundredth is than the one before it, in
//      dB, and nothing when it is quieter. A drum hit, a strummed chord and a
//      piano note all start louder than what came before them.
//   2. THE TEMPO. A steady beat means the onsets line up with themselves a
//      beat later. Every beat length from 60 to 180 a minute is tried, in
//      steps far finer than a hundredth of a second, and each is scored by
//      how much onset falls on a comb of that spacing at its best position.
//      The best comb is the beat. One that is no better than a comb of
//      neighbouring spacing is no beat at all, and the answer says so.
//   3. THE FIRST BEAT. The position that comb sat at, as seconds from the
//      start of the track.
//
// WHAT IT CAN'T KNOW. Which beat is the first of a bar. Twice or half the
// tempo fit the same onsets nearly as well; the comb nearest 120 a minute is
// preferred among those that fit, which is what a person tapping along
// usually does. A track that changes tempo is measured over its first two
// minutes as one tempo, and will drift.
//
// Plain arithmetic with no imports, so the tests run it on tracks whose
// answer is known (test/tempo.test.ts).

/** What the audio is read at, and how many onset values a second are kept. */
export const RATE = 8000;
export const HOPS = 100;
/** The slowest and fastest beat looked for, in beats a minute. */
export const BPM_MIN = 60;
export const BPM_MAX = 180;
/** How much of the track is listened to. */
export const LISTEN_S = 120;
/** The least there has to be to find a beat in: a few bars. */
export const LEAST_S = 8;
/**
 * How much better the best comb has to be than the middle one before it is
 * called a beat. Measured on made tracks: noise, scattered hits and
 * speech-like bursts come out at 1.7 to 2.0; a click with noise four times
 * louder than quiet, or with every hit thirty milliseconds astray, at 6.9
 * and over. Real music sits somewhere between and hasn't been measured.
 */
export const SURE = 2.5;

/**
 * A meter the audio is poured through in whatever pieces it arrives:
 * `push(samples)` takes 16-bit mono at RATE; `done()` answers
 * `{ bpm, first, seconds }`, or `{ bpm: null, first: null, seconds }` when
 * no steady beat was found.
 */
export function tempoMeter() {
  const hop = RATE / HOPS;
  const onset = [];
  let sq = 0, n = 0, prev = null, total = 0;
  return {
    push(samples) {
      for (let i = 0; i < samples.length; i++) {
        total++;
        if (onset.length >= LISTEN_S * HOPS) continue;
        sq += samples[i] * samples[i];
        if (++n === hop) {
          const db = 10 * Math.log10(sq / hop / (32768 * 32768) + 1e-10);
          onset.push(prev === null ? 0 : Math.max(0, db - prev));
          prev = db;
          sq = 0;
          n = 0;
        }
      }
    },
    done() {
      return { ...tempoOf(onset), seconds: Math.round((total / RATE) * 10) / 10 };
    },
  };
}

/** What falls on a comb of `period` hops starting at `phase`, read between whole hops. */
function comb(onset, period, phase) {
  let sum = 0, k = 0;
  for (let at = phase; at < onset.length - 1; at += period, k++) {
    const i = Math.floor(at), f = at - i;
    sum += onset[i] * (1 - f) + onset[i + 1] * f;
  }
  return k ? sum / k : 0;
}

/** The beat of an onset series (HOPS values a second): `{ bpm, first }`, or nulls when there is none to find. */
export function tempoOf(onset) {
  const none = { bpm: null, first: null };
  if (onset.length < LEAST_S * HOPS) return none;
  /* A hit is one hundredth wide and a comb's teeth fall between hundredths, so the series is widened a little first: each value takes something from its neighbours. */
  const wide = new Float64Array(onset.length);
  for (let i = 0; i < onset.length; i++) wide[i] = onset[i] * 0.5 + ((onset[i - 1] || 0) + (onset[i + 1] || 0)) * 0.25;
  let energy = 0;
  for (let i = 0; i < wide.length; i++) energy += wide[i];
  if (!(energy > 0)) return none;
  /* Every beat length, in steps of a fortieth of a hundredth of a second; for each, its best position, looked for a hundredth at a time. */
  const pMin = (60 / BPM_MAX) * HOPS, pMax = (60 / BPM_MIN) * HOPS;
  const scores = [];
  for (let period = pMin; period <= pMax; period += 0.025) {
    let best = 0, at = 0;
    for (let phase = 0; phase < period; phase += 1) {
      const s = comb(wide, period, phase);
      if (s > best) { best = s; at = phase; }
    }
    scores.push({ period, score: best, phase: at });
  }
  const sorted = scores.map((s) => s.score).sort((a, b) => a - b);
  const middle = sorted[sorted.length >> 1] || 0;
  const top = sorted[sorted.length - 1];
  if (!(top > middle * SURE) || !(top > 0)) return none;
  /* Of the combs that fit nearly as well as the best (half and double tempo do), the one nearest 120 a minute. */
  const near = (p) => Math.abs(Math.log2((60 / p) * HOPS / 120));
  let pick = null;
  for (const s of scores) if (s.score >= top * 0.9 && (!pick || near(s.period) < near(pick.period) - 1e-9 || (Math.abs(near(s.period) - near(pick.period)) < 1e-9 && s.score > pick.score))) pick = s;
  /* Among near neighbours of the pick, the very best: the pick is the family, this is its sharpest member. */
  let sharp = pick;
  for (const s of scores) if (Math.abs(s.period - pick.period) <= 1 && s.score > sharp.score) sharp = s;
  /* Its position is known to the hundredth of a second it was looked for at, which is a third of a frame of film. */
  const phase = sharp.phase % sharp.period;
  return { bpm: Math.round(((60 / sharp.period) * HOPS) * 100) / 100, first: Math.round((phase / HOPS) * 1000) / 1000 };
}
