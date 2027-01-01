/**
 * FACE LOCK (decision 114): people cut to one after another with their eyes
 * on the same point of the screen, at the same size, held there while they
 * move. A run of strangers reads as one face changing, and one person across
 * ten years reads as time passing; cut plainly, the eye spends each cut
 * finding the next face.
 *
 * WHERE THE FACE IS comes from the render machine (container/facemap.py): the
 * point between the eyes, fifteen times a second. This is what is done with
 * it. Nothing here is a model and nothing is stored: the framing is worked
 * out from the readings and the cuts each time the film is (invariant 1).
 *
 * ONE POINT FOR A RUN. A run is every clip marked for it, one after another,
 * whether they are under one line or several. The point and the size are the
 * ones that need the least enlarging of whichever clip needs the most, since
 * enlarging is what costs: a face at the edge of its picture can only be
 * brought to the middle by going closer.
 *
 * A CLIP THAT CAN'T IS LEFT AS IT WAS SHOT, and says why. One that would have
 * to be blown up until it was soft is worse than a plain cut, and so is one
 * whose face was guessed at for half of it.
 */
import type { BestMoment } from "./face-best.ts";
import type { Box } from "./film-plan.ts";

/** What the machine said of one stretch of a clip. Places are parts of the frame; `from` is seconds into the file. */
export interface FaceTrack { w: number; h: number; fps: number; from: number; held: number; turned: number; tall: number; /** A 1 for each reading that was sure, a 0 for one filled in from those near it. */ sure: string; /** Where the picture cuts to something else, in seconds into the file. */ cuts: number[]; x: number[]; y: number[]; /** Where the iris of whichever eye is nearer is at each reading, half how wide it is, and how open the lids are beside it, where that was asked for (src/film-cross.ts). */ eye?: { x: number[]; y: number[]; r: number[]; open: number[] } }
/** As it is kept on the clip: the stretch looked at, when, and what was there. */
export interface KeptFace { from: number; till: number; at: number; track: FaceTrack | null; /** The best moments of it, best first, where they were asked for (src/face-best.ts); which of them the rest here is about, and how long it was to be on for. */ picks?: BestMoment[]; n?: number; len?: number; /** Its eyes were looked for as well. */ eye?: true }
/** The framing of a locked clip: how much of its picture is shown, and where that is at each reading, left then top, from `from` seconds into its file. */
export interface FaceHold { w: number; h: number; fps: number; from: number; at: number[]; /** For one that goes in and out (src/screen-zoom.ts): how much of `w` and `h` is shown at each reading. */ z?: number[] }
export type LockWhy = "waiting" | "none" | "unsure" | "cut" | "small";
export interface LockCut { face: KeptFace | null | undefined; box: Box; /** Seconds into its file, and seconds of its file, it is on for. */ from: number; len: number }

/** The least of a clip its face has to have been read in. */
const HELD = 0.7;
/** And the longest it may have been guessed at in one go, in seconds: a hand across a face, not a head turned away. */
const LOST_S = 0.8;
/** The most a clip is enlarged past filling the frame; and for a sharp one, how many pixels of a 1080 frame one of its own may make. */
const CLOSER = 2, PIXELS = 2.6;
/** How much smaller than the rest a face may stay rather than be enlarged further. */
const SMALLER = 0.76;
/** Seconds looked at either side of what is used, so a small change of its times doesn't need it looked at again. */
export const FACE_BEFORE_S = 0.5, FACE_AFTER_S = 1.2;
export const FACE_MOST_S = 40;

