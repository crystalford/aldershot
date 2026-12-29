/**
 * A STRETCH OF A FILM, STOOD UP (src/film-shorts.ts, decision 175): one
 * picture as tall as a phone is held, made in one pass over one file, so its
 * sound is never cut and joined.
 *
 * Three ways of framing, each a shot's own. WHOLE: the film's picture as it
 * is, across the width, on itself out of focus; a drawing or a page with its
 * sides cut off is nothing. FULL: cut to the frame where somebody's face is,
 * and followed, for a clip of a person. SQUARE: the same, cut to a square,
 * for somebody filmed close: the whole height of the screen would be their
 * nose, with the words across their mouth.
 *
 * A shot asked to be filled with no face in it is whole, and so is one of two
 * people as large as each other and too far apart to be in it together:
 * cutting to one of them would be a cut nobody made. A clip with cuts of its
 * own is followed from each cut afresh, because a pan across a cut is a
 * picture of nobody.
 *
 * WHERE THINGS GO. A phone's app lies over the top of the picture and over
 * the bottom fifth. The words (src/film-shorts.ts, tallCues; the "Short"
 * style in render.mjs) are in one place whatever the framing, clear of that,
 * and under every picture that isn't the whole screen.
 */
import { cropX, pan, track } from "./follow.mjs";

/** The top of a whole picture and of a square one, and how far up the bottom of the words is, as shares of the height. */
export const PICTURE_Y = 0.3, SQUARE_Y = 0.115, WORDS_UP = 0.235;
/** Where somebody's chin has to be above, and how tall their face may be, for the words to go over the whole screen without going over them. */
export const CHIN = 0.63, CLOSE = 0.42;
const even = (n) => Math.round(n / 2) * 2;
const n3 = (n) => String(Math.round(n * 1000) / 1000);
/** Where the crop is, stretch by stretch: each one's own way across, counted from its own start. */
const across = (some, step) => some.reduceRight((rest, s) => { const mine = cropX(s.xs, step).replace(/\bt\b/g, `(t-${n3(s.from)})`); return rest === null ? mine : `if(lt(t,${n3(s.till)}),${mine},${rest})`; }, null);
const during = (some) => some.map((s) => `gte(t,${n3(s.from - 0.001)})*lt(t,${n3(s.till - 0.001)})`).join("+");

/**
 * The one filter for all of it. `shots` are in order, in seconds of the file:
 * { from, till, xs, square }, where xs is the face's place along the picture
 * every `step` seconds (follow.mjs, pan), or null for one shown whole.
 */
export function tallGraph(w, h, shots, step) {
  const some = shots.filter((s) => Array.isArray(s.xs) && s.xs.length), full = some.filter((s) => !s.square), square = some.filter((s) => s.square), ways = 2 + (full.length ? 1 : 0) + (square.length ? 1 : 0);
  const back = `scale=${even(w / 6)}:${even(h / 6)}:force_original_aspect_ratio=increase,crop=${even(w / 6)}:${even(h / 6)},boxblur=8:2,scale=${w}:${h},eq=brightness=-0.16:saturation=0.75`;
  let last = "[v1]", out = `split=${ways}[sa][sb]${full.length ? "[sc]" : ""}${square.length ? "[sd]" : ""};[sa]${back}[bg];[sb]scale=${w}:${even((w * 9) / 16)}[pic];[bg][pic]overlay=0:${even(h * PICTURE_Y)}${square.length ? `:enable='not(${during(square)})'` : ""}[v1]`;
  if (square.length) { out += `;[sd]scale=-2:${w},crop=${w}:${w}:x='${across(square, step)}':y=0[sq];${last}[sq]overlay=0:${even(h * SQUARE_Y)}:enable='${during(square)}'[v2]`; last = "[v2]"; }
  if (full.length) { out += `;[sc]scale=-2:${h},crop=${w}:${h}:x='${across(full, step)}':y=0[fill];${last}[fill]overlay=0:0:enable='${during(full)}'[v3]`; last = "[v3]"; }
  return `${out};${last}setsar=1`;
}
/** A face in this share of a stretch's frames is somebody in it; two as far apart as this share of the crop, one at least half the size of the other, in this share of them, are two people. And how long, in seconds, a face may be lost for. */
const SEEN = 0.4, GAP_S = 1.6, APART = 0.7, TWO = 0.4;
/**
 * How one shot is framed: null for whole, or where the crop goes over each
 * stretch of it between its cuts, and whether that is a square. The shot is
 * one or the other all through: it doesn't change shape at a cut inside it.
 * `stretches` are what container/faces.py found, frame by frame; `crop` is
 * the frame's width as a share of the picture's, and a square's is `wide`.
 */
export function fillOf(stretches, step, crop, wide) {
  const all = stretches.map((frames) => frames.map((f) => (f.faces || []).filter((x) => Array.isArray(x) && x.length >= 4 && x.every(Number.isFinite)).sort((a, b) => b[2] * b[3] - a[2] * a[3])));
  if (!all.length || all.some((of) => !of.length || of.filter((x) => x.length).length < SEEN * of.length)) return null;
  /* A stretch of it with nobody there is a title, or what they are looking at, dissolved to. */
  if (all.some((of) => of.reduce((run, x) => (run.now = x.length ? 0 : run.now + step, run.most = Math.max(run.most, run.now), run), { now: 0, most: 0 }).most > GAP_S)) return null;
  const first = all.flat().filter((x) => x.length).map((x) => x[0]), high = (ns, share) => ns.sort((a, b) => a - b)[Math.floor((ns.length - 1) * share)];
  const square = high(first.map((x) => x[1] + x[3] / 2), 0.8) > CHIN || high(first.map((x) => x[3]), 0.8) > CLOSE, width = square ? wide : crop;
  if (width >= 0.98 || all.some((of) => of.filter((x) => x.slice(1).some((y) => y[2] * y[3] > 0.5 * x[0][2] * x[0][3] && Math.abs(y[0] - x[0][0]) > APART * width)).length > TWO * of.length)) return null;
  return { square, xs: stretches.map((frames) => pan(track(frames), step, width)) };
}
/** One shot at the cuts inside it. A sliver at either end belongs to what is beside it. */
export function atCuts(from, till, cuts, least = 0.15) {
  const at = [from, ...cuts.filter((c) => c > from + least && c < till - least), till];
  return at.slice(1).map((b, k) => ({ from: at[k], till: b }));
}
/** The shots a plan sends, or null for what isn't that: in order, inside the file, touching. */
export function readTall(v, secs) {
  if (!v || !Array.isArray(v.shots) || !v.shots.length || v.shots.length > 400) return null;
  const out = [];
  for (const s of v.shots) {
    const from = Number(s && s.from), till = Number(s && s.till);
    if (!(from >= 0) || !(till > from) || from > secs + 0.5 || (out.length && Math.abs(out[out.length - 1].till - from) > 0.01)) return null;
    out.push({ from, till, fill: s.how === "fill", by: typeof s.by === "string" ? s.by.slice(0, 80) : "" });
  }
  return out;
}
