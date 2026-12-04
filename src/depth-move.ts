/**
 * A STILL WITH DEPTH — two camera moves a flat picture can't make, drawn in
 * code from a generated still and one grey picture of how deep it is.
 *
 * Decision 46: a generated picture moves by code, cheapest first. The camera
 * on a flat still pushes and drifts (`stillMove`, src/film-player.ts). The
 * render machine can also read which parts of a still are near and which are
 * far (container/depth.py), once, into a small grey picture: white is near.
 * With that, code makes the two moves here, and no model is asked again.
 *
 *   parallax   the camera slides sideways, a little closer than the still.
 *              What is near moves one way and what is far the other, so the
 *              picture opens up as if it had room in it.
 *   rack       a rack focus. The shot opens sharp on the other end of the
 *              picture's depth, soft where it is going; the focus then pulls
 *              to the point the person chose (the middle unless they say)
 *              and holds there.
 *
 * ONE ENGINE, EVERYWHERE, like the globe (src/globe.ts): the page is sent
 * this function's own source and draws each moment into a canvas; the
 * encoder is sent the same source and draws each frame of the file with it.
 * So it closes over nothing — no constant, helper or import from outside
 * its braces.
 *
 * WHAT PARALLAX CAN'T DO. Nothing is behind the near thing: the picture is
 * one layer, so when the near thing moves aside, what shows beside it is the
 * background stretched. The move is kept small (a little over four
 * hundredths of the frame's width, end to end, between nearest and farthest) and the near
 * thing's outline is widened a little before it moves, so the stretch falls
 * on the background beside it rather than on its own edge (`depthOf`). Layers — the
 * near thing and what is behind it as two pictures — are the next step.
 */

export interface DepthPicture {
  w: number;
  h: number;
  /** RGBA, row by row from the top left: what a canvas's ImageData holds. For a depth picture, red is how near: 255 nearest. */
  data: Uint8Array | Uint8ClampedArray;
}

export interface DepthCamera {
  move: string;
  /** For a rack focus: the point the focus lands on, as fractions of the picture. */
  x: number;
  y: number;
}

