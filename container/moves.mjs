/**
 * WHERE THINGS HAPPENED ON A SCREEN RECORDING (src/screen-zoom.ts, decision 217).
 *
 * Five pictures a second, each 160 by 90 and grey, and what changed between
 * one and the next. Read from the copy just made, on this machine's own disk.
 *
 * Two things that change aren't something happening. Most of the picture at
 * once is a page being turned: that is said as all of it, and ends whatever was going on. And what never stops (a video playing in a
 * corner, a clock, a spinner) is the furniture: a spot that changed in more
 * than half of all the four-second stretches there are is left out of every
 * one of them. A clock that ticks changes one picture in five, so counting
 * pictures missed it and the zoom went to the clock.
 */
import { spawn } from "node:child_process";

const W = 160, H = 90, FPS = 5, /** How much a grey has to move, of 255. */ MOVED = 5, /** More of the picture than this is a new page. */ PAGE = 0.4;

/** What changed in a row of pictures: [seconds, left, top, right, bottom] for each that did. */
export function movesOf(frames, { w = W, h = H, fps = FPS } = {}) {
  const seen = [], often = new Uint32Array(w * h), last = new Int32Array(w * h).fill(-1), part = fps * 4;
  for (let n = 1; n < frames.length; n++) {
    const a = frames[n - 1], b = frames[n], at = [];
    for (let i = 0; i < w * h; i++) if (Math.abs(a[i] - b[i]) >= MOVED) at.push(i);
    if (!at.length) continue;
    const now = Math.floor(n / part);
    for (const i of at) if (last[i] !== now) { last[i] = now; often[i]++; }
    seen.push([n / fps, at.length > w * h * PAGE ? null : Uint16Array.from(at)]);
  }
  const least = Math.max(2, frames.length / part / 2), out = [];
  for (const [s, at] of seen) {
    if (!at) { out.push([s, 0, 0, 1, 1]); continue; }
    let l = w, t = h, r = -1, b = -1;
    for (const i of at) { if (often[i] > least) continue; const x = i % w, y = (i - x) / w; if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
    if (r >= 0) out.push([s, l / w, t / h, (r + 1) / w, (b + 1) / h].map((n) => Math.round(n * 1000) / 1000));
  }
  return out;
}

/** The same of a file on this disk. */
export function screenMoves(file) {
  return new Promise((ok, no) => {
    const ff = spawn("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-i", file, "-an", "-vf", `fps=${FPS},scale=${W}:${H}:flags=area,format=gray`, "-f", "rawvideo", "-"]);
    const frames = [];
    let left = Buffer.alloc(0), err = "";
    ff.stdout.on("data", (d) => { left = left.length ? Buffer.concat([left, d]) : d; while (left.length >= W * H) { frames.push(Uint8Array.prototype.slice.call(left, 0, W * H)); left = left.subarray(W * H); } });
    ff.stderr.on("data", (d) => { err += d; });
    ff.on("error", no);
    ff.on("close", (code) => (code === 0 ? ok({ secs: frames.length / FPS, moves: movesOf(frames) }) : no(new Error(err.slice(-300) || "ffmpeg failed"))));
  });
}
