/**
 * LEVELS MATCHED ACROSS SOURCES (the prototype's cut: "Levels matched across
 * 3 sources"; 12-DEFERRED, "Per-source loudness matching").
 *
 * A cut from several videos jumps in loudness wherever it moves from one to
 * the next: a phone in a car and a microphone in a kitchen are 10 dB apart
 * and the programme pass at the end (ENHANCE_FILTERS in render.mjs) evens the
 * whole, not the joins. Normalising each part on its own would make the cut
 * pump between shots, which render.mjs's own comment rules out. So each
 * SOURCE gets one gain, the same for every part of it: what the parts of it
 * in this cut measure together, brought to where the sources measure
 * together. The cut's own dynamics inside a source are untouched.
 *
 * Pure, so a test can hold it (test/levels.test.ts); render.mjs measures the
 * parts and applies what this says.
 */

/** Further than this, a gain is more likely a wrong measurement than a quiet video: held at the edge. */
export const MOST_DB = 12;
/** Nearer than this, nobody hears the difference and the part is left as it was encoded. */
export const LEAST_DB = 0.5;
/** Quieter than this, a part is silence (a held frame, a pause), and says nothing about its source's level. */
export const SILENT_LUFS = -60;

/** The integrated loudness of one part, from ffmpeg's loudnorm report; null when there is none or it is silence. */
export function partLufs(stderr) {
  const block = String(stderr || "").match(/\{[^{}]*"input_i"[\s\S]*?\}/);
  if (!block) return null;
  try {
    const n = Number(JSON.parse(block[0]).input_i);
    return Number.isFinite(n) && n > SILENT_LUFS ? n : null;
  } catch {
    return null;
  }
}

/** Loudness in LUFS, averaged as energy and weighted by seconds: two parts of one video are one measurement of it. */
const energyMean = (items) => {
  const w = items.reduce((a, x) => a + x.secs, 0);
  if (!(w > 0)) return null;
  return 10 * Math.log10(items.reduce((a, x) => a + x.secs * Math.pow(10, x.lufs / 10), 0) / w);
};

/**
 * One gain per source, in dB, for parts measured as `{ source, lufs, secs }`.
 * Fewer than two sources with a level: nothing to match, every gain 0. The
 * target is where all the measured parts sit together, so the gains are as
 * small as matching allows and the programme pass after them still sets the
 * platform's level.
 */
export function levelGains(parts) {
  const heard = parts.filter((p) => p && p.source && Number.isFinite(p.lufs) && p.lufs > SILENT_LUFS && p.secs > 0);
  const bySource = new Map();
  for (const p of heard) bySource.set(p.source, [...(bySource.get(p.source) || []), p]);
  const gains = new Map();
  if (bySource.size < 2) return gains;
  const target = energyMean(heard);
  for (const [source, items] of bySource) {
    const level = energyMean(items);
    let g = target - level;
    if (Math.abs(g) < LEAST_DB) g = 0;
    g = Math.max(-MOST_DB, Math.min(MOST_DB, g));
    gains.set(source, Math.round(g * 10) / 10);
  }
  return gains;
}
