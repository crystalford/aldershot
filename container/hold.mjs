/**
 * FACE LOCK, DRAWN BY THE ENCODER (src/face-lock.ts, decision 114).
 *
 * The Worker says which part of a clip's picture is shown at each reading,
 * fifteen a second, and the page draws the part between two readings between
 * them. This is the same for ffmpeg, whose crop moves in whole pixels: a face
 * held with it shivers. So the clip is cropped once, to all it will ever
 * show, brought to the size it is shown at, and then slid under the frame
 * between pixels by `perspective`, which reads four corners afresh for every
 * frame. The slide is written as a line with a bend at each reading that
 * needs one.
 */
const num = (n) => typeof n === "number" && Number.isFinite(n);

/** The framing as sent, or null for anything that isn't one. */
export function readHold(k) {
  if (!k || !num(k.w) || !num(k.h) || !num(k.fps) || !num(k.from) || k.w <= 0 || k.h <= 0 || k.w > 1.001 || k.h > 1.001 || k.fps < 1 || k.fps > 60) return null;
  if (!Array.isArray(k.at) || k.at.length < 2 || k.at.length % 2 || k.at.length > 20000 || !k.at.every((n) => num(n) && n >= -0.001 && n <= 1.001)) return null;
  /* One that goes in and out says how much of itself it shows at each reading (src/screen-zoom.ts). */
  if (k.z !== undefined && !(Array.isArray(k.z) && k.z.length === k.at.length / 2 && k.z.every((n) => num(n) && n >= 0.2 && n <= 1.001))) return null;
  return k;
}

