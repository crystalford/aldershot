/**
 * A RING OR AN ARROW ON THE PICTURE (decision 127), with a few words beside
 * it: "look at that". Over a clip somebody is talking on, or over one that is
 * stopped.
 *
 * IT IS WHERE THE THING IS, NOT WHERE THE SCREEN IS. A picture that is pushed
 * in on, or jumped in on, takes its ring with it, and one round a face goes
 * where the face goes (src/film-faces.ts finds it), and one on anything else
 * where that goes (src/film-follow.ts, decision 148). A place is in hundredths
 * of the screen, as the picture is framed when the shot starts and as it
 * stands when the mark comes up, which is how somebody would point at a still
 * of it.
 *
 * DRAWN BY ONE FUNCTION. `markSvg` is the picture of a mark at a moment. The
 * page calls it as the film plays; the render machine is sent its source and
 * calls the same (container/render.mjs). So it closes over nothing.
 */
import { followed, pointAt, type KeptPoint, type PointTrack } from "./film-follow.ts";
import { holdAt, looked, type FaceHold, type KeptFace } from "./face-lock.ts";
import type { Box } from "./film-plan.ts";
import { FONT } from "./ui/tokens.ts";

/** The letters its words are in, as an attribute holds them. */
export const MARK_FONT = FONT.ui.replace(/"/g, "&quot;");

/* A label (decision 155): a dot on the thing, a thin line up and out from it, and its name on the line. What it is, where a ring or an arrow is only that it matters. */
export const MARK_SHAPES = ["circle", "arrow", "label"] as const;
export interface Mark {
  shape: (typeof MARK_SHAPES)[number];
  /** The face in the picture, or a place: across, down, and for a ring how wide, in hundredths of the screen. */
  at: "face" | number[];
  /** A few words beside it. A label is nothing without them, and what comes after a slash is set smaller, under its line. */
  text?: string;
  /** The word it comes up on. */
  on?: string;
  /** With no word to come up on, how many seconds into the shot it does. */
  after?: number;
  /** It stays on its place of the screen, and doesn't go with what was there (decision 148). */
  stays?: true;
}
export const MARKS_MOST = 3, MARK_LETTERS = 60, RING_WIDE = 16;
const ON_LETTERS = 60;

/** One as a rule holds it, or null for anything that isn't one. */
export function markOf(v: unknown): Mark | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const m = v as Record<string, unknown>, short = (t: unknown, most: number): boolean => t === undefined || (typeof t === "string" && t.trim().length > 0 && t.length <= most);
  if (Object.keys(m).some((k) => !["shape", "at", "text", "on", "after", "stays"].includes(k)) || (m.after !== undefined && !(typeof m.after === "number" && m.after >= 0.1 && m.after <= 120)) || (m.stays !== undefined && m.stays !== true) || !MARK_SHAPES.includes(m.shape as "circle") || !short(m.text, MARK_LETTERS) || !short(m.on, ON_LETTERS)) return null;
  if (m.shape === "label" && !m.text) return null;
  const at = m.at;
  if (at !== "face" && !(Array.isArray(at) && (at.length === 2 || at.length === 3) && at.every((n, k) => typeof n === "number" && Number.isFinite(n) && n >= (k === 2 ? 3 : 0) && n <= (k === 2 ? 80 : 100)))) return null;
  return { shape: m.shape as Mark["shape"], at: at === "face" ? "face" : [...(at as number[])], ...(m.text ? { text: m.text as string } : {}), ...(m.on ? { on: m.on as string } : {}), ...(m.after && !m.on ? { after: m.after as number } : {}), ...(m.stays ? { stays: true as const } : {}) };
}

/** What a covered place is, on the page as in the film. The drawing below writes it out itself, because it is sent to the page as text. */
export const COVER_GREY = "#77777C";
/** A mark ready to be drawn, on a frame 960 across and 540 down. `path` is where it is, `fps` times a second from `at`: across, down, and how much closer the picture is than when the shot began. One place is a mark that stays put. */
export interface DrawnMark { shape: Mark["shape"] | "sweep" | "cover" | "room" | "window"; at: number; till: number; fps: number; path: number[]; /** Half the ring across and down, or how far from its point an arrow's head stops. */ rx: number; ry: number; lines: string[]; /** Which way from it its words are, across and down. */ side: [number, number] }

