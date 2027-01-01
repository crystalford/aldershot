/**
 * HOW LOUD A FILE IS, moment by moment: one number for every twentieth of a
 * second, in decibels under the loudest a file can be, rounded to a whole
 * one. Asked twice of a film made to be checked (src/film-check.ts): with
 * only its words in it, and finished, so what is under the words can be told
 * from the words. What it means is the Worker's to say, where it is tested.
 *
 * And how somebody's clip ends (`endIn`): how loud they are in it, in the
 * tenth of a second before it stops, and in the fifth of a second their own
 * recording goes on for after. That is read from the recording itself, since
 * the film has only the half before the cut. Tried on seven old films by when
 * each of their words is said (28 Dec 2026): both within seven of how loud
 * they are found 61 in a hundred of the cuts in the middle of a word and 84
 * of those where the next word follows straight on, and 12 of those in a
 * pause. The end of the clip alone couldn't tell them apart.
 */
import { spawn } from "node:child_process";

export const HEARD_HZ = 20;
const RATE = 8000, EACH = RATE / HEARD_HZ;
/** Nothing at all. */
export const NOTHING_DB = -90;

export function heardIn(file) {
  return new Promise((resolve, reject) => {
    const ff = spawn("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-i", file, "-map", "0:a:0", "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"], { stdio: ["ignore", "pipe", "pipe"] });
    const out = [];
    let left = Buffer.alloc(0), sum = 0, n = 0, err = "";
    const done = () => { out.push(n && sum > 0 ? Math.max(NOTHING_DB, Math.round(10 * Math.log10(sum / n))) : NOTHING_DB); sum = 0; n = 0; };
    ff.stderr.on("data", (d) => { err += d; });
    ff.stdout.on("data", (d) => {
      const b = left.length ? Buffer.concat([left, d]) : d, whole = b.length - (b.length % 4);
      for (let i = 0; i < whole; i += 4) { const v = b.readFloatLE(i); sum += v * v; if (++n === EACH) done(); }
      left = Buffer.from(b.subarray(whole));
    });
    ff.on("error", reject);
    ff.on("close", (code) => { if (code !== 0) return reject(new Error(err.slice(-300) || "the sound couldn't be read")); if (n) done(); resolve(out); });
  });
}

/** The samples of a stretch of a file's sound, one channel, 16,000 a second. */
/* `whole` opens it from its start: a browser's own recording has no index, and seeking in one lands somewhere else. */
const stretch = (file, from, secs, whole = false) => new Promise((resolve, reject) => {
  const ff = spawn("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", ...(whole ? ["-i", file] : []), "-ss", from.toFixed(3), "-t", secs.toFixed(3), ...(whole ? [] : ["-i", file]), "-map", "0:a:0", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], { stdio: ["ignore", "pipe", "ignore"] }), out = [];
  ff.stdout.on("data", (d) => out.push(d));
  ff.on("error", reject);
  ff.on("close", (code) => { if (code !== 0) return reject(new Error("a clip's sound couldn't be read")); const b = Buffer.concat(out); resolve(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length - (b.length % 4))))); });
});

/** How loud a stretch of samples is, between two times in it. */
const levels = (x) => (a, z) => { let t = 0, n = 0; for (let i = Math.max(0, Math.round(a * 16000)); i < Math.min(x.length, Math.round(z * 16000)); i++) { t += x[i] * x[i]; n++; } return n && t > 0 ? Math.max(NOTHING_DB, Math.round(10 * Math.log10(t / n))) : NOTHING_DB; };
const usual = (level, len, at = 0) => {
  const all = [];
  for (let t = 0; t + 0.05 <= len; t += 0.05) all.push(level(at + t, at + t + 0.05));
  return all.sort((a, b) => b - a)[Math.floor(all.length * 0.3)] ?? NOTHING_DB;
};

export async function endIn(file, from, till, whole = false) {
  const len = till - from, level = levels(await stretch(file, from, len + 0.24, whole));
  return { loud: usual(level, len), before: level(len - 0.1, len - 0.02), after: level(len + 0.02, len + 0.22) };
}

/** And how somebody's own recording starts, the same way: in the fifth of a second before it is heard from, and the tenth after. A word with its front taken off is as loud either side. */
export async function startIn(file, from, till) {
  const room = Math.min(from, 0.24), level = levels(await stretch(file, from - room, till - from + room, true));
  return { loud: usual(level, till - from, room), before: room > 0.06 ? level(room - Math.min(room, 0.22), room - 0.02) : NOTHING_DB, after: level(room + 0.02, room + 0.1) };
}
