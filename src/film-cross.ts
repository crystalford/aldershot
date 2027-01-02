/**
 * THREE WAYS ACROSS A CUT (decisions 162 and 271): a whip pan, in through an eye, and into a frame.
 *
 * The owner, 29 Dec 2026, shown both as rough samples: "all of that sounds
 * good". Neither is laid over the cut. The picture itself is moved, so the cut
 * is somewhere inside the move and can't be found.
 *
 *   whip   the shot runs off to the left faster and faster, and the next one
 *          comes in from the right at the same speed, goes a little past where
 *          it belongs and settles. It is drawn as a stretch about a point near
 *          one edge, which is what a fast pan looks like on film and never
 *          shows what is beyond the picture;
 *   eye    the shot goes in on somebody's eye, the next one is inside it, and
 *          the eye opens until it is all there is. All of it is in the end of
 *          the shot before, so the next shot starts on its first frame and
 *          nothing of it is lost.
 *
 *   frame  the camera goes into a rectangle in the shot before: a picture on
 *          the wall, a television, a window, a door, or one of several clips
 *          that are side by side (decision 271). The next shot comes up inside
 *          it as it is neared, and at the end is all there is. All of it is in
 *          the end of the shot before, as with an eye.
 *
 * ONE SUM, TWO PLACES. `crossAt` says where the picture is at a moment, as a
 * scale and a shift across and down, how blurred, how dark, and the hole in
 * it. The page calls it as it plays, and the encoder is sent the same numbers
 * for every frame (container/crosses.py draws them). Everything is a part of
 * the frame, so a small page and a large file do the same thing.
 *
 * WHERE THE EYE IS was read off the clip by the machine that reads faces
 * (container/facemap.py). With no eye to go into, or one that is shut, it is a
 * plain cut and the shot's page says why.
 */
import type { FaceTrack } from "./face-lock.ts";

