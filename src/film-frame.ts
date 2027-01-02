/**
 * ONE FRAME FOR A STRETCH OF THE VIDEO (decision 288). Film from 1895, tape
 * from the 1980s and last week's news come in three shapes. Cut together as
 * they come, some fill the screen and some have black down their sides, and
 * nobody chose it. Said once, it holds from there until something else is
 * said:
 *
 *   [frame: window]          all of it in one window on black, 4:3
 *   [frame: window | 16:9]   or that shape, or square, or 20 10 80 90
 *   [frame: whole]           each at its own shape, with nothing cut off
 *   [frame: fill]            each fills the screen, as it does when nobody says
 *   [frame: opens]           the window widens to the whole screen as the shot
 *                            starts, or on a word: [frame: opens | on "now"]
 *
 * The owner's list, 2 Jan 2027, from the opening of Factory Reset: "All the
 * old footage sits in one window of the same shape… When the synth takes over,
 * the window opens to the full screen and stays open."
 *
 * A CLIP IS MADE TO FIT THE WINDOW and not covered up round its edges, so an
 * old film shows all of its picture in one its own shape. What can't be made
 * smaller without undoing what was done to it (a face held still, a jump in, a
 * photo on a table) is seen through the window instead. A card, a drawing and
 * the credits are the video's own and are never framed.
 */
import type { DrawnMark } from "./film-mark.ts";
import type { Box } from "./film-plan.ts";
import type { PlayShot, ReelLook } from "./film-player.ts";

export interface Frame { as: "window" | "whole" | "fill" | "opens"; /** The window, as parts of the screen, where it isn't the usual one. */ box?: Box; /** The word it opens on. */ on?: string }
/** The same with the word found: when it starts to open, in seconds into the shot. */
export interface FrameAt { as: Frame["as"]; box?: Box; from?: number }

/** Windows by the name of their shape, each eight tenths of the screen's height. */
export const WINDOWS = { "4:3": [0.2, 0.1, 0.8, 0.9], "16:9": [0.1, 0.1, 0.9, 0.9], square: [0.275, 0.1, 0.725, 0.9], "9:16": [0.373, 0.05, 0.627, 0.95] } as const satisfies Record<string, Box>;
export const WINDOW: Box = [...WINDOWS["4:3"]];
/** How wide for its height a clip is before it fills the screen when nobody says: an old film does, losing a little off its top and bottom, and one filmed on a phone held upright is seen whole. */
export const FILLS_FROM = 1.2;
/** How long it takes to open. */
export const OPENS_S = 1.8;
const LEAST = 0.15;

const isWindow = (v: unknown): v is Box => Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1) && v[2] - v[0] >= LEAST && v[3] - v[1] >= LEAST;
export function frameOf(v: unknown, letters: number): Frame | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (Object.keys(o).some((k) => k !== "as" && k !== "box" && k !== "on") || !["window", "whole", "fill", "opens"].includes(o.as as string)) return null;
  if (o.box !== undefined && (o.as !== "window" || !isWindow(o.box))) return null;
  if (o.on !== undefined && (o.as !== "opens" || typeof o.on !== "string" || !o.on.trim() || o.on.length > letters)) return null;
  return { as: o.as as Frame["as"], ...(o.box ? { box: [...o.box] as Box } : {}), ...(o.on ? { on: o.on as string } : {}) };
}