const num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
/** What the machine answered for a stretch, or null for anything that isn't one. */
export function readTrack(v: unknown): FaceTrack | null {
  if (!v || typeof v !== "object") return null;
  const t = v as Record<string, unknown>, list = (a: unknown): a is number[] => Array.isArray(a) && a.length > 0 && a.length <= FACE_MOST_S * 60 && a.every((n) => num(n) && n > -1 && n < 2);
  if (!num(t.w) || !num(t.h) || t.w < 16 || t.h < 16 || !num(t.fps) || t.fps < 1 || t.fps > 60 || !num(t.from) || !num(t.held) || !num(t.turned) || !num(t.tall) || t.tall <= 0 || t.tall > 3 || !list(t.x) || !list(t.y) || t.x.length !== t.y.length) return null;
  if (typeof t.sure !== "string" || t.sure.length !== t.x.length || !/^[01]+$/.test(t.sure) || !Array.isArray(t.cuts) || t.cuts.length > 1000 || !t.cuts.every(num)) return null;
  const e = t.eye as FaceTrack["eye"] | undefined, n = t.x.length;
  if (e !== undefined && !(e && typeof e === "object" && [e.x, e.y, e.r].every((a) => list(a) && a.length === n) && Array.isArray(e.open) && e.open.length === n && e.open.every(num))) return null;
  return { w: t.w, h: t.h, fps: t.fps, from: t.from, held: t.held, turned: t.turned, tall: t.tall, sure: t.sure, cuts: t.cuts, x: t.x, y: t.y, ...(e ? { eye: { x: e.x, y: e.y, r: e.r, open: e.open } } : {}) };
}
export function readFace(raw: string | null | undefined): KeptFace | undefined {
  try {
    const k = JSON.parse(raw ?? "null") as Record<string, unknown> | null;
    if (!k || !num(k.from) || !num(k.till) || !num(k.at)) return undefined;
    const picks = Array.isArray(k.picks) ? (k.picks as BestMoment[]).filter((p) => p && num(p.s) && p.s >= 0 && num(p.open)).map((p) => ({ s: p.s, open: p.open })) : undefined;
    return { from: k.from, till: k.till, at: k.at, track: k.track === null ? null : readTrack(k.track), ...(picks ? { picks, n: num(k.n) ? k.n : 1, len: num(k.len) ? k.len : 0 } : {}), ...(k.eye === true ? { eye: true as const } : {}) };
  } catch {
    return undefined;
  }
}
/** A longer reading, cut down to a part of it. */
export function trackPart(t: FaceTrack, from: number, till: number): FaceTrack {
  const n = t.x.length, a = Math.max(0, Math.min(n - 1, Math.floor((from - t.from) * t.fps))), z = Math.max(a + 1, Math.min(n, Math.ceil((till - t.from) * t.fps) + 1));
  return { ...t, from: Math.round((t.from + a / t.fps) * 1000) / 1000, sure: t.sure.slice(a, z), x: t.x.slice(a, z), y: t.y.slice(a, z), ...(t.eye ? { eye: { x: t.eye.x.slice(a, z), y: t.eye.y.slice(a, z), r: t.eye.r.slice(a, z), open: t.eye.open.slice(a, z) } } : {}) };
}
/** Whether what was looked at has all of this stretch in it. */
export const looked = (k: KeptFace | null | undefined, from: number, len: number): k is KeptFace => Boolean(k && k.from <= from + 0.05 && k.till >= from + len - 0.05);

interface Held { t: FaceTrack; box: Box; /** The picture in its own pixels, and how far the eyes range in it. */ l: number; t0: number; r: number; b: number; x: [number, number]; y: [number, number]; tall: number; plain: number; most: number; i: number }
const pick = (a: number[], q: number): number => a[Math.max(0, Math.min(a.length - 1, Math.round(q * (a.length - 1))))];

