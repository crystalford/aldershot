// THE SHOTS IN A FILM, FOUND BY MEASURING IT — where each one starts and
// ends, how it moves, and where in it is worth coming in.
//
// An archive film is twenty minutes of other people's shots joined together,
// and a montage wants four seconds of one of them. Somebody has to go through
// it and find where each shot is. This does, on small grey frames, with
// arithmetic and no model: it can say that a shot is steady, sharp and moves
// slowly to the left, and it can't say what is in it.
//
// HOW, IN FOUR STEPS:
//
//   1. THE FRAMES. The film is read twelve times a second at 160 × 90 in
//      grey. Each is cut to a 32 × 18 grid and evened out (its own average
//      taken away, its own contrast divided out), so an old print that
//      flickers brighter and darker is the same picture throughout.
//   2. THE CUTS. How unlike two frames are is one less how well their grids
//      line up. A cut is a frame unlike the one before it, unlike the one
//      before that, and followed by one that is still unlike: a flash or a
//      scratch goes back to what it was, a cut doesn't. It also has to stand
//      well clear of how much that stretch of film moves anyway.
//   3. THE DISSOLVES. A dissolve never jumps, so it is looked for across a
//      second and a half: two sides that are each like themselves and unlike
//      each other.
//   4. EACH SHOT, MEASURED. How bright, how much contrast, how sharp against
//      the rest of the same film, how much changes in it, and which way the
//      whole frame slides (a camera moving) or doesn't (something moving in
//      front of one). The best three seconds of it are the ones that are
//      sharpest and jump about least, clear of both ends.
//
// Plain arithmetic with no imports, so the tests run it on films whose cuts
// are known (test/shots.test.ts).

/** What the film is read at. */
export const W = 160, H = 90, FPS = 12;
const GW = 32, GH = 18, CELL = 5;
/** A shot shorter than this isn't one: it is a flash, or two cuts found for one. */
export const SHOT_LEAST_S = 0.5;
/** The stretch of a shot that is looked for as the best of it. */
export const BEST_S = 3;
/** How unlike two frames have to be for a cut, and how many times more than the film around it. */
export const CUT = 0.3, CLEAR = 3;
/** The same for a dissolve, across DISS frames either side. */
export const DISS = 9, DISS_CUT = 0.55, DISS_FINE = 0.6, DISS_CLEAR = 2.2;

/**
 * A PICTURE THAT HAS STOPPED (decision 255). Somebody sitting still moves: a
 * face, a light behind them, the noise of the picture. A held frame doesn't.
 * Each frame is put against the one half a second before, and it has stopped
 * when next to none of it is different. Measured on a fourteen-minute video
 * of one man in one chair: at three times this many, only its title cards
 * were found, and never him.
 */
export const STOOD_S = 1.5, STOOD_BACK = 6, STOOD_BY = 6, STOOD_MOST = 50;

const median = (a) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[s.length >> 1];
};
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

/** One less how well two evened-out grids line up: 0 the same picture, 1 nothing alike, 2 its negative. */
function unlike(a, b, by = "g") {
  if (!a || !b) return 0;
  /* A frame with nothing in it (black, white) is like another empty one and unlike anything else. */
  if (a.flat || b.flat) return a.flat && b.flat ? 0 : 1;
  let s = 0;
  const p = a[by], q = b[by];
  for (let i = 0; i < p.length; i++) s += p[i] * q[i];
  return 1 - s / p.length;
}

/** How far the view has gone from one frame to the next along a line of averages, in pixels of the small frame, by the best fit within `most`: positive is right (or down), which is the picture sliding left (or up). */
function slide(a, b, most = 5) {
  const at = (d) => {
    let s = 0, n = 0;
    for (let i = Math.max(0, d); i < a.length + Math.min(0, d); i++) {
      s += Math.abs(a[i] - b[i - d]);
      n++;
    }
    return s / n;
  };
  let best = 0, least = Infinity;
  const e = [];
  for (let d = -most; d <= most; d++) {
    const v = at(d);
    e.push(v);
    if (v < least - 1e-9) { least = v; best = d; }
  }
  const k = best + most;
  if (k > 0 && k < e.length - 1) {
    const under = e[k - 1] - 2 * e[k] + e[k + 1];
    if (under > 1e-6) return best + (0.5 * (e[k - 1] - e[k + 1])) / under;
  }
  return best;
}