/** What is on the screen while a mark is: how the picture is framed at a moment of the shot, and the face in it where that is known. */
export interface MarkedOn {
  dur: number; box: Box; push: number; closer: readonly number[];
  hold?: FaceHold | null;
  /** The part of a black screen it is in. */
  place?: Box;
  /** Seconds into its file where the shot starts, how fast it runs, and whether it is stopped. */
  from: number; rate: number; still?: boolean;
  face?: KeptFace | null;
  /** The file it plays, and what has been followed in it (src/film-follow.ts). */
  key?: string; points?: readonly KeptPoint[];
}
const W = 960, H = 540;
/** How much closer the picture is `u` of the way through the shot, and where a point that was at `x`, `y` (parts of the screen) has gone. The same sum as the picture's own framing (src/film-player.ts, reelView). */
export const moved = (o: MarkedOn, u: number, x: number, y: number): [number, number, number] => {
  const p = 1 + o.push * Math.max(0, Math.min(1, u)), j = Math.pow(1.18, o.closer.filter((c) => u >= c).length);
  const px = 0.5 + (x - 0.5) * p, py = 0.5 + (y - 0.5) * p;
  return [0.5 + (px - 0.5) * j, 0.25 + (py - 0.25) * j, p * j];
};
const FPS = 15;

/** The part of the file that fills the frame `s` seconds into it, on a file this shape: left and top, how wide and tall, as parts of the file. */
function shown(o: MarkedOn, s: number, file: number): [number, number, number, number] {
  if (o.hold) { const b = holdAt(o.hold, s); return [b[0], b[1], b[2] - b[0], b[3] - b[1]]; }
  const pl = o.place ?? [0, 0, 1, 1], [l0, t0, r0, b0] = o.box, bw = r0 - l0, bh = b0 - t0, frame = (16 * (pl[2] - pl[0])) / (9 * (pl[3] - pl[1])), wide = (bw * file) / bh > frame, w = wide ? (bh * frame) / file : bw, h = wide ? bh : (bw * file) / frame;
  return [l0 + (bw - w) / 2, t0 + (bh - h) * 0.4, w, h];
}
/** A place in the file, on the screen, and how many of the screen's heights one of the file's is. */
export function onto(o: MarkedOn, s: number, file: number, fx: number, fy: number): [number, number, number] {
  const [l, t, w, h] = shown(o, s, file), pl = o.place ?? [0, 0, 1, 1];
  return [pl[0] + ((fx - l) / w) * (pl[2] - pl[0]), pl[1] + ((fy - t) / h) * (pl[3] - pl[1]), (pl[3] - pl[1]) / h];
}
export const secondOf = (o: MarkedOn, t: number): number => (o.still ? o.from : o.from + t * o.rate);

/** Where the face is on the screen at a moment, and how tall it is there, or null where it isn't known. */
function faceOn(o: MarkedOn, t: number): [number, number, number] | null {
  const k = o.face, track = k?.track;
  if (!k || !track) return null;
  const s = secondOf(o, t), n = track.x.length, i = (s - track.from) * track.fps;
  if (i < -track.fps * 2 || i > n + track.fps * 2) return null;
  /* Averaged over a third of a second, so a ring goes with a head and not with every reading of it. */
  const r = Math.round(track.fps / 6), a = Math.max(0, Math.min(n - 1, Math.round(i) - r)), z = Math.max(a, Math.min(n - 1, Math.round(i) + r)), mean = (xs: number[]): number => xs.slice(a, z + 1).reduce((p, c) => p + c, 0) / (z - a + 1);
  const [x, y, up] = onto(o, s, track.w / track.h, mean(track.x), mean(track.y));
  return [x, y, track.tall * up];
}

/**
 * What is known of a place on the screen, as the shot starts. What shape its
 * file is isn't known here until it has been looked at, and where the picture
 * is cropped to fit, where in the file a place is turns on that. So it is asked
 * for as it is seen, with how the picture is framed, and the machine works out
 * the rest from the file itself (container/pointmap.py).
 */
export function placeFollowed(o: MarkedOn, x: number, y: number, wide: number, tall: number, /** When it is there, in seconds into the shot. */ at = 0): ReturnType<typeof followed> {
  const pl = o.place ?? [0, 0, 1, 1], pw = pl[2] - pl[0], ph = pl[3] - pl[1], s = secondOf(o, at), b = o.hold ? holdAt(o.hold, s) : o.box;
  return followed(o.points, o.key!, s, (o.dur - at) * o.rate, { at: [(x - pl[0]) / pw, (y - pl[1]) / ph, wide / pw, tall / ph], box: [b[0], b[1], b[2], b[3]], frame: (16 * pw) / (9 * ph) });
}
/** Whether the face a mark is to go round has been looked for where the shot plays. */
export const faceKnown = (o: Pick<MarkedOn, "face" | "from" | "dur" | "rate" | "still">): boolean => looked(o.face, o.from, o.still ? 0.1 : Math.min(o.dur * o.rate, 30));

