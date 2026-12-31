/**
 * SKETCH'S DRAWINGS — motion graphics made in code (doc 22, row 9c's last
 * half; design/canvas Studio.dc.html, `MGT` and `mgDraw`).
 *
 * A drawing is two things: a design and a few words. Everything you see is
 * arithmetic over those two — "every one is code: a design and a few words.
 * Change a word and it redraws." So what is stored is the design and the
 * words (`Drawing`), never a picture, and the picture is drawn on demand.
 *
 * THE DRAWING CODE IS THE CANVAS'S, line for line. `shapes` below is
 * `mgDraw` ported: same frame (960×540), same positions, same easing, same
 * timing. test/sketch.test.ts runs the prototype's own function beside this
 * one over every design and checks they place the same marks, so the two
 * can't drift apart unnoticed.
 *
 * ONE DEPARTURE: the canvas sets some words in Instrument Serif. The product
 * is set in one face (src/ui/tokens.ts, "No italics, no serif, anywhere"),
 * so here those words keep their size and colour and take the house font.
 *
 * GRAPHICS ARE CODE, NEVER PIXELS (invariant 8). An SVG of rects, circles,
 * paths and text, and `hasNoRaster` from src/graphics.ts is checked on every
 * drawing by the test rather than trusted.
 *
 * NO MODEL HERE. Which design a shot gets and its words are chosen by
 * src/sketch-draw.ts; this file only says what the designs are, checks a
 * drawing's shape, and draws it.
 */

import { withGeo } from "./geo.ts";
import { FONT } from "./ui/tokens.ts";

/** A field: its name in the words, and how the canvas asks for it. `long` takes several lines. */
export interface DesignField {
  id: string;
  label: string;
  long?: boolean;
}

export interface Design {
  name: string;
  line: string;
  fields: DesignField[];
}

const f = (id: string, label: string, long = false): DesignField => (long ? { id, label, long } : { id, label });

/** The canvas's designs, in its order, in its words. */
export const DESIGNS = {
  signal: { name: "Signal", line: "Two places, and a message crossing between them.", fields: [f("from", "From"), f("to", "To"), f("time", "How long it takes"), f("back", "Comes back (yes or no)")] },
  rings: { name: "Broadcast", line: "Rings spreading from a source over the horizon.", fields: [f("label", "What’s sending"), f("caption", "Caption")] },
  count: { name: "Counter", line: "One number, counting up to itself.", fields: [f("number", "The number"), f("unit", "Under it"), f("caption", "Caption")] },
  noise: { name: "Noise to signal", line: "Static that settles into a picture.", fields: [f("from", "While it’s noise"), f("to", "When it settles")] },
  path: { name: "Trajectory", line: "A path from one place to another. It arrives, or it misses.", fields: [f("from", "From"), f("to", "To"), f("caption", "Caption"), f("miss", "Misses (yes or no)")] },
  quote: { name: "Quote", line: "Words typed out, then who said them.", fields: [f("text", "The words", true), f("who", "Who, and when")] },
  layers: { name: "Layers", line: "Separate frames sliding together into one.", fields: [f("a", "First"), f("b", "Second"), f("c", "Third"), f("result", "Together they make")] },
  print: { name: "Print-out", line: "A picture arriving line by line, like a fax.", fields: [f("caption", "Caption"), f("stretch", "How much too wide (1 to 1.6)")] },
  timeline: { name: "Timeline", line: "Dates along a line, one at a time.", fields: [f("items", "One per line — year: what", true)] },
  chart: { name: "Bar chart", line: "Numbers as bars that grow, one after another.", fields: [f("items", "One per line — label: number", true), f("unit", "Unit after each number"), f("caption", "Caption")] },
  wave: { name: "Sound", line: "A sound made visible — a beep, a voice, a signal.", fields: [f("label", "What you’re hearing"), f("caption", "Caption")] },
  receipt: { name: "Receipt", line: "A claim on screen with its source and what backs it.", fields: [f("claim", "The claim", true), f("source", "Its source"), f("verdict", "Checked, attributed, single, or unsourced")] },
  captions: { name: "Captions", line: "Just the words, big, as they’re said.", fields: [f("text", "The words", true)] },
  compare: { name: "Side by side", line: "Two pictures next to each other, so the difference shows.", fields: [f("left", "Left"), f("right", "Right"), f("caption", "Caption")] },
  /*
   * THE ESSAY KIT (20 Dec, the upgrade list's second swing): the graphics a
   * video essay is made of when there is little footage — what somebody
   * posted, what a paper printed, the passage in a document, where things
   * are, who someone is, and two numbers set against each other. Not the
   * canvas's; drawn in the same engine, on the same frame, by the same rules.
   */
  post: { name: "Post", line: "Something someone posted, as a card: who, what they wrote, and when.", fields: [f("platform", "Where (X, Reddit, YouTube, TikTok)"), f("name", "Name"), f("handle", "Handle"), f("text", "What they wrote", true), f("when", "When"), f("stat", "Likes or views")] },
  headline: { name: "Headline", line: "A newspaper or site's headline, as it ran.", fields: [f("outlet", "Paper or site"), f("headline", "The headline", true), f("deck", "The line under it"), f("when", "When")] },
  document: { name: "Document", line: "A page of a document, with the passage that matters lit and read out.", fields: [f("title", "The document"), f("passage", "The passage", true), f("page", "Page or section")] },
  map: { name: "Map", line: "Places as pins, joined in order. A diagram, not to scale.", fields: [f("places", "The places, one a line", true), f("caption", "Caption")] },
  /* Real shapes, and real places (src/geo.ts, decision 202). */
  atlas: { name: "Real map", line: "A true map: countries, states or provinces filled in, and places pinned where they really are.", fields: [f("lit", "Countries, states or provinces to fill in, one a line", true), f("places", "Places to pin, one a line", true), f("joined", "Join the places in order (yes or no)"), f("caption", "Caption")] },
  scale: { name: "True size", line: "Two sizes at the same scale, one laid over the other: an area of land, or a country, state or province.", fields: [f("a", "An area (5 million acres) or a place"), f("aLabel", "What it is"), f("b", "A country, state or province"), f("caption", "Caption")] },
  person: { name: "Name card", line: "Who someone is: their name and what they are.", fields: [f("name", "Name"), f("role", "What they are"), f("note", "One line about them")] },
  versus: { name: "Two numbers", line: "Two figures side by side, counting up, with bars to compare them.", fields: [f("leftLabel", "Left label"), f("left", "Left figure"), f("rightLabel", "Right label"), f("right", "Right figure"), f("caption", "Caption")] },
  under: { name: "Under the ground", line: "The land cut open: what is on top, and what is stored underneath it, whose level can fall.", fields: [f("top", "On top of the land"), f("store", "What is underneath"), f("caption", "Caption"), f("falls", "Its level falls (yes or no)")] },
} as const satisfies Record<string, Design>;

export type DesignId = keyof typeof DESIGNS;
export const DESIGN_IDS = Object.keys(DESIGNS) as DesignId[];
/** The essay kit's designs, which are this file's own and not ported from the canvas. */
export const ESSAY_KIT: DesignId[] = ["post", "headline", "document", "map", "atlas", "scale", "person", "versus", "under"];

/**
 * The designs Sketch reaches for on his own when a shot just says what it
 * shows. The canvas offers the other three — a receipt, side by side, just
 * the words — as ways of their own that a person chooses (`WAYS`), and a
 * receipt in particular says what backs a claim, which is a verdict Sketch
 * has no business drawing.
 */
export const SKETCH_PICKS: DesignId[] = ["signal", "rings", "count", "noise", "path", "quote", "layers", "print", "timeline", "chart", "wave", "post", "headline", "document", "atlas", "scale", "person", "versus", "under"];

/**
 * THE LINE AS THE PICTURE (decision 93): what a shot with no picture shows —
 * the words said over it, set large, each lighting as it is said. It is the
 * engine's, so the player and the finished file draw the same thing, and it
 * is not a design: nobody picks it, Sketch never makes one, and nothing
 * stores one (`parseDrawing` refuses it). A picture put on the shot replaces it.
 */
export type LineDesign = "line" | "title";
export const lineDrawing = (text: string, seed: number): Shown => ({ design: "line", words: { text: text.replace(/\s+/g, " ").trim(), seed: String(seed) } });
/** What a shot can draw: a drawing, or its own line. */
export interface Shown { design: DesignId | LineDesign; words: Record<string, string> }
/** What a drawing is called. */
export const designName = (d: DesignId | LineDesign): string => (d === "line" ? "Your words" : d === "title" ? "Title card" : DESIGNS[d].name);

export interface Drawing {
  design: DesignId;
  /** Every field of the design, by id. A field left out is drawn as nothing. */
  words: Record<string, string>;
}

export class DrawingShapeError extends Error {}

/** The longest any one field may be: a caption is a line, a list a few. */
export const FIELD_MAX = 160;
export const LONG_FIELD_MAX = 400;

/**
 * A drawing in, checked: a known design, and only that design's fields, each
 * a string of sensible length. Anything else is refused whole — a drawing
 * with a field its design doesn't draw would be a drawing nobody can see
 * the words of.
 */