/** What is kept of one frame as it arrives: the grid's averages, the lines' averages, and how sharp it is. */
function look(px) {
  const cells = new Float32Array(GW * GH), cols = new Float32Array(W), rows = new Float32Array(H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = px[y * W + x];
    cols[x] += v;
    rows[y] += v;
    cells[((y / CELL) | 0) * GW + ((x / CELL) | 0)] += v / (CELL * CELL);
  }
  /* How sharp: how much each pixel stands out from its neighbours. Evened out for contrast once the picture's edges are known. */
  let lap = 0;
  for (let y = 2; y < H - 2; y += 2) for (let x = 2; x < W - 2; x += 2) {
    const i = y * W + x;
    lap += Math.abs(4 * px[i] - px[i - 1] - px[i + 1] - px[i - W] - px[i + W]);
  }
  return { cells, cols, rows, lap };
}

/**
 * THE PICTURE INSIDE THE FRAME. An old film is nearly square and a video of
 * it is wide, so there is black down both sides of every frame, the same
 * from the first shot to the last. Compared whole, every frame is like every
 * other. (The first run on a real film, The Plow That Broke the Plains,
 * found 168 shots and ran a dozen pairs together for exactly this.) A column or
 * row of the grid that is dark in nearly all of the film isn't picture.
 */
export function pictureIn(raw) {
  const lit = (at, n) => {
    const v = [];
    const every = Math.max(1, Math.floor(raw.length / 400));
    for (let i = 0; i < raw.length; i += every) v.push(at(raw[i]));
    v.sort((a, b) => a - b);
    return v[Math.floor(v.length * n)] > 20;
  };
  const col = (x) => lit((f) => { let m = 0; for (let y = 0; y < GH; y++) m = Math.max(m, f.cells[y * GW + x]); return m; }, 0.8);
  const row = (y) => lit((f) => { let m = 0; for (let x = 0; x < GW; x++) m = Math.max(m, f.cells[y * GW + x]); return m; }, 0.8);
  let x0 = 0, x1 = GW, y0 = 0, y1 = GH;
  while (x0 < GW && !col(x0)) x0++;
  while (x1 > x0 && !col(x1 - 1)) x1--;
  while (y0 < GH && !row(y0)) y0++;
  while (y1 > y0 && !row(y1 - 1)) y1--;
  /* A film dark enough to leave almost nothing is measured whole. */
  return x1 - x0 < GW / 3 || y1 - y0 < GH / 3 ? { x0: 0, x1: GW, y0: 0, y1: GH } : { x0, x1, y0, y1 };
}

/** A frame inside the picture's edges, evened out. */
function evened(r, p) {
  const g = new Float32Array((p.x1 - p.x0) * (p.y1 - p.y0));
  let n = 0, sum = 0, sq = 0;
  for (let y = p.y0; y < p.y1; y++) for (let x = p.x0; x < p.x1; x++) {
    const v = r.cells[y * GW + x];
    g[n++] = v;
    sum += v;
    sq += v * v;
  }
  const avg = sum / n, sd = Math.sqrt(Math.max(0, sq / n - avg * avg));
  const flat = sd < 3;
  if (!flat) for (let i = 0; i < n; i++) g[i] = (g[i] - avg) / sd;
  /* The detail alone: each square of the grid against the ones around it. Two landscapes are both bright above and dark below, and this is what tells them apart. */
  const w = p.x1 - p.x0, h = p.y1 - p.y0, fine = new Float32Array(n);
  let fs = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0, k = 0;
    for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) { a += g[yy * w + xx]; k++; }
    fine[y * w + x] = g[y * w + x] - a / k;
    fs += fine[y * w + x] ** 2;
  }
  fs = Math.sqrt(fs / n);
  if (fs > 1e-6) for (let i = 0; i < n; i++) fine[i] /= fs;
  const line = (a) => {
    const m = mean(Array.from(a));
    return a.map((v) => v - m);
  };
  return { g, fine, flat, avg, sd, sharp: r.lap / (n * 6) / (sd + 4), cols: line(r.cols.slice(p.x0 * CELL, p.x1 * CELL).map((v) => v / H)), rows: line(r.rows.slice(p.y0 * CELL, p.y1 * CELL).map((v) => v / W)) };
}