/** The words in one or two lines, beside the mark. */
function labelled(text: string | undefined): string[] {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return [];
  if (t.length <= 24) return [t];
  const words = t.split(" "); let best = [t], least = Infinity;
  for (let k = 1; k < words.length; k++) { const two = [words.slice(0, k).join(" "), words.slice(k).join(" ")], most = Math.max(two[0].length, two[1].length); if (most < least) { least = most; best = two; } }
  return best;
}
export const LABEL = { size: 26, step: 33, pad: 16, letter: 0.56 } as const;
/** A label's two rows, the name and what is said of it. */
const named = (text: string | undefined): string[] => (text ?? "").split(/\s*\/\s*/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 2);
const labelWide = (lines: string[]): number => (lines.length ? Math.max(...lines.map((l) => l.length)) * LABEL.size * LABEL.letter + LABEL.pad * 2 : 0);

/** A mark over a shot, from the moment it comes up to the shot's end, or null where its face isn't there to go round. */
export function drawnMark(m: Mark, at: number, o: MarkedOn, /** Where what it is on goes (src/film-follow.ts), where that is known. */ track: PointTrack | null = null): DrawnMark | null {
  const start = Math.round(Math.max(0, Math.min(at, o.dur - 0.5)) * 100) / 100, big = track ? onto(o, secondOf(o, start), track.w / track.h, 0, 0)[2] : 1;
  let till = o.dur, more = 1;
  const n = Math.max(1, Math.ceil((o.dur - start) * FPS) + 1), path: number[] = [], r1 = (v: number): number => Math.round(v * 10) / 10;
  let rx = 0, ry = 0;
  for (let k = 0; k < n; k++) {
    const t = Math.min(till, start + k / FPS), u = t / Math.max(0.1, o.dur);
    let x: number, y: number, tall = 0;
    if (m.at === "face") {
      const f = faceOn(o, t);
      if (!f) return null;
      /* Between the eyes is high in a head: the ring is about the middle of one. */
      [x, y, tall] = [f[0], f[1] + f[2] * 0.05, f[2]];
    } else if (track) {
      const p = pointAt(track, secondOf(o, t));
      /* It goes when what it is on does. */
      if (!p.sure && k) { till = t; break; }
      [x, y, more] = [...onto(o, secondOf(o, t), track.w / track.h, p.x, p.y)];
      more = (more * p.z) / big;
    } else [x, y] = [m.at[0] / 100, m.at[1] / 100];
    const [px, py, z] = moved(o, u, x, y);
    path.push(r1(px * W), r1(py * H), Math.round(z * more * 1000) / 1000);
    if (!k) {
      if (m.at === "face") { ry = tall * H * 0.72; rx = ry * 0.82; }
      else { rx = ((m.at[2] ?? RING_WIDE) / 100) * W * 0.5 * more; ry = rx; }
      if (m.shape === "label") { /* Off the edge of the head and not on the face: what is measured is the face alone. */ rx = m.at === "face" ? tall * H * 0.85 : 0; ry = m.at === "face" ? tall * H * 0.3 : 0; }
      if (m.shape === "arrow") { rx = m.at === "face" ? tall * H * 0.46 : 10; ry = m.at === "face" ? tall * H * 0.5 : 10; }
    }
  }
  const same = path.every((v, i) => Math.abs(v - path[i % 3]) < 0.15 || (i % 3 === 2 && Math.abs(v - path[2]) < 0.002)), lines = m.shape === "label" ? named(m.text) : labelled(m.text), wide = labelWide(lines);
  const xs = path.filter((_, i) => i % 3 === 0), ys = path.filter((_, i) => i % 3 === 1), hi = Math.max(...xs), lo = Math.min(...xs), out = m.shape === "arrow" ? 96 : m.shape === "label" ? 52 : 26;
  /* Its words go to whichever side there is room for them, the wider one first, and up from it if it is low. */
  const right = W - hi - rx - out - wide, left = lo - rx - out - wide, side: [number, number] = [right >= left ? 1 : -1, m.shape === "label" ? (ys[0] - ry < 60 ? 1 : -1) : Math.max(...ys) > H * 0.6 ? -1 : 1];
  return { shape: m.shape, at: start, till, fps: FPS, path: same ? path.slice(0, 3) : path, rx: r1(rx), ry: r1(ry), lines, side };
}

