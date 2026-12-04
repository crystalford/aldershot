/**
 * A PICTURE WRAPPED ON A BALL, TURNING — a generated picture as the surface
 * of something round, drawn in code.
 *
 * The owner's idea (3 Dec): a shot of the Earth made only in code is "an
 * untextured ball"; a generated picture is cheap; so let the picture be the
 * surface and let code do the turning. The picture maker is asked for the
 * whole surface laid flat (src/picture-makers.ts, `picturePrompt` for a
 * globe); this wraps it on a sphere, lights it from one side, and turns it
 * slowly. One picture, a few cents, and the motion is free.
 *
 * ONE ENGINE, EVERYWHERE, like the drawings (src/sketch.ts): the page is
 * sent this function's own source and draws each moment into a canvas; the
 * encoder is sent the same source and draws each frame of the file with it.
 * So it closes over nothing — no constant, helper or import from outside
 * its braces.
 *
 * WHAT IT DRAWS. The ball is seen straight on from far away (every sight
 * line parallel), 84% of the frame's height across, centred. Across the
 * picture is once round the ball; down it is pole to pole. Light comes from
 * the upper left and a little in front, so the lower right falls into
 * shadow and the ball reads as round; a thin glow sits outside its edge.
 * Everything else is the film's own dark.
 *
 * IT NEVER SHOWS THE SEAM. A generated picture's left and right edges don't
 * meet, so where they join on the ball is a visible line. The ball starts
 * turned 20° one way and ends 20° the other, the middle of the picture
 * facing the camera half way through: the join is on the far side, and the
 * nearest it comes to the edge of what is seen is 70° of longitude away.
 * A slow turn is also what the shot wants — the canvas's stills move a
 * tenth over a shot, and this is the same order of motion.
 */

export interface GlobeTexture {
  w: number;
  h: number;
  /** RGBA, row by row from the top left: what a canvas's ImageData holds. */
  data: Uint8Array | Uint8ClampedArray;
}

export function globeEngine() {
  /** How far round the ball has turned, in degrees, `lt` seconds into a shot `d` seconds long: from −20 to +20, at an even pace. */
  function turnAt(lt: number, d: number): number {
    const u = Math.max(0, Math.min(1, lt / Math.max(1, d)));
    return -20 + 40 * u;
  }

  /** What depends only on the frame's size: for every pixel, whether it is on the ball, where on the picture it looks, and how lit it is. */
  const made: Record<string, { u: Float32Array; v: Float32Array; lit: Float32Array; cover: Float32Array; glow: Float32Array }> = {};
  function geometry(W: number, H: number) {
    const key = W + "x" + H;
    if (made[key]) return made[key];
    const n = W * H;
    const u = new Float32Array(n), v = new Float32Array(n), lit = new Float32Array(n), cover = new Float32Array(n), glow = new Float32Array(n);
    const R = 0.42 * H, cx = W / 2, cy = H / 2;
    /* The light: from the upper left, a little in front. */
    const lx = -0.5, ly = -0.4, lz = 0.77, ll = Math.sqrt(lx * lx + ly * ly + lz * lz);
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const i = py * W + px;
        const x = (px + 0.5 - cx) / R, y = (py + 0.5 - cy) / R;
        const r = Math.sqrt(x * x + y * y);
        /* The edge is a pixel wide: how much of this pixel the ball covers. */
        cover[i] = Math.max(0, Math.min(1, (1 - r) * R + 0.5));
        /* The glow outside it: bright at the edge, gone by a twelfth of the radius out. */
        glow[i] = r > 1 ? Math.max(0, 1 - (r - 1) / 0.085) : 0;
        if (cover[i] <= 0) continue;
        const rr = Math.min(1, r), s = rr > 0 ? rr / r : 1;
        const sx = x * s, sy = y * s, sz = Math.sqrt(Math.max(0, 1 - rr * rr));
        /* Across the picture is once round; down it is pole to pole. */
        u[i] = Math.atan2(sx, sz) / (2 * Math.PI);
        v[i] = 0.5 + Math.asin(Math.max(-1, Math.min(1, sy))) / Math.PI;
        const d = (sx * lx + sy * ly + sz * lz) / ll;
        /* Never black on the dark side — it is a drawing, not a photograph of night — and a little darker toward the edge. */
        lit[i] = (0.22 + 0.78 * Math.max(0, d)) * (0.82 + 0.18 * sz);
      }
    }
    made[key] = { u, v, lit, cover, glow };
    return made[key];
  }

  /**
   * One moment of the ball, `lt` seconds into a shot `d` seconds long, as
   * RGBA for a frame `W` by `H`. `out`, when given, is filled and returned,
   * so a caller drawing many frames makes one buffer.
   */
  function frame(tex: GlobeTexture, W: number, H: number, lt: number, d: number, out?: Uint8ClampedArray): Uint8ClampedArray {
    const g = geometry(W, H);
    const px = out && out.length === W * H * 4 ? out : new Uint8ClampedArray(W * H * 4);
    const tw = tex.w, th = tex.h, td = tex.data;
    const turn = turnAt(lt, d) / 360;
    /* The film's dark, and the glow's colour: a cool white. */
    const BR = 14, BG = 14, BB = 17, GR = 150, GG = 175, GB = 215;
    for (let i = 0, o = 0; i < W * H; i++, o += 4) {
      const c = g.cover[i];
      let r = BR, gr = BG, b = BB;
      const gl = g.glow[i] * g.glow[i] * 0.35;
      if (gl > 0) { r += (GR - r) * gl; gr += (GG - gr) * gl; b += (GB - b) * gl; }
      if (c > 0) {
        /* Where on the picture: the middle of it faces the camera when the turn is nothing, and what is seen moves left to right as it turns — the way the Earth does, north up. Sampled between its four nearest pixels, so a slow turn doesn't shimmer. */
        let fu = (0.5 + g.u[i] - turn) % 1;
        if (fu < 0) fu += 1;
        const fx = fu * tw - 0.5, fy = Math.max(0, Math.min(th - 1, g.v[i] * th - 0.5));
        const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
        const xa = ((x0 % tw) + tw) % tw, xb = (xa + 1) % tw, ya = y0, yb = Math.min(th - 1, y0 + 1);
        const p00 = (ya * tw + xa) * 4, p10 = (ya * tw + xb) * 4, p01 = (yb * tw + xa) * 4, p11 = (yb * tw + xb) * 4;
        const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
        const l = g.lit[i];
        const sr = (td[p00] * w00 + td[p10] * w10 + td[p01] * w01 + td[p11] * w11) * l;
        const sg = (td[p00 + 1] * w00 + td[p10 + 1] * w10 + td[p01 + 1] * w01 + td[p11 + 1] * w11) * l;
        const sb = (td[p00 + 2] * w00 + td[p10 + 2] * w10 + td[p01 + 2] * w01 + td[p11 + 2] * w11) * l;
        r += (sr - r) * c; gr += (sg - gr) * c; b += (sb - b) * c;
      }
      px[o] = r; px[o + 1] = gr; px[o + 2] = b; px[o + 3] = 255;
    }
    return px;
  }

  return { frame, turnAt };
}

/** The engine, for the server's own use (tests, and anything that needs a frame here). */
export const GLOBE = globeEngine();

/** The size the page draws a globe at: enough for the player's frame, small enough to redraw thirty times a second on a phone. */
export const GLOBE_PAGE = { w: 640, h: 360 } as const;