/**
 * A meter the film is poured through a frame at a time or in whatever pieces
 * it arrives: `push(bytes)` takes grey frames of W × H; `done()` answers
 * `{ seconds, box, shots, stood }`: `stood` is where the picture stops, from
 * and to in seconds; `box` is where the picture is in the frame, left,
 * top, right and bottom as parts of it, for a film with black at its sides.
 */
export function shotMeter() {
  const size = W * H, frames = [], back = Array.from({ length: STOOD_BACK }, () => new Uint8Array(size)), stood = [];
  let hold = new Uint8Array(size), have = 0;
  return {
    push(buf) {
      let i = 0;
      while (i < buf.length) {
        const n = Math.min(size - have, buf.length - i);
        hold.set(buf.subarray(i, i + n), have);
        have += n;
        i += n;
        if (have === size) {
          const was = back[frames.length % STOOD_BACK];
          let n = frames.length < STOOD_BACK ? size : 0;
          for (let k = 0; k < size && n < STOOD_MOST; k++) if (Math.abs(hold[k] - was[k]) > STOOD_BY) n++;
          stood.push(n < STOOD_MOST);
          was.set(hold);
          frames.push(look(hold));
          have = 0;
        }
      }
    },
    done() {
      const seconds = Math.round((frames.length / FPS) * 10) / 10;
      if (!frames.length) return { seconds, box: [0, 0, 1, 1], shots: [], stood: [] };
      const p = pictureIn(frames);
      return { seconds, box: [p.x0 / GW, p.y0 / GH, p.x1 / GW, p.y1 / GH].map(r3), shots: shotsOf(frames.map((f) => evened(f, p))), stood: runsOf(stood) };
    },
  };
}

/** The stretches a picture stands still for, from the first frame that stays to the last. */
function runsOf(stood) {
  const out = [];
  for (let i = 0; i < stood.length; i++) {
    if (!stood[i]) continue;
    let e = i;
    while (e + 1 < stood.length && stood[e + 1]) e++;
    const from = (i - STOOD_BACK) / FPS, to = (e + 1) / FPS;
    if (to - from >= STOOD_S) out.push([r2(from), r2(to)]);
    i = e;
  }
  return out;
}