export function parseDrawing(v: unknown): Drawing {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new DrawingShapeError("a drawing is an object");
  const o = v as Record<string, unknown>;
  for (const k of Object.keys(o)) if (k !== "design" && k !== "words") throw new DrawingShapeError(`drawing.${k} isn't part of a drawing`);
  if (typeof o.design !== "string" || !(DESIGN_IDS as string[]).includes(o.design)) throw new DrawingShapeError(`drawing.design isn't a design: ${String(o.design)}`);
  const design = o.design as DesignId;
  if (!o.words || typeof o.words !== "object" || Array.isArray(o.words)) throw new DrawingShapeError("drawing.words is an object");
  const fields: readonly DesignField[] = DESIGNS[design].fields;
  const words: Record<string, string> = {};
  for (const [k, w] of Object.entries(o.words as Record<string, unknown>)) {
    const field = fields.find((x) => x.id === k);
    if (!field) throw new DrawingShapeError(`drawing.words.${k} isn't drawn by ${design}`);
    if (typeof w !== "string") throw new DrawingShapeError(`drawing.words.${k} is words`);
    if (w.length > (field.long ? LONG_FIELD_MAX : FIELD_MAX)) throw new DrawingShapeError(`drawing.words.${k} is too long to draw`);
    words[k] = w;
  }
  for (const x of fields) words[x.id] ??= "";
  return { design, words };
}

/**
 * A title card, which needs no choosing: the canvas draws every card as a
 * quote, its words the shot's own with "Title: " or "End card: " taken off
 * (`cardOf`). Deterministic first — no model is asked for this.
 */
export function cardDrawing(what: string): Drawing {
  return { design: "quote", words: { text: String(what || "").replace(/^Title: |^End card: /, ""), who: "" } };
}

// ── the drawing itself: the canvas's mgDraw, ported ─────────────────────────

/** The frame the canvas draws on. */
export const FW = 960;
export const FH = 540;


interface PathMark { d: string; stroke: string; w: number; fill: string; draw: number; dots: boolean; op: number }
interface CircleMark { cx: number; cy: number; r: number; fill: string; stroke: string; w: number; op: number }
interface TextMark { x: number; y: number; t: string; size: number; fill: string; anchor: "start" | "middle" | "end"; serif: boolean; weight: number; op: number; id: string; /** How many of its letters are lit; the rest wait, dim. */ lit?: number; /** How far apart its letters are set, as a share of their size. */ track?: number }
/** A filled shape: a country, a state, a square of land. Behind everything else. */
interface GeoLit { n: string; d: string; x: number; y: number; w: number }
interface GeoPin { n: string; x: number; y: number }
interface AreaMark { d: string; fill: string; stroke: string; w: number; op: number; x: number; y: number; k: number }
interface RectMark { x: number; y: number; w: number; h: number; fill: string; op: number; rx: number; stroke: string }
export interface Shapes { paths: PathMark[]; circles: CircleMark[]; texts: TextMark[]; rects: RectMark[]; areas?: AreaMark[] }

/**
 * THE DRAWING CODE, AS ONE FUNCTION THAT NEEDS NOTHING OUTSIDE IT.
 *
 * The walk-through plays a drawing the way the canvas does: drawn from
 * nothing when the shot opens, looping over the shot's length. That means
 * the browser runs this code, and it must be this code rather than a copy,
 * or the two drift (one engine, everywhere). So the page is sent this
 * function's own source (`drawingMotion`), and the server calls it once
 * below for `shapes` and `drawingSvg`.
 *
 * Which is why it closes over nothing: no constant, helper or import from
 * outside its braces. The bundler wraps inner functions in its `__name`
 * helper, so the page defines that as a pass-through and nothing else.
 * test/sketch.test.ts runs the source with nothing in scope and checks it
 * draws what the server draws.
 */