export type CrossKind = "whip" | "eye" | "frame";
/** As a script says it. */
export const CROSS_CUE: Record<CrossKind, string> = { whip: "whip pan", eye: "through the eye", frame: "through the frame" };
/** Seconds of the shot before, and of the shot after, each takes. */
export const CROSS_S: Record<CrossKind, { out: number; in: number }> = { whip: { out: 0.2, in: 0.43 }, eye: { out: 0.87, in: 0 }, frame: { out: 1.3, in: 0 } };
/** What is gone into: the left, top, right and bottom of it, in hundredths of the picture as it is at the end of the shot before; or which of the clips side by side there, by its number. */
export type Into = number[];
export const INTO_LEAST = 4, INTO_MOST = 92;
export function intoOf(v: unknown): Into | null {
  if (!Array.isArray(v) || !v.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const [l, t, r, b] = v as number[];
  if (v.length === 1) return Number.isInteger(l) && l! >= 1 && l! <= 8 ? [l!] : null;
  return v.length === 4 && l! >= 0 && t! >= 0 && r! <= 100 && b! <= 100 && r! - l! >= INTO_LEAST && b! - t! >= INTO_LEAST && r! - l! <= INTO_MOST && b! - t! <= INTO_MOST ? [l!, t!, r!, b!] : null;
}
/** As a script says it. */
export const crossSaid = (as: CrossKind, into?: Into): string => `[${CROSS_CUE[as]}${as === "frame" && into ? `: ${into.join(" ")}` : ""}]`;
/** The least the two shots have to last for it to be a way from one to the other and not all there is of either. */
export const CROSS_NEEDS_S = { before: 1.2, after: 0.8 };
/** An iris smaller than this part of the frame's width is too few pixels to go into; and eyes less open than this, beside how wide an iris is, are shut. */
export const IRIS_LEAST = 0.0035, OPEN_LEAST = 0.55;
/** How much of the way in the face has to have been read, and not filled in from the readings round it: where nothing was read, the eye is said to be where it last was, and somebody who has turned away is gone into through their hair. */
export const SURE_LEAST = 0.8;

/** The end or the start of a shot, going across a cut. `eye`: where the eye is at each thirtieth of a second of it, across, down and half the iris, as parts of the frame. `next`: what is inside it, and how that is framed. */
export interface Leaving { as: CrossKind; s: number; eye?: number[]; /** The rectangle that is gone into, as parts of the frame. */ box?: [number, number, number, number]; /** Its corners are round, as an old screen's are. */ round?: true; next?: { src: string; still?: true; from: number; view?: import("./film-player.ts").ReelLook } }
export interface Entering { as: CrossKind; s: number }
/** Why a cut that was asked to be one of these is a plain one. */
export type CrossWhy = "first" | "short" | "waiting" | "noeye" | "small" | "apart" | "inside" | "noframe" | "drawn" | "into";

export interface CrossFrame { /** What is at p across is drawn at ax·p + bx, and the same down. */ ax: number; bx: number; ay: number; by: number; /** How far it is smeared across before that, as a part of its width. */ blur: number; /** How bright: 1 is as it is. */ lit: number; /** The hole in it, in its own parts of the frame: across, down, how wide, and how much is seen through. */ hole?: [number, number, number, number]; /** The next picture, behind it: how large, and where its middle is. */ behind?: [number, number, number]; /** A hole with four corners, on the screen: left, top, right, bottom, how much is seen through, and how round its corners are, as a part of the frame's width. */ box?: [number, number, number, number, number, number] }

/** How it is drawn `u` of the way through its part of the cut, from 0 to 1. Sent to the page as its own source, so it closes over nothing. */
export function crossAt(as: CrossKind, leaving: boolean, u: number, eye: readonly number[] | null, box?: readonly number[] | null, round = false): CrossFrame {
  const c = (n: number, a: number, b: number): number => Math.max(a, Math.min(b, n)), t = c(u, 0, 1);
  if (as === "whip") {
    const e = leaving ? Math.pow(t, 2.6) : Math.pow(1 - t, 4), s = 1 + 3.4 * e, o = leaving ? 0.88 : 0.12;
    const z = leaving ? 1 : 1 + 0.05 * Math.pow(1 - t, 1.2), x = leaving ? 0 : -0.018 * Math.sin(Math.PI * t) * (1 - t);
    return { ax: z * s, bx: x + 0.5 - 0.5 * z + z * o * (1 - s), ay: z, by: 0.5 * (1 - z), blur: 0.055 * Math.pow(leaving ? t : 1 - t, leaving ? 1.3 : 2.4), lit: 1 };
  }
  if (as === "frame") {
    if (!box || !leaving) return { ax: 1, bx: 0, ay: 1, by: 0, blur: 0, lit: 1 };
    const [l, u0, r, b] = box, cx = (l + r) / 2, cy = (u0 + b) / 2, most = Math.max(1 / (r - l), 1 / (b - u0), 1.0001);
    /* Each moment as much nearer than the last as the one before it, which is how going toward something looks; starting and stopping softly, since the next shot starts standing still. */
    const k = t * t * t * (t * (t * 6 - 15) + 10), s = Math.exp(Math.log(most) * k), g = (s - 1) / (most - 1), bx = (0.5 - most * cx) * g, by = (0.5 - most * cy) * g;
    const on = [Math.max(0, s * l + bx), Math.max(0, s * u0 + by), Math.min(1, s * r + bx), Math.min(1, s * b + by)], z = Math.max(on[2] - on[0], on[3] - on[1]);
    return { ax: s, bx, ay: s, by, blur: 0, lit: 1, behind: [z, (on[0] + on[2]) / 2, (on[1] + on[3]) / 2], box: [on[0], on[1], on[2], on[3], c((t - 0.08) / 0.34, 0, 1), round ? 0.1 * (r - l) * s * (1 - c((t - 0.55) / 0.3, 0, 1)) : 0] };
  }
  const n = eye ? Math.floor(eye.length / 3) : 0;
  if (!n || !eye || !leaving) return { ax: 1, bx: 0, ay: 1, by: 0, blur: 0, lit: 1 };
  const p = t * (n - 1), i = Math.floor(p), j = Math.min(n - 1, i + 1), f = p - i, at = (k: number): number => eye[i * 3 + k] + (eye[j * 3 + k] - eye[i * 3 + k]) * f;
  const ex = at(0), ey = at(1), r = at(2), k = Math.pow(t, 1.6);
  /* It is behind the eye until the hole is wide enough to show its edges. */
  const off = 1 - c((t - 0.6) / 0.25, 0, 1);
  /* Far enough in that the hole is wider than the corner to corner of the frame, whatever size the eye is. */
  const wide = 1 + 2.6 * t * t * t, most = Math.max(12, 0.78 / (r * 3.6)), z = Math.exp(Math.log(most) * Math.pow(t, 2.1));
  return { ax: z, bx: ex + (0.5 - ex) * k - z * ex, ay: z, by: ey + (0.5 - ey) * k - z * ey, blur: 0, lit: 1 - 0.75 * c((t - 0.45) / 0.4, 0, 1), hole: [ex, ey, r * wide, c((t - 0.3) / 0.28, 0, 1)], behind: [0.62 + 0.38 * (1 - Math.pow(1 - t, 3)), 0.5 + (ex + (0.5 - ex) * k - 0.5) * off, 0.5 + (ey + (0.5 - ey) * k - 0.5) * off] };
}

/** Every frame of a shot it changes, by number, for the encoder. */
export function crossFrames(dur: number, leave: Leaving | undefined, enter: Entering | undefined): Array<CrossFrame & { n: number }> {
  const all = Math.max(1, Math.round(dur * 30)), out: Array<CrossFrame & { n: number }> = [];
  /* A part can come out a frame or two longer than its shot, and one that went back to standing still for a thirtieth of a second would be seen: the last of the way out is held over them. */
  for (let n = 0; n < all + (leave ? 3 : 0); n++) {
    const s = Math.min(dur, n / 30);
    if (enter && enter.s > 0 && s < enter.s) out.push({ n, ...crossAt(enter.as, false, s / enter.s, null) });
    else if (leave && s > dur - leave.s) out.push({ n, ...crossAt(leave.as, true, (s - (dur - leave.s)) / leave.s, leave.eye ?? null, leave.box ?? null, Boolean(leave.round)) });
  }
  return out.map((f) => ({ ...f, ...(f.box ? { box: f.box.map((x) => Math.round(x * 1e5) / 1e5) as CrossFrame["box"] } : {}), ...(f.hole ? { hole: f.hole.map((x) => Math.round(x * 1e5) / 1e5) as CrossFrame["hole"] } : {}) }));
}

/**
 * Where an eye is on the screen through the end of a shot: `part` is the piece
 * of the picture that is showing at a moment, `s` seconds into its file. Null
 * with why, when there is no eye to go into.
 */
export function eyePath(t: FaceTrack | null | undefined, from: number, len: number, rate: number, part: (s: number) => readonly [number, number, number, number]): number[] | CrossWhy {
  if (t === undefined) return "waiting";
  if (!t?.eye) return "noeye";
  const n = Math.round(len * 30) + 1, out: number[] = [];
  let shut = 0, unsure = 0;
  for (let k = 0; k < n; k++) {
    const s = from + (k / 30) * rate, p = (s - t.from) * t.fps, i = Math.max(0, Math.min(t.eye.x.length - 1, Math.floor(p))), j = Math.min(t.eye.x.length - 1, i + 1), f = Math.max(0, Math.min(1, p - i));
    if (p < -1 || p > t.eye.x.length + 1) return "waiting";
    const [l, u, r, b] = part(s), at = (a: readonly number[]): number => a[i] + (a[j] - a[i]) * f;
    if (at(t.eye.open) < OPEN_LEAST) shut++;
    if (t.sure[i] === "0" && t.sure[j] === "0") unsure++;
    out.push((at(t.eye.x) - l) / (r - l), (at(t.eye.y) - u) / (b - u), at(t.eye.r) / (r - l));
  }
  const on = out.filter((_, k) => k % 3 === 2);
  if (out.some((x, k) => k % 3 !== 2 && (x < 0.03 || x > 0.97)) || shut > n * 0.3 || unsure > n * (1 - SURE_LEAST)) return "noeye";
  return Math.min(...on) < IRIS_LEAST ? "small" : out.map((x) => Math.round(x * 1e5) / 1e5);
}

export const CROSS_SAYS: Record<CrossKind, string> = {
  whip: "The shot before runs off to the side and this one comes in after it.",
  eye: "The shot before goes in on their eye, and this one is inside it.",
  frame: "The shot before goes into a frame in its picture, and this one is inside it.",
};
export const CROSS_WHY: Record<CrossWhy, string> = {
  first: "It is the first shot, so there is nothing to come from.",
  short: "One of the two shots is too short for it, so it is a plain cut.",
  waiting: "Their eye is being looked for in the shot before, and it is a plain cut until it is found.",
  noeye: "There is no open eye to go into at the end of the shot before, so it is a plain cut.",
  small: "The eye in the shot before is too small in the picture to go into, so it is a plain cut.",
  apart: "The shot before isn’t one clip of somebody filling the screen, so it is a plain cut.",
  inside: "This shot isn’t one clip or one picture, so there is nothing to be inside their eye and it is a plain cut.",
  into: "This shot isn’t one clip or one picture, so there is nothing to be inside the frame and it is a plain cut.",
  noframe: "The shot before hasn’t that many clips side by side, so it is a plain cut.",
  drawn: "The shot before is a scene that is drawn, so it is a plain cut.",
};

/** The blur along the way a whip goes, for the player: a filter with nothing drawn in it, whose strength the page sets frame by frame. */
export const SMEAR = `<svg class="now-smear" width="0" height="0" aria-hidden="true" style="position:absolute"><filter x="-5%" y="0" width="110%" height="100%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="0 0" edgeMode="duplicate"/></filter></svg>`;