/** The frames a new shot starts on, each with whether it came in on a cut or a dissolve. */
export function edgesOf(f) {
  const n = f.length, step = new Float32Array(n);
  for (let i = 1; i < n; i++) step[i] = unlike(f[i - 1], f[i]);
  const edges = [];
  for (let i = 1; i < n; i++) {
    const d = step[i];
    if (d < CUT) continue;
    /* Still unlike on both sides of the join: a flash goes back to what it was. */
    if (i + 1 < n && unlike(f[i - 1], f[i + 1]) < CUT * 0.8) continue;
    if (i > 1 && unlike(f[i - 2], f[i]) < CUT * 0.8) continue;
    const around = [];
    for (let k = Math.max(1, i - FPS); k <= Math.min(n - 1, i + FPS); k++) if (Math.abs(k - i) > 1) around.push(step[k]);
    if (d < CLEAR * median(around) + 0.02) continue;
    const last = edges[edges.length - 1];
    if (last && i - last.i < SHOT_LEAST_S * FPS) {
      if (d > last.d) { last.i = i; last.d = d; }
      continue;
    }
    edges.push({ i, d, how: "cut" });
  }
  /*
   * Dissolves, where there is no cut within reach: by the whole picture, then
   * by its detail. A dissolve between two skies over two fields changes
   * little of the first and all of the second. Each is looked for quick (a
   * second and a half from side to side) and then slow (three seconds).
   */
  const slow = [];
  for (const [by, least, w] of [["g", DISS_CUT, DISS], ["fine", DISS_FINE, DISS], ["g", DISS_CUT, 2 * DISS], ["fine", DISS_FINE, 2 * DISS]]) {
    const wide = new Float32Array(n);
    for (let i = w; i < n - w; i++) wide[i] = unlike(f[i - w], f[i + w], by);
    for (let i = 2 * w; i < n - 2 * w; i++) {
      if (wide[i] < least) continue;
      let top = true;
      for (let k = i - w; k <= i + w; k++) if (wide[k] > wide[i] || (wide[k] === wide[i] && k < i)) { top = false; break; }
      if (!top) continue;
      if ([...edges, ...slow].some((e) => Math.abs(e.i - i) < 2 * w)) continue;
      const before = unlike(f[i - 2 * w], f[i - w], by), after = unlike(f[i + w], f[i + 2 * w], by);
      if (wide[i] < DISS_CLEAR * Math.max(before, after, 0.05)) continue;
      slow.push({ i, d: wide[i], how: "dissolve", w });
    }
  }
  return [...edges, ...slow].sort((a, b) => a.i - b.i);
}

const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;

export function shotsOf(f) {
  if (!f.length) return [];
  const edges = edgesOf(f);
  const usual = median(f.filter((x) => !x.flat).map((x) => x.sharp)) || 1;
  const starts = [{ i: 0, how: "cut" }, ...edges];
  const out = [];
  for (let s = 0; s < starts.length; s++) {
    const from = starts[s], to = starts[s + 1] ?? { i: f.length, how: "cut" };
    /* Clear of a dissolve at either end, where two pictures are on at once; and a frame clear of a cut. */
    const a = from.i + (from.how === "dissolve" ? from.w : from.i ? 1 : 0), b = to.i - (to.how === "dissolve" ? to.w : to.i < f.length ? 1 : 0);
    if (b - a < SHOT_LEAST_S * FPS) continue;
    const move = [], dx = [], dy = [];
    for (let i = a + 1; i < b; i++) {
      const p = f[i - 1], q = f[i];
      dx.push(p.flat || q.flat ? 0 : slide(p.cols, q.cols));
      dy.push(p.flat || q.flat ? 0 : slide(p.rows, q.rows));
      move.push(unlike(p, q));
    }
    /* The best stretch: sharpest, and least thrown about from one frame to the next. */
    const len = Math.min(b - a, Math.round(BEST_S * FPS));
    let best = a, top = -Infinity;
    for (let i = a; i + len <= b; i += 2) {
      let sharp = 0, jolt = 0;
      for (let k = i; k < i + len; k++) {
        sharp += f[k].sharp / usual;
        const m = k - a;
        if (m > 0 && m < dx.length) jolt += Math.abs(dx[m] - dx[m - 1]) + Math.abs(dy[m] - dy[m - 1]);
      }
      const v = sharp / len - 0.25 * (jolt / len);
      if (v > top + 1e-9) { top = v; best = i; }
    }
    const span = f.slice(a, b);
    const mx = mean(dx), my = mean(dy);
    out.push({
      from: r2(a / FPS),
      to: r2(b / FPS),
      best: r2(best / FPS),
      how: from.how,
      light: Math.round(mean(span.map((x) => x.avg))),
      contrast: Math.round(mean(span.map((x) => x.sd))),
      sharp: r2(median(span.map((x) => x.sharp)) / usual),
      /* Middle values, so one splice or scratch doesn't make a still shot a moving one. */
      move: r3(median(move)),
      panX: r2(mx * FPS),
      panY: r2(my * FPS),
      jolt: r2(mean(dx.map((v, i) => (i ? Math.abs(v - dx[i - 1]) : 0))) + mean(dy.map((v, i) => (i ? Math.abs(v - dy[i - 1]) : 0)))),
    });
  }
  return out;
}