export function drawingEngine() {
  const MGI = "#ECECF1";
  const MGF = "rgba(236,236,241,0.35)";
  /* The house light (src/house.ts, HOUSE.light): the essay kit's one accent. Written here because this function closes over nothing. */
  const ACC = "#8FB4FF";

  const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
  const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  /** Wrap at `n` characters, the canvas's way. */
  function wrap(t: string, n: number): string[] {
    const out: string[] = [];
    let line = "";
    String(t || "").split(/\s+/).forEach((w) => {
      if ((line + " " + w).trim().length > n && line) { out.push(line); line = w; } else line = (line + " " + w).trim();
    });
    if (line) out.push(line);
    return out;
  }

  /** How wide a row is at size 1: capitals are half as wide again as small letters. */
  const wide = (r: string) => { let n = 0; for (const ch of r) n += /[MW@%]/.test(ch) ? 0.88 : /[A-Z&]/.test(ch) ? 0.69 : /[0-9]/.test(ch) ? 0.62 : /[ilj.,'’:;!|]/.test(ch) ? 0.29 : ch === " " ? 0.27 : /[mw]/.test(ch) ? 0.84 : 0.56; return n; };

  /**
   * WORDS STAY ON THE FRAME, AND ARE BIG ENOUGH TO READ ON A PHONE.
   *
   * A design says where its words go and how big; it doesn't know how long
   * they are. On the first film made the way a customer makes one, 30 Dec
   * 2026, a place's name ran off the right of a map and its labels were eight
   * pixels high on a phone. So once a design has placed its words: a small one
   * grows as far as it can without touching another, one too long for the
   * frame is set smaller, and one past an edge is moved in. Not words that are
   * typed in a letter at a time, which would change size as they came.
   */
  const EDGE = 28, READS = 28;
  const TYPED = /^(text|claim|passage|title|sub|figure|headline)$/;
  const GROWS = /^(signal|rings|count|path|layers|chart|wave|compare|print|map|atlas|scale|versus|under|timeline)$/;
  function settle(t: string, X: TextMark[]): TextMark[] {
    if (t === "title" || t === "line") return X;
    const box = (m: TextMark, size: number, x = m.x) => { const w = wide(m.t) * size * (m.weight >= 600 ? 1.04 : 1), l = m.anchor === "middle" ? x - w / 2 : m.anchor === "end" ? x - w : x; return { l, r: l + w, t: m.y - size * 0.8, b: m.y + size * 0.26, w }; };
    const out = X.map((m) => ({ ...m })), kin = (m: TextMark) => m.id.replace(/\d+$/, "");
    const skip = (m: TextMark) => !m.t || TYPED.test(m.id);
    /* Labels of one kind grow together, to the biggest that all of them can be. */
    if (GROWS.test(t)) for (const kind of new Set(out.filter((m) => !skip(m) && !(t === "atlas" && kin(m) === "lit")).map(kin))) {
      const us = out.filter((m) => !skip(m) && kin(m) === kind), at = (m: TextMark, size: number) => box(m, us.includes(m) ? Math.max(size, m.size) : m.size);
      for (let size = READS; size > Math.min(...us.map((m) => m.size)); size -= 1) {
        if (us.some((m) => { const b = at(m, size); return b.l < EDGE || b.r > 960 - EDGE || out.some((o) => { if (o === m || !o.t) return false; const c = at(o, size); return b.l < c.r + 10 && c.l < b.r + 10 && b.t < c.b && c.t < b.b; }); })) continue;
        us.forEach((m) => { m.size = Math.max(m.size, size); });
        break;
      }
    }
    out.forEach((m) => { if (!skip(m)) { const w = box(m, m.size).w; if (w > 960 - 2 * EDGE) m.size = Math.max(12, (m.size * (960 - 2 * EDGE)) / w); } });
    /* Labels of one kind are one size, and the rows of one label are moved in together. */
    const sizes: Record<string, number> = {}, over: Record<string, number> = {};
    out.forEach((m) => { if (!skip(m)) sizes[kin(m)] = Math.min(sizes[kin(m)] ?? 999, m.size); });
    out.forEach((m) => { if (skip(m)) return; m.size = sizes[kin(m)]; const b = box(m, m.size), by = b.l < EDGE ? EDGE - b.l : b.r > 960 - EDGE ? 960 - EDGE - b.r : 0; if (Math.abs(by) > Math.abs(over[m.id] ?? 0)) over[m.id] = by; });
    out.forEach((m) => { if (!skip(m)) m.x += over[m.id] ?? 0; });
    return out;
  }

  /** A line in the pieces it is shown in: a sentence at a time, a long one broken where it pauses. Every piece reads by itself. */
  function phrases(s: string): string[] {
    const out: string[] = [];
    const count = (x: string) => x.split(" ").length;
    for (const sentence of s.split(/(?<=[.!?…]["”’)]*)(?<!\b(?:Dr|Mr|Mrs|Ms|St|No|vs)\.)\s+(?=["“‘(]?[A-Z0-9])/)) {
      const whole = sentence.trim();
      if (!whole) continue;
      if (count(whole) <= 26) { out.push(whole); continue; }
      let held = "";
      for (const part of whole.split(/(?<=[,;:—–])\s+/)) {
        if (held && count(held) >= 8 && count(held + " " + part) > 24) { out.push(held); held = part; } else held = (held + " " + part).trim();
      }
      if (held) { if (count(held) < 6 && out.length) out[out.length - 1] += " " + held; else out.push(held); }
    }
    /* Still long, with nowhere it pauses: halved, so it can be set big. */
    return out.flatMap((x) => { const ws = x.split(" "); if (ws.length <= 32) return [x]; const n = Math.ceil(ws.length / 24), per = Math.ceil(ws.length / n); return Array.from({ length: n }, (_, i) => ws.slice(i * per, (i + 1) * per).join(" ")).filter(Boolean); });
  }

  /**
   * The marks of drawing `t` with words `w`, `lt` seconds into a shot `d`
   * seconds long. The canvas's `mgDraw`; read it beside that function.
   */
  /** A map's lines, laid out before they come here (src/geo.ts): read once, not every frame. */
  const read: Record<string, any> = {};
  function geoOf(s: string | undefined): any {
    if (!s) return null;
    const k = s.length + s.slice(0, 40) + s.slice(-300);
    if (!(k in read)) { try { read[k] = JSON.parse(s); } catch { read[k] = null; } }
    return read[k];
  }

  function shapes(t: DesignId | "line" | "title", w: Record<string, string>, lt: number, d: number): Shapes {
    const P: PathMark[] = [], C: CircleMark[] = [], X: TextMark[] = [], R: RectMark[] = [], A: AreaMark[] = [];
    const p = (a: number, b: number) => ease((lt - a) / (b - a));
    const yes = (v: unknown) => /^y/i.test(String(v || ""));
    const path = (dd: string, o: Partial<PathMark> = {}) => P.push({ d: dd, stroke: MGI, w: 2.5, fill: "none", draw: 1, dots: false, op: 1, ...o });
    const circ = (cx: number, cy: number, r: number, o: Partial<CircleMark> = {}) => C.push({ cx, cy, r, fill: "none", stroke: MGI, w: 2.5, op: 1, ...o });
    const text = (x: number, y: number, s: unknown, o: Partial<TextMark> = {}) => X.push({ x, y, t: String(s ?? ""), size: 22, fill: MGI, anchor: "middle", serif: false, weight: 400, op: 1, id: "", ...o });
    const rect = (x: number, y: number, ww: number, h: number, o: Partial<RectMark> = {}) => R.push({ x, y, w: ww, h, fill: MGI, op: 1, rx: 0, stroke: "none", ...o });
    const SERIF = { serif: true };
    const fw = w || {};

    if (t === "title") {
      /* A TITLE CARD (src/film-title.ts, decision 97): the words low on the left, large and close-set, with a smaller line under them. Over a clip, a fall-off for them to be read against; on its own, one soft light. */
      const over = yes(fw.over), title = String(fw.title || "").trim(), sub = String(fw.sub || "").trim();
      rect(0, 0, 960, 540, { fill: over ? "url(#aldtitlefall)" : "url(#aldtitlelight)" });
      /* The biggest it can be set in two rows. */
      /* How wide a row is at size 1: capitals are half as wide again as small letters, and close-set. */
      const wide = (r: string) => { let n = 0; for (const ch of r) n += /[MW@%]/.test(ch) ? 0.86 : /[A-Z&]/.test(ch) ? 0.67 : /[0-9]/.test(ch) ? 0.59 : /[ilj.,'’:;!|]/.test(ch) ? 0.27 : ch === " " ? 0.25 : /[mw]/.test(ch) ? 0.82 : 0.54; return n - 0.045 * r.length; };
      let size = title.length > 30 ? 76 : 112, rows = [title];
      for (; size > 34; size -= 2) {
        const room = 836 / size;
        rows = [];
        for (const word of title.split(" ")) { const last = rows.length - 1; if (last >= 0 && wide(rows[last] + " " + word) <= room) rows[last] += " " + word; else rows.push(word); }
        if (rows.length <= (title.length > 20 ? 2 : 1) && rows.every((r) => wide(r) <= room)) break;
      }
      const small = wrap(sub, 62).slice(0, 2), come = over ? 1 : ease(lt / 0.7), up = over ? 0 : 12 * (1 - come);
      const foot = small.length ? 484 : 474, base = foot - (small.length ? small.length * 34 + 16 : 0);
      rows.forEach((r, j) => text(56, base - (rows.length - 1 - j) * size * 0.98 + up, r, { id: "title", size, weight: 700, anchor: "start", track: -0.045, op: come, fill: "#F4F5F9" }));
      small.forEach((r, j) => text(58, foot - (small.length - 1 - j) * 34 + up, r, { id: "sub", size: 26, weight: 500, anchor: "start", op: come, fill: "rgba(236,236,241,0.74)" }));
    } else if (t === "line") {
      const seed = Math.abs(parseInt(fw.seed || "0", 10) || 0);
      rect(0, 0, 960, 540, { fill: "url(#aldline" + seed + ")" });
      const all = phrases(String(fw.text || "").trim());
      if (all.length) {
        const n = all.join(" ").split(" ").length, per = Math.min(0.42, Math.max(0.12, (d - 0.3) / n)), said = Math.max(0, lt) / per;
        let i = 0, before = 0;
        while (i < all.length - 1 && said >= before + all[i].split(" ").length) { before += all[i].split(" ").length; i++; }
        const ph = all[i], ws = ph.split(" "), on = Math.min(ws.length, Math.floor(said - before) + 1), lit = ws.slice(0, on).join(" ").length;
        const since = lt - before * per, come = i || before ? ease(since / 0.35) : ease(since / 0.5), up = 14 * (1 - come);
        /* The biggest it can be set and still fit whole. */
        const fit = (width: number, height: number, most: number) => { let size = most, rows = wrap(ph, 99); for (; size > 30; size -= 4) { rows = wrap(ph, Math.floor(width / (size * 0.54))); if (rows.length * size * 1.16 <= height && rows.every((r) => r.length * size * 0.54 <= width)) break; } /* Then the rows evened out, so no word is left alone on the last. */ for (let c = Math.max(...rows.map((r) => r.length)) - 1; c > 8; c--) { const even = wrap(ph, c); if (even.length !== rows.length) break; rows = even; } return { size, rows }; };
        const put = (x: number, mid: number, anchor: "start" | "middle", f: { size: number; rows: string[] }, weight: number) => {
          let used = 0;
          f.rows.forEach((r, j) => { text(x, mid + (j - (f.rows.length - 1) / 2) * f.size * 1.16 + f.size * 0.34 + up, r, { id: "text", size: f.size, weight, anchor, op: come, lit: Math.max(0, Math.min(r.length, lit - used)) }); used += r.length + 1; });
        };
        /* A year or a figure is what a line is about when it has just the one: it goes big, with the line whole under it. */
        const nums = ph.match(/(?<![\w–-])(?:[$£€]\s?)?\d[\d,]*(?:\.\d+)?%?(?![\w–-])/g) || [];
        const big = nums.length === 1 && nums[0].replace(/\D/g, "").length > 1 && ws.length > 2 ? nums[0].replace(/,$/, "") : "";
        if (big) {
          const size = Math.min(230, 800 / (big.length * 0.6));
          text(480, 250 + up, big, { id: "figure", size, weight: 600, op: come });
          put(480, 380, "middle", fit(760, 120, 40), 500);
        } else {
          const lay = ws.length <= 5 ? 0 : 1 + ((seed + i) % 3);
          if (lay === 0) put(480, 260, "middle", fit(800, 330, 112), 600);
          else if (lay === 1) put(84, 262, "start", fit(780, 330, 76), 600);
          else if (lay === 2) put(480, 262, "middle", fit(780, 300, 66), 600);
          else put(84, 360, "start", fit(620, 270, 60), 600);
        }
      }
    } else if (t === "signal") {
      const ax = 190, bx = 770, y = 290, k = p(0, 1.2);
      circ(ax, y, 54 * k + 0.01); circ(bx, y, 16 * p(0.3, 1.3) + 0.01, { fill: MGI });
      path("M " + (ax + 60) + " " + y + " L " + (bx - 24) + " " + y, { stroke: MGF, w: 2, dots: true, draw: p(0.4, 1.8) });
      text(ax, y + 100, fw.from, { id: "from", op: k }); text(bx, y + 100, fw.to, { id: "to", op: p(0.4, 1.4) });
      const T = Math.max(1.6, Math.min(4, d / 4)), q = Math.max(0, lt - 1.8), ph = (q % (yes(fw.back) ? 2 * T : T)) / T, u = ph <= 1 ? ph : 2 - ph;
      if (lt > 1.8) { const x = ax + 60 + (bx - 24 - ax - 60) * u; circ(x, y, 7, { fill: MGI, stroke: "none" }); circ(x, y, 18, { stroke: MGI, w: 1.5, op: 0.3 }); }
      text(480, 150, fw.time, { id: "time", size: 30, ...SERIF, op: p(1.4, 2.4) });
    } else if (t === "rings") {
      circ(480, 1060, 640, { stroke: MGF, w: 2, op: p(0, 1) });
      for (let i = 0; i < 5; i++) { const r = ((lt * 70 + i * 80) % 400); circ(480, 250, Math.max(0.01, r), { stroke: MGI, w: 2, op: lt < 0.6 ? 0 : (1 - r / 400) * 0.8 }); }
      circ(480, 250, 9, { fill: MGI, stroke: "none", op: p(0, 0.6) });
      text(480, 215, fw.label, { id: "label", size: 20, op: p(0.4, 1.2) });
      text(480, 480, fw.caption, { id: "caption", size: 26, ...SERIF, op: p(1.2, 2.2) });
    } else if (t === "count") {
      const raw = String(fw.number || "0"), k = p(0.2, Math.max(1.2, Math.min(3.5, d * 0.5)));
      let shown = raw; const mm = raw.match(/^(\d+):(\d\d)$/);
      if (mm) { const tot = (+mm[1] * 60 + +mm[2]) * k; shown = Math.floor(tot / 60) + ":" + String(Math.floor(tot % 60)).padStart(2, "0"); }
      else if (/^[\d,.]+$/.test(raw)) { const n = parseFloat(raw.replace(/,/g, "")), dec = (raw.split(".")[1] || "").length; shown = (n * k).toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, raw.includes(",") ? "," : ""); }
      text(480, 300, shown, { id: "number", size: 150, weight: 500 });
      path("M 330 340 L 630 340", { stroke: MGF, w: 2, draw: k });
      text(480, 392, fw.unit, { id: "unit", size: 26, op: p(0.6, 1.4) });
      const at = Math.max(1.2, Math.min(3.5, d * 0.5));
      text(480, 470, fw.caption, { id: "caption", size: 24, ...SERIF, fill: "rgba(236,236,241,0.7)", op: p(at, at + 1) });
    } else if (t === "noise") {
      const cols = 24, rows = 12, cw = 34, x0 = 480 - cols * cw / 2, y0 = 60, settle = p(0.5, Math.max(2, d * 0.7)), tick = Math.floor(lt * 8);
      for (let i = 0; i < cols * rows; i++) {
        const cx = i % cols, cy = Math.floor(i / cols), dx = (cx - cols / 2 + 0.5) / 7, dy = (cy - rows / 2 + 0.5) / 5.2, inside = dx * dx + dy * dy < 1;
        const target = inside ? 0.25 + 0.6 * (1 - Math.sqrt(dx * dx + dy * dy)) * (0.6 + 0.4 * (1 - (dx + dy) / 2)) : 0.03, noise = hash(i * 31 + tick) * 0.7;
        rect(x0 + cx * cw + 1, y0 + cy * cw + 1, cw - 2, cw - 2, { op: noise * (1 - settle) + target * settle });
      }
      text(480, 515, settle < 0.5 ? fw.from : fw.to, { id: "words", size: 24, ...SERIF });
    } else if (t === "path") {
      const ax = 170, ay = 420, bx = 790, by = 170, miss = yes(fw.miss), ex = miss ? bx + 90 : bx, ey = miss ? by - 80 : by, cx = 380, cy = 80;
      circ(ax, ay, 30 * p(0, 0.8) + 0.01); circ(bx, by, 40 * p(0.2, 1) + 0.01, miss ? {} : { fill: "rgba(236,236,241,0.12)" });
      text(ax, ay + 66, fw.from, { id: "from", op: p(0, 0.8) }); text(bx, by + 76, fw.to, { id: "to", op: p(0.2, 1) });
      const k = p(0.8, Math.max(2.4, d * 0.55));
      path("M " + ax + " " + ay + " Q " + cx + " " + cy + " " + ex + " " + ey, { stroke: MGI, w: 2.5, draw: k });
      if (k > 0 && k < 1) { const u = k, px = (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * cx + u * u * ex, py = (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * cy + u * u * ey; circ(px, py, 7, { fill: MGI, stroke: "none" }); }
      if (k >= 1 && miss) text(ex + 10, ey - 24, "missed", { id: "missed", size: 22, fill: "#E3A29B", anchor: "start" });
      text(70, 80, fw.caption, { id: "caption", size: 24, ...SERIF, anchor: "start", fill: "rgba(236,236,241,0.75)", op: p(0, 1) });
    } else if (t === "quote") {
      const lines = wrap(fw.text, fw.who ? 30 : 22), size = fw.who ? 46 : 64, lh = size * 1.18, total = lines.join(" ").length;
      const k = Math.min(total, Math.floor(Math.max(0, lt - 0.3) * Math.max(18, total / Math.max(1.5, d * 0.5))));
      const top = 270 - (lines.length - 1) * lh / 2 - (fw.who ? 30 : 0); let used = 0;
      lines.forEach((ln, i) => { const show = Math.max(0, Math.min(ln.length, k - used)); used += ln.length + 1; text(110, top + i * lh, ln.slice(0, show), { id: "text", size, ...SERIF, anchor: "start" }); });
      if (fw.who) { const y = top + lines.length * lh + 10; path("M 110 " + (y - 18) + " L 150 " + (y - 18), { stroke: MGF, w: 2, draw: k >= total ? p(0, 0.01) : 0 }); text(110, y + 14, fw.who, { id: "who", size: 22, anchor: "start", fill: "rgba(236,236,241,0.6)", op: k >= total ? 1 : 0 }); }
    } else if (t === "layers") {
      const at = Math.max(2.2, d * 0.5), k = p(0.6, at);
      const fades: Array<[string, string, number]> = [["a", "rgba(236,236,241,0.16)", -230], ["b", "rgba(236,236,241,0.24)", 0], ["c", "rgba(236,236,241,0.32)", 230]];
      fades.forEach(([id, fill, off], i) => { const x = 480 - 110 + off * (1 - k), y = 160 + (i - 1) * 26 * (1 - k); rect(x, y, 220, 160, { fill, op: p(i * 0.2, i * 0.2 + 0.5), rx: 4 }); text(480 + off * 1.25, 400, fw[id], { id, size: 18, fill: "rgba(236,236,241,0.6)", op: Math.max(0, 1 - k * 2.5) }); });
      rect(370, 160, 220, 160, { fill: "#C9705F", op: p(at, at + 1) * 0.85, rx: 4 });
      text(480, 400, fw.result, { id: "result", size: 30, ...SERIF, op: p(at, at + 1) });
    } else if (t === "print") {
      const st = Math.max(1, Math.min(1.6, parseFloat(fw.stretch) || 1)), h = 300, ww = 300 * st, x0 = 480 - ww / 2, y0 = 90, n = 40, k = p(0.3, Math.max(2.5, d * 0.7));
      rect(x0 - 2, y0 - 2, ww + 4, h + 4, { fill: "none", op: 1, stroke: MGF });
      for (let i = 0; i < n; i++) {
        if (i / n > k) break;
        for (let j = 0; j < 12; j++) { const dx = (j - 5.5) / 6, dy = (i - n / 2 + 0.5) / (n / 2), r2 = dx * dx + dy * dy, v = r2 < 1 ? 0.25 + 0.6 * (1 - r2) * (0.7 + 0.3 * hash(i * 13 + j)) : 0.04; rect(x0 + j * ww / 12, y0 + i * h / n, ww / 12 + 0.5, h / n + 0.5, { op: v }); }
      }
      text(480, y0 + h + 60, fw.caption, { id: "caption", size: 22, ...SERIF, fill: "rgba(236,236,241,0.75)", op: k });
    } else if (t === "timeline") {
      const items = String(fw.items || "").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 5).map((s) => { const m = s.match(/^([^:]+):\s*(.*)$/); return m ? [m[1], m[2]] : [s, ""]; });
      const n = Math.max(1, items.length), x0 = 110, x1 = 850, y = 280, each = Math.max(1, (d * 0.7 - 1) / n);
      path("M " + x0 + " " + y + " L " + x1 + " " + y, { stroke: MGF, w: 2, draw: p(0, 1) });
      items.forEach(([yr, what], i) => {
        const x = n === 1 ? 480 : x0 + 40 + i * (x1 - x0 - 80) / (n - 1), a = 1 + i * each, k = p(a, a + 0.6);
        circ(x, y, 7 * k + 0.01, { fill: MGI, stroke: "none" }); text(x, y - 34, yr, { id: "year" + i, size: 34, ...SERIF, op: k });
        wrap(what, 18).slice(0, 3).forEach((ln, j) => text(x, y + 46 + j * 26, ln, { id: "what" + i, size: 19, fill: "rgba(236,236,241,0.7)", op: k }));
      });
    } else if (t === "chart") {
      const items = String(fw.items || "").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 6).map((s): [string, number, string] => { const m = s.match(/^(.*?):\s*([\d.,]+)/); return m ? [m[1], parseFloat(m[2].replace(/,/g, "")), m[2]] : [s, 0, ""]; });
      const max = Math.max(1, ...items.map((x) => x[1])), n = Math.max(1, items.length), bh = Math.min(56, 300 / n), gap = bh * 0.45, top = 270 - (n * (bh + gap) - gap) / 2 + 10;
      /* A figure with its unit, as it is written: a currency sign goes before the number ("£400"), a percent sign straight after ("40%"), a word after a space ("400 pounds"). The first real film rendered "400 £". */
      const unit = String(fw.unit || "").trim();
      const fig = (raw: string) => (!unit ? raw : /^[£$€¥₹₩₽]$/.test(unit) ? unit + raw : unit === "%" ? raw + "%" : raw + " " + unit);
      items.forEach(([lab, v, raw], i) => {
        const y = top + i * (bh + gap), k = p(0.4 + i * 0.35, 1.6 + i * 0.35), ww = 470 * (v / max) * k;
        text(300, y + bh * 0.68, lab, { id: "lab" + i, size: 21, anchor: "end", fill: "rgba(236,236,241,0.75)", op: p(i * 0.3, i * 0.3 + 0.6) });
        rect(320, y, Math.max(0.01, ww), bh, { rx: 3, op: 0.85 }); text(330 + ww, y + bh * 0.68, fig(raw), { id: "val" + i, size: 21, anchor: "start", op: k });
      });
      text(480, 60, fw.caption, { id: "caption", size: 26, ...SERIF, op: p(0, 1) });
    } else if (t === "wave") {
      const on = Math.floor(lt / 0.55) % 2 === 0, bars = 48;
      for (let i = 0; i < bars; i++) { const x = 180 + i * 12.5, a = on ? (0.25 + 0.75 * Math.abs(Math.sin(i * 0.9 + lt * 14)) * Math.exp(-Math.pow((i - bars / 2) / 14, 2))) : 0.04, h = 8 + 170 * a * p(0, 0.8); rect(x, 260 - h / 2, 7, h, { rx: 3, op: on ? 0.9 : 0.35 }); }
      text(480, 120, fw.label, { id: "label", size: 24, op: p(0, 1) });
      text(480, 450, fw.caption, { id: "caption", size: 26, ...SERIF, op: p(1, 2) });
    } else if (t === "receipt") {
      const V: Record<string, [string, string]> = { checked: ["Checked", "#5EC98F"], attributed: ["Attributed", "#E3A29B"], single: ["One source", "#E3A29B"], unsourced: ["Nothing backs this", "#E3A29B"] };
      const v = V[String(fw.verdict || "").toLowerCase().split(" ")[0]] || V.checked;
      rect(110, 90, 740, 360, { fill: "#16161B", op: p(0, 0.5), rx: 8, stroke: MGF });
      const lines = wrap(fw.claim, 34).slice(0, 4), total = lines.join(" ").length, rate = Math.max(22, total / Math.max(1.2, d * 0.35)), k = Math.min(total, Math.floor(Math.max(0, lt - 0.5) * rate)); let used = 0;
      lines.forEach((ln, i) => { const show = Math.max(0, Math.min(ln.length, k - used)); used += ln.length + 1; text(150, 170 + i * 48, ln.slice(0, show), { id: "claim", size: 38, ...SERIF, anchor: "start" }); });
      const done = k >= total ? p(total / rate + 0.5, total / rate + 1.3) : 0;
      path("M 150 " + (190 + lines.length * 48) + " L 810 " + (190 + lines.length * 48), { stroke: MGF, w: 1.5, draw: done });
      text(150, 232 + lines.length * 48, fw.source, { id: "source", size: 20, anchor: "start", fill: "rgba(236,236,241,0.65)", op: done });
      text(810, 232 + lines.length * 48, v[0], { id: "verdict", size: 20, anchor: "end", fill: v[1], weight: 600, op: done });
    } else if (t === "captions") {
      const words = String(fw.text || "").split(/\s+/).filter(Boolean), per = Math.max(0.25, (d - 0.5) / Math.max(1, words.length)), i = Math.min(words.length, Math.floor(lt / per) + 1);
      const chunk = Math.floor((i - 1) / 8) * 8, lines = wrap(words.slice(chunk, chunk + 8).join(" "), 24);
      let shownN = i - chunk;
      lines.forEach((ln, j) => { const ws = ln.split(" "), show = Math.max(0, Math.min(ws.length, shownN)); shownN -= ws.length; text(480, 260 + (j - (lines.length - 1) / 2) * 70, ws.slice(0, show).join(" "), { id: "text", size: 56, weight: 600 }); });
    } else if (t === "compare") {
      const k = p(0.3, 1.3);
      ([[70, fw.left], [500, fw.right]] as Array<[number, string]>).forEach(([x, lab], i) => {
        rect(x, 110, 390, 260, { fill: "#121216", op: p(i * 0.4, i * 0.4 + 0.6), rx: 6, stroke: MGF });
        for (let j = 0; j < 60; j++) rect(x + 10 + (j % 10) * 37, 120 + Math.floor(j / 10) * 40, 33, 36, { op: 0.04 + 0.12 * hash(j + i * 77 + Math.floor(lt * 3)), rx: 2 });
        text(x + 195, 410, lab, { id: i ? "right" : "left", size: 22, op: p(i * 0.4 + 0.3, i * 0.4 + 0.9) });
      });
      path("M 480 100 L 480 380", { stroke: MGI, w: 2, draw: k });
      text(480, 490, fw.caption, { id: "caption", size: 26, ...SERIF, op: p(1.2, 2) });
    } else if (t === "post") {
      /* A card rising into place; the avatar, name and handle; the words typed in; then when, and how far it went. */
      /* The fewer the words the larger they are, so a short one fills the card and a long one still fits it. */
      const many = String(fw.text || "").length, size = many <= 110 ? 34 : many <= 220 ? 28 : 23, lh = Math.round(size * 1.34);
      const rise = p(0, 0.6), lines = wrap(fw.text, many <= 110 ? 37 : many <= 220 ? 45 : 55).slice(0, 9), x0 = 110, ww = 740, top = 118 + size * 0.5, hh = top + lines.length * lh + (fw.when || fw.stat ? 62 : 26), y0 = 270 - hh / 2 + 24 * (1 - rise);
      rect(x0, y0, ww, hh, { fill: "#1B1D26", op: rise, rx: 18, stroke: MGF });
      circ(x0 + 58, y0 + 58, 27, { fill: "rgba(143,180,255,0.2)", stroke: ACC, w: 1.5, op: rise });
      text(x0 + 58, y0 + 67, String(fw.name || fw.handle || "?").replace(/^@/, "").slice(0, 1).toUpperCase(), { id: "initial", size: 25, weight: 600, fill: ACC, op: rise });
      text(x0 + 100, y0 + 53, fw.name, { id: "name", size: 24, weight: 600, anchor: "start", op: rise });
      text(x0 + 100, y0 + 81, fw.handle, { id: "handle", size: 18, anchor: "start", fill: "rgba(236,236,241,0.6)", op: rise });
      text(x0 + ww - 32, y0 + 53, fw.platform, { id: "platform", size: 19, weight: 600, anchor: "end", fill: "rgba(236,236,241,0.6)", op: rise });
      /* Typed in, and all there by the middle of the shot however long it is: it has to be read as well as seen. */
      const total = lines.join(" ").length, rate = Math.max(30, total / Math.max(0.8, d * 0.4)), k = Math.min(total, Math.floor(Math.max(0, lt - 0.45) * rate)); let used = 0;
      lines.forEach((ln, i) => { const show = Math.max(0, Math.min(ln.length, k - used)); used += ln.length + 1; text(x0 + 34, y0 + top + size * 0.5 + i * lh, ln.slice(0, show), { id: "text", size, anchor: "start" }); });
      const after = k >= total ? p(0.45 + total / rate, 1.05 + total / rate) : 0;
      if (fw.when || fw.stat) path("M " + (x0 + 34) + " " + (y0 + hh - 52) + " L " + (x0 + ww - 34) + " " + (y0 + hh - 52), { stroke: MGF, w: 1.5, draw: after });
      text(x0 + 34, y0 + hh - 21, fw.when, { id: "when", size: 18, anchor: "start", fill: "rgba(236,236,241,0.6)", op: after });
      text(x0 + ww - 34, y0 + hh - 21, fw.stat, { id: "stat", size: 18, anchor: "end", fill: "rgba(236,236,241,0.75)", weight: 600, op: after });
    } else if (t === "headline") {
      /* The outlet's name, a rule drawn under it, the headline line by line, a light swept under its first line, then the line beneath and the date. */
      const lines = wrap(fw.headline, 26).slice(0, 4), top = 250 - (lines.length - 1) * 30;
      text(110, 120, String(fw.outlet || "").toUpperCase(), { id: "outlet", size: 18, weight: 600, anchor: "start", fill: ACC, op: p(0, 0.5) });
      path("M 110 142 L 850 142", { stroke: MGF, w: 1.5, draw: p(0.2, 1) });
      lines.forEach((ln, i) => text(110, top + i * 60, ln, { id: "headline", size: 52, weight: 600, anchor: "start", op: p(0.6 + i * 0.35, 1.1 + i * 0.35) }));
      const lit = p(0.9 + lines.length * 0.35, 1.8 + lines.length * 0.35);
      /* A highlighter's band behind the first line, laid left to right. */
      if (lines[0]) rect(100, top - 44, Math.max(0.01, Math.min(760, lines[0].length * 26.5 + 20) * lit), 58, { fill: ACC, op: 0.2 * lit, rx: 4 });
      const below = top + (lines.length - 1) * 60 + 64;
      text(110, below, fw.deck, { id: "deck", size: 24, ...SERIF, anchor: "start", fill: "rgba(236,236,241,0.72)", op: p(1.4 + lines.length * 0.35, 2.2 + lines.length * 0.35) });
      text(110, below + 46, fw.when, { id: "when", size: 17, anchor: "start", fill: "rgba(236,236,241,0.5)", op: p(1.6 + lines.length * 0.35, 2.4 + lines.length * 0.35) });
    } else if (t === "document") {
      /* A page with its lines, the passage among them lit by a band that sweeps across, then the passage read out large beside it. */
      const px = 90, py = 70, pw = 330, ph = 410, rows = 18, hit = 9, sweep = p(0.9, 1.9);
      rect(px, py, pw, ph, { fill: "#E9EAEF", op: 0.1 * p(0, 0.5) + 0.02, rx: 4, stroke: MGF });
      text(px + 24, py + 40, (wrap(fw.title, 34)[0] || "") + (wrap(fw.title, 34).length > 1 ? "…" : ""), { id: "title", size: 15, weight: 600, anchor: "start", fill: "rgba(236,236,241,0.8)", op: p(0, 0.6) });
      for (let i = 0; i < rows; i++) { const lw = (pw - 48) * (i % 5 === 4 ? 0.6 : 0.85 + 0.15 * hash(i)); rect(px + 24, py + 70 + i * 18, lw, 6, { fill: MGI, op: (i >= hit && i < hit + 3 ? 0.35 : 0.14) * p(0.1 + i * 0.02, 0.5 + i * 0.02), rx: 3 }); }
      rect(px + 16, py + 62 + hit * 18, (pw - 32) * sweep + 0.01, 3 * 18 + 4, { fill: ACC, op: 0.28 * sweep, rx: 3 });
      text(px + pw - 20, py + ph - 18, fw.page, { id: "page", size: 14, anchor: "end", fill: "rgba(236,236,241,0.5)", op: p(0, 0.6) });
      path("M " + (px + pw + 8) + " " + (py + 70 + hit * 18 + 26) + " L 486 " + (py + 70 + hit * 18 + 26), { stroke: ACC, w: 1.5, draw: p(1.6, 2.2), op: 0.8 });
      const said = wrap(fw.passage, 24).slice(0, 7), sk = p(2, 2.8);
      said.forEach((ln, i) => text(500, 270 - (said.length - 1) * 19 + i * 38, ln, { id: "passage", size: 28, ...SERIF, anchor: "start", op: sk }));
    } else if (t === "map") {
      /* A faint grid; each place a pin dropping in turn at its own spot, a route drawn from one to the next, and the names beside them. Where each pin goes is from its name, not its place on Earth: said so in the design's line. */
      for (let i = 0; i < 9; i++) { path("M 80 " + (90 + i * 48) + " L 880 " + (90 + i * 48), { stroke: "rgba(236,236,241,0.07)", w: 1, draw: p(0, 0.8) }); }
      for (let j = 0; j < 17; j++) { path("M " + (80 + j * 50) + " 90 L " + (80 + j * 50) + " 474", { stroke: "rgba(236,236,241,0.07)", w: 1, draw: p(0, 0.8) }); }
      const names = String(fw.places || "").split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 5), n = Math.max(1, names.length), each = Math.max(0.5, (d * 0.6 - 0.6) / n);
      const pts = names.map((nm, i) => { let h = 0; for (let c = 0; c < nm.length; c++) h = (h * 31 + nm.charCodeAt(c)) % 9973; return [140 + (n === 1 ? 340 : i * 680 / (n - 1)), 150 + 260 * hash(h + i * 7)]; });
      pts.forEach(([x, y], i) => {
        const a = 0.6 + i * each, k = p(a, a + 0.5);
        if (i > 0) { const [x0, y0] = pts[i - 1]; path("M " + x0 + " " + y0 + " Q " + ((x0 + x) / 2) + " " + (Math.min(y0, y) - 60) + " " + x + " " + y, { stroke: ACC, w: 2, dots: true, draw: p(a - 0.4, a) }); }
        circ(x, y - 18 * (1 - k), 9 * k + 0.01, { fill: ACC, stroke: "none" });
        circ(x, y, 22 * k + 0.01, { stroke: ACC, w: 1.5, op: 0.35 * k });
        wrap(names[i], n > 2 ? 20 : 26).slice(0, 2).forEach((ln, j) => text(x, y + 46 + j * 32, ln, { id: "place" + i, size: 26, weight: 600, op: k }));
      });
      text(480, 520, fw.caption, { id: "caption", size: 22, ...SERIF, fill: "rgba(236,236,241,0.72)", op: p(0.4, 1.2) });
    } else if (t === "atlas" || t === "scale") {
      const geo = geoOf(w && w._geo);
      const area = (d0: string, o: Partial<AreaMark>) => { if (d0) A.push({ d: d0, fill: "none", stroke: "none", w: 1, op: 1, x: 0, y: 0, k: 1, ...o }); };
      if (geo && t === "atlas") {
        /* The land rises out of the dark; what the film is about fills in, one after another; then the places, and the way between them. The whole map comes slowly closer for as long as it is on. */
        const k = 1 + 0.05 * Math.min(1, lt / Math.max(1, d)), at = (x: number, y: number) => [480 + (x - 480) * k, 270 + (y - 270) * k], big = { x: 480 - 480 * k, y: 270 - 270 * k, k };
        rect(0, 0, 960, 540, { fill: "#0A1018", op: p(0, 0.6) });
        area(geo.land, { ...big, fill: "#232833", stroke: "rgba(236,236,241,0.22)", op: p(0, 0.9) });
        area(geo.line, { ...big, stroke: "rgba(236,236,241,0.13)", w: 0.8, op: p(0.2, 1.1) });
        const n = geo.lit.length, step = Math.min(0.5, (d * 0.35) / Math.max(1, n));
        geo.lit.forEach((s: GeoLit, i: number) => { const a = 0.6 + i * step, u = p(a, a + 0.7); area(s.d, { ...big, fill: "#3E5C96", stroke: ACC, w: 1.6, op: u }); });
        area(geo.lake, { ...big, fill: "#0A1018", stroke: "rgba(236,236,241,0.16)", w: 0.7, op: p(0, 0.9) });
        const from = 0.6 + n * step + 0.2, each = Math.max(0.45, (d * 0.35) / Math.max(1, geo.pin.length));
        /* Where each place's name goes: beside its pin on the side with room, or over or under it, the first that covers no other pin and no other name. Worked out on the map as it opens, so nothing jumps as it comes closer. */
        const taken: number[][] = geo.pin.map((q: GeoPin) => [q.x - 9, q.y - 9, q.x + 9, q.y + 9]);
        const hits = (q: number[]) => taken.filter((o) => q[0] < o[2] && o[0] < q[2] && q[1] < o[3] && o[1] < q[3]).length + (q[0] < 24 || q[2] > 936 || q[1] < 20 || q[3] > 480 ? 5 : 0);
        const named = geo.pin.map((s: GeoPin) => {
          const lw = wide(s.n) * 27, side = s.x > 620 ? [[-16, 9, "end"], [16, 9, "start"]] : [[16, 9, "start"], [-16, 9, "end"]];
          const ways = [...side, [0, -20, "middle"], [0, 40, "middle"], [14, -18, "start"], [-14, -18, "end"], [14, 36, "start"], [-14, 36, "end"], [16, 62, "start"], [-16, 62, "end"], [16, -46, "start"], [-16, -46, "end"]] as Array<[number, number, "start" | "middle" | "end"]>;
          const box = ([dx, dy, an]: [number, number, string]) => { const x = s.x + dx - (an === "middle" ? lw / 2 : an === "end" ? lw : 0); return [x, s.y + dy - 22, x + lw, s.y + dy + 7]; };
          const best = ways.map((o) => ({ o, n: hits(box(o)) })).reduce((m, o) => (o.n < m.n ? o : m)).o;
          taken.push(box(best));
          return best;
        });
        /* A filled place says its name where its name fits in it, clear of the pins, and one alone says it anyway. */
        geo.lit.forEach((s: GeoLit, i: number) => { const [x, y] = at(s.x, s.y), size = n > 4 ? 20 : 26, lw = wide(s.n) * size; if ((lw < s.w * k * 0.94 || n === 1) && !hits([s.x - lw / 2 - 6, s.y - size * 0.7, s.x + lw / 2 + 6, s.y + size * 0.6])) text(x, y + size / 3, s.n, { id: "lit" + i, size, weight: 600, fill: "rgba(236,236,241,0.92)", op: p(0.9 + i * step, 1.5 + i * step) }); });
        geo.pin.forEach((s: GeoPin, i: number) => {
          const [x, y] = at(s.x, s.y), a = from + i * each, u = p(a, a + 0.45), pulse = (lt * 0.6 + i * 0.3) % 1, [dx, dy, an] = named[i];
          if (i > 0 && yes(fw.joined)) { const [x0, y0] = at(geo.pin[i - 1].x, geo.pin[i - 1].y); path("M " + x0 + " " + y0 + " Q " + ((x0 + x) / 2) + " " + (Math.min(y0, y) - Math.abs(x - x0) * 0.16) + " " + x + " " + y, { stroke: MGI, w: 2.5, draw: p(a - Math.min(0.4, each * 0.8), a + 0.2) }); }
          circ(x, y, 6 * u + 0.01, { fill: MGI, stroke: "none", op: u });
          circ(x, y, 6 + 16 * pulse, { stroke: MGI, w: 1.5, op: u * 0.5 * (1 - pulse) });
          text(x + dx, y + dy, s.n, { id: "place" + i, size: 26, weight: 600, anchor: an, op: u });
        });
      } else if (geo) {
        /* The place on the right, drawn; the area on the left, growing to its true size; then it is carried over and laid on the place, which is the comparison. */
        const grown = p(0.8, 1.7), over = p(Math.max(2, d * 0.4), Math.max(3.2, d * 0.62)), ax = 260 + 440 * over, ay = 235;
        area(geo.b.d, { x: 700, y: ay, fill: "#232833", stroke: MGI, w: 1.8, op: p(0, 0.8) });
        area(geo.a.d, { x: 260, y: ay, stroke: ACC, w: 1.2, op: 0.4 * over });
        area(geo.a.d, { x: ax, y: ay, k: 0.02 + 0.98 * grown, fill: ACC, stroke: ACC, w: 2, op: grown * (1 - 0.45 * over) });
        text(700, Math.min(440, ay + Math.max(geo.a.h, geo.b.h) / 2 + 38), fw.b, { id: "scaleB", size: 28, weight: 600, op: p(0.2, 0.9) });
        const what = fw.aLabel && fw.aLabel.toLowerCase() !== fw.a.toLowerCase() ? fw.aLabel : "", ty = Math.min(what ? 408 : 440, ay + geo.a.h / 2 + 38);
        text(260, ty, fw.a, { id: "scaleA", size: 28, weight: 600, fill: ACC, op: p(1, 1.6) });
        text(260, ty + 32, what, { id: "what", size: 24, fill: "rgba(236,236,241,0.75)", op: p(1.2, 1.8) });
      }
      text(480, 515, fw.caption, { id: "caption", size: 26, weight: 600, fill: "rgba(236,236,241,0.9)", op: p(1, 1.8) });
    } else if (t === "person") {
      /* A ring drawn round their initials, their name, what they are, and one line about them. */
      const initials = String(fw.name || "").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
      path("M 250 200 m -80 0 a 80 80 0 1 0 160 0 a 80 80 0 1 0 -160 0", { stroke: ACC, w: 2.5, draw: p(0, 1) });
      text(250, 222, initials, { id: "initials", size: 56, weight: 600, fill: ACC, op: p(0.4, 1) });
      text(380, 200, fw.name, { id: "name", size: 48, weight: 600, anchor: "start", op: p(0.5, 1.1) });
      path("M 380 226 L 600 226", { stroke: MGF, w: 1.5, draw: p(0.8, 1.5) });
      text(380, 266, fw.role, { id: "role", size: 24, anchor: "start", fill: "rgba(236,236,241,0.75)", op: p(1, 1.6) });
      wrap(fw.note, 34).slice(0, 3).forEach((ln, i) => text(380, 340 + i * 34, ln, { id: "note", size: 24, ...SERIF, anchor: "start", fill: "rgba(236,236,241,0.7)", op: p(1.5, 2.3) }));
    } else if (t === "versus") {
      /* Two figures counting up to themselves at once, and under each a bar its size against the larger. */
      const num = (raw: string) => parseFloat(String(raw || "").replace(/[^\d.]/g, "")) || 0, a = num(fw.left), b = num(fw.right), max = Math.max(a, b, 1e-9), k = p(0.3, Math.max(1.4, Math.min(3, d * 0.45)));
      const shown = (raw: string, v: number) => { const s0 = String(raw || ""), m = s0.match(/[\d.,]+/); if (!m) return s0; const dec = (m[0].split(".")[1] || "").length; return s0.replace(m[0], (v * k).toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, m[0].includes(",") ? "," : "")); };
      ([[250, fw.left, a, fw.leftLabel, "leftLabel"], [710, fw.right, b, fw.rightLabel, "rightLabel"]] as Array<[number, string, number, string, string]>).forEach(([x, raw, v, lab, id], i) => {
        /* As big as its own half of the frame lets it be, by what it counts up to and not by where it has got to; words where a figure goes are set on two rows. */
        const all = String(raw || ""), size = Math.min(84, 400 / Math.max(0.1, wide(all) * 1.04)), rows = size < 46 ? wrap(all, 17).slice(0, 3) : [];
        if (rows.length) rows.forEach((ln, j) => text(x, 220 - (rows.length - 1 - j) * 46, ln, { id: i ? "right" : "left", size: 40, weight: 600, fill: i ? ACC : MGI }));
        else text(x, 220, shown(raw, v), { id: i ? "right" : "left", size, weight: 600, fill: i ? ACC : MGI });
        text(x, 270, lab, { id, size: 22, fill: "rgba(236,236,241,0.7)", op: p(0.2, 0.8) });
        if (!a || !b) return;
        rect(x - 150, 320, Math.max(0.01, 300 * (v / max) * k), 14, { fill: i ? ACC : MGI, op: 0.85, rx: 7 });
        rect(x - 150, 320, 300, 14, { fill: MGI, op: 0.08, rx: 7 });
      });
      path("M 480 140 L 480 360", { stroke: MGF, w: 1.5, draw: p(0, 0.8) });
      text(480, 450, fw.caption, { id: "caption", size: 26, ...SERIF, op: p(1.2, 2) });
    } else if (t === "under") {
      /* The ground cut open: the land with something growing on it, earth in bands beneath, and at the bottom what is stored there, with a well down into it. When its level falls, where it used to be stays as a dotted line. */
      const g = 190, was = 318, foot = 470, fall = yes(fw.falls) ? 74 * p(1.6, Math.max(3.2, d * 0.75)) : 0, top = was + fall, k = p(0, 0.7), wet = p(0.6, 1.4);
      rect(0, g, 960, 540 - g, { fill: "#1B1712", op: k });
      for (let i = 0; i < 4; i++) rect(0, g + 26 + i * 34, 960, 1.5, { fill: MGI, op: 0.07 * k });
      for (let i = 0; i < 150; i++) circ(6 + 948 * hash(i * 3 + 1), g + 14 + 275 * hash(i * 7 + 2), 1 + 2 * hash(i * 11 + 5), { fill: MGI, stroke: "none", op: 0.1 * k });
      rect(0, top, 960, Math.max(0.01, foot - top), { fill: ACC, op: 0.34 * wet });
      let wave = "M 0 " + top; for (let x = 0; x <= 960; x += 16) wave += " L " + x + " " + (top + 2.2 * Math.sin(x / 38 + lt * 1.6)).toFixed(1);
      path(wave, { stroke: ACC, w: 3, op: wet });
      rect(0, foot, 960, 540 - foot, { fill: "#0E0C0A", op: k });
      if (fall > 1) path("M 40 " + was + " L 920 " + was, { stroke: ACC, w: 2, dots: true, op: 0.8 });
      /* What grows on it. */
      for (let i = 0; i < 80; i++) { const x = 6 + i * 12, h = 13 + 9 * hash(i + 40), sway = 2 * Math.sin(lt * 1.4 + i * 0.5); path("M " + x + " " + g + " Q " + x + " " + (g - h / 2) + " " + (x + sway) + " " + (g - h), { stroke: "#7FB38A", w: 3, draw: p(0.2 + 0.5 * hash(i), 0.9 + 0.5 * hash(i)) }); }
      /* The well, and what comes up it. */
      const wx = 250, end = foot - 14;
      rect(wx - 7, g - 40, 14, (end - g + 40) * p(0.8, 1.6) + 0.01, { fill: "#0B0C12", stroke: MGI, op: 1 });
      if (lt > 1.6) for (let i = 0; i < 9; i++) { const u = ((lt * 0.35 + i / 9) % 1), y = end - u * (end - g + 40); if (y < end - 4) circ(wx, y, 3.4, { fill: ACC, stroke: "none", op: 0.9 }); }
      if (lt > 1.8) for (let j = 0; j < 2; j++) for (let i = 0; i < 9; i++) { const u = ((lt * 0.7 + i / 9 + j * 0.05) % 1), s = j ? 1 : -1; circ(wx + s * 120 * u, g - 40 - 60 * u * (1 - u) * 2.2 + 26 * u * u, 2.6, { fill: ACC, stroke: "none", op: 0.8 * (1 - u * 0.6) }); }
      text(560, g - 62, fw.top, { id: "top", size: 30, weight: 600, op: p(0.4, 1.1) });
      text(560, Math.min(foot - 18, (top + foot) / 2 + 12), fw.store, { id: "store", size: 32, weight: 600, op: p(1, 1.7) });
      text(480, 515, fw.caption, { id: "caption", size: 26, fill: "rgba(236,236,241,0.8)", op: p(1.6, 2.4) });
    }
    return { paths: P, circles: C, texts: X, rects: R, ...(A.length ? { areas: A } : {}) };
  }


  const esc = (v: unknown): string =>
    String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const n2 = (v: number) => (Math.round(v * 100) / 100).toString();

  /**
   * One moment of a drawing as SVG marks, in `font`. Marks drawn at zero
   * opacity are left out rather than written invisible, so the picture holds
   * only what is seen.
   */
  function marks(t: DesignId | "line" | "title", w: Record<string, string>, lt: number, d: number, font: string): string {
    const s = shapes(t, w, lt, d);
    s.texts = settle(t, s.texts);
    const out: string[] = [];
    if (t === "title")
      out.push(`<defs><linearGradient id="aldtitlefall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#060609" stop-opacity="0.5"/><stop offset="0.45" stop-color="#060609" stop-opacity="0.42"/><stop offset="1" stop-color="#060609" stop-opacity="0.93"/></linearGradient><radialGradient id="aldtitlelight" cx="0.78" cy="0.2" r="0.85"><stop offset="0" stop-color="${ACC}" stop-opacity="0.2"/><stop offset="0.55" stop-color="${ACC}" stop-opacity="0.06"/><stop offset="1" stop-color="${ACC}" stop-opacity="0"/></radialGradient></defs>`);
    /* A line's own light: one soft glow, in a different place for each shot, drifting as it is said. */
    if (t === "line") {
      const k = Math.abs(parseInt((w || {}).seed || "0", 10) || 0), x = 0.2 + 0.6 * hash(k + 3) + 0.05 * Math.sin(lt * 0.25 + k), y = 0.15 + 0.6 * hash(k + 11) + 0.04 * Math.cos(lt * 0.21 + k);
      out.push(`<defs><radialGradient id="aldline${k}" cx="${n2(x)}" cy="${n2(y)}" r="0.75"><stop offset="0" stop-color="${ACC}" stop-opacity="0.2"/><stop offset="0.5" stop-color="${ACC}" stop-opacity="0.07"/><stop offset="1" stop-color="${ACC}" stop-opacity="0"/></radialGradient></defs>`);
    }
    for (const r of s.rects) {
      if (r.op <= 0.001) continue;
      out.push(`<rect x="${n2(r.x)}" y="${n2(r.y)}" width="${n2(Math.max(0, r.w))}" height="${n2(Math.max(0, r.h))}" rx="${n2(r.rx)}" fill="${r.fill}" fill-opacity="${n2(r.op)}"${r.stroke !== "none" ? ` stroke="${r.stroke}" stroke-width="1.5"` : ""}/>`);
    }
    for (const a of s.areas || []) {
      if (a.op <= 0.001) continue;
      out.push(`<path d="${a.d}" transform="translate(${n2(a.x)} ${n2(a.y)}) scale(${(Math.round(a.k * 10000) / 10000).toString()})" fill="${a.fill}" fill-rule="evenodd" stroke="${a.stroke}" stroke-width="${n2(a.w / Math.max(0.02, a.k))}" stroke-linejoin="round" opacity="${n2(a.op)}"/>`);
    }
    for (const p of s.paths) {
      const op = p.dots ? p.op * (p.draw > 0 ? 1 : 0) : p.op;
      if (op <= 0.001 || p.draw <= 0) continue;
      const dash = p.dots ? `stroke-dasharray="0.004 0.012"` : `stroke-dasharray="1" stroke-dashoffset="${n2(1 - p.draw)}"`;
      out.push(`<path d="${p.d}" pathLength="1" fill="none" stroke="${p.stroke}" stroke-width="${p.w}" stroke-linecap="round" ${dash} opacity="${n2(op)}"/>`);
    }
    for (const c of s.circles) {
      if (c.op <= 0.001 || c.r < 0.05) continue;
      out.push(`<circle cx="${n2(c.cx)}" cy="${n2(c.cy)}" r="${n2(c.r)}" fill="${c.fill}" stroke="${c.stroke}" stroke-width="${c.w}" opacity="${n2(c.op)}"/>`);
    }
    /* A drawing's words are its own — the shot's — so each is marked as the
       data's, with a value, because rsvg-convert reads these as XML. */
    /* A row part of the way through being lit is in two pieces, and what turns a frame into a picture for the file drops the space where they meet unless it is told to keep it: "seen himrun for". */
    for (const x of s.texts) {
      if (x.op <= 0.001 || !x.t) continue;
      out.push(`<text data-content="" x="${n2(x.x)}" y="${n2(x.y)}" text-anchor="${x.anchor}" font-family="${esc(font)}" font-size="${x.size}" font-weight="${x.weight}"${x.track ? ` letter-spacing="${n2(x.track * x.size)}"` : ""} fill="${x.fill}" opacity="${n2(x.op)}"${x.lit === undefined || x.lit >= x.t.length ? "" : ` xml:space="preserve"`}>${x.lit === undefined || x.lit >= x.t.length ? esc(x.t) : `<tspan data-content="">${esc(x.t.slice(0, x.lit))}</tspan><tspan data-content="" fill-opacity="0.3">${esc(x.t.slice(x.lit))}</tspan>`}</text>`);
    }
    return out.join("");
  }

  return { wrap, shapes, marks };
}

// ── as SVG ──────────────────────────────────────────────────────────────────

const ENGINE = drawingEngine();
/** Wrap at `n` characters, the canvas's way. */
export const wrap: (t: string, n: number) => string[] = ENGINE.wrap;
/**
 * The marks of drawing `t` with words `w`, `lt` seconds into a shot `d`
 * seconds long. The canvas's `mgDraw`; read it beside that function.
 */
export const shapes: (t: DesignId | LineDesign, w: Record<string, string>, lt: number, d: number) => Shapes = ENGINE.shapes;

const escAttr = (v: unknown): string =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * One moment of a drawing as an SVG. The still the walk-through shows is the
 * shot's last moment, when everything has arrived (`stillAt`). The marks sit
 * in their own group so the page can redraw them in place (`drawingMotion`).
 */
export function drawingSvg(shown: Shown, lt: number, dur: number): string {
  const dr = withGeo(shown);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FW} ${FH}" role="img" aria-label="${escAttr(designName(dr.design))}" style="display:block;width:100%;height:auto"><rect width="${FW}" height="${FH}" fill="#0E0E11"/><g data-marks>${ENGINE.marks(dr.design, dr.words, lt, dur, FONT.ui)}</g></svg>`;
}

/** One moment of a drawing's marks alone, in the product's face: what a rendered frame puts inside its own picture (src/film-render.ts). */
export const drawingMarks = (shown: Shown, lt: number, dur: number): string => ENGINE.marks(shown.design, withGeo(shown).words, lt, dur, FONT.ui);

/** An empty frame, ready for marks: what the player draws into before a drawing comes up. */
export function emptyFrameSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FW} ${FH}" style="display:block;width:100%;height:auto"><rect width="${FW}" height="${FH}" fill="#0E0E11"/><g data-marks></g></svg>`;
}

