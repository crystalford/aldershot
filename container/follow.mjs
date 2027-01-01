/**
 * FOLLOW THE SPEAKER: where a vertical crop of a wide recording sits, second
 * by second, from where the faces are (container/faces.py).
 *
 * A crop that chases every detection shakes, and one that jumps to whoever
 * is largest in each frame cuts between people for no reason. So:
 *
 *   - the face it follows is the largest one, until another is clearly larger
 *     (half again); otherwise the one nearest the last, so it doesn't swap
 *     between two people of a size;
 *   - a frame with no face holds where it was, and a stretch with none at all
 *     is the middle, where a person talking to a camera usually is;
 *   - five frames' median before anything moves, so one stray box is ignored;
 *   - the crop stays put while the face is inside the middle part of it
 *     (DEAD), and moves no faster than SPEED of the frame's width a second
 *     when it isn't — a slow pan, the way a camera operator would;
 *   - the crop never leaves the picture.
 *
 * Pure, so the tests run it without ffmpeg; render.mjs turns the keys into
 * one crop expression of time.
 */
import { choose } from "./sum.mjs";

/** How far the face may sit from the crop's centre, as a share of the crop's width, before the crop moves. */
export const DEAD = 0.1;
/** The fastest the crop moves, in frame widths a second. */
export const SPEED = 0.35;
/** How many frames the median takes. */
export const MEDIAN = 5;

/** Which face each frame is about: a centre x, or null when it has none. */
export function track(frames) {
  const out = [];
  let last = null;
  for (const f of frames) {
    const faces = (f.faces || []).filter((x) => Array.isArray(x) && x.length >= 4 && Number.isFinite(x[0]));
    if (!faces.length) {
      out.push(null);
      continue;
    }
    const area = (x) => x[2] * x[3];
    const largest = faces.reduce((a, b) => (area(b) > area(a) ? b : a));
    let pick = largest;
    if (last !== null && faces.length > 1) {
      const near = faces.reduce((a, b) => (Math.abs(b[0] - last) < Math.abs(a[0] - last) ? b : a));
      if (near !== largest && area(largest) < area(near) * 1.5) pick = near;
    }
    out.push(pick[0]);
    last = pick[0];
  }
  return out;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/**
 * The crop's centre at each frame, as a share of the picture's width.
 *
 *   xs     each frame's face centre, or null (track's answer)
 *   step   seconds between frames
 *   crop   the crop's width as a share of the picture's (a 9:16 crop of 16:9 is 0.316)
 */
export function pan(xs, step, crop) {
  const lo = crop / 2, hi = 1 - crop / 2;
  const clamp = (x) => Math.min(hi, Math.max(lo, x));
  if (!xs.length) return [];
  /* Held through the gaps: the last face, or the first one found for the frames before it, or the middle. */
  const first = xs.find((x) => x !== null);
  let held = first ?? 0.5;
  const filled = xs.map((x) => (x === null ? held : (held = x)));
  const half = Math.floor(MEDIAN / 2);
  const smooth = filled.map((_, i) => median(filled.slice(Math.max(0, i - half), i + half + 1)));
  const out = [];
  let at = clamp(smooth[0]);
  const most = SPEED * step;
  for (const want of smooth) {
    const off = want - at;
    if (Math.abs(off) > DEAD * crop) {
      /* Towards the face until it is back inside the dead zone, never faster than a pan. */
      const go = off - Math.sign(off) * DEAD * crop;
      at += Math.max(-most, Math.min(most, go));
    }
    at = clamp(at);
    out.push(Math.round(at * 10000) / 10000);
  }
  return out;
}

/**
 * The crop's left edge as an ffmpeg expression of t, for a picture scaled to
 * the frame's height: straight lines between the keys, held after the last.
 * Keys are thinned where the line runs straight, so a still speaker is one
 * number rather than a hundred.
 */
export function cropX(centres, step) {
  if (!centres.length) return "(iw-ow)/2";
  /* A key wherever the line bends: the first, the last, and every frame whose slope in differs from its slope out. */
  const slope = (i) => Math.round((centres[i + 1] - centres[i]) * 1e4);
  const keys = centres
    .map((c, i) => ({ t: i * step, c }))
    .filter((_, i) => i === 0 || i === centres.length - 1 || slope(i - 1) !== slope(i));
  /* Held after the last bend: a last key that only repeats it adds nothing. */
  if (keys.length > 1 && keys[keys.length - 1].c === keys[keys.length - 2].c) keys.pop();
  const pos = (c) => `iw*${c}-ow/2`;
  if (keys.length === 1) return `clip(${pos(keys[0].c)},0,iw-ow)`;
  const runs = keys.slice(0, -1).map((a, i) => {
    const b = keys[i + 1];
    return { till: b.t.toFixed(3), is: b.c === a.c ? pos(a.c) : `iw*(${a.c}+(${(b.c - a.c).toFixed(4)})*(t-${a.t.toFixed(3)})/${(b.t - a.t).toFixed(3)})-ow/2` };
  });
  return `clip(${choose([...runs, { is: pos(keys[keys.length - 1].c) }])},0,iw-ow)`;
}
