/**
 * THE ZOOM ON A SCREEN RECORDING (decision 217).
 *
 * A screen is made to be read from two feet away, and in a video it is a few
 * inches wide on a phone. So the picture goes in to where something is
 * happening, and comes back out when it is over.
 *
 * WHERE SOMETHING HAPPENED IS MEASURED, on the machine that makes the video's
 * editing copy (container/moves.mjs): five times a second, the part of the
 * picture that changed. Typing, a menu opening, a mouse going somewhere. No
 * model looks at it. `staysIn` is what is kept of that: the places it stayed
 * in, and when. The framing is worked out from those each time the video is
 * (invariant 1), by the same box that moves through a clip for Face Lock.
 *
 * IT IS SLOW TO GO IN AND SLOWER TO MOVE. A mouse on its way across the
 * screen is not a place. Going in needs something to stay put for a second,
 * it is never in for less than two, and two places near each other in time
 * are gone between without coming out.
 */
import type { FaceHold } from "./face-lock.ts";

/** What the machine measured: the picture's size, and each fifth of a second something changed, with the part that did: [seconds, left, top, right, bottom]. */
export interface ScreenMoves { w: number; h: number; secs: number; moves: Array<[number, number, number, number, number]> }
/** One place things stayed in: from, to, and the box round it. */
export type Stay = [from: number, to: number, l: number, t: number, r: number, b: number];
/** As it is kept on the video. */
export interface ScreenStays { w: number; h: number; stays: Stay[] }

/** The widest and tallest a place can be and still be one. */
const PLACE = 0.5;
/** Quiet for longer than this and the next thing is a new place; and how long one has to be stayed in. */
const GAP_S = 2.5, STAY_S = 1;
/** How far across the screen in a second is a mouse on its way, and not a place. */
const TRAVEL = 0.22;
/** How much of the screen something that opens has to be, and how long it is left alone, for that to be worth going in to. */
const OPENED = 0.008, READ_S = 2;
const STAYS_MOST = 1200;

const num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
export function readMoves(v: unknown): ScreenMoves | null {
  const o = v as ScreenMoves | null;
  if (!o || typeof o !== "object" || !num(o.w) || !num(o.h) || o.w < 16 || o.h < 16 || !num(o.secs) || !Array.isArray(o.moves) || o.moves.length > 200_000) return null;
  return o.moves.every((m) => Array.isArray(m) && m.length === 5 && m.every(num) && m[1] >= 0 && m[2] >= 0 && m[3] <= 1 && m[4] <= 1 && m[1] < m[3] && m[2] < m[4]) ? o : null;
}
export function readStays(raw: string | null | undefined): ScreenStays | undefined {
  try {
    const o = JSON.parse(raw ?? "null") as ScreenStays | null;
    if (!o || !num(o.w) || !num(o.h) || !(o.w > 0) || !(o.h > 0) || !Array.isArray(o.stays) || !o.stays.every((s) => Array.isArray(s) && s.length === 6 && s.every(num))) return undefined;
    return { w: o.w, h: o.h, stays: o.stays };
  } catch {
    return undefined;
  }
}

/** The places things stayed in. */
export function staysIn(m: ScreenMoves): ScreenStays {
  const r3 = (n: number): number => Math.round(n * 1000) / 1000, stays: Stay[] = [];
  let on: Stay | null = null, n = 0;
  /* Something happens in it again and again for a second or more; or something opened, larger than a mouse, and was left open to be read. */
  const end = (next: number) => {
    if (on && on[1] - on[0] >= STAY_S && n >= 3) stays.push(on.map(r3) as Stay);
    else if (on && (on[4] - on[2]) * (on[5] - on[3]) >= OPENED && next - on[0] >= READ_S) stays.push([on[0], Math.min(next, on[1] + READ_S), ...on.slice(2)].map(r3) as Stay);
    on = null; n = 0;
  };
  const mid = ([, l, t, r, b]: number[]): [number, number] => [(l + r) / 2, (t + b) / 2];
  for (const [k, move] of m.moves.entries()) {
    const [s, l, t, r, b] = move;
    if (r - l > PLACE || b - t > PLACE) { end(s); continue; }
    /* On its way: between half a second before this and half a second after, it got a good way across. */
    let i = k, j = k;
    while (i > 0 && s - m.moves[i - 1][0] <= 0.5) i--;
    while (j + 1 < m.moves.length && m.moves[j + 1][0] - s <= 0.5) j++;
    const [ax, ay] = mid(m.moves[i]), [bx, by] = mid(m.moves[j]);
    const far = Math.hypot(bx - ax, by - ay);
    if (far > 0.1 && far > TRAVEL * (m.moves[j][0] - m.moves[i][0])) continue;
    if (on) {
      const box: [number, number, number, number] = [Math.min(on[2], l), Math.min(on[3], t), Math.max(on[4], r), Math.max(on[5], b)];
      if (s - on[1] > GAP_S || box[2] - box[0] > PLACE || box[3] - box[1] > PLACE) end(s);
      else { on = [on[0], s, box[0], box[1], box[2], box[3]]; n++; }
    }
    if (!on) { on = [s, s, l, t, r, b]; n = 1; }
  }
  end(m.secs);
  return { w: m.w, h: m.h, stays: stays.slice(0, STAYS_MOST) };
}