/** One clip, ready to be placed, or why it can't be. Sizes are in heights of the film's frame: `most` is the most its pixels may be enlarged by. */
function held(c: LockCut, i: number, wide: number): Held | LockWhy {
  if (!looked(c.face, c.from, Math.min(c.len, FACE_MOST_S - FACE_BEFORE_S - FACE_AFTER_S))) return "waiting";
  const t = c.face.track;
  if (!t) return "none";
  /* A tenth of a second of the next shot at an end is a cut a little early or late, not another shot in it. */
  if (t.cuts.some((s) => s > c.from + 0.12 && s < c.from + c.len - 0.12)) return "cut";
  const a = Math.max(0, Math.floor((c.from - t.from) * t.fps)), z = Math.max(a + 1, Math.ceil((c.from + c.len - t.from) * t.fps) + 1);
  const sure = t.sure.slice(a, z);
  if (!sure || (sure.match(/1/g)?.length ?? 0) / sure.length < HELD || (sure.match(/0+/g) ?? []).some((g) => g.length > t.fps * LOST_S)) return "unsure";
  const xs = t.x.slice(a, z).map((n) => n * t.w).sort((m, n) => m - n), ys = t.y.slice(a, z).map((n) => n * t.h).sort((m, n) => m - n);
  if (!xs.length) return "none";
  const l = c.box[0] * t.w, t0 = c.box[1] * t.h, r = c.box[2] * t.w, b = c.box[3] * t.h, plain = Math.max(wide / (r - l), 1 / (b - t0));
  /* A head that swings out for a moment doesn't set the size for the whole clip: the picture stops at its edge for that moment and the face moves a little. */
  return { t, box: c.box, l, t0, r, b, x: [pick(xs, 0.04), pick(xs, 0.96)], y: [pick(ys, 0.04), pick(ys, 0.96)], tall: t.tall * t.h, plain, most: Math.max(plain * CLOSER, PIXELS / 1080), i };
}

/** How large a clip has to be drawn for its eyes to be able to reach a point with no edge showing. Infinite where the eyes are off the picture. */
const cover = (c: Held, tx: number, ty: number, wide: number): number => {
  const a = c.x[0] - c.l, b = c.r - c.x[1], d = c.y[0] - c.t0, e = c.b - c.y[1];
  return Math.min(a, b, d, e) <= 1 ? Infinity : Math.max(tx / a, (wide - tx) / b, ty / d, (1 - ty) / e);
};

/** The point and the size that need the least of the clip that needs the most. `over` is how far past what it may be enlarged that clip is: 1 is just what it may. */
function best(cs: Held[], wide: number): { over: number; tx: number; ty: number; size: number } {
  let out = { over: Infinity, tx: wide / 2, ty: 0.4, size: 0.4 }, least = Infinity;
  for (let gx = 34; gx <= 66; gx += 2) {
    for (let ty = 0.3; ty <= 0.481; ty += 0.02) {
      const tx = (gx / 100) * wide;
      let size = 0;
      for (const c of cs) size = Math.max(size, cover(c, tx, ty, wide) * c.tall);
      if (!Number.isFinite(size)) continue;
      let over = 0;
      for (const c of cs) over = Math.max(over, Math.max(cover(c, tx, ty, wide), (size * SMALLER) / c.tall) / c.most);
      /* Between points that cost about the same, the one nearer where a face is usually framed. */
      const cost = over + Math.abs(gx - 50) * 0.004 + Math.abs(ty - 0.4) * 0.4;
      if (cost < least) { least = cost; out = { over, tx, ty: Math.round(ty * 100) / 100, size }; }
    }
  }
  return out;
}