/** The fewest of a line's points that keep it within `near` of all of them. */
function bends(ps, near) {
  const keep = new Set([0, ps.length - 1]), todo = [[0, ps.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop();
    let worst = near, at = -1;
    for (let i = a + 1; i < b; i++) {
      const f = (ps[i][0] - ps[a][0]) / (ps[b][0] - ps[a][0]), off = Math.max(...ps[i].slice(1).map((v, k) => Math.abs(v - (ps[a][k + 1] + (ps[b][k + 1] - ps[a][k + 1]) * f))));
      if (off > worst) { worst = off; at = i; }
    }
    if (at > 0) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return [...keep].sort((a, b) => a - b).map((i) => ps[i]);
}

/** A bent line as ffmpeg reads one, in frames from the first, which its `on` calls 1: called 0, a head that turns quickly was a frame out, seven pixels of it (measured, 27 Dec). */
function line(ps, k) {
  let out = ps[0][k].toFixed(3), was = 0;
  for (let i = 0; i + 1 < ps.length; i++) {
    const slope = (ps[i + 1][k] - ps[i][k]) / (ps[i + 1][0] - ps[i][0]);
    if (Math.abs(slope - was) > 1e-6) out += `${slope - was < 0 ? "-" : "+"}${Math.abs(slope - was).toFixed(6)}*max(0,on-${(ps[i][0] + 1).toFixed(2)})`;
    was = slope;
  }
  return Math.abs(was) > 1e-6 && ps.length > 1 ? `${out}${was < 0 ? "+" : "-"}${Math.abs(was).toFixed(6)}*max(0,on-${(ps.at(-1)[0] + 1).toFixed(2)})` : out;
}

/**
 * The two halves of the filter for a clip `file` pixels large, shown `w` by
 * `h`, that comes in `start` seconds into its file and is on for `secs`:
 * `first` goes before the frames are laid at thirty a second, `then` after.
 */
export function holdFilter(raw, file, { w, h, start, secs, rate = 1 }) {
  const k = readHold(raw);
  if (!k || !file || !(file.w > 0) || !(file.h > 0)) return null;
  const n = k.at.length / 2, at = (s) => { const p = Math.max(0, Math.min(n - 1, (s - k.from) * k.fps)), i = Math.min(n - 1, Math.floor(p)), j = Math.min(n - 1, i + 1), f = p - i; return [k.at[i * 2] + (k.at[j * 2] - k.at[i * 2]) * f, k.at[i * 2 + 1] + (k.at[j * 2 + 1] - k.at[i * 2 + 1]) * f]; };
  /* Every reading the shot is on for, and its two ends, as [frame, left, top]. */
  const frames = Math.max(1, Math.round(secs * 30)), when = [0, frames];
  for (let i = 0; i < n; i++) { const f = ((k.from + i / k.fps - start) / rate) * 30; if (f > 0.01 && f < frames - 0.01) when.push(f); }
  const pts = when.sort((a, b) => a - b).map((f) => [f, ...at(start + (f / 30) * rate)]);
  if (k.z) {
    /* IN AND OUT. The whole picture is brought to a size, once, and the corners read from it close in and open out. Larger than the frame by as much as the recording has to give, up to half again, so going in finds real detail; more would shimmer when all of it is shown. */
    const zAt = (s) => { const p = Math.max(0, Math.min(n - 1, (s - k.from) * k.fps)), i = Math.min(n - 1, Math.floor(p)), j = Math.min(n - 1, i + 1); return k.z[i] + (k.z[j] - k.z[i]) * (p - i); };
    const more = Math.max(1, Math.min(1.5, (k.w * file.w) / w)), W = Math.max(w, 2 * Math.ceil((w * more) / k.w / 2)), H = Math.max(h, 2 * Math.ceil((h * more) / k.h / 2));
    if (W > w * 4 || H > h * 4) return null;
    const b = bends(pts.map(([f, l, t]) => { const z = zAt(start + (f / 30) * rate); return [f, l * W, t * H, more * z * W]; }), 0.2), x = line(b, 1), y = line(b, 2), q = line(b, 3);
    return {
      first: `scale=${W}:${H}:flags=lanczos,setsar=1`,
      then: `,perspective=x0='${x}':y0='${y}':x1='${x}+${q}':y1='${y}':x2='${x}':y2='${y}+(${q})*${(H / W).toFixed(8)}':x3='${x}+${q}':y3='${y}+(${q})*${(H / W).toFixed(8)}':sense=source:eval=frame:interpolation=cubic,crop=${w}:${h}:0:0`,
    };
  }
  const even = (x) => Math.max(2, Math.floor(x / 2) * 2), least = (i) => Math.min(...pts.map((p) => p[i])), most = (i) => Math.max(...pts.map((p) => p[i]));
  const cx = Math.max(0, Math.floor((least(1) * file.w) / 2) * 2), cy = Math.max(0, Math.floor((least(2) * file.h) / 2) * 2);
  const cw = Math.min(even(file.w - cx), Math.ceil(((most(1) + k.w) * file.w - cx) / 2) * 2), ch = Math.min(even(file.h - cy), Math.ceil(((most(2) + k.h) * file.h - cy) / 2) * 2);
  /* As large as it is shown: the part that fills the frame fills it exactly. */
  const sx = w / (k.w * file.w), sy = h / (k.h * file.h), W = Math.max(w, Math.ceil((cw * sx) / 2) * 2), H = Math.max(h, Math.ceil((ch * sy) / 2) * 2);
  if (W > w * 4 || H > h * 4) return null;
  const px = pts.map(([f, l, t]) => [f, Math.max(0, Math.min(W - w, ((l * file.w - cx) * W) / cw)), Math.max(0, Math.min(H - h, ((t * file.h - cy) * H) / ch))]);
  const b = bends(px, 0.2), x = line(b, 1), y = line(b, 2);
  return {
    first: `crop=${cw}:${ch}:${cx}:${cy},scale=${W}:${H}:flags=lanczos,setsar=1`,
    then: `,perspective=x0='${x}':y0='${y}':x1='W+${x}':y1='${y}':x2='${x}':y2='H+${y}':x3='W+${x}':y3='H+${y}':sense=source:eval=frame:interpolation=cubic,crop=${w}:${h}:0:0`,
  };
}
