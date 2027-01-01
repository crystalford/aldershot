/**
 * WORDS TAKEN OUT OF A RECORDED LINE, AND LONG PAUSES SHORTENED
 * (src/film-trim.ts, decision 225): the parts of a recording that stay,
 * joined into one with nothing to hear where they meet.
 *
 * Where the parts are is worked out before this, from where each word was
 * placed. Words are placed to about a hundredth of a second and said closer
 * together than that, so each end is moved a little way to the quietest
 * moment beside it, and the two sides are crossed over each other for a
 * hundredth of a second. A cut with neither is heard as a click.
 *
 * All of it is sums on the sound itself, so the same parts give the same
 * sound on every version of ffmpeg, which only opens the file.
 */
export const TRIM_RATE = 48_000;
/** How far an end may move to find a quieter moment, how long a moment is, and how long the sides are crossed over, in seconds. */
export const TRIM_REACH = 0.03, TRIM_MOMENT = 0.006, TRIM_CROSS = 0.01;
const PARTS_MOST = 600, SECONDS_MOST = 600, PART_LEAST = 0.03;

/** The parts asked for, or null for anything that isn't a list of stretches one after another. */
export function trimAsk(body) {
  const p = Array.isArray(body?.parts) ? body.parts.map((x) => [Number(x?.[0]), Number(x?.[1])]) : [];
  if (!p.length || p.length > PARTS_MOST) return null;
  let last = 0, all = 0;
  for (const [a, b] of p) { if (!Number.isFinite(a) || !Number.isFinite(b) || a < last || b - a < PART_LEAST) return null; last = b; all += b - a; }
  return all >= 0.2 && last <= SECONDS_MOST ? p : null;
}

/** Each join's two ends, moved to the quietest moment near them. The first start and the last end stay where they were put. */
export function settle(samples, parts, rate = TRIM_RATE) {
  const half = Math.round((TRIM_MOMENT * rate) / 2), reach = Math.round(TRIM_REACH * rate), step = Math.max(1, Math.round(rate / 1000));
  const loud = (at) => { let n = 0; for (let i = Math.max(0, at - half); i < Math.min(samples.length, at + half); i++) n += samples[i] * samples[i]; return n; };
  const quiet = (at, lo, hi) => {
    let best = at, least = loud(at);
    for (let d = step; d <= reach; d += step) for (const x of [at - d, at + d]) { if (x < lo || x > hi) continue; const l = loud(x); if (l < least * 0.9) { least = l; best = x; } }
    return best;
  };
  const p = parts.map(([a, b]) => [Math.min(samples.length, Math.round(a * rate)), Math.min(samples.length, Math.round(b * rate))]), least = Math.round(PART_LEAST * rate);
  for (let k = 0; k + 1 < p.length; k++) {
    /* Never past each other, and never so far that a part is nothing. */
    p[k][1] = quiet(p[k][1], p[k][0] + least, p[k + 1][0]);
    p[k + 1][0] = quiet(p[k + 1][0], p[k][1], p[k + 1][1] - least);
  }
  return p;
}

/** The parts joined. Answers the sound, and each part as it was used, in seconds: what comes before a part's start is as long as the parts before it, less a crossing for each. */
export function joined(samples, parts, rate = TRIM_RATE) {
  const p = settle(samples, parts, rate).filter(([a, b]) => b > a), cross = Math.round(TRIM_CROSS * rate);
  const out = new Int16Array(p.reduce((n, [a, b]) => n + b - a, 0) - cross * (p.length - 1));
  let at = 0;
  p.forEach(([a, b], k) => {
    const from = k ? at - cross : 0;
    for (let i = 0; i < b - a; i++) {
      const s = samples[a + i], w = k && i < cross ? (i + 0.5) / cross : 1;
      out[from + i] = w === 1 ? s : Math.round(out[from + i] * (1 - w) + s * w);
    }
    at = from + (b - a);
  });
  return { sound: out, parts: p.map(([a, b]) => [a / rate, b / rate]) };
}

/** As a file any of this can open: one channel, 16 bits, with nothing lost in it. */
export function wavOf(samples, rate = TRIM_RATE) {
  const head = Buffer.alloc(44), data = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
  head.write("RIFF", 0); head.writeUInt32LE(36 + data.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}
