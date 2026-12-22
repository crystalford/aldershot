/**
 * A SCENE — one continuous picture that several lines are told over, in which
 * every change lands on a word and one thing turns into the next.
 *
 * WHY IT EXISTS. The app made shots and played them in a row. The piece in
 * design/look/, which the owner set as the standard, has no shots in that
 * sense: the finished picture shrinks to a point, the point opens into the
 * frame of a clip, a phrase in a letter becomes a mirror, the mirror's road
 * comes apart into numbers, the numbers gather into a spacecraft. No effect
 * laid over separate shots gets there, so this is a second way to picture a
 * section: not one picture for each paragraph but one scene for all of it.
 *
 * A SCENE IS WRITTEN, IN A CLOSED LANGUAGE (parseScene, src/scene-read.ts).
 * Views follow one another; a view is a real photo filmed close, or layers:
 * stars, light, cut-outs of real things, words, a road with places on it, a
 * swarm, rings, and the WINDOW. The window is the one that joins things: a
 * rounded frame whose place, size and corners are keyed, with a whole view
 * inside it, so it can be a point, a ring, a frame, a mirror or the screen,
 * and pass from one to the next.
 *
 * IT NEVER SAYS A TIME (invariant 2). Every key is a cue: a word of a line,
 * "l2.strips", and at most a small lead or lag from it. `timeScene` finds
 * when each word is said and puts the seconds in; what reaches the engine
 * here is that, worked out again whenever a line's length changes.
 *
 * WHAT IS ON SCREEN MAKES SENSE WITH THE SOUND OFF. Each line is shown as it
 * is said, the whole sentence, each word brighter as it is reached, unless a
 * view carries that line's words itself.
 *
 * ONE ENGINE, EVERYWHERE: a canvas in the page, a canvas on the render
 * machine (@napi-rs/canvas), the same source. It closes over nothing.
 */

import type { TablePicture, TableCamera } from "./photo-table.ts";

/** A value, or keys: [seconds, value, how it leaves that key for the next]. */
export type Ease = "both" | "in" | "out" | "line" | "late" | "hold";
export type Keyed = number | Array<[number, number, Ease?]>;

export interface Lit {
  /** When a layer is there: it fades up from `in` and away to `out`, over `fade` seconds. */
  in?: number;
  out?: number;
  fade?: number;
}

export interface Stars extends Lit { kind: "stars"; a?: Keyed; speed?: number }
export interface Glow extends Lit { kind: "glow"; x: Keyed; y: Keyed; rx: Keyed; ry: Keyed; tint: Tint; a: Keyed }
export interface Body extends Lit {
  /** A cut-out of a real thing: a planet's edge, a spacecraft. `w` is its width on the frame; `far` divides it, so a thing can leave. */
  kind: "body"; img: string; x: Keyed; y: Keyed; w: Keyed; far?: Keyed; turn?: Keyed; bright?: Keyed; soft?: Keyed;
  /** Where the picture turns about, as fractions of it: the middle unless said. */
  about?: [number, number];
}
export interface Sun extends Lit { kind: "sun"; x: Keyed; y: Keyed; a: Keyed }
export interface Words extends Lit {
  kind: "words"; text: string; x: Keyed; y: Keyed; px: Keyed;
  /** Somebody's own words are set in the film's serif; the narrator's in the sans. */
  face?: "quote" | "say";
  /** A small line above ("He said") and one below (who, where, when). */
  lead?: string; who?: string;
  wide?: number; a?: Keyed; soft?: Keyed; middle?: boolean;
  /** A dark fall-off behind them, 0 to 1, for words over a bright picture. */
  shade?: number;
}
export interface Rings extends Lit { kind: "rings"; x: Keyed; y: Keyed; at: number[]; tint?: Tint; grow?: number }
export interface Window extends Lit {
  kind: "window";
  /** Its middle, width and height, and how round its corners are: 1 is a circle or a pill, 0 is square. */
  x: Keyed; y: Keyed; w: Keyed; h: Keyed; round: Keyed;
  /** Narrower at the foot, like a car's mirror: 0 to 1. */
  lean?: Keyed;
  edge?: Keyed; tint?: Tint; glow?: Keyed; fill?: Keyed;
  view?: View;
  /** Real footage in it: the clip that is on a line's own shot, by the line ("l3"). The scene names the line; the film says which file, and where in it to start (src/film-staged.ts). */
  clip?: string;
  /** Said in the window while it has nothing in it. */
  empty?: string;
}
export interface Road extends Lit {
  kind: "road"; ground: string;
  /** How far along it the camera is. */
  go: Keyed;
  places: Array<{ img: string; name: string; far: number; side: -1 | 1; size: number; gap?: number }>;
  /** When their names are up, and when the road comes apart. */
  named?: [number, number]; apart?: number;
}
export interface Swarm extends Lit {
  kind: "swarm";
  /** What it is a swarm of. */
  of: "numbers" | "lights";
  /** When it starts, and where from: a road's lines and places, or everywhere. */
  start: number; from?: Road;
  /** What it gathers into, and when: a body's own outline. */
  into?: { at: number; img: string; body: Body };
}
export type Layer = Stars | Glow | Body | Sun | Words | Rings | Window | Road | Swarm;
export type Tint = "cool" | "warm" | "rose" | "white" | "deep";

export interface PhotoView {
  photo: string;
  /** A closer scan of part of it, and where that is in it. */
  detail?: { img: string; box: [number, number, number, number] };
  at: [Keyed, Keyed]; close: Keyed; pitch?: Keyed; yaw?: Keyed; roll?: Keyed; light?: Keyed; dust?: number; soft?: number;
  /** More contrast and colour, for pale paper: 0 to 1. */
  rich?: Keyed;
}
export interface LayerView { layers: Layer[] }
export type View = PhotoView | LayerView;

export interface SceneLine {
  text: string;
  /** Each word and when it is said. */
  words: Array<{ t: number; s: string }>;
  end: number;
  /** A view carries these words itself. */
  told?: boolean;
}
export interface TimedScene {
  lines: SceneLine[];
  /** A view, from when it is on. It is on until the next one is. */
  views: Array<{ from: number; view: View; /** Seconds it takes to come up over the one before it. */ fade?: number; credit?: { text: string; from: number; to: number } }>;
  /** Stretches where things move fast enough for a shutter to blur them. */
  fast: Array<[number, number]>;
  dur: number;
}

