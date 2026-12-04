// THE SOUND OF A VIDEO, MEASURED ONCE — how loud it is second by second, how
// high the voice is ten times a second, and (render.mjs) an audio fingerprint.
//
// The research on choosing and composing (docs/research/raw/pass-4-…, Q1 and
// Q3) needs three things the read step never measured: loudness and pitch
// range per moment, to order moments from calm to heated, and a fingerprint,
// to know when two videos hold the same moment. Speech rate it gets free from
// word timings. All three here are arithmetic on the audio: no model.
//
// MEASURED AS SERIES, NOT PER MOMENT. A moment is a span of words, and which
// spans exist changes with every rule. So what is kept is the whole video's
// loudness (one value a second) and pitch (one value a tenth of a second),
// about 40 KB an hour, and any span's numbers are read off it later
// (src/sound.ts) without the audio being opened again.
//
// WHILE THE MACHINE IS AWAKE. When the editing copy has been made, its audio
// is read once more as 8 kHz mono and poured through this (render.mjs). The
// copy is on the machine's disk, so the sound of a video costs a few seconds
// and no new machine.
//
// This file is plain arithmetic with no imports, so the tests run it on
// signals whose answers are known (test/sound.test.ts).

/** What the audio is read at. Speech pitch tops out near 400 Hz, and loudness doesn't care. */
export const RATE = 8000;
/** One loudness value a second. */
export const LOUD_STEP_S = 1;
/** One pitch value every tenth of a second. */
export const PITCH_STEP_S = 0.1;

// ── how the two series are written down: one byte a value ────────────────
//
// LOUDNESS: dB below full scale, in steps of 0.4 dB from −100. 0 is silence
// (or quieter than −100 dBFS, which is the same thing to a microphone).
// PITCH: sixths of a semitone above 50 Hz, plus one. 0 means no voice was
// found in that tenth of a second.
//
// src/sound.ts reads them back with the same two formulas; a test holds the
// two files to each other.
export const loudCode = (db) => (Number.isFinite(db) ? Math.max(0, Math.min(255, Math.round((db + 100) * 2.5))) : 0);
export const loudDb = (code) => code / 2.5 - 100;
export const pitchCode = (hz) => (hz > 0 ? Math.max(1, Math.min(255, Math.round(12 * Math.log2(hz / 50) * 6) + 1)) : 0);
export const pitchSemitones = (code) => (code > 0 ? (code - 1) / 6 : null);

/** The lowest and highest voice it looks for. */
const F_MIN = 60, F_MAX = 400;
const LAG_MIN = Math.floor(RATE / F_MAX), LAG_MAX = Math.ceil(RATE / F_MIN);
/** The stretch of audio one pitch value is read from: 40 ms. */
const WINDOW = Math.round(RATE * 0.04);
const HOP = Math.round(RATE * PITCH_STEP_S);
/** A tenth of a second quieter than this has no voice worth measuring. */
const VOICE_FLOOR_DB = -50;
/** How periodic a stretch must be to be called a voice (YIN's threshold: lower is stricter). */
const PERIODIC = 0.15;

/**
 * The pitch of one stretch of audio, in Hz, or 0 when it isn't a voice.
 * YIN (de Cheveigné and Kawahara, 2002): how different the stretch is from
 * itself shifted by each lag, normalised by the running mean, and the first
 * lag where that dips under the threshold — the first, so a voice at 110 Hz
 * isn't read as one at 55.
 */
export function pitchOf(x, at) {
  let power = 0;
  for (let i = 0; i < WINDOW; i++) power += x[at + i] * x[at + i];
  const db = 10 * Math.log10(power / WINDOW / (32768 * 32768));
  if (!(db > VOICE_FLOOR_DB)) return 0;
  let run = 0, best = 0, bestV = Infinity, prev = Infinity, prev2 = Infinity, found = 0;
  const d = new Float64Array(LAG_MAX + 2);
  for (let lag = 1; lag <= LAG_MAX + 1; lag++) {
    let s = 0;
    for (let i = 0; i < WINDOW; i++) { const e = x[at + i] - x[at + i + lag]; s += e * e; }
    run += s;
    d[lag] = run > 0 ? (s * lag) / run : 1;
  }
  for (let lag = LAG_MIN; lag <= LAG_MAX; lag++) {
    const v = d[lag];
    /* The first dip under the threshold, taken at its bottom. */
    if (!found && prev < PERIODIC && prev <= prev2 && v >= prev) { found = lag - 1; break; }
    if (v < bestV) { bestV = v; best = lag; }
    prev2 = prev; prev = v;
  }
  const lag = found || (bestV < PERIODIC ? best : 0);
  if (!lag) return 0;
  /* Between whole lags: the bottom of the parabola through the three around it. */
  const a = d[lag - 1], b = d[lag], c = d[lag + 1];
  const shift = a + c - 2 * b > 0 ? (0.5 * (a - c)) / (a + c - 2 * b) : 0;
  const hz = RATE / (lag + Math.max(-0.5, Math.min(0.5, shift)));
  return hz >= F_MIN && hz <= F_MAX ? hz : 0;
}

/**
 * A meter the audio is poured through in whatever pieces it arrives:
 * `push(samples)` takes 16-bit mono at RATE; `done()` answers with the two
 * series and how long the audio was.
 */
export function soundMeter() {
  const loud = [], pitch = [];
  /* Loudness: the sum of squares of the second being filled. */
  let sq = 0, inSecond = 0, total = 0;
  /* Pitch: what hasn't been measured yet, kept until a whole stretch and its longest lag are there. */
  const NEED = WINDOW + LAG_MAX + 2;
  let held = new Int16Array(0), skip = 0;
  const second = () => { loud.push(loudCode(10 * Math.log10(sq / Math.max(1, inSecond) / (32768 * 32768)))); sq = 0; inSecond = 0; };
  return {
    push(samples) {
      for (let i = 0; i < samples.length; i++) {
        sq += samples[i] * samples[i];
        if (++inSecond === RATE * LOUD_STEP_S) second();
      }
      total += samples.length;
      /* What the last push stepped past without having yet: the next stretch starts that far into this one. */
      const from = Math.min(skip, samples.length);
      skip -= from;
      const all = new Int16Array(held.length + samples.length - from);
      all.set(held); all.set(samples.subarray(from), held.length);
      let at = 0;
      for (; at + NEED <= all.length; at += HOP) pitch.push(pitchCode(pitchOf(all, at)));
      if (at > all.length) { skip += at - all.length; held = new Int16Array(0); } else held = all.subarray(at);
    },
    done() {
      /* The last part-second counts when it is at least a quarter of one; shorter, and it is a click. */
      if (inSecond >= RATE / 4) second();
      /* A stretch and its longest lag are shorter than a tenth of a second, so every whole tenth has been measured. */
      return { seconds: total / RATE, loud: Uint8Array.from(loud), pitch: Uint8Array.from(pitch) };
    },
  };
}
