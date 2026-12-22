/**
 * A PHOTO ON A TABLE — a real picture filmed the way a documentary films one:
 * lying a little away from the camera, lit from above, the camera drifting
 * over it, sharp where it is looking and softer toward the far edge, with
 * dust in the light.
 *
 * WHERE IT COMES FROM. design/look/ is the piece the owner called "almost
 * like amazing quality": NASA's own photographs, on a plane, through a lens.
 * What made it look like a film was this, on real pictures. A flat picture
 * slowly enlarged is a slideshow however good the picture is.
 *
 * ONE ENGINE, EVERYWHERE, like the globe (src/globe.ts) and the still with
 * depth (src/depth-move.ts): the page is sent this function's own source and
 * draws each moment into a canvas; the encoder is sent the same source and
 * draws each frame of the file with it. So it closes over nothing — no
 * constant, helper or import from outside its braces.
 *
 * WHAT IT NEVER DOES. Show the photo's edge: the table is found again for
 * every moment, and moved or brought closer until all four corners of the
 * frame are on the picture (`placeAt`). Change what the photo shows: it is
 * tilted, lit and softened, and nothing is drawn into it but the dust.
 */

export interface TablePicture {
  w: number;
  h: number;
  /** RGBA, row by row from the top left: what a canvas's ImageData holds. */
  data: Uint8Array | Uint8ClampedArray;
}

