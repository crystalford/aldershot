/**
 * OLD SCREENS IN A DARK ROOM (decision 272). On the owner's list, 1 Jan 2027:
 * a room of screens, old televisions in the dark, and the camera goes into one.
 *
 * It is clips side by side (src/film-montage.ts, `tilesFor`) with the room
 * drawn round them: each plays on the glass of an old set, and the sets come
 * on one after another. Nothing is made up in it: the clips are the clips, and
 * what is drawn is furniture (invariant 8: graphics are code). Going into one
 * is a way across the cut (src/film-cross.ts, "frame"), which already knows
 * where each clip is.
 */
import type { DrawnMark } from "./film-mark.ts";

type Box = [number, number, number, number];
/** How wide each screen is, as a part of the frame, for how many there are on a shelf. A screen is four by three, as they were. */
const WIDE = [0.46, 0.31, 0.212, 0.16];
/** No two stand quite alike: a little across, and a little larger or smaller, the same every time. Their feet are level: they are on a shelf. */
const STANDS: ReadonlyArray<[number, number]> = [[0, 1], [0.002, 0.95], [-0.001, 1.03], [0.002, 0.97], [-0.001, 1.02], [0.002, 0.96], [0, 1.03], [-0.002, 0.98]];

/** Where each of `n` clips is: on one shelf up to three, and on two after that, the longer above. */
export function screensFor(n: number): Box[] {
  const rows = n <= 3 ? [n] : [Math.ceil(n / 2), Math.floor(n / 2)], r4 = (x: number): number => Math.round(x * 1e4) / 1e4, out: Box[] = [];
  rows.forEach((k, row) => {
    const w0 = Math.min(WIDE[Math.max(0, k - 1)] ?? 0.172, rows.length > 1 ? 0.215 : 1), slot = Math.min(0.945 / k, w0 * 1.47), from = 0.5 - (slot * k) / 2, foot = rows.length === 1 ? (k === 1 ? 0.8 : 0.5 + (w0 * 2) / 3) : row ? 0.865 : 0.415;
    for (let i = 0; i < k; i++) {
      const [dx, z] = STANDS[out.length % STANDS.length]!, w = w0 * z, h = (w * 16) / 9 / (4 / 3), cx = from + slot * (i + 0.5) - w0 * 0.1 + dx, d = foot - 0.1 * w * (z - 1);
      out.push([r4(cx - w / 2), r4(d - h), r4(cx + w / 2), r4(d)]);
    }
  });
  return out;
}
/** The room, as it is laid over the clips. */
export const roomMark = (screens: readonly Box[], dur: number): DrawnMark => ({ shape: "room", at: 0, till: dur, fps: 30, path: screens.flat(), rx: 0, ry: 0, lines: [], side: [1, 1] });