/** What a script says after "frame:", or what is wrong with it. */
export function readFrame(body: string, letters: number): Frame | { problem: string } {
  const [head = "", ...rest] = body.split("|").map((x) => x.trim()).filter(Boolean), as = ({ window: "window", whole: "whole", "its own shape": "whole", fill: "fill", full: "fill", opens: "opens", open: "opens" } as Record<string, Frame["as"]>)[head.toLowerCase()];
  const no = { problem: `[frame: ${body.trim().slice(0, 60)}] isn’t one of the four there are: window, whole, fill, or opens. A window can have a shape after it: [frame: window | 16:9], square, or its left, top, right and bottom in hundredths of the screen, like 20 10 80 90.` };
  if (!as || rest.length > 1) return no;
  const more = rest[0];
  if (!more) return { as };
  if (as === "opens") { const on = more.replace(/^on\s+/i, "").replace(/^["“”']+|["“”']+$/g, "").trim(); return on && on.length <= letters ? { as, on } : no; }
  const named = (WINDOWS as Record<string, readonly number[]>)[more.toLowerCase()], told = /^\d{1,3}(?:\s+\d{1,3}){3}$/.test(more) ? more.split(/\s+/).map((n) => Number(n) / 100) : null, box = named ?? told;
  return as === "window" && isWindow(box) ? { as, ...(more === "4:3" ? {} : { box: [...box] as Box }) } : no;
}
export const frameSaid = (f: Frame): string => {
  const name = f.box && Object.entries(WINDOWS).find(([, b]) => b.every((n, k) => Math.abs(n - f.box![k]!) < 1e-6))?.[0];
  return `[frame: ${[f.as, f.box ? name ?? f.box.map((n) => Math.round(n * 100)).join(" ") : "", f.on ? `on "${f.on}"` : ""].filter(Boolean).join(" | ")}]`;
};
export const frameSays = (f: Frame): string => ({ window: "the footage is in a window from here on", whole: "every clip is at its own shape from here on", fill: "the footage fills the screen from here on", opens: `the window opens to the whole screen${f.on ? ` on “${f.on}”` : ""}` })[f.as];

/** Black round a window, and the window opening from `from` seconds over `secs`. With no `secs` it stays as it is. */
export const windowMark = (box: Box, dur: number, from = 0, secs = 0): DrawnMark => ({ shape: "window", at: 0, till: secs ? Math.min(dur, from + secs) : dur, fps: 30, path: [...box, from], rx: secs, ry: 0, lines: [], side: [1, 1] });

/** Nothing has been done to how it is framed but a slow push, which is left out in a window. */
const plain = (v: ReelLook | undefined): boolean => !v || (!v.hold && !v.closer?.length && !v.drain && !v.place);
const held = (v: ReelLook | undefined): ReelLook => ({ ...(v ?? { box: [0, 0, 1, 1] }), push: 0 });

/** Every shot in the frame the script last asked for. */
export function framed(shots: readonly PlayShot[]): PlayShot[] {
  let now: FrameAt = { as: "fill" };
  return shots.map((s) => {
    const { frame: asked, ...shot } = s, was = now;
    if (asked) now = asked.as === "opens" ? { as: "fill" } : asked;
    const films = Boolean(shot.clip || shot.montage || (shot.look === "picture" && shot.image)) && !shot.scene && !shot.montage?.together;
    if (!films) return shot;
    const through = (m: DrawnMark): PlayShot => ({ ...shot, marks: [m, ...(shot.marks ?? [])] });
    if (asked?.as === "opens") {
      const from = Math.max(0, Math.min(asked.from ?? 0, shot.dur - 0.3));
      return through(windowMark(was.as === "window" ? was.box ?? WINDOW : WINDOW, shot.dur, from, Math.min(OPENS_S, shot.dur - from)));
    }
    if (now.as === "fill") return shot;
    const box = now.box ?? WINDOW, as = now.as, put = (v: ReelLook | undefined): ReelLook => (as === "whole" ? { ...held(v), fit: true } : { ...held(v), place: box, cut: true });
    if (shot.clip && plain(shot.clip.view) && !shot.cutout) return { ...shot, clip: { ...shot.clip, view: put(shot.clip.view) } };
    if (shot.montage && !shot.montage.join && shot.montage.cuts.every((c) => c.video && plain(c.view) && !c.place)) return { ...shot, montage: { ...shot.montage, cuts: shot.montage.cuts.map((c) => ({ ...c, view: put(c.view) })) } };
    return as === "window" ? through(windowMark(box, shot.dur)) : shot;
  });
}

/** Where a picture goes on a 16:9 screen so that all of it is seen: as large as it can be, in the middle. Written into the player as it stands, and the encoder's is the same sum. */
export function fitPlace(box: readonly number[], file: number): [number, number, number, number] {
  const a = ((box[2]! - box[0]!) * file) / (box[3]! - box[1]!) / (16 / 9), w = Math.min(1, a), h = Math.min(1, 1 / a);
  return [(1 - w) / 2, (1 - h) / 2, (1 + w) / 2, (1 + h) / 2];
}