/** A place that is covered, as the screen has it, going where what is under it goes. Where that is lost sight of, it stays over where it last was. */
export function coverMark(c: Box, o: MarkedOn, track: PointTrack): DrawnMark {
  const big = onto(o, o.from, track.w / track.h, 0, 0)[2], n = Math.max(1, Math.ceil(o.dur * FPS) + 1), path: number[] = [], r1 = (v: number): number => Math.round(v * 10) / 10;
  for (let k = 0; k < n; k++) {
    const t = Math.min(o.dur, k / FPS), p = pointAt(track, secondOf(o, t)), [x, y, up] = onto(o, secondOf(o, t), track.w / track.h, p.x, p.y), [px, py, z] = moved(o, t / Math.max(0.1, o.dur), x, y);
    path.push(r1(px * W), r1(py * H), Math.round(((z * up * p.z) / big) * 1000) / 1000);
  }
  /* A tenth over the edges, since what is followed is followed to within a little. */
  return { shape: "cover", at: 0, till: o.dur, fps: FPS, path, rx: r1(((c[2] - c[0]) / 2) * W * 1.1), ry: r1(((c[3] - c[1]) / 2) * H * 1.1), lines: [], side: [1, 1] };
}

/** The picture of a shot's marks at a moment of it, over the whole frame, or nothing where none is on. Sent to the page and the render machine as its own source. */
export function markSvg(marks: ReadonlyArray<DrawnMark>, t: number, font: string): string {
  /* A band of light going across, leaning, soft at both its edges, and the cut is at the middle, where it is brightest. */
  function sweep(p: number): string {
    const x = -520 + p * 2000, a = Math.sin(Math.PI * p), id = "lsw" + Math.round(p * 1000), stop = (o: number, k: number): string => "<stop offset=\"" + o + "\" stop-color=\"#EAF1FF\" stop-opacity=\"" + Math.round(k * a * 1000) / 1000 + "\"/>";
    return "<defs><linearGradient id=\"" + id + "\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\">" + stop(0, 0) + stop(0.3, 0.16) + stop(0.5, 0.92) + stop(0.62, 0.34) + stop(1, 0) + "</linearGradient></defs><rect width=\"960\" height=\"540\" fill=\"#EAF1FF\" fill-opacity=\"" + Math.round(a * a * 140) / 1000 + "\"/><g transform=\"translate(" + Math.round(x * 10) / 10 + " 0) skewX(-18)\"><rect x=\"-80\" y=\"-20\" width=\"640\" height=\"580\" fill=\"url(#" + id + ")\"/></g>";
  }
  /* OLD SCREENS IN A DARK ROOM (src/film-screens.ts): everything but the glass is drawn, and the clips are seen through it. Each set comes on in its turn. */
  function room(p: readonly number[], at: number): string {
    const q = (v: number): string => (Math.round(v * 10) / 10).toString(), sets = Array.from({ length: Math.floor(p.length / 4) }, (_, i) => [p[i * 4] * 960, p[i * 4 + 1] * 540, p[i * 4 + 2] * 960, p[i * 4 + 3] * 540]);
    /* A tube bows out a little on every side and has no corners. */
    const glass = (b: number[]): string => { const [l, u, r, d] = b, w = r - l, h = d - u, x = w * 0.1, y = h * 0.12, bw = w * 0.012, bh = h * 0.016; return "M" + q(l + x) + " " + q(u + bh) + "Q" + q((l + r) / 2) + " " + q(u - bh) + " " + q(r - x) + " " + q(u + bh) + "Q" + q(r - bw) + " " + q(u + bh) + " " + q(r - bw) + " " + q(u + y) + "Q" + q(r + bw) + " " + q((u + d) / 2) + " " + q(r - bw) + " " + q(d - y) + "Q" + q(r - bw) + " " + q(d - bh) + " " + q(r - x) + " " + q(d - bh) + "Q" + q((l + r) / 2) + " " + q(d + bh) + " " + q(l + x) + " " + q(d - bh) + "Q" + q(l + bw) + " " + q(d - bh) + " " + q(l + bw) + " " + q(d - y) + "Q" + q(l - bw) + " " + q((u + d) / 2) + " " + q(l + bw) + " " + q(u + y) + "Q" + q(l + bw) + " " + q(u + bh) + " " + q(l + x) + " " + q(u + bh) + "Z"; };
    const box = (x: number, y: number, w: number, h: number, r: number): string => "M" + q(x + r) + " " + q(y) + "h" + q(w - 2 * r) + "q" + q(r) + " 0 " + q(r) + " " + q(r) + "v" + q(h - 2 * r) + "q0 " + q(r) + " " + q(-r) + " " + q(r) + "h" + q(2 * r - w) + "q" + q(-r) + " 0 " + q(-r) + " " + q(-r) + "v" + q(2 * r - h) + "q0 " + q(-r) + " " + q(r) + " " + q(-r) + "Z";
    const WOOD = [["#4A3324", "#1D130D"], ["#34363B", "#121316"], ["#5A4632", "#21180F"], ["#3B2A26", "#150E0C"]], holes = sets.map(glass), feet = Array.from(new Set(sets.map((b) => Math.round(b[3] / 40)))).map((k) => Math.max(...sets.filter((b) => Math.round(b[3] / 40) === k).map((b) => b[3] + (b[2] - b[0]) * 0.0825)));
    let s = "<defs><radialGradient id=\"rmg\"><stop offset=\"0\" stop-color=\"#9DB6D8\" stop-opacity=\"0.34\"/><stop offset=\"0.5\" stop-color=\"#7F9AC2\" stop-opacity=\"0.1\"/><stop offset=\"1\" stop-color=\"#7F9AC2\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"rmv\" cx=\"0.5\" cy=\"0.48\" r=\"0.72\"><stop offset=\"0.55\" stop-color=\"#000\" stop-opacity=\"0\"/><stop offset=\"1\" stop-color=\"#000\" stop-opacity=\"0.72\"/></radialGradient><linearGradient id=\"rmr\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#07080B\"/><stop offset=\"0.7\" stop-color=\"#0D0F14\"/><stop offset=\"1\" stop-color=\"#050507\"/></linearGradient><linearGradient id=\"rms\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#FFF\" stop-opacity=\"0.13\"/><stop offset=\"0.32\" stop-color=\"#FFF\" stop-opacity=\"0.02\"/><stop offset=\"0.5\" stop-color=\"#FFF\" stop-opacity=\"0\"/></linearGradient><pattern id=\"rml\" width=\"4\" height=\"2.6\" patternUnits=\"userSpaceOnUse\"><rect width=\"4\" height=\"1.1\" fill=\"#000\" fill-opacity=\"0.2\"/></pattern>" + WOOD.map((c, i) => "<linearGradient id=\"rmw" + i + "\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"" + c[0] + "\"/><stop offset=\"1\" stop-color=\"" + c[1] + "\"/></linearGradient>").join("") + "</defs>";
    s += "<path fill-rule=\"evenodd\" fill=\"url(#rmr)\" d=\"M0 0H960V540H0Z" + holes.join("") + "\"/>";
    /* The light of them on the wall behind, and on the floor. */
    const lit = sets.map((_, i) => Math.max(0, Math.min(1, (at - 0.12 - i * 0.14) / 0.3)));
    let wall = "", cases = "", front = "";
    sets.forEach((b, i) => {
      const [l, u, r, d] = b, w = r - l, h = d - u, cx = (l + r) / 2, cy = (u + d) / 2, e = w * 0.055, side = w * 0.2, x = l - e, cw = w + 2 * e + side, ch = h + 2.5 * e, y = Math.min(...feet.filter((f) => f > d)) - ch, kx = r + e * 0.35 + side / 2, kr = side * 0.2;
      wall += "<ellipse cx=\"" + q(cx) + "\" cy=\"" + q(cy) + "\" rx=\"" + q(w * 1.25) + "\" ry=\"" + q(h * 1.35) + "\" fill=\"url(#rmg)\" fill-opacity=\"" + lit[i].toFixed(2) + "\"/>";
      wall += "<ellipse cx=\"" + q(cx) + "\" cy=\"" + q(Math.min(...feet.filter((f) => f > d)) + 9) + "\" rx=\"" + q(w * 0.85) + "\" ry=\"" + q(w * 0.07) + "\" fill=\"url(#rmg)\" fill-opacity=\"" + (lit[i] * 0.8).toFixed(2) + "\"/>";
      cases += "<path d=\"" + box(x, y + ch - 2, cw, 9, 4) + "\" fill=\"#000\" fill-opacity=\"0.6\"/><path fill-rule=\"evenodd\" d=\"" + box(x, y, cw, ch, w * 0.045) + holes[i] + "\" fill=\"url(#rmw" + (i % 4) + ")\"/><path d=\"" + box(x + 1, y + 1, cw - 2, ch - 2, w * 0.045) + "\" fill=\"none\" stroke=\"#FFF\" stroke-opacity=\"0.1\" stroke-width=\"1.2\"/>";
      cases += [0.2, 0.4].map((k) => "<circle cx=\"" + q(kx) + "\" cy=\"" + q(u + h * k) + "\" r=\"" + q(kr) + "\" fill=\"#0B0B0C\" stroke=\"#A9A08F\" stroke-opacity=\"0.55\" stroke-width=\"1.4\"/><path d=\"M" + q(kx) + " " + q(u + h * k) + "l" + q(kr * (k < 0.3 ? 0.5 : -0.3)) + " " + q(-kr * 0.7) + "\" stroke=\"#D8D2C4\" stroke-opacity=\"0.7\" stroke-width=\"1.4\"/>").join("");
      cases += [0.6, 0.66, 0.72, 0.78, 0.84].map((k) => "<path d=\"M" + q(kx - kr) + " " + q(u + h * k) + "h" + q(kr * 2) + "\" stroke=\"#000\" stroke-opacity=\"0.5\" stroke-width=\"1.6\"/>").join("");
      /* Never quite solid: a picture with nothing to see through is written without transparency, and the encoder drops it when the next has some. */
      front += "<path d=\"" + holes[i] + "\" fill=\"url(#rml)\"/><path d=\"" + holes[i] + "\" fill=\"url(#rmv)\"/><path d=\"" + holes[i] + "\" fill=\"url(#rms)\"/><path d=\"" + holes[i] + "\" fill=\"#06070A\" fill-opacity=\"" + (0.99 * (1 - lit[i])).toFixed(2) + "\" stroke=\"#040404\" stroke-width=\"" + q(Math.max(3, w * 0.018)) + "\"/>";
    });
    /* The shelf each row stands on, its edge catching a little of the light. */
    const shelf = feet.map((f) => "<rect x=\"0\" y=\"" + q(f) + "\" width=\"960\" height=\"13\" fill=\"#0B0C10\"/><rect x=\"0\" y=\"" + q(f) + "\" width=\"960\" height=\"1.2\" fill=\"#8FA6C8\" fill-opacity=\"0.2\"/><rect x=\"0\" y=\"" + q(f + 13) + "\" width=\"960\" height=\"9\" fill=\"#000\" fill-opacity=\"0.5\"/>").join("");
    /* The glow falls on the room and not on the glass: it is cut to everything but. */
    return s + "<clipPath id=\"rmc\"><path clip-rule=\"evenodd\" d=\"M0 0H960V540H0Z" + holes.join("") + "\"/></clipPath><g clip-path=\"url(#rmc)\">" + shelf + wall + "</g>" + cases + front;
  }
  const on = marks.filter((m) => t >= m.at && t < m.till).map(one).join("");
  return on && "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 960 540\" width=\"960\" height=\"540\">" + on + "</svg>";
  function one(m: DrawnMark): string {
    if (m.shape === "window") {
      /* Black, with a hole in it that opens (src/film-frame.ts): it starts and lands gently. Drawn past the frame, so no hair of it is left at an edge. */
      const x = m.rx ? Math.max(0, Math.min(1, (t - m.path[4]) / m.rx)) : 0, e = x * x * x * (x * (x * 6 - 15) + 10), to = (a: number, b: number): string => (Math.round((a + (b - a) * e) * 100) / 100).toString();
      const l = to(m.path[0] * 960, 0), u = to(m.path[1] * 540, 0), r = to(m.path[2] * 960, 960), d = to(m.path[3] * 540, 540);
      return "<path fill-rule=\"evenodd\" fill=\"#000\" d=\"M-4-4H964V544H-4ZM" + l + " " + u + "V" + d + "H" + r + "V" + u + "Z\"/>";
    }
    if (m.shape === "room") return room(m.path, t - m.at);
    if (m.shape === "sweep") return sweep(m.path[0] + (m.path[1] - m.path[0]) * Math.max(0, Math.min(1, (t - m.at) / Math.max(0.01, m.till - m.at))));
  const W = 960, H = 540, n = Math.floor(m.path.length / 3), p = Math.max(0, Math.min(n - 1, (t - m.at) * m.fps)), i = Math.floor(p), j = Math.min(n - 1, i + 1), f = p - i, get = (k: number): number => m.path[i * 3 + k] + (m.path[j * 3 + k] - m.path[i * 3 + k]) * f;
  const x = get(0), y = get(1), z = get(2) / m.path[2], rx = m.rx * z, ry = m.ry * z, r = (v: number): string => (Math.round(v * 10) / 10).toString();
  /* The same grey as a bar that stays put (src/film-montage.ts). */
  if (m.shape === "cover") return "<rect x=\"" + r(x - rx) + "\" y=\"" + r(y - ry) + "\" width=\"" + r(rx * 2) + "\" height=\"" + r(ry * 2) + "\" fill=\"#77777C\"/>";
  if (m.shape === "label") {
    const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), go = (a: number, z: number): number => { const q = Math.max(0, Math.min(1, (t - m.at - a) / (z - a))); return 1 - Math.pow(1 - q, 2.6); };
    /* On its edge, on the side its name is; up, or down where there is no room above; and along under the name. */
    const [s, up] = m.side, ax = x + s * rx, ay = y + up * ry, big = 30, small = 20, wide = Math.max(m.lines[0].length * big * 0.56, (m.lines[1] || "").length * small * 0.54) + 8;
    const ex = Math.max(s > 0 ? 24 : 24 + wide, Math.min(s > 0 ? W - 24 - wide : W - 24, ax + s * 46)), ey = Math.max(big + 26, Math.min(H - 70, ay + up * 44)), fx = ex + s * wide;
    const one = Math.sqrt((ex - ax) * (ex - ax) + (ey - ay) * (ey - ay)), all = one + wide, d = go(0.08, 0.5) * all, a = Math.min(1, d / Math.max(1, one)), b = Math.max(0, d - one), left = Math.min(ex, fx), dot = go(0, 0.16) * 5.5, w = go(0.34, 0.66);
    const path = "M" + r(ax) + " " + r(ay) + "L" + r(ax + (ex - ax) * a) + " " + r(ay + (ey - ay) * a) + (b > 0 ? "L" + r(ex + s * b) + " " + r(ey) : ""), words = (l: string, dy: number, size: number, weight: number, o: number): string => "<text x=\"" + r(left + 2) + "\" y=\"" + r(ey + dy) + "\" font-family=\"" + font + "\" font-size=\"" + size + "\" font-weight=\"" + weight + "\" fill=\"#FFFFFF\" fill-opacity=\"" + o + "\" stroke=\"#000000\" stroke-opacity=\"0.7\" stroke-width=\"5.4\" stroke-linejoin=\"round\" paint-order=\"stroke\">" + esc(l) + "</text>";
    return "<path d=\"" + path + "\" fill=\"none\" stroke=\"#000000\" stroke-opacity=\"0.6\" stroke-width=\"6.4\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"" + path + "\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"2.8\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><circle cx=\"" + r(ax) + "\" cy=\"" + r(ay) + "\" r=\"" + r(dot) + "\" fill=\"#FFFFFF\" stroke=\"#000000\" stroke-opacity=\"0.42\" stroke-width=\"2\"/>" + (w > 0 ? "<g opacity=\"" + (Math.round(w * 100) / 100) + "\">" + words(m.lines[0], -11 + (1 - w) * 8, big, 700, 1) + (m.lines[1] ? words(m.lines[1], 26 - (1 - w) * 6, small, 500, 0.9) : "") + "</g>" : "");
  }
  /* Drawn on in under half a second, quick and then slowing, and its words after it. */
  const e = Math.max(0, Math.min(1, (t - m.at) / 0.42)), d = 1 - Math.pow(1 - e, 2.4), w = Math.max(0, Math.min(1, (t - m.at - 0.24) / 0.2));
  let line = "", head = "", sx = x + m.side[0] * rx * 0.94, sy = y + m.side[1] * ry * 0.34;
  if (m.shape === "circle") {
    /* Once round and a little more, not quite closing on itself, as somebody draws one. */
    const steps = Math.max(2, Math.round(72 * d));
    for (let k = 0; k <= steps; k++) { const a = -1.15 + (k / 72) * Math.PI * 2.16, q = 1 + 0.035 * Math.sin(a * 1.5 + 0.6) + (k / 72) * 0.045; line += (k ? "L" : "M") + r(x + Math.cos(a) * rx * q) + " " + r(y + Math.sin(a) * ry * q); }
  } else {
    /* From beside its words to just short of the thing. */
    const fx = x + m.side[0] * (rx * 0.75 + 92), fy = y + m.side[1] * (ry * 0.7 + 58), tx = x + m.side[0] * rx * 0.78, ty = y + m.side[1] * ry * 0.66, cx = (fx + tx) / 2 + m.side[0] * 6, cy = (fy + ty) / 2 + m.side[1] * 26;
    const on = (q: number): [number, number] => [(1 - q) * (1 - q) * fx + 2 * (1 - q) * q * cx + q * q * tx, (1 - q) * (1 - q) * fy + 2 * (1 - q) * q * cy + q * q * ty];
    for (let k = 0; k <= 24; k++) { const c = on((k / 24) * d); line += (k ? "L" : "M") + r(c[0]) + " " + r(c[1]); }
    if (d > 0.7) { const a = Math.atan2(ty - cy, tx - cx), s = 19 * Math.min(1, (d - 0.7) / 0.25); head = "M" + r(tx - Math.cos(a - 0.52) * s) + " " + r(ty - Math.sin(a - 0.52) * s) + "L" + r(tx) + " " + r(ty) + "L" + r(tx - Math.cos(a + 0.52) * s) + " " + r(ty - Math.sin(a + 0.52) * s); }
    sx = fx; sy = fy;
  }
  const both = line + (d > 0.7 ? head : ""), stroke = "fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"";
  let words = "";
  if (m.lines.length && w > 0) {
    const wide = Math.max(...m.lines.map((l) => l.length)) * 26 * 0.56 + 32, tall = m.lines.length * 33 + 16, gap = m.shape === "circle" ? 16 : 6;
    const left = Math.max(20, Math.min(W - 20 - wide, m.side[0] > 0 ? sx + gap : sx - gap - wide)), top = Math.max(20, Math.min(H - 64 - tall, m.shape === "circle" ? sy - tall / 2 : m.side[1] > 0 ? sy - 6 : sy - tall + 6));
    const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    words = "<g opacity=\"" + r(w) + "\"><rect x=\"" + r(left) + "\" y=\"" + r(top) + "\" width=\"" + r(wide) + "\" height=\"" + tall + "\" rx=\"7\" fill=\"#0B0B0E\" fill-opacity=\"0.88\"/>" + m.lines.map((l, k) => "<text x=\"" + r(left + wide / 2) + "\" y=\"" + r(top + 8 + 33 * k + 25) + "\" text-anchor=\"middle\" font-family=\"" + font + "\" font-size=\"26\" font-weight=\"600\" fill=\"#FFFFFF\">" + esc(l) + "</text>").join("") + "</g>";
  }
  return "<path d=\"" + both + "\" " + stroke + " stroke=\"#000000\" stroke-opacity=\"0.42\" stroke-width=\"9\"/><path d=\"" + both + "\" " + stroke + " stroke=\"#FFFFFF\" stroke-width=\"4.6\"/>" + words;
  }
}