/** A run of clips, each with its framing or the reason it keeps its own. `wide` is the shape of the frame, width over height. */
export function lockRun(cuts: readonly LockCut[], wide = 16 / 9): Array<FaceHold | LockWhy> {
  const out: Array<FaceHold | LockWhy> = [], ready: Held[] = [];
  cuts.forEach((c, i) => { const h = held(c, i, wide); if (typeof h === "string") out[i] = h; else ready.push(h); });
  let cs = ready, at = best(cs, wide);
  /* While somebody would have to be enlarged too far, whoever's leaving helps the rest the most is left as they are. */
  while (cs.length && at.over > 1) {
    let go = 0, next = best([], wide);
    cs.forEach((_, k) => { const b = best(cs.filter((_x, j) => j !== k), wide), over = cs.length === 1 ? 0 : b.over; if (k === 0 || over < next.over) { go = k; next = { ...b, over }; } });
    out[cs[go].i] = "small";
    cs = cs.filter((_, j) => j !== go);
    at = next;
  }
  const r5 = (n: number): number => Math.round(n * 1e5) / 1e5;
  for (const c of cs) {
    const s = Math.max(cover(c, at.tx, at.ty, wide), Math.min(at.size / c.tall, c.most)), w = wide / s, h = 1 / s;
    const a = Math.max(0, Math.floor((cuts[c.i].from - FACE_BEFORE_S - c.t.from) * c.t.fps)), z = Math.ceil((cuts[c.i].from + cuts[c.i].len + FACE_AFTER_S - c.t.from) * c.t.fps) + 1;
    const put = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
    out[c.i] = { w: r5(w / c.t.w), h: r5(h / c.t.h), fps: c.t.fps, from: Math.round((c.t.from + a / c.t.fps) * 1000) / 1000, at: c.t.x.slice(a, z).flatMap((x, k) => [r5(put(x * c.t.w - at.tx / s, c.l, c.r - w) / c.t.w), r5(put(c.t.y[a + k] * c.t.h - at.ty / s, c.t0, c.b - h) / c.t.h)]) };
  }
  return out;
}

/**
 * The part of the picture shown at a moment, `s` seconds into the file, as
 * left, top, right, bottom. Between two readings it is drawn between them,
 * and before the first or after the last it stays there. Sent to the page as
 * its own source, so it closes over nothing.
 */
export function holdAt(k: { w: number; h: number; fps: number; from: number; at: number[]; z?: number[] }, s: number): [number, number, number, number] {
  const n = k.at.length / 2, p = Math.max(0, Math.min(n - 1, (s - k.from) * k.fps)), i = Math.min(n - 1, Math.floor(p)), j = Math.min(n - 1, i + 1), f = p - i;
  const l = k.at[i * 2] + (k.at[j * 2] - k.at[i * 2]) * f, t = k.at[i * 2 + 1] + (k.at[j * 2 + 1] - k.at[i * 2 + 1]) * f;
  const z = k.z ? k.z[i] + (k.z[j] - k.z[i]) * f : 1;
  return [l, t, l + k.w * z, t + k.h * z];
}

/** What the shot's page says of a clip that is marked for it. */
/** The same of one clip among several under a line. */
export const LOCK_ONE: Record<LockWhy, string> = {
  waiting: "is still being looked at.",
  none: "has no face in it, so it plays as it was shot.",
  unsure: "has a face turned away or hidden for too much of it, so it plays as it was shot.",
  cut: "cuts to something else while it is on, so it plays as it was shot. Change its times to stay in one shot.",
  small: "would go soft if it were enlarged to match, so it plays as it was shot.",
};
export const LOCK_SAYS: Record<LockWhy | "on", string> = {
  on: "Face Lock is on. Their eyes stay on one point, and the next face marked for it lands on the same one.",
  waiting: "Face Lock is on. Their face is being found, and this page shows it the next time you open it.",
  none: "Face Lock is on, but no face was found in this part of the clip, so it plays as it was shot.",
  unsure: "Face Lock is on, but their face is turned away or hidden for too much of this clip to hold it, so it plays as it was shot.",
  cut: "Face Lock is on, but this clip cuts to something else while it is on, so it plays as it was shot. Change its times to stay in one shot.",
  small: "Face Lock is on, but matching the others would blow this clip up until it was soft, so it plays as it was shot.",
};

/** One sentence for the shot: how it went where it went the same way for every clip, and which didn't where it didn't. */
export function faceSays(faces: ReadonlyArray<LockWhy | "on">): string {
  const other = faces.map((f, k) => [f, k + 1] as const).filter(([f]) => f !== "on");
  if (faces.length < 2 || !other.length || other.every(([f]) => f === "waiting")) return LOCK_SAYS[faces.find((f) => f !== "on") ?? "on"];
  return `${other.length === faces.length ? "Face Lock is on." : LOCK_SAYS.on} ${other.map(([f, n]) => `Clip ${n} ${LOCK_ONE[f as LockWhy]}`).join(" ")}`;
}