/** What the engine is given to draw with. */
export interface SceneKit {
  canvas(w: number, h: number): { getContext(kind: "2d"): unknown; width: number; height: number };
  /** The table engine (src/photo-table.ts), for photos. */
  table: { frame(tex: TablePicture, W: number, H: number, lt: number, d: number, at: { x: number; y: number }, out?: Uint8ClampedArray, how?: TableCamera): Uint8ClampedArray };
  /** An image to draw, and its pixels; null while it hasn't arrived. */
  image(id: string): { width: number; height: number } | null;
  pixels(id: string): TablePicture | null;
  /** The moment of a line's clip that is on now, for whoever is drawing to have ready; no size while it is still arriving, and null when there is no clip. */
  clip?(line: string): { image: unknown; width: number; height: number } | null;
  faces: { say: string; quote: string; count: string };
}

/** What a canvas can be asked, on the page and on the render machine alike: only what is used here. */
type Img = { width: number; height: number };
interface Fade { addColorStop(at: number, colour: string): void }
interface Ctx {
  globalAlpha: number; globalCompositeOperation: string; filter: string; font: string; letterSpacing: string; textAlign: string;
  fillStyle: unknown; strokeStyle: unknown; lineWidth: number; shadowColor: string; shadowBlur: number; imageSmoothingEnabled: boolean;
  save(): void; restore(): void; translate(x: number, y: number): void; scale(x: number, y: number): void; rotate(a: number): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  beginPath(): void; closePath(): void; moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; quadraticCurveTo(a: number, b: number, x: number, y: number): void;
  arc(x: number, y: number, r: number, a: number, b: number): void; roundRect(x: number, y: number, w: number, h: number, r: number): void;
  clip(): void; fill(): void; stroke(): void; fillRect(x: number, y: number, w: number, h: number): void; fillText(s: string, x: number, y: number): void;
  measureText(s: string): { width: number }; createRadialGradient(a: number, b: number, c: number, d: number, e: number, f: number): Fade;
  drawImage(im: Img, x: number, y: number, w: number, h: number): void;
  createImageData(w: number, h: number): { data: Uint8ClampedArray }; putImageData(d: { data: Uint8ClampedArray }, x: number, y: number): void;
}

