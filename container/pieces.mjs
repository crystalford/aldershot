/**
 * ONE PIECE OF A LONG RECORDING, as a file of its own (src/film-straight.ts,
 * decision 241): a whole script read in one go, cut into its lines.
 *
 * A browser's own recording can't be started in the middle, so it is opened
 * from the front, once, and every piece after the first is a stretch of what
 * was opened. Only the last recording is kept open: forty minutes of it is
 * 230 MB.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { open, stat, unlink } from "node:fs/promises";
import { TRIM_RATE, wavOf } from "./trim.mjs";

/** The longest recording that is opened, and the longest piece out of it, in seconds. */
export const RECORDING_MOST_S = 90 * 60, PIECE_MOST_S = 180;
/** What was asked for, or null for anything that isn't a stretch of a recording. */
export function pieceAsk(body) {
  const from = Number(body?.from), to = Number(body?.to);
  return typeof body?.url === "string" && typeof body?.name === "string" && body.name && from >= 0 && to - from >= 0.1 && to - from <= PIECE_MOST_S && to <= RECORDING_MOST_S + 1 ? { url: body.url, name: body.name, from, to } : null;
}

let last = null;
function opened({ url, name }) {
  const file = `/tmp/piece-${createHash("sha256").update(name).digest("hex").slice(0, 24)}.raw`;
  if (last?.file === file) return last.done;
  if (last) void unlink(last.file).catch(() => {});
  const done = new Promise((resolve, reject) => {
    let log = "";
    const ff = spawn("ffmpeg", ["-hide_banner", "-nostdin", "-y", "-i", url, "-t", String(RECORDING_MOST_S), "-vn", "-ac", "1", "-ar", String(TRIM_RATE), "-f", "s16le", "-c:a", "pcm_s16le", file], { stdio: ["ignore", "ignore", "pipe"] });
    ff.stderr.on("data", (d) => { log = (log + d).slice(-2000); });
    ff.on("error", reject);
    ff.on("close", (code) => (code === 0 ? resolve(file) : reject(new Error(log.trim().split("\n").pop() || "it couldn't be opened"))));
  });
  last = { file, done };
  /* One that couldn't be opened is tried again when it is asked for again. */
  done.catch(() => { if (last?.file === file) last = null; });
  return done;
}

/** The piece, as a wav. */
export async function pieceOut(ask) {
  const file = await opened(ask), long = Math.floor((await stat(file)).size / 2), a = Math.min(long, Math.round(ask.from * TRIM_RATE)), b = Math.min(long, Math.round(ask.to * TRIM_RATE));
  if (b - a < TRIM_RATE / 10) throw new Error("the recording stops before that");
  const f = await open(file), buf = Buffer.alloc((b - a) * 2);
  try { await f.read(buf, 0, buf.length, a * 2); } finally { await f.close(); }
  const samples = new Int16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)), edge = Math.round(TRIM_RATE / 100);
  /* Up and down over a hundredth of a second: cut in the middle of a room's hum, an end is a click. */
  for (let i = 0; i < edge; i++) { samples[i] = Math.round((samples[i] * i) / edge); samples[samples.length - 1 - i] = Math.round((samples[samples.length - 1 - i] * i) / edge); }
  return wavOf(samples);
}