export function depthEngine() {
  const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

  /** Where the camera is in its slide, `lt` seconds into a shot `d` long: from −1 to 1, at an even pace, like the still's drifts. */
  function slideAt(lt: number, d: number): number {
    return 2 * clamp01(lt / Math.max(1, d)) - 1;
  }

  /** How far a rack focus has pulled: nothing for the first fifth of the shot, all the way by two thirds, easing at both ends. */
  function pullAt(lt: number, d: number): number {
    const w = clamp01((clamp01(lt / Math.max(1, d)) - 0.2) / 0.45);
    return w * w * (3 - 2 * w);
  }

  /** A box blur of one channel plane, `r` pixels each way, edges held. `tmp` is the same size. */
  function box(src: Float32Array, dst: Float32Array, tmp: Float32Array, w: number, h: number, r: number): void {
    const n = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let s = 0;
      for (let k = -r; k <= r; k++) s += src[row + Math.min(w - 1, Math.max(0, k))];
      for (let x = 0; x < w; x++) {
        tmp[row + x] = s / n;
        s += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += tmp[Math.min(h - 1, Math.max(0, k)) * w + x];
      for (let y = 0; y < h; y++) {
        dst[y * w + x] = s / n;
        s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
  }

  /**
   * How near every point of a depth picture is, 0 to 1, read out once, with
   * every near thing's outline widened and then softened — twice, for the
   * two moves.
   *
   * FOR PARALLAX (`slide`) the slope beside a near thing has to be gentle
   * enough that the picture never folds over itself: a near thing moves up
   * to 2.2% of the picture's width from where it was drawn, so its edge in
   * depth is spread over twice that. Steeper, and a strip of the near thing
   * shows twice — seen as a second outline beside the first. The outline is
   * widened by a little more than it is softened, so the whole slope lies
   * outside the near thing and the stretch is the background's.
   *
   * FOR FOCUS (`focus`) it is widened by about a hundredth and softened
   * less: what is just outside a sharp thing stays sharp with it, so the
   * softened background doesn't carry the thing's colour up to its edge as
   * a glow, and a soft near thing spreads over what is behind it.
   */
  const depths = new WeakMap<object, { slide: Float32Array; focus: Float32Array }>();
  function depthOf(dep: DepthPicture): { slide: Float32Array; focus: Float32Array } {
    const had = depths.get(dep);
    if (had) return had;
    const w = dep.w, h = dep.h, n = w * h;
    const raw = new Float32Array(n);
    for (let i = 0; i < n; i++) raw[i] = dep.data[i * 4] / 255;
    const a = new Float32Array(n), b = new Float32Array(n);
    /* Each point takes the nearest thing within `m` pixels, across and then down; then softened by `r`. */
    const widened = (m: number, r: number): Float32Array => {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let v = 0;
        for (let k = Math.max(0, x - m), e = Math.min(w - 1, x + m); k <= e; k++) if (raw[y * w + k] > v) v = raw[y * w + k];
        a[y * w + x] = v;
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let v = 0;
        for (let k = Math.max(0, y - m), e = Math.min(h - 1, y + m); k <= e; k++) if (a[k * w + x] > v) v = a[k * w + x];
        b[y * w + x] = v;
      }
      const out = new Float32Array(n);
      box(b, out, a, w, h, r);
      return out;
    };
    const rs = Math.max(1, Math.round(w * 0.022)), rf = Math.max(1, Math.round(w * 0.005));
    const made = { slide: widened(rs + 2, rs), focus: widened(Math.max(2, Math.round(w * 0.012)), rf) };
    depths.set(dep, made);
    return made;
  }

  /**
   * A picture's soft copies, made once: the picture itself and three softer
   * and softer, the softest blurred by about a fiftieth of its height. Out of
   * focus is a mix of the two nearest.
   */
  const softs = new WeakMap<object, Array<Uint8ClampedArray | Uint8Array>>();
  function softOf(tex: DepthPicture): Array<Uint8ClampedArray | Uint8Array> {
    const had = softs.get(tex);
    if (had) return had;
    const w = tex.w, h = tex.h, n = w * h;
    const levels: Array<Uint8ClampedArray | Uint8Array> = [tex.data];
    const ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    for (let i = 0; i < n; i++) { ch[0][i] = tex.data[i * 4]; ch[1][i] = tex.data[i * 4 + 1]; ch[2][i] = tex.data[i * 4 + 2]; }
    const tmp = new Float32Array(n), out = new Float32Array(n);
    /* Each from the one before, so the blurs stay small: by about 0.4%, 0.8% and 1.6% of the height more. */
    for (const part of [0.004, 0.008, 0.016]) {
      const r = Math.max(1, Math.round(h * part));
      const lv = new Uint8ClampedArray(n * 4);
      for (let c = 0; c < 3; c++) {
        /* Twice over: a box blurred twice is close to a soft round blur, where once is a square one. */
        box(ch[c], out, tmp, w, h, r);
        box(out, ch[c], tmp, w, h, r);
        for (let i = 0; i < n; i++) lv[i * 4 + c] = ch[c][i];
      }
      for (let i = 0; i < n; i++) lv[i * 4 + 3] = 255;
      levels.push(lv);
    }
    softs.set(tex, levels);
    return levels;
  }

  /** How near the picture is at a point (fractions of the picture), as the middle of what is around it. */
  function nearAt(dep: DepthPicture, fx: number, fy: number): number {
    const d = depthOf(dep).focus, w = dep.w, h = dep.h;
    const cx = Math.round(clamp01(fx) * (w - 1)), cy = Math.round(clamp01(fy) * (h - 1)), r = Math.max(1, Math.round(w * 0.015));
    let s = 0, c = 0;
    for (let y = Math.max(0, cy - r); y <= Math.min(h - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(w - 1, cx + r); x++) { s += d[y * w + x]; c++; }
    return c ? s / c : 0.5;
  }

  /**
   * Where a rack focus is sharp, `lt` seconds into a shot `d` long, as a
   * nearness from 0 to 1: it opens at the other end of the picture's depth
   * from the point it is going to — the far end when that point is near, the
   * near end when it is far — and pulls to the point.
   */
  function focusAt(dep: DepthPicture, cam: DepthCamera, lt: number, d: number): number {
    const to = nearAt(dep, cam.x, cam.y), from = to >= 0.5 ? 0 : 1;
    return from + (to - from) * pullAt(lt, d);
  }

  /**
   * One moment of the still, `lt` seconds into a shot `d` seconds long, as
   * RGBA for a frame `W` by `H`: the picture filling the frame, moved as
   * `cam.move` says. `out`, when given, is filled and returned, so a caller
   * drawing many frames makes one buffer.
   */
  function frame(tex: DepthPicture, dep: DepthPicture, W: number, H: number, lt: number, d: number, cam: DepthCamera, out?: Uint8ClampedArray): Uint8ClampedArray {
    const px = out && out.length === W * H * 4 ? out : new Uint8ClampedArray(W * H * 4);
    const u = clamp01(lt / Math.max(1, d));
    const rack = cam.move === "rack";
    const tw = tex.w, th = tex.h, dw = dep.w, dh = dep.h;
    const D = depthOf(dep), near = rack ? D.focus : D.slide;
    /* The picture fills the frame, cropped where its shape differs. A rack focus pushes in a twentieth; parallax is held a twelfth closer, which is the room its slide needs, and pushes a little more. */
    const fit = Math.max(W / tw, H / th);
    const k = rack ? 1 + 0.05 * u : 1.08 + 0.03 * u;
    const inv = 1 / (fit * k);
    /* The slide, in the picture's own pixels: between the nearest and the farthest thing, a little over four hundredths of the frame's width from one end of the shot to the other. */
    const slide = rack ? 0 : 0.022 * (W / fit) * slideAt(lt, d);
    const sharp = rack ? focusAt(dep, cam, lt, d) : 0;
    const lv = rack ? softOf(tex) : [tex.data];
    const top = lv.length - 1;
    const sxk = dw / tw, syk = dh / th;
    for (let Y = 0, o = 0; Y < H; Y++) {
      const by = th / 2 + (Y + 0.5 - H / 2) * inv;
      /* Down the depth picture: this row and the next, and how far between. */
      let gy = by * syk - 0.5;
      gy = gy < 0 ? 0 : gy > dh - 1 ? dh - 1 : gy;
      const gy0 = Math.floor(gy), gy1 = gy0 + 1 < dh ? gy0 + 1 : gy0, gay = gy - gy0;
      /* And down the picture. */
      let fy = by - 0.5;
      fy = fy < 0 ? 0 : fy > th - 1 ? th - 1 : fy;
      const y0 = Math.floor(fy), y1 = y0 + 1 < th ? y0 + 1 : y0, ay = fy - y0;
      for (let X = 0; X < W; X++, o += 4) {
        const bx = tw / 2 + (X + 0.5 - W / 2) * inv;
        /* How near is what shows here. With a slide that depends on the answer — a near thing has moved — so it is asked three times, each from where the last answer says to look. The first look is where the nearest thing would have come from: if something near did come from there, that is the answer at once, edge and middle alike, so a near thing keeps its shape; and where near and far could both be showing, near is in front. */
        let qx = bx - slide, z = 0;
        for (let it = rack ? 1 : 3; it > 0; it--) {
          let gx = qx * sxk - 0.5;
          gx = gx < 0 ? 0 : gx > dw - 1 ? dw - 1 : gx;
          const gx0 = Math.floor(gx), gx1 = gx0 + 1 < dw ? gx0 + 1 : gx0, gax = gx - gx0;
          const a = near[gy0 * dw + gx0], b = near[gy0 * dw + gx1], c = near[gy1 * dw + gx0], e = near[gy1 * dw + gx1];
          z = (a + (b - a) * gax) * (1 - gay) + (c + (e - c) * gax) * gay;
          qx = bx - (z - 0.5) * 2 * slide;
        }
        let fx = qx - 0.5;
        fx = fx < 0 ? 0 : fx > tw - 1 ? tw - 1 : fx;
        const x0 = Math.floor(fx), x1 = x0 + 1 < tw ? x0 + 1 : x0, ax = fx - x0;
        const p00 = (y0 * tw + x0) * 4, p10 = (y0 * tw + x1) * 4, p01 = (y1 * tw + x0) * 4, p11 = (y1 * tw + x1) * 4;
        const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
        /* How soft: sharp within a little of where the focus is, softer the farther in depth from it. */
        let s = rack ? (Math.abs(z - sharp) - 0.06) * 5.5 : 0;
        s = s < 0 ? 0 : s > top ? top : s;
        const l0 = Math.floor(s), l1 = l0 < top ? l0 + 1 : l0, al = s - l0;
        const A = lv[l0];
        let r = A[p00] * w00 + A[p10] * w10 + A[p01] * w01 + A[p11] * w11;
        let g = A[p00 + 1] * w00 + A[p10 + 1] * w10 + A[p01 + 1] * w01 + A[p11 + 1] * w11;
        let b = A[p00 + 2] * w00 + A[p10 + 2] * w10 + A[p01 + 2] * w01 + A[p11 + 2] * w11;
        if (al > 0) {
          const B = lv[l1];
          r += (B[p00] * w00 + B[p10] * w10 + B[p01] * w01 + B[p11] * w11 - r) * al;
          g += (B[p00 + 1] * w00 + B[p10 + 1] * w10 + B[p01 + 1] * w01 + B[p11 + 1] * w11 - g) * al;
          b += (B[p00 + 2] * w00 + B[p10 + 2] * w10 + B[p01 + 2] * w01 + B[p11 + 2] * w11 - b) * al;
        }
        px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 255;
      }
    }
    return px;
  }

  return { frame, slideAt, pullAt, nearAt, focusAt };
}

/** The engine, for the server's own use (tests, and anything that needs a frame here). */
export const DEPTH = depthEngine();

/** The size the page draws a still with depth at: enough for the player's frame, small enough to redraw thirty times a second on a phone. */
export const DEPTH_PAGE = { w: 640, h: 360 } as const;

/** The moves that need a picture's depth read. */
export const DEPTH_MOVES = ["parallax", "rack"] as const;
export const needsDepth = (move: string): boolean => (DEPTH_MOVES as readonly string[]).includes(move);