export function sceneEngine() {
  const W = 1920, H = 1080;
  const cl = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
  const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  const sg = (t: number, a: number, b: number): number => cl((t - a) / (b - a || 1e-6));
  const ss = (t: number): number => { const u = cl(t); return u * u * (3 - 2 * u); };
  const out = (t: number): number => 1 - Math.pow(1 - cl(t), 4);
  const EASE: Record<string, (t: number) => number> = {
    both: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), in: (t) => t * t * t, out, line: (t) => t, late: (t) => Math.pow(t, 4.3), hold: () => 0,
  };
  const TINT: Record<string, string> = { cool: "150,182,255", warm: "255,236,220", rose: "255,206,214", white: "238,242,255", deep: "34,46,84" };

  /** A keyed value at a moment. */
  function key(k: Keyed | undefined, t: number, none: number): number {
    if (k === undefined) return none;
    if (typeof k === "number") return k;
    if (!k.length) return none;
    if (t <= k[0][0]) return k[0][1];
    for (let i = 0; i < k.length - 1; i++) {
      const [a, v, e] = k[i], [b, w] = k[i + 1];
      if (t < b) return mix(v, w, (EASE[e ?? "both"] ?? EASE.both)(sg(t, a, b)));
    }
    return k[k.length - 1][1];
  }
  const seen = (l: Lit, t: number): number => {
    const f = l.fade ?? 0.7;
    return (l.in === undefined ? 1 : ss(sg(t, l.in, l.in + f))) * (l.out === undefined ? 1 : 1 - ss(sg(t, l.out - f, l.out)));
  };
  /** Numbers that look like chance and are the same every time. */
  const rnd = (i: number, k: number): number => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

  // ── what is drawn with ───────────────────────────────────────────────
  interface Tools { kit: SceneKit; dots: Map<string, [unknown, unknown]>; digits: unknown[][]; a: Surface; b: Surface; acc: Surface; photo: Surface; ground: Surface; under: Surface | null; blurs: boolean; tiny(from: unknown): unknown }
  interface Surface { c: { width: number; height: number }; x: Ctx }
  const tools = new WeakMap<object, Tools>();
  const surface = (kit: SceneKit, w: number, h: number): Surface => { const c = kit.canvas(w, h); return { c, x: c.getContext("2d") as Ctx }; };
  function toolsOf(kit: SceneKit): Tools {
    const had = tools.get(kit);
    if (had) return had;
    const dots = new Map<string, [unknown, unknown]>();
    for (const [name, rgb] of Object.entries({ ...TINT, blue: "190,230,255" })) {
      const pair = [0, 1].map((soft) => {
        const s = surface(kit, 128, 128), g = s.x.createRadialGradient(64, 64, 0, 64, 64, 63);
        if (soft) { g.addColorStop(0, `rgba(${rgb},0.5)`); g.addColorStop(0.3, `rgba(${rgb},0.12)`); }
        else { g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, `rgba(${rgb},0.95)`); g.addColorStop(0.86, `rgba(${rgb},0.8)`); }
        g.addColorStop(1, `rgba(${rgb},0)`);
        s.x.fillStyle = g; s.x.fillRect(0, 0, 128, 128);
        return s.c;
      });
      dots.set(name, pair as [unknown, unknown]);
    }
    const digits: unknown[][] = [];
    for (let i = 0; i < 48; i++) {
      const n = "0" + String(Math.floor(rnd(i, 9) * 52) + 10);
      digits.push([0, 3, 9].map((blur) => {
        const s = surface(kit, 220, 130);
        if (blur) s.x.filter = `blur(${blur}px)`;
        s.x.font = `500 92px ${kit.faces.count}`; s.x.textAlign = "center"; s.x.fillStyle = ["#e6edff", "#ffd9d2", "#cfe0ff"][i % 3];
        s.x.fillText(n, 110, 96);
        return s.c;
      }));
    }
    const made: Tools = { kit, dots, digits, a: surface(kit, W / 4, H / 4), b: surface(kit, W / 8, H / 8), acc: surface(kit, W, H), photo: surface(kit, 16, 9), ground: surface(kit, W / 2, H / 2), under: null, blurs: false, tiny: (from) => from };
    made.blurs = typeof (made.a.x as { filter?: unknown }).filter === "string";
    const wee = surface(kit, W / 64, H / 64);
    made.tiny = (from) => { wee.x.globalCompositeOperation = "copy"; wee.x.drawImage(pic(from), 0, 0, W * 2, H * 2); return wee.c; };
    tools.set(kit, made);
    return made;
  }
  const add = (c: Ctx): void => { c.globalCompositeOperation = "lighter"; };
  const over = (c: Ctx): void => { c.globalCompositeOperation = "source-over"; c.filter = "none"; };
  const pic = (v: unknown): Img => v as Img;
  function dot(c: Ctx, T: Tools, x: number, y: number, r: number, a: number, tint = "cool", halo = 0.5): void {
    if (a < 0.004 || x < -150 || x > W + 150 || y < -150 || y > H + 150) return;
    const [core, soft] = T.dots.get(tint) ?? T.dots.get("cool")!, was = c.globalAlpha;
    c.globalAlpha = was * cl(a); c.drawImage(pic(core), x - r, y - r, 2 * r, 2 * r);
    if (halo) { const q = r * 4.2; c.globalAlpha = was * cl(a * halo); c.drawImage(pic(soft), x - q, y - q, 2 * q, 2 * q); }
    c.globalAlpha = was;
  }
  function blob(c: Ctx, x: number, y: number, rx: number, ry: number, rgb: string, a: number): void {
    if (a <= 0 || rx <= 0 || ry <= 0) return;
    c.save(); c.translate(x, y); c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.4, `rgba(${rgb},${a * 0.38})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.fillRect(-rx, -rx, 2 * rx, 2 * rx); c.restore();
  }

  // ── words ────────────────────────────────────────────────────────────
  function face(c: Ctx, px: number, f: string, weight: number, track: number): void { c.font = `${weight} ${px}px ${f}`; c.letterSpacing = `${track * px}px`; }
  function type(c: Ctx, s: string, x: number, y: number, px: number, f: string, o: { a?: number; soft?: number; weight?: number; track?: number; middle?: boolean; rgb?: string; shade?: number } = {}): void {
    const a = o.a ?? 1;
    if (a <= 0.003) return;
    c.save(); c.globalAlpha *= cl(a);
    if ((o.soft ?? 0) > 0.4) c.filter = `blur(${o.soft}px)`;
    face(c, px, f, o.weight ?? 500, o.track ?? -0.02);
    c.textAlign = o.middle ? "center" : "left";
    if (o.shade) { c.shadowColor = `rgba(4,3,12,${o.shade})`; c.shadowBlur = 30; }
    c.fillStyle = `rgb(${o.rgb ?? "245,244,250"})`; c.fillText(s, x, y); c.restore();
  }
  /** Words set in rows no wider than `wide`, evened so the last isn't a word on its own: [word, its number, how far along]. */
  function rows(c: Ctx, words: string[], px: number, wide: number, f: string, weight: number, track: number): Array<{ w: number; at: Array<[number, number]> }> {
    c.save(); face(c, px, f, weight, track);
    const sp = c.measureText(" ").width, ws = words.map((w) => c.measureText(w).width);
    c.restore();
    const set = (most: number) => {
      const rs: Array<{ w: number; at: Array<[number, number]> }> = [{ w: 0, at: [] }];
      let x = 0;
      ws.forEach((m, i) => {
        if (x && x + m > most) { rs.push({ w: 0, at: [] }); x = 0; }
        const r = rs[rs.length - 1]; r.at.push([i, x]); x += m; r.w = x; x += sp;
      });
      return rs;
    };
    const first = set(wide);
    if (first.length < 2) return first;
    let lo = wide * 0.5, hi = wide;
    for (let k = 0; k < 9; k++) { const mid = (lo + hi) / 2; if (set(mid).length > first.length) lo = mid; else hi = mid; }
    return set(hi);
  }
  /**
   * A line as it is written on the frame: a sentence at a time, and a long
   * sentence in two or three at its commas, so there is never more up than
   * two rows and the picture keeps the frame. The next is there as soon as
   * the last is gone.
   */
  const MOST = 92;
  const split = new WeakMap<object, Array<SceneLine & { after?: boolean; before?: boolean }>>();
  function parts(l: SceneLine): Array<SceneLine & { after?: boolean; before?: boolean }> {
    const had = split.get(l);
    if (had) return had;
    const len = (ws: SceneLine["words"]): number => ws.reduce((n, w) => n + w.s.length + 1, 0), runs: Array<SceneLine["words"]> = [];
    let run: SceneLine["words"] = [];
    for (const w of l.words) { run.push(w); if (/[.!?…]["”’')\]]*$/.test(w.s) && !/^(Mr|Mrs|Ms|Dr|St|[A-Z]|([A-Z]\.)+[A-Z]?)\.$/.test(w.s)) { runs.push(run); run = []; } }
    if (run.length) runs.push(run);
    /* One or two words alone are read with what they follow. */
    const whole: Array<SceneLine["words"]> = [];
    for (const r of runs) { const last = whole[whole.length - 1]; if (last && (r.length < 3 || last.length < 3) && len(last) + len(r) <= MOST) last.push(...r); else whole.push([...r]); }
    const cut = (r: SceneLine["words"]): Array<SceneLine["words"]> => {
      if (len(r) <= MOST) return [r];
      let best = -1, score = -1e9;
      for (let i = 2; i < r.length - 2; i++) { const s = (/[,;:—–]["”’')]*$/.test(r[i].s) ? 40 : 0) - Math.abs(len(r.slice(0, i + 1)) - len(r) / 2); if (s > score) { score = s; best = i; } }
      return best < 0 ? [r] : [...cut(r.slice(0, best + 1)), ...cut(r.slice(best + 1))];
    };
    const all = whole.flatMap(cut), made = all.map((ws, i) => ({ text: "", words: ws, end: i < all.length - 1 ? all[i + 1][0].t : l.end, before: i > 0, after: i < all.length - 1 }));
    split.set(l, made);
    return made;
  }
  /** A line as it is said: whole from just before its first word, each word brighter as it is reached. */
  function said(c: Ctx, kit: SceneKit, l: SceneLine & { after?: boolean; before?: boolean }, t: number, next: number): void {
    const a = l.words[0]?.t ?? 0, gone = l.after ? l.end - 0.12 : Math.min(l.end + 0.75, next - 0.5), A = out(l.before ? sg(t, a - 0.12, a + 0.14) : sg(t, a - 0.45, a + 0.1)) * (1 - ss(sg(t, gone - (l.after ? 0.16 : 0.4), gone)));
    if (A <= 0) return;
    const px = 62, x = 150, lh = px * 1.2, R = rows(c, l.words.map((w) => w.s), px, 1420, kit.faces.say, 500, -0.02), y0 = 948 - (R.length - 1) * lh;
    over(c); c.globalAlpha = 1;
    const cy = y0 + ((R.length - 1) * lh) / 2, g = c.createRadialGradient(0, 0, 50, 0, 0, 1250);
    g.addColorStop(0, `rgba(5,4,14,${0.82 * A})`); g.addColorStop(0.55, `rgba(5,4,14,${0.46 * A})`); g.addColorStop(1, "rgba(5,4,14,0)");
    /* Wide and low: it is behind the line, and leaves what is above it alone. */
    c.save(); c.translate(x + 380, cy); c.scale(1, 0.26); c.fillStyle = g; c.fillRect(-W, -H * 3, W * 2, H * 6); c.restore();
    R.forEach((r, j) => r.at.forEach(([i, dx]) => {
      const w = l.words[i], u = ss(sg(t, w.t - 0.16, w.t + 0.34)), hot = u * (1 - ss(sg(t, w.t + 0.3, w.t + 1.1))), en = l.before ? 1 : out(sg(t, a - 0.5 + i * 0.018, a + 0.15 + i * 0.018)), y = y0 + j * lh + 16 * (1 - en) - 2 * u;
      type(c, w.s, x + dx, y, px, kit.faces.say, { a: A * en * mix(0.42, 1, u), soft: (1 - en) * 6, shade: 0.55 });
      if (hot > 0.05) { add(c); type(c, w.s, x + dx, y, px, kit.faces.say, { a: A * hot * 0.32, soft: 9, rgb: "190,210,255" }); over(c); }
    }));
  }
  function words(c: Ctx, kit: SceneKit, l: Words, t: number): void {
    const A = key(l.a, t, 1) * (l.out === undefined ? 1 : 1 - ss(sg(t, l.out - (l.fade ?? 0.5), l.out)));
    if (A <= 0) return;
    const q = l.face === "quote", f = q ? kit.faces.quote : kit.faces.say, px = key(l.px, t, 90), x = key(l.x, t, 190), y = key(l.y, t, 420), track = q ? -0.012 : -0.02, weight = q ? 400 : 500;
    const list = l.text.split(/\s+/).filter(Boolean), R = rows(c, list, px, l.wide ?? 1680, f, weight, track), lh = px * (q ? 1.5 : 1.25), t0 = l.in ?? -9, soft = key(l.soft, t, 0);
    if (l.shade) {
      const cy = y + ((R.length - 1) * lh) / 2 - px * 0.5, cx = l.middle ? x : x + 420, k = A * l.shade * out(sg(t, t0 - 0.3, t0 + 0.5)), g = c.createRadialGradient(cx, cy, 60, cx, cy, 1300);
      g.addColorStop(0, `rgba(4,5,10,${0.85 * k})`); g.addColorStop(0.5, `rgba(4,5,10,${0.5 * k})`); g.addColorStop(1, "rgba(4,5,10,0)");
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    R.forEach((r, j) => r.at.forEach(([i, dx]) => {
      const u = out(sg(t, t0 + i * 0.07, t0 + i * 0.07 + 0.55));
      type(c, list[i], (l.middle ? x - r.w / 2 : x) + dx, y + j * lh + px * 0.16 * (1 - u), px, f, { a: A * u, soft: (1 - u) * 9 + soft, weight, track, shade: 0.6 });
    }));
    const u = out(sg(t, t0 + 0.1, t0 + 0.9)), sx = l.middle ? x : x + 4;
    if (l.lead) type(c, l.lead, sx, y - px * 1.02, 44, kit.faces.say, { a: A * out(sg(t, t0 - 0.3, t0 + 0.3)) * 0.72, weight: 400, track: 0, middle: l.middle, shade: 0.8 });
    if (l.who) type(c, l.who, sx, y + (R.length - 1) * lh + Math.max(64, px * 0.92), 38, kit.faces.say, { a: A * u * 0.66, weight: 400, track: 0, middle: l.middle, shade: 0.6 });
  }

  // ── layers ───────────────────────────────────────────────────────────
  function stars(c: Ctx, T: Tools, t: number, a: number, speed: number): void {
    add(c);
    for (let i = 0; i < 420; i++) {
      const z = ((((rnd(i, 3) * 8 - t * speed * 8) % 8) + 8) % 8) + 0.4, an = rnd(i, 1) * 6.283, q = (200 + rnd(i, 2) * 2700) / z;
      dot(c, T, W / 2 + Math.cos(an) * q, H * 0.48 + Math.sin(an) * q * 0.8, mix(2.6, 0.8, cl(z / 5)), a * (0.2 + 0.8 * rnd(i, 4)) * cl((8.4 - z) / 3), i % 9 === 0 ? "rose" : i % 5 === 0 ? "cool" : "white", z < 1.6 ? 0.4 : 0);
    }
    over(c);
  }
  /** Where a body is and how wide, at a moment. */
  const lies = (b: Body, t: number): { x: number; y: number; w: number } => ({ x: key(b.x, t, W / 2), y: key(b.y, t, H / 2), w: key(b.w, t, 600) / Math.max(1, key(b.far, t, 1)) });
  function body(c: Ctx, T: Tools, b: Body, t: number, A: number): void {
    const im = T.kit.image(b.img);
    if (!im || A <= 0) return;
    const { x, y, w } = lies(b, t), h = (w * im.height) / im.width, [ax, ay] = b.about ?? [0.5, 0.5], bright = key(b.bright, t, 1), soft = key(b.soft, t, 0);
    if (w >= 5) {
      c.save(); c.globalAlpha *= A; c.translate(x, y); c.rotate(key(b.turn, t, 0));
      const f = [bright !== 1 ? `brightness(${bright.toFixed(3)})` : "", soft > 0.4 ? `blur(${soft.toFixed(1)}px)` : ""].filter(Boolean).join(" ");
      if (f) c.filter = f;
      c.drawImage(pic(im), -w * ax, -h * ay, w, h); c.restore();
    }
    /* Too far to have a shape, a thing is a light. */
    if (w < 190) { add(c); dot(c, T, x, y, 3, A * sg(w, 190, 60) * 0.9, "white", 1); over(c); }
  }
  function sun(c: Ctx, x: number, y: number, a: number): void {
    if (a <= 0) return;
    add(c);
    blob(c, x, y, 900, 520, TINT.cool, 0.26 * a); blob(c, x, y, 300, 190, TINT.warm, 0.5 * a); blob(c, x, y, 60, 60, "255,252,246", a); blob(c, x, y, 1500, 9, "190,212,255", 0.55 * a);
    over(c);
  }
  function rings(c: Ctx, T: Tools, l: Rings, t: number, A: number): void {
    const x = key(l.x, t, W / 2), y = key(l.y, t, H / 2), rgb = TINT[l.tint ?? "white"];
    add(c);
    for (const s of l.at) {
      const u = sg(t, s, s + 2.4);
      if (u <= 0 || u >= 1) continue;
      const r = mix(4, l.grow ?? 1700, Math.pow(u, 1.6));
      for (const [lw, al] of [[2, 0.8], [14, 0.14]]) { c.globalAlpha = A * (1 - u) * al; c.strokeStyle = `rgb(${rgb})`; c.lineWidth = lw; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); }
      c.globalAlpha = 1; dot(c, T, x, y, 4, A * (1 - u) * 0.9, "white", 1);
    }
    c.globalAlpha = 1; over(c);
  }
  /** A window's outline: a rounded rect, narrower at the foot by `lean`. */
  function outline(c: Ctx, x: number, y: number, w: number, h: number, r: number, lean: number): void {
    const X = x - w / 2, Y = y - h / 2, k = lean * w * 0.045, q = Math.min(r, w / 2, h / 2);
    c.beginPath();
    if (k < 0.5) { c.roundRect(X, Y, w, h, q); return; }
    c.moveTo(X + q, Y); c.lineTo(X + w - q, Y); c.quadraticCurveTo(X + w, Y, X + w - k * 0.2, Y + q * 0.9); c.lineTo(X + w - k, Y + h - q * 0.8); c.quadraticCurveTo(X + w - k * 1.3, Y + h, X + w - k - q, Y + h);
    c.lineTo(X + k + q, Y + h); c.quadraticCurveTo(X + k * 1.3, Y + h, X + k, Y + h - q * 0.8); c.lineTo(X + k * 0.2, Y + q * 0.9); c.quadraticCurveTo(X, Y, X + q, Y); c.closePath();
  }
  function windowed(c: Ctx, T: Tools, l: Window, t: number, A: number): void {
    const w = key(l.w, t, 0), h = key(l.h, t, 0);
    if (A <= 0 || w < 1 || h < 1) return;
    const x = key(l.x, t, W / 2), y = key(l.y, t, H / 2), lean = cl(key(l.lean, t, 0)), r = key(l.round, t, 0.03) * (Math.min(w, h) / 2), edge = key(l.edge, t, 1), rgb = TINT[l.tint ?? "white"], glow = key(l.glow, t, 0), fill = key(l.fill, t, l.view ? 1 : 0.8);
    const film = l.clip && T.kit.clip ? T.kit.clip(l.clip) : null;
    /* Small enough, it is a point of light. */
    const point = 1 - sg(Math.max(w, h), 16, 90);
    c.save(); c.globalAlpha = A * fill * (1 - point);
    if (glow > 0) { c.shadowColor = `rgba(${rgb},${(0.6 * glow).toFixed(3)})`; c.shadowBlur = 120; }
    outline(c, x, y, w, h, r, lean); c.fillStyle = "#060910"; c.fill(); c.restore();
    if (l.view && point < 1) {
      c.save(); outline(c, x, y, w, h, r, lean); c.clip(); c.globalAlpha = A * (1 - point);
      /* What is inside keeps its shape and fills the window from the middle. */
      const k = Math.max(w / W, h / H, 0.02);
      c.translate(x, y); c.scale(k, k); c.translate(-W / 2, -H / 2);
      view(c, T, l.view, t, true); c.restore();
    } else if (film && film.width > 0 && point < 1) {
      /* Real footage: it keeps its shape and covers the window from the middle. */
      const k = Math.max(w / film.width, h / film.height), fw = film.width * k, fh = film.height * k;
      c.save(); outline(c, x, y, w, h, r, lean); c.clip(); c.globalAlpha = A * (1 - point); c.drawImage(pic(film.image), x - fw / 2, y - fh / 2, fw, fh); c.restore();
    } else if (l.empty && !film) {
      c.save(); outline(c, x, y, w, h, r, lean); c.clip(); add(c); blob(c, x, y - h * 0.1, w * 0.58, h * 0.62, "60,84,140", 0.3 * A * (1 - point)); over(c); c.restore();
      type(c, l.empty, x, y + 12, 46, T.kit.faces.say, { a: 0.62 * A * sg(w, 500, 1000), middle: true });
    }
    if (edge > 0 && point < 1) {
      add(c);
      for (const [lw, al] of [[2.5, 0.95], [9, 0.22], [30, 0.07]]) { c.globalAlpha = A * edge * al * (1 - point); c.strokeStyle = `rgb(${rgb})`; c.lineWidth = lw; outline(c, x, y, w, h, r, lean); c.stroke(); }
      c.globalAlpha = 1; over(c);
    }
    if (point > 0) { add(c); c.globalAlpha = 1; dot(c, T, x, y, Math.max(3, Math.min(13, Math.max(w, h) / 2)), A * point, l.tint ?? "white", 1); over(c); }
  }

  // ── the road, and what it turns into ─────────────────────────────────
  const F = 1150, HY = H * 0.47, CY = 0.62;
  const beside = (p: Road["places"][number]): number => p.side * ((p.gap ?? 1.75) + p.size);
  /** The ground's pixels: a real surface laid flat to the horizon, a smooth road down the middle, lit from the sky's edge. */
  function ground(T: Tools, img: string, cz: number, A: number): boolean {
    const g = T.kit.pixels(img);
    if (!g) return false;
    const gw = T.ground.c.width, gh = T.ground.c.height, s = W / gw, im = T.ground.x.createImageData(gw, gh), d = im.data, n = g.w, m = g.h, px = g.data;
    /* A mirrored tile, read between four points. */
    const at = (u: number, v: number): number => {
      let a = Math.abs(u) % 2, b = Math.abs(v) % 2; a = (a > 1 ? 2 - a : a) * (n - 1.01); b = (b > 1 ? 2 - b : b) * (m - 1.01);
      const x = a | 0, y = b | 0, fx = a - x, fy = b - y, o = (y * n + x) * 4, q = o + n * 4;
      return ((px[o] * (1 - fx) + px[o + 4] * fx) * (1 - fy) + (px[q] * (1 - fx) + px[q + 4] * fx) * fy) / 255;
    };
    for (let Y = Math.ceil(HY / s); Y < gh; Y++) {
      const dy = (Y + 0.5) * s - HY, dist = (F * CY) / dy, z = dist + cz, sunny = Math.exp(-dy / 210), fog = Math.exp(-dist / 26), fine = cl(1 - dist / 9), edge = cl(dy / 3) * A * 255;
      for (let X = 0, o = Y * gw * 4; X < gw; X++, o += 4) {
        const sx = (X + 0.5) * s, x = ((sx - W / 2) * dist) / F, side = Math.exp(-Math.pow((sx - 1050) / 900, 2));
        const a0 = at(x * 0.15, z * 0.15) * 0.62 + at(x * 0.0465 + z * 0.0255 + 0.37, z * 0.0465 - x * 0.0255 + 0.37) * 0.5, rough = Math.pow(cl(a0 * 1.05), 1.9) * 2.1;
        const on = 1 - ss(sg(Math.abs(x) + (a0 - 0.45) * 0.16, 1.36, 1.5)), t1 = fine > 0 ? at(x * 1.1, z * 1.1) * fine + 0.4 * (1 - fine) : 0.4, a = rough * (1 - on) + (0.085 + t1 * t1 * 0.13) * on, l = sunny * side * 0.75;
        const R = a * (0.186 + l), G = a * (0.192 + l * 0.93), B = a * (0.21 + l * 0.86);
        d[o] = (0.1 * side + (R - 0.1 * side) * fog) * 255; d[o + 1] = (0.115 * side + (G - 0.115 * side) * fog) * 255; d[o + 2] = (0.15 * side + (B - 0.15 * side) * fog) * 255; d[o + 3] = edge;
      }
    }
    T.ground.x.putImageData(im, 0, 0);
    return true;
  }
  function road(c: Ctx, T: Tools, l: Road, t: number, small: boolean): void {
    const cz = key(l.go, t, 1), br = l.apart === undefined ? -9 : t - l.apart, gone = ss(sg(br, 0, 1.6));
    add(c);
    blob(c, W / 2, HY, 1700, 330, "44,74,140", 0.55 * (1 - gone)); blob(c, W / 2 + 120, HY, 1200, 110, "150,186,240", 0.42 * (1 - gone)); blob(c, W / 2 + 90, HY, 560, 46, "255,240,226", 0.75 * (1 - gone));
    over(c);
    if (gone < 1 && ground(T, l.ground, cz, 1 - gone)) { c.save(); c.imageSmoothingEnabled = true; c.drawImage(pic(T.ground.c), 0, 0, W, H); c.restore(); }
    const pr = (x: number, y: number, z: number): [number, number, number] => { const d = z - cz; return [W / 2 + (F * x) / d, HY + (F * (CY - y)) / d, d]; };
    const li = 1 - ss(sg(br, -0.1, 0.8));
    if (li > 0) {
      add(c);
      const strip = (x: number, wd: number, z0: number, z1: number, a: number, rgb: string) => {
        const n = Math.max(z0, cz + 0.35);
        if (n >= z1) return;
        const [a1, b1] = pr(x - wd, 0, n), [a2] = pr(x + wd, 0, n), [a3, b3] = pr(x + wd, 0, z1), [a4] = pr(x - wd, 0, z1);
        c.globalAlpha = a * li; c.fillStyle = `rgb(${rgb})`; c.beginPath(); c.moveTo(a1, b1); c.lineTo(a2, b1); c.lineTo(a3, b3); c.lineTo(a4, b3); c.fill();
      };
      for (const s of [-1.35, 1.35]) { strip(s, 0.017, 0, 60, 0.9, "206,214,255"); strip(s, 0.05, 0, 60, 0.1, "170,196,255"); }
      for (let z = Math.floor(cz / 1.3) * 1.3; z < cz + 34; z += 1.3) strip(0, 0.02, z, z + 0.6, 0.8 * cl((cz + 30 - z) / 14), "240,230,255");
      c.globalAlpha = 1; over(c);
    }
    const near = small ? 0.5 : 1;
    [...l.places].sort((a, b) => b.far - a.far).forEach((p) => {
      const im = T.kit.image(p.img), x = beside(p), [X, Y, d] = pr(x, p.size * 1.05, p.far);
      if (!im || d < 0.8) return;
      const q = (F * p.size) / d, A = (1 - ss(sg(br, 0.1, 1))) * cl((d - 0.8) / 0.7), soft = Math.min(26, Math.abs(1 / d - 1 / 4.6) * 34) * near;
      if (A <= 0 || X - q > W * 1.6 || X + q < -W * 0.6) return;
      const [, Y0] = pr(x, 0, p.far);
      c.save(); c.translate(X + q * 0.1, Y0); c.scale(1, 0.16);
      const g = c.createRadialGradient(0, 0, q * 0.1, 0, 0, q * 1.25);
      g.addColorStop(0, `rgba(0,0,3,${0.8 * A})`); g.addColorStop(0.6, `rgba(0,0,3,${0.42 * A})`); g.addColorStop(1, "rgba(0,0,3,0)");
      c.fillStyle = g; c.fillRect(-2 * q, -2 * q, 4 * q, 4 * q); c.restore();
      add(c);
      const rim = c.createRadialGradient(X, Y, q * 0.94, X, Y, q * 1.16);
      rim.addColorStop(0, `rgba(150,180,240,${0.2 * A})`); rim.addColorStop(1, "rgba(150,180,240,0)");
      c.fillStyle = rim; c.fillRect(X - q * 1.2, Y - q * 1.2, q * 2.4, q * 2.4); over(c);
      c.save(); c.globalAlpha *= A; if (soft > 0.5) c.filter = `blur(${soft.toFixed(1)}px)`; c.drawImage(pic(im), X - q, Y - q, 2 * q, 2 * q); c.restore();
      const na = l.named ? ss(sg(t, l.named[0] - 0.35, l.named[0] + 0.35)) * (1 - ss(sg(t, l.named[1] - 0.7, l.named[1]))) : 0;
      type(c, p.name, cl(X, 150, W - 160), Math.max(78, Y - q - Math.max(18, q * 0.12)), cl(q * 0.42, 26, 58), T.kit.faces.say, { a: A * na * cl((d - 1.4) / 1), middle: true, shade: 0.8 });
    });
  }
  const COUNT = 1500;
  /** Where a body's own light is, so a swarm can gather into it: points taken where it is brightest. */
  const outlines = new WeakMap<object, number[]>();
  function pointsOf(tex: TablePicture): number[] {
    const had = outlines.get(tex);
    if (had) return had;
    const step = Math.max(1, Math.floor(tex.w / 240)), sum: number[] = [], spot: number[] = [];
    let s = 0;
    for (let y = 0; y < tex.h; y += step) for (let x = 0; x < tex.w; x += step) {
      const o = (y * tex.w + x) * 4, v = tex.data[o + 3] > 120 ? Math.pow(tex.data[o + 1] / 255, 1.2) : 0;
      if (v > 0.02) { s += v; sum.push(s); spot.push(x / tex.w, y / tex.h); }
    }
    const made: number[] = [];
    for (let i = 0; i < COUNT && sum.length; i++) {
      const want = rnd(i, 21) * s;
      let lo = 0, hi = sum.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (sum[mid] < want) lo = mid + 1; else hi = mid; }
      made.push(spot[lo * 2] + (rnd(i, 22) * step) / tex.w, spot[lo * 2 + 1] + (rnd(i, 23) * step) / tex.h);
    }
    outlines.set(tex, made);
    return made;
  }
  function swarm(c: Ctx, T: Tools, l: Swarm, t: number, A: number): void {
    const br = t - l.start;
    if (br < -0.1 || A <= 0) return;
    const cz = l.from ? key(l.from.go, t, 1) : 1, into = l.into, tex = into ? T.kit.pixels(into.img) : null, pts = tex ? pointsOf(tex) : null, b = into && tex ? lies(into.body, t) : null;
    add(c);
    for (let i = 0; i < COUNT; i++) {
      const delay = rnd(i, 5), u = ss(sg(br, delay * 0.9, 1.5 + delay * 0.9)), pace = 0.6 + rnd(i, 6), th = rnd(i, 7) * 6.283;
      const zz = (((rnd(i, 8) * 13 - Math.max(0, br) * (1 + 1.3 * sg(br, 1, 5)) * pace) % 13) + 13) % 13 + 0.3;
      let x = Math.cos(th) * (0.7 + rnd(i, 10) * 5) * 1.26, y = Math.sin(th) * (0.7 + rnd(i, 10) * 5) * 0.8 + CY, z = cz + zz;
      /* It leaves from where it was: the road's own lines and places. */
      if (l.from) {
        const k = i % 5, z0 = 0.5 + Math.pow(rnd(i, 11), 1.4) * 26, ps = l.from.places;
        let p: [number, number, number];
        if (k < 2 || !ps.length) p = [k ? 1.35 : -1.35, 0, z0];
        else if (k === 2) p = [(rnd(i, 12) - 0.5) * 0.07, 0, Math.floor(z0 / 1.3) * 1.3 + rnd(i, 13) * 0.6];
        else { const q = ps[i % ps.length], a = rnd(i, 12) * 6.283, r = Math.sqrt(rnd(i, 13)) * q.size; p = [beside(q) + Math.cos(a) * r, q.size * 1.05 + Math.sin(a) * r, q.far]; }
        x = mix(p[0], x, u); y = mix(p[1], y, u); z = mix(p[2], z, u);
      }
      const d = z - cz, f = into && pts && b ? ss(sg(t, into.at + delay * 0.9, into.at + 1.3 + delay * 0.7)) : 0;
      let X = W / 2 + (F * x) / d, Y = HY + (F * (CY - y)) / d, size = Math.max(1.3, (F * 0.0045) / d), soft = Math.abs(1 / d - 1 / 3.8) * 17, a = d < 0.3 ? 0 : cl((d - 0.3) / 0.5) * cl((13.2 - d) / 5) * sg(br, 0, 0.35);
      if (f > 0 && pts && b && tex) {
        X = mix(cl(X, -300, W + 300), b.x + (pts[i * 2] - 0.5) * b.w, f); Y = mix(cl(Y, -300, H + 300), b.y + (pts[i * 2 + 1] - 0.5) * ((b.w * tex.h) / tex.w), f);
        soft *= 1 - f; size = mix(size, 1.5, f); a = mix(a, 0.9, f) * (1 - ss(sg(t, into!.at + 1.7, into!.at + 2.5)));
      }
      if (l.of === "numbers" && i % 3 && f < 1) {
        const h = (F * 0.15) / Math.max(d, 0.3), w = h * 1.69;
        if (h > 7 && h < 620) { const bb = ((soft * 92) / h) * 1.4; c.globalAlpha = A * cl(1.7 * a * (1 - f) * u * mix(1, 0.5, cl(bb / 12))); c.drawImage(pic(T.digits[i % 48][bb < 1.5 ? 0 : bb < 6 ? 1 : 2]), X - w / 2, Y - h / 2, w, h); c.globalAlpha = 1; }
        a *= mix(1, f, u);
      }
      const r = size + soft;
      dot(c, T, X, Y, r, A * a * Math.pow(size / r, 0.95) * 1.15, ["white", "white", "cool", "rose", "blue"][i % 5], 0.34);
    }
    over(c); c.globalAlpha = 1;
  }

  // ── a view ───────────────────────────────────────────────────────────
  function photo(c: Ctx, T: Tools, v: PhotoView, t: number, small: boolean): void {
    const tex = T.kit.pixels(v.photo);
    if (!tex) return;
    /* Drawn at the frame's own size, or at half inside a window, where half is more than is seen. */
    const scale = small ? Math.min(0.5, quality) : quality, w = Math.round(W * scale), h = Math.round(H * scale);
    if (T.photo.c.width !== w) T.photo = surface(T.kit, w, h);
    const im = T.photo.x.createImageData(w, h), sub = v.detail ? T.kit.pixels(v.detail.img) : null;
    T.kit.table.frame(tex, w, h, t + 1.2, 8, { x: key(v.at[0], t, 0.5), y: key(v.at[1], t, 0.5) }, im.data, {
      close: key(v.close, t, 0.9), pitch: key(v.pitch, t, -0.2), yaw: key(v.yaw, t, 0), roll: key(v.roll, t, 0), light: key(v.light, t, 1), dust: v.dust ?? 1, soft: v.soft ?? 1,
      ...(sub && v.detail ? { detail: { tex: sub, box: v.detail.box } } : {}),
    });
    T.photo.x.putImageData(im, 0, 0);
    c.save(); c.imageSmoothingEnabled = true; c.drawImage(pic(T.photo.c), 0, 0, W, H);
    const rich = key(v.rich, t, 0);
    if (rich > 0) {
      const was = c.globalAlpha;
      c.globalCompositeOperation = "multiply"; c.globalAlpha = was * 0.95 * rich; c.drawImage(pic(T.photo.c), 0, 0, W, H);
      c.globalCompositeOperation = "screen"; c.globalAlpha = was * 0.42 * rich; c.drawImage(pic(T.photo.c), 0, 0, W, H);
    }
    c.restore();
  }
  let quality = 1;
  function view(c: Ctx, T: Tools, v: View, t: number, small: boolean): void {
    if ("photo" in v) return photo(c, T, v, t, small);
    over(c); const base = c.globalAlpha;
    c.fillStyle = "#030409"; c.fillRect(0, 0, W, H);
    for (const l of v.layers) {
      const A = seen(l, t);
      c.save(); c.globalAlpha = base;
      if (l.kind === "stars") stars(c, T, t, A * key(l.a, t, 0.6), l.speed ?? 0.05);
      else if (l.kind === "glow") { add(c); blob(c, key(l.x, t, W / 2), key(l.y, t, H / 2), key(l.rx, t, 900), key(l.ry, t, 500), TINT[l.tint] ?? TINT.cool, A * key(l.a, t, 0.3)); }
      else if (l.kind === "body") body(c, T, l, t, A);
      else if (l.kind === "sun") sun(c, key(l.x, t, W / 2), key(l.y, t, H / 2), A * key(l.a, t, 1));
      else if (l.kind === "words") words(c, T.kit, l, t);
      else if (l.kind === "rings") rings(c, T, l, t, A);
      else if (l.kind === "window") windowed(c, T, l, t, A);
      else if (l.kind === "road") { if (A > 0) road(c, T, l, t, small); }
      else if (l.kind === "swarm") swarm(c, T, l, t, A);
      c.restore();
    }
  }
  /** The film itself: light that spreads from bright things, and darker corners. */
  function finish(c: Ctx, T: Tools, self: unknown, a: number): void {
    over(c); c.globalAlpha = 1;
    /* A browser whose canvas can't blur (Safari's, for years): the light is spread by drawing it very small and large again. */
    if (!T.blurs) { T.b.x.globalCompositeOperation = "copy"; T.b.x.drawImage(pic(self), 0, 0, W / 64, H / 64); c.globalCompositeOperation = "screen"; c.globalAlpha = 0.2 * a; c.drawImage(pic(T.tiny(T.b.c)), 0, 0, W, H); over(c); c.globalAlpha = 1; corners(c); return; }
    T.a.x.globalCompositeOperation = "copy"; T.a.x.filter = "brightness(0.8) contrast(1.7) blur(5px)"; T.a.x.drawImage(pic(self), 0, 0, W / 4, H / 4);
    T.b.x.globalCompositeOperation = "copy"; T.b.x.filter = "blur(11px)"; T.b.x.drawImage(pic(T.a.c), 0, 0, W / 8, H / 8);
    c.globalCompositeOperation = "screen"; c.globalAlpha = 0.3 * a; c.drawImage(pic(T.a.c), 0, 0, W, H); c.globalAlpha = 0.34 * a; c.drawImage(pic(T.b.c), 0, 0, W, H);
    over(c); c.globalAlpha = 1;
    corners(c);
  }
  function corners(c: Ctx): void {
    const v = c.createRadialGradient(W / 2, H * 0.48, H * 0.5, W / 2, H * 0.48, H * 1.12);
    v.addColorStop(0, "rgba(3,2,9,0)"); v.addColorStop(1, "rgba(3,2,9,0.6)"); c.fillStyle = v; c.fillRect(0, 0, W, H);
  }
  function once(c: Ctx, T: Tools, self: unknown, s: TimedScene, t: number): void {
    let n = 0;
    while (n + 1 < s.views.length && t >= s.views[n + 1].from) n += 1;
    const v = s.views[n];
    c.globalAlpha = 1; over(c); view(c, T, v.view, t, false);
    /* A slow dissolve: the view before goes on moving underneath while this one comes up, and is laid over it, going. */
    const u = v.fade && n > 0 ? sg(t, v.from, v.from + v.fade) : 1;
    if (u < 1) {
      const size = (self as Img).width, under = T.under && T.under.c.width === size ? T.under : (T.under = surface(T.kit, size, Math.round((size * H) / W)));
      under.x.setTransform(size / W, 0, 0, size / W, 0, 0); under.x.globalAlpha = 1; over(under.x);
      view(under.x, T, s.views[n - 1].view, t, false);
      c.globalAlpha = 1 - ss(u); over(c); c.drawImage(pic(under.c), 0, 0, W, H); c.globalAlpha = 1;
    }
    finish(c, T, self, "photo" in v.view ? 0.35 : 1);
    s.lines.forEach((l, i) => { if (!l.told && l.words.length) { const next = s.lines.slice(i + 1).find((x) => !x.told && x.words.length)?.words[0].t ?? 1e9; for (const p of parts(l)) said(c, T.kit, p, t, next); } });
    for (const q of s.views) if (q.credit) {
      const a = Math.min(sg(t, q.credit.from, q.credit.from + 0.4), 1 - sg(t, q.credit.to - 0.4, q.credit.to));
      if (a > 0) { c.save(); face(c, 28, T.kit.faces.say, 400, 0); const m = c.measureText(q.credit.text).width; c.restore(); type(c, q.credit.text, W - 60 - m, 64, 28, T.kit.faces.say, { a: 0.7 * a, weight: 400, track: 0, shade: 0.9 }); }
    }
    over(c); c.globalAlpha = 1;
  }

  /**
   * One moment of a scene, `t` seconds into it, on a canvas 1920 by 1080 or
   * the same shape smaller. `play` leaves out what a phone can't do thirty
   * times a second: the shutter, and photos at full size.
   */
  function draw(canvas: { width: number; height: number; getContext(kind: "2d"): unknown }, s: TimedScene, t: number, kit: SceneKit, play = false): void {
    const c = canvas.getContext("2d") as Ctx, T = toolsOf(kit), k = canvas.width / W;
    quality = play ? 1 / 3 : 1;
    const shots = !play && s.fast.some(([a, b]) => t >= a && t <= b) ? 7 : 1;
    for (let i = 0; i < shots; i++) {
      c.setTransform(k, 0, 0, k, 0, 0);
      once(c, T, canvas, s, shots === 1 ? t : Math.max(0, t + (i / shots - 0.43) / 75));
      if (shots > 1) { const A = T.acc.x; A.globalAlpha = 1 / (i + 1); A.globalCompositeOperation = i ? "source-over" : "copy"; A.drawImage(pic(canvas), 0, 0, W, H); }
    }
    if (shots > 1) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; over(c); c.drawImage(pic(T.acc.c), 0, 0, canvas.width, canvas.height); }
  }
  return { draw, key };
}