export function tableEngine() {
  const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
  const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  /** How far the lens is from the table when it is one frame-width across. */
  const LENS = 1.75;

  /** A hand on the camera: slow, small, never the same twice in a shot. */
  const hand = (t: number, k: number): number => Math.sin(t * 0.83 + k * 2.1) * 0.5 + Math.sin(t * 1.71 + k * 4.7) * 0.3 + Math.sin(t * 3.1 + k) * 0.12;

  /**
   * Where the table is, `lt` seconds into a shot `d` long, for a picture
   * `asp` times as wide as it is high in a frame `shape` times as wide as it
   * is high: a line in homogeneous form, so that a point of the frame, from
   * −1 to 1 across and `sy` down, is at (n/w, m/w) of the picture.
   */
  function placeAt(asp: number, shape: number, lt: number, d: number, px: number, py: number): { m: number[]; far: number[]; lens: number; focus: number } {
    const u = clamp01(lt / Math.max(1, d)), e = u * u * (3 - 2 * u);
    const pitch = mix(-0.3, -0.17, e), yaw = mix(0.17, -0.05, e), roll = mix(0.022, -0.008, e) + hand(lt, 3) * 0.0016;
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
    /* A ray for a point of the frame, turned by roll, then pitch, then yaw: each of its three parts is a line in x and y. */
    const rx = [cr, -sr, 0], ry = [sr, cr, 0], rz = [0, 0, LENS];
    const ay = ry.map((v, i) => v * cp - rz[i] * sp), az = ry.map((v, i) => v * sp + rz[i] * cp);
    const bx = rx.map((v, i) => v * cy + az[i] * sy), bz = rx.map((v, i) => -v * sy + az[i] * cy);
    const f = [cp * sy, -sp, cp * cy];
    const o = [-f[0] * LENS, -f[1] * LENS, -f[2] * LENS];
    /* The table is z = 0: a ray meets it at t = −o.z / z, and there x and y are lines over the same z. */
    const X = bx.map((v, i) => o[0] * bz[i] - o[2] * v), Y = ay.map((v, i) => o[1] * bz[i] - o[2] * v);
    /* How wide a piece of the picture the frame takes in, as large as fits: the corners are asked at one, and it is brought in from there. */
    const at = (L: number[], x: number, y: number): number => L[0] * x + L[1] * y + L[2];
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const cx of [-1, 1]) for (const c of [-1, 1]) {
      const z = at(bz, cx, c / shape), gx = at(X, cx, c / shape) / z / 2, gy = (-at(Y, cx, c / shape) / z / 2) * asp;
      x0 = Math.min(x0, gx); x1 = Math.max(x1, gx); y0 = Math.min(y0, gy); y1 = Math.max(y1, gy);
    }
    const most = Math.min(1 / (x1 - x0), 1 / (y1 - y0)) * 0.985;
    const span = most * mix(0.94, 0.8, e);
    /* The middle of the frame goes toward the point it was aimed at, and is held where the corners stay on the picture. */
    const hold = (v: number, lo: number, hi: number): number => Math.max(-lo * span + 0.004, Math.min(1 - hi * span - 0.004, v));
    const mx = hold(mix(0.5 + (0.5 - px) * 0.25, px, 0.35 + 0.65 * e) + hand(lt, 1) * 0.004 * span, x0, x1);
    const my = hold(mix(0.5 + (0.5 - py) * 0.25, py, 0.35 + 0.65 * e) + hand(lt, 2) * 0.005 * span, y0, y1);
    /* All of it over the one z: u = (mx·z + X·span/2) / z. */
    const nx = X.map((v, i) => mx * bz[i] + (v * span) / 2), ny = Y.map((v, i) => my * bz[i] - (v * span * asp) / 2);
    /* Sharp at the point itself, wherever in the frame it is: how far along the lens it lies, where the middle of the table is 1. It is found in the first second, the way a hand on a lens finds it. */
    const near = 1 + (((px - mx) * 2 * f[0]) / span - ((py - my) * 2 * f[1]) / (span * asp)) / LENS, s = clamp01(lt / 1.1);
    return { m: [...nx, ...ny], far: bz, lens: f[2] * LENS, focus: near + 0.07 * (1 - s * s * (3 - 2 * s)) };
  }

  /** A picture no larger than twice what is asked of it: halved, each point the middle of four, until it is. Drawn from full size, a big photograph's detail crawls as it moves. */
  const sizes = new WeakMap<object, Map<number, TablePicture>>();
  function sized(tex: TablePicture, want: number): TablePicture {
    let had = sizes.get(tex);
    if (!had) sizes.set(tex, (had = new Map()));
    const kept = had.get(want);
    if (kept) return kept;
    let p = tex;
    while (p.w > want * 1.7 && p.w > 4 && p.h > 4) {
      const w = p.w >> 1, h = p.h >> 1, s = p.data, out = new Uint8ClampedArray(w * h * 4), row = p.w * 4;
      for (let y = 0, o = 0; y < h; y++) for (let x = 0, i = y * 2 * row; x < w; x++, i += 8, o += 4) {
        out[o] = (s[i] + s[i + 4] + s[i + row] + s[i + row + 4]) / 4;
        out[o + 1] = (s[i + 1] + s[i + 5] + s[i + row + 1] + s[i + row + 5]) / 4;
        out[o + 2] = (s[i + 2] + s[i + 6] + s[i + row + 2] + s[i + row + 6]) / 4;
        out[o + 3] = 255;
      }
      p = { w, h, data: out };
    }
    had.set(want, p);
    return p;
  }

  /** The picture and three softer copies, each blurred from the one before. Made once. */
  const softs = new WeakMap<object, Array<Uint8ClampedArray | Uint8Array>>();
  function softOf(tex: TablePicture): Array<Uint8ClampedArray | Uint8Array> {
    const had = softs.get(tex);
    if (had) return had;
    const w = tex.w, h = tex.h, n = w * h;
    const levels: Array<Uint8ClampedArray | Uint8Array> = [tex.data];
    const a = new Float32Array(n), b = new Float32Array(n);
    let from: Uint8ClampedArray | Uint8Array = tex.data;
    for (const part of [0.0022, 0.0045, 0.009]) {
      const r = Math.max(1, Math.round(w * part)), k = 2 * r + 1, lv = new Uint8ClampedArray(n * 4);
      for (let c = 0; c < 3; c++) {
        for (let i = 0; i < n; i++) a[i] = from[i * 4 + c];
        /* Twice over, across and down: a box blurred twice is close to round. */
        for (let pass = 0; pass < 2; pass++) {
          for (let y = 0; y < h; y++) {
            let s = 0;
            for (let q = -r; q <= r; q++) s += a[y * w + Math.min(w - 1, Math.max(0, q))];
            for (let x = 0; x < w; x++) { b[y * w + x] = s / k; s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)]; }
          }
          for (let x = 0; x < w; x++) {
            let s = 0;
            for (let q = -r; q <= r; q++) s += b[Math.min(h - 1, Math.max(0, q)) * w + x];
            for (let y = 0; y < h; y++) { a[y * w + x] = s / k; s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; }
          }
        }
        for (let i = 0; i < n; i++) lv[i * 4 + c] = a[i];
      }
      levels.push(lv);
      from = lv;
    }
    softs.set(tex, levels);
    return levels;
  }

  /** The dust: where each speck is, how large and how bright, worked out from its number and the moment and nothing else. */
  function dustAt(k: number, lt: number): { x: number; y: number; r: number; a: number } {
    const n = (j: number): number => { const v = Math.sin(k * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
    const near = 0.4 + n(3) * 1.6;
    const wrap = (v: number): number => v - Math.floor(v);
    return {
      x: wrap(n(1) + (lt * 0.012 * near + hand(lt * 0.4, k) * 0.012) / 1.3) * 1.3 - 0.15,
      y: wrap(n(2) - (lt * 0.009 * near) / 1.3) * 1.3 - 0.15,
      r: 0.0016 + near * near * 0.0024,
      a: (0.03 + 0.1 * n(4)) * (0.6 + 0.4 * Math.sin(lt * 1.3 + n(4) * 20)),
    };
  }
  const DUST = 34;

  /**
   * One moment of the photo, `lt` seconds into a shot `d` seconds long, as
   * RGBA for a frame `W` by `H`, lit and sharp at the point (`x`, `y`) of the
   * picture. `out`, when given, is filled and returned.
   */
  function frame(tex: TablePicture, W: number, H: number, lt: number, d: number, at: { x: number; y: number }, out?: Uint8ClampedArray): Uint8ClampedArray {
    const px = out && out.length === W * H * 4 ? out : new Uint8ClampedArray(W * H * 4);
    const pic = sized(tex, W), tw = pic.w, th = pic.h, asp = tw / th;
    const { m, far, lens, focus } = placeAt(asp, W / H, lt, d, at.x, at.y);
    const lv = softOf(pic), top = lv.length - 1;
    const u = clamp01(lt / Math.max(1, d));
    /* The light is over the point, and crosses it a little as the shot goes. */
    const lx = at.x + mix(-0.07, 0.05, u), ly = at.y + mix(-0.05, 0.02, u);
    for (let Y = 0, o = 0; Y < H; Y++) {
      const sy = -((Y + 0.5) / H * 2 - 1) * (H / W);
      const n0 = m[1] * sy + m[2], m0 = m[4] * sy + m[5], z0 = far[1] * sy + far[2];
      for (let X = 0; X < W; X++, o += 4) {
        const sx = (X + 0.5) / W * 2 - 1;
        const z = far[0] * sx + z0, tu = (m[0] * sx + n0) / z, tv = (m[3] * sx + m0) / z;
        let fx = tu * tw - 0.5, fy = tv * th - 0.5;
        fx = fx < 0 ? 0 : fx > tw - 1 ? tw - 1 : fx;
        fy = fy < 0 ? 0 : fy > th - 1 ? th - 1 : fy;
        const x0 = fx | 0, x1 = x0 + 1 < tw ? x0 + 1 : x0, y0 = fy | 0, y1 = y0 + 1 < th ? y0 + 1 : y0, ax = fx - x0, ay = fy - y0;
        const p00 = (y0 * tw + x0) * 4, p10 = (y0 * tw + x1) * 4, p01 = (y1 * tw + x0) * 4, p11 = (y1 * tw + x1) * 4;
        const w11 = ax * ay, w10 = ax - w11, w01 = ay - w11, w00 = 1 - ax - w01;
        /* How far this piece of the table is from the lens against what it is focused on: soft beyond a little. */
        const off = lens / z / focus - 1;
        let s = ((off < 0 ? -off : off) - 0.05) * 14;
        s = s < 0 ? 0 : s > top ? top : s;
        const l0 = s | 0, al = s - l0, A = lv[l0];
        let r = A[p00] * w00 + A[p10] * w10 + A[p01] * w01 + A[p11] * w11;
        let g = A[p00 + 1] * w00 + A[p10 + 1] * w10 + A[p01 + 1] * w01 + A[p11 + 1] * w11;
        let b = A[p00 + 2] * w00 + A[p10 + 2] * w10 + A[p01 + 2] * w01 + A[p11 + 2] * w11;
        if (al > 0.02) {
          const B = lv[l0 < top ? l0 + 1 : l0];
          r += (B[p00] * w00 + B[p10] * w10 + B[p01] * w01 + B[p11] * w11 - r) * al;
          g += (B[p00 + 1] * w00 + B[p10 + 1] * w10 + B[p01 + 1] * w01 + B[p11 + 1] * w11 - g) * al;
          b += (B[p00 + 2] * w00 + B[p10 + 2] * w10 + B[p01 + 2] * w01 + B[p11 + 2] * w11 - b) * al;
        }
        const dx = tu - lx, dy = (tv - ly) / asp, q = 1 + (dx * dx + dy * dy) * 3.1, k = 0.4 + 0.66 / (q * q);
        px[o] = r * k; px[o + 1] = g * k; px[o + 2] = b * (k + (1 - k) * 0.05); px[o + 3] = 255;
      }
    }
    for (let k = 0; k < DUST; k++) {
      const s = dustAt(k, lt), cx = s.x * W, cy = s.y * H, R = Math.max(1.2, s.r * W);
      for (let y = Math.max(0, Math.ceil(cy - R)); y <= Math.min(H - 1, cy + R); y++) for (let x = Math.max(0, Math.ceil(cx - R)); x <= Math.min(W - 1, cx + R); x++) {
        const q = Math.hypot(x - cx, y - cy) / R;
        if (q >= 1) continue;
        const add = 255 * s.a * (q < 0.7 ? 1 : (1 - q) / 0.3), o = (y * W + x) * 4;
        px[o] += add; px[o + 1] += add * 0.9; px[o + 2] += add * 0.84;
      }
    }
    return px;
  }

  return { frame, placeAt, dustAt, sized };
}

/** The engine, for the server's own use (tests, and anything that needs a frame here). */
export const TABLE = tableEngine();

/** The size the page draws a photo at: the depth engine's reason, and its size. */
export const TABLE_PAGE = { w: 640, h: 360 } as const;
