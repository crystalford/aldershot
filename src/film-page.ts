/**
 * A REAL PAGE, AND THE WORDS ON IT (decision 203): the page seen whole, then
 * the camera goes in to the words being talked about, the rest of the page
 * goes dim, and a light runs along each line as it is said.
 *
 * WHY. The owner's list after the first film made the way a customer makes
 * one asked for real documents. A page could already be a shot ("Read it"):
 * somebody clicked near a line and got a band a sixth of the frame tall with a
 * small move, on a page cut to the film's shape. Where the words are is now
 * read off the page itself (container/page.mjs), so the move can go all the
 * way in and land on them.
 *
 * ONE FUNCTION, EVERYWHERE, like a montage's marks (src/film-montage.ts): the
 * page's player runs it and the encoder is sent its source, so it closes over
 * nothing.
 */
export type PageLine = [number, number, number, number];
/** A page as the marks are drawn from it. `w` and `h` are the photo's own; the lines are in parts of it; `from` and `till` are when the words are said, in seconds into the shot. */
export interface PageShot { image: string; w: number; h: number; lines: PageLine[]; from: number; till: number; dur: number }

export function pageMarks(m: PageShot, lt: number): string {
  const W = 960, H = 540, n = (v: number) => (Math.round(v * 100) / 100).toString();
  const lines = m.lines, l = Math.min(...lines.map((b) => b[0])) * m.w, t = Math.min(...lines.map((b) => b[1])) * m.h, r = Math.max(...lines.map((b) => b[2])) * m.w, b = Math.max(...lines.map((x) => x[3])) * m.h;
  /* The whole of it, with a little room; and the words, as wide as reads on a phone, without going in past what the photo has in it. */
  const all = Math.min(W / m.w, H / m.h) * 0.94, one = Math.max(...lines.map((x) => (x[3] - x[1]) * m.h));
  const near = Math.max(all, Math.min((W * 0.8) / Math.max(1, r - l), (H * 0.46) / Math.max(1, b - t), 58 / Math.max(1, one), 1.6));
  /* Seen whole for a moment, then in, and there by the time the words are said. */
  const starts = Math.min(0.7, m.dur * 0.12), there = Math.max(starts + 0.9, Math.min(m.from > starts + 1 ? m.from + 0.1 : 2.6, m.dur * 0.55)), u = Math.max(0, Math.min(1, (lt - starts) / (there - starts))), e = u * u * u * (u * (u * 6 - 15) + 10);
  const s = all * Math.pow(near / all, e), k = near > all * 1.001 ? (s - all) / (near - all) : e;
  /* A slow breath in once it is there, so nothing ever stands still. */
  const on = s * (1 + 0.035 * Math.max(0, Math.min(1, (lt - there) / Math.max(1, m.dur - there))));
  const cx = m.w / 2 + ((l + r) / 2 - m.w / 2) * (k ? Math.min(1, (near / Math.max(1e-6, s)) * k) : 0), cy = m.h / 2 + ((t + b) / 2 - m.h / 2) * (k ? Math.min(1, (near / Math.max(1e-6, s)) * k) : 0);
  const x = (v: number) => W / 2 + (v - cx) * on, y = (v: number) => H / 2 + (v - cy) * on;
  const out = ['<rect width="960" height="540" fill="#0B0B0E"/>', '<image href="' + m.image.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '" x="' + n(x(0)) + '" y="' + n(y(0)) + '" width="' + n(m.w * on) + '" height="' + n(m.h * on) + '" preserveAspectRatio="none"/>'];
  /* The rest goes dim as it arrives, around each line and not in one box over them all. */
  const dim = 0.62 * Math.max(0, Math.min(1, (e - 0.45) / 0.55)), pad = one * on * 0.32, holes = lines.map((q) => [x(q[0] * m.w) - pad * 1.4, y(q[1] * m.h) - pad, x(q[2] * m.w) + pad * 1.4, y(q[3] * m.h) + pad]);
  if (dim > 0.004) out.push('<mask id="aldpage"><rect width="960" height="540" fill="#fff"/>' + holes.map((q) => '<rect x="' + n(q[0]) + '" y="' + n(q[1]) + '" width="' + n(q[2] - q[0]) + '" height="' + n(q[3] - q[1]) + '" rx="' + n(pad * 0.5) + '" fill="#000"/>').join("") + '</mask><rect width="960" height="540" fill="#000" opacity="' + n(dim) + '" mask="url(#aldpage)"/>');
  /* The light along them: each line for as long as its share of the words, starting where they are said. */
  const wide = lines.map((q) => q[2] - q[0]), sum = wide.reduce((a, q) => a + q, 0), a0 = Math.max(there - 0.15, m.from), a1 = Math.max(a0 + 0.8, m.till), said = Math.max(0, Math.min(1, (lt - a0) / (a1 - a0))) * sum;
  let done = 0;
  lines.forEach((q, i) => {
    const part = Math.max(0, Math.min(1, (said - done) / Math.max(1e-6, wide[i])));
    done += wide[i];
    if (part > 0) out.push('<rect x="' + n(holes[i][0]) + '" y="' + n(holes[i][1]) + '" width="' + n((holes[i][2] - holes[i][0]) * part) + '" height="' + n(holes[i][3] - holes[i][1]) + '" rx="' + n(pad * 0.5) + '" fill="#5F8FF0" opacity="0.34"/>');
  });
  return out.join("");
}
