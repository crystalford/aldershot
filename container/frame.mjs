/**
 * THE PART OF A PHOTO THE FILM SHOWS (src/photo-frame.ts, decision 200).
 *
 * A film's frame is wide and most photos of people are tall, and one filling
 * the frame lost its top and its bottom equally: a standing man was his
 * shirt. So the part shown is chosen here, from where the faces are.
 */
export const FRAME = 16 / 9;
/** How near to the film's own shape a photo is before nothing is worth choosing, and how small a face is, beside the largest, before it is somebody in the background. */
export const NEAR = 0.04, BEHIND = 0.25;
/** Where the middle of the faces goes, down the frame, and how much of the frame they may take up and still all be kept. */
export const FACE_AT = 0.42, ROOM = 0.86;
/** With nobody in it, how far down what can't be shown the part starts: what a photo is of is above its middle more often than below. */
export const NOBODY_AT = 0.3;

const r4 = (n) => Math.round(n * 10000) / 10000;
/** Left, top, right and bottom of the part to show, in parts of the photo; or null for one that is the film's shape already. */
export function framed(w, h, faces) {
  if (!(w > 0 && h > 0) || Math.abs(w / h / FRAME - 1) < NEAR) return null;
  const tall = w / h < FRAME, size = tall ? w / FRAME / h : (h * FRAME) / w, a = tall ? 1 : 0;
  const area = (f) => (f[2] - f[0]) * (f[3] - f[1]), most = Math.max(0, ...faces.map(area)), who = faces.filter((f) => area(f) >= most * BEHIND).sort((x, y) => area(y) - area(x));
  let at;
  if (!who.length) at = (1 - size) * (tall ? NOBODY_AT : 0.5);
  else {
    const all = [Math.min(...who.map((f) => f[a])), Math.max(...who.map((f) => f[a + 2]))], one = [who[0][a], who[0][a + 2]], keep = all[1] - all[0] <= size * ROOM ? all : one, mid = (keep[0] + keep[1]) / 2;
    /* A face that fills the frame is shown by its middle; any other has the top of its head in, which the finder's box leaves out. */
    const big = keep[1] - keep[0] > size * 0.6, head = tall && !big ? keep[0] - (one[1] - one[0]) * 0.35 : Infinity;
    at = Math.min(mid - size * (tall && !big ? FACE_AT : 0.5), head);
  }
  at = Math.max(0, Math.min(1 - size, at));
  return (tall ? [0, at, 1, at + size] : [at, 0, at + size, 1]).map(r4);
}