/**
 * The canvas's figure for "you, on camera" until you film it: a head and
 * shoulders, line-drawn (Studio.dc.html, `pl.isYou`). Each mark draws itself
 * by its dash offset, which the player moves.
 */
export function youSvg(cls: string, hidden: boolean): string {
  const line = `fill="none" stroke="rgba(236,236,241,0.75)" stroke-width="3" pathLength="1" stroke-dasharray="1" stroke-dashoffset="0"`;
  return `<svg class="${escAttr(cls)}" viewBox="0 0 ${FW} ${FH}"${hidden ? " hidden" : ""} style="position:absolute;inset:0;width:100%;height:100%" aria-hidden="true"><circle cx="480" cy="170" r="54" ${line}></circle><path d="M 340 390 C 352 290 410 248 480 246 C 550 248 608 290 620 390" ${line}></path></svg>`;
}

/**
 * When a drawing has fully arrived: the end of the shot, but never before
 * its slowest design has finished. The bar chart grows bars one after
 * another, so a short shot with six bars still shows all six.
 */
export const stillAt = (dur: number): number => Math.max(dur, 6) - 0.01;

/**
 * WHAT MAKES A DRAWING MOVE ON A PAGE: the canvas's loop, as the walk-through
 * runs it (Studio.dc.html, `lt = (now - edT0) / 1000 % max(1, dur)`). The
 * drawing starts from nothing when the page opens and plays over the shot's
 * length, again and again.
 *
 * Each SVG from `drawingSvg` that is wrapped in an element carrying
 * `data-drawing` (its design, words and the shot's length, from
 * `drawingMotionData`) is redrawn about thirty times a second from the same
 * engine the server drew the still with. The still is what the page shows
 * until then, and what it keeps for anyone who has asked for less motion.
 */
export function drawingMotion(): string {
  return `<script type="module">
const __name = (f) => f;
const E = (${drawingEngine.toString()})();
const FONT = ${JSON.stringify(FONT.ui)};
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  for (const el of document.querySelectorAll("[data-drawing]")) {
    const g = el.querySelector("g[data-marks]");
    let d;
    try { d = JSON.parse(el.getAttribute("data-drawing")); } catch { continue; }
    if (!g || !d) continue;
    const loop = Math.max(1, d.dur), t0 = performance.now();
    let last = -1;
    const tick = (now) => {
      if (now - last >= 33) { last = now; g.innerHTML = E.marks(d.design, d.words, ((now - t0) / 1000) % loop, d.dur, FONT); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
</script>`;
}

/** The attribute value `drawingMotion` reads: everything it needs to draw the shot again. */
export function drawingMotionData(dr: Drawing, dur: number): string {
  return escAttr(JSON.stringify({ design: dr.design, words: withGeo(dr).words, dur }));
}