/** A LIGHT SWEEP into a shot (decision 129): over the end of the one before it and the start of it, the cut hidden where it is brightest. */
export const SWEEP_S = { out: 0.2, in: 0.34 } as const;
export const sweepOf = (dur: number, coming: boolean): DrawnMark => { const r2 = (n: number): number => Math.round(n * 100) / 100; return { shape: "sweep", at: coming ? 0 : r2(Math.max(0, dur - SWEEP_S.out)), till: coming ? Math.min(dur, SWEEP_S.in) : dur, fps: 30, path: coming ? [0.5, 1] : [0.12, 0.5], rx: 0, ry: 0, lines: [], side: [1, 1] }; };

/** How a script says one. */
export const markSaid = (m: Mark): string => `[${m.shape}: ${[m.at === "face" ? "the face" : m.at.join(" "), m.text ? `"${m.text}"` : "", m.on ? `on "${m.on}"` : "", m.after ? `after ${m.after} second${m.after === 1 ? "" : "s"}` : "", m.stays ? "stays" : ""].filter(Boolean).join(" | ")}]`;
/** What one does, to finish "it has …". */
export const markSays = (m: Mark): string => `${m.shape === "circle" ? "a ring round" : m.shape === "label" ? "a name on" : "an arrow to"} ${m.at === "face" ? "the face" : "a place in it"}${m.text ? `${m.shape === "label" ? "," : " saying"} “${m.text}”` : ""}`;