/** The closest it goes: half the screen, twice the size. Anything less close than this isn't worth going in for. */
const CLOSEST = 0.5, WORTH = 0.8;
/** Seconds: in before the first thing happens, held after the last, the least it is in for, how long a move takes, and how near the next place has to be in time to go straight to it. */
const BEFORE_S = 0.5, AFTER_S = 1.6, IN_LEAST_S = 2, MOVE_S = 0.9, NEXT_S = 3;
const FPS = 15;
export const ZOOM_MOST_S = 600;

interface Frame { /** The middle, and how much of the whole framing is shown: 1 is all of it. */ x: number; y: number; z: number }
/** Each framing and when it starts to go to it. */
export function framesOf(s: ScreenStays, wide = 16 / 9): { w: number; h: number; frames: Array<{ at: number; to: Frame }> } {
  /* All of it is as much of the screen as fills the frame: a taller one shows its top, where a page starts. */
  const shape = s.w / s.h, w = shape > wide ? wide / shape : 1, h = shape > wide ? 1 : shape / wide;
  const all: Frame = { x: 0.5, y: h / 2, z: 1 }, frames: Array<{ at: number; to: Frame }> = [];
  let inSince = -1, outAt = 0;
  for (const [from, to, l, t, r, b] of s.stays) {
    const z = Math.max(CLOSEST, Math.max((r - l) / w, (b - t) / h) * 1.35 + 0.06);
    if (z > WORTH) continue;
    const at = Math.max(0, from - BEFORE_S);
    /* Too soon after the last one it went to: that one has its two seconds. */
    if (inSince >= 0 && at < inSince + IN_LEAST_S) { outAt = Math.max(outAt, to + AFTER_S); continue; }
    if (inSince >= 0 && at > outAt + NEXT_S - AFTER_S) frames.push({ at: outAt, to: all });
    const half = (z * w) / 2, tall = (z * h) / 2, clamp = (n: number, a: number): number => Math.max(a, Math.min(1 - a, n));
    frames.push({ at, to: { x: clamp((l + r) / 2, half), y: clamp((t + b) / 2, tall), z } });
    inSince = at; outAt = Math.max(to + AFTER_S, at + IN_LEAST_S);
  }
  if (inSince >= 0) frames.push({ at: outAt, to: all });
  return { w, h, frames };
}

const ease = (u: number): number => { const v = Math.max(0, Math.min(1, u)); return v * v * v * (v * (v * 6 - 15) + 10); };
/** The framing for the part of a recording a clip plays, or null where it is all of the screen throughout. */
export function zoomHold(s: ScreenStays, from: number, len: number, wide = 16 / 9): FaceHold | null {
  const { w, h, frames } = framesOf(s, wide), till = from + Math.min(len, ZOOM_MOST_S);
  /* Nothing in this part goes in, and a screen that isn't the frame's shape is still shown from its top. */
  const all: Frame = { x: 0.5, y: h / 2, z: 1 };
  const where = (at: number): Frame => {
    let was = all;
    for (const f of frames) {
      if (f.at >= at) break;
      const u = ease((at - f.at) / MOVE_S);
      was = { x: was.x + (f.to.x - was.x) * u, y: was.y + (f.to.y - was.y) * u, z: was.z + (f.to.z - was.z) * u };
    }
    return was;
  };
  const at: number[] = [], z: number[] = [], n = Math.max(2, Math.ceil((till - from) * FPS) + 1), r4 = (x: number): number => Math.round(x * 10000) / 10000;
  for (let i = 0; i < n; i++) { const f = where(from + i / FPS); at.push(r4(Math.max(0, f.x - (w * f.z) / 2)), r4(Math.max(0, f.y - (h * f.z) / 2))); z.push(r4(f.z)); }
  return z.every((v) => v > 0.999) ? null : { w: r4(w), h: r4(h), fps: FPS, from, at, z };
}
