/**
 * READING A SCENE: what was written — by a person here, by a model later —
 * into what the engine draws (src/scene.ts), or a sentence saying what is
 * wrong with it. Closed: a kind, a field or a picture it doesn't know is an
 * error, never ignored, since a field nobody reads is a move that silently
 * doesn't happen.
 *
 * NO TIMES (invariant 2). Everything that happens, happens at a CUE:
 *
 *   start, end            of the scene
 *   l3                    line 3 begins
 *   l3.mirror             "mirror" is said, in line 3
 *   l3.the#2              the second "the"
 *   l3.end                line 3 is over
 *
 * each with a lead or lag of at most LAG_S seconds: "l3.mirror-0.2". A line's
 * words and when they are said come from the film; move a line, record it
 * slower, and the whole scene moves with it.
 */

import type { Body, Ease, Keyed, Layer, Road, SceneLine, TimedScene, View } from "./scene.ts";

export class SceneError extends Error {}
/** The furthest a cue may lie from what it names. */
export const LAG_S = 6;
/** The most of anything: a scene is written, not generated in bulk. */
export const VIEWS_MOST = 24, LAYERS_MOST = 24, KEYS_MOST = 16;

const fold = (w: string): string => w.toLowerCase().replace(/[’‘]/g, "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/**
 * A line's words and when each is said, between when it starts and ends: by
 * how long each is to say, with room after a comma or a full stop.
 */
export function lineOf(text: string, from: number, to: number): SceneLine {
  const ws = text.split(/\s+/).filter(Boolean), n = ws.map((w) => w.length + 1.6 + (/[.:;,—!?]["”’')]*$/.test(w) ? 3.2 : 0)), all = n.reduce((a, b) => a + b, 0) || 1;
  let sum = 0;
  return { text, words: ws.map((s, i) => { const t = from + ((to - from) * sum) / all; sum += n[i]; return { t, s }; }), end: to };
}

const CUE = /^(start|end|l(\d+)(?:\.(.+?)(?:#(\d+))?)?)([+-]\d+(?:\.\d+)?)?$/u;

export function cueAt(cue: unknown, lines: SceneLine[], dur: number, where = "a cue"): number {
  const m = typeof cue === "string" ? CUE.exec(cue.trim()) : null;
  if (!m) throw new SceneError(`${where}: “${String(cue)}” isn’t a cue. Say the word it happens on, like l2.mirror.`);
  const lag = m[5] ? Number(m[5]) : 0;
  if (Math.abs(lag) > LAG_S) throw new SceneError(`${where}: “${cue}” is ${Math.abs(lag)} seconds from what it names. ${LAG_S} is the most.`);
  if (m[1] === "start") return lag;
  if (m[1] === "end") return dur + lag;
  const l = lines[Number(m[2]) - 1];
  if (!l) throw new SceneError(`${where}: there is no line ${m[2]}.`);
  if (!m[3]) return (l.words[0]?.t ?? l.end) + lag;
  if (m[3] === "end") return l.end + lag;
  const nth = Number(m[4] ?? 1), hits = l.words.filter((w) => fold(w.s) === fold(m[3]));
  if (!hits[nth - 1]) throw new SceneError(`${where}: line ${m[2]} doesn’t say “${m[3]}”${nth > 1 ? ` ${nth} times` : ""}.`);
  return hits[nth - 1].t + lag;
}

const EASES = ["both", "in", "out", "line", "late", "hold"];
const TINTS = ["cool", "warm", "rose", "white", "deep"];
type Kind = "key" | "key!" | "cue" | "cue!" | "cues!" | "span" | "num" | "num!" | "text" | "text!" | "img!" | "tint" | "tint!" | "flag" | "spot" | "box" | "face" | "of!" | "view" | "line" | "places!" | "road" | "into";
const LIT: Record<string, Kind> = { in: "cue", out: "cue", fade: "num" };
const FIELDS: Record<Layer["kind"], Record<string, Kind>> = {
  stars: { ...LIT, a: "key", speed: "num" },
  glow: { ...LIT, x: "key!", y: "key!", rx: "key!", ry: "key!", tint: "tint!", a: "key!" },
  body: { ...LIT, img: "img!", x: "key!", y: "key!", w: "key!", far: "key", turn: "key", bright: "key", soft: "key", about: "spot" },
  sun: { ...LIT, x: "key!", y: "key!", a: "key!" },
  words: { ...LIT, text: "text!", x: "key!", y: "key!", px: "key!", face: "face", lead: "text", who: "text", wide: "num", a: "key", soft: "key", middle: "flag", shade: "num" },
  rings: { ...LIT, x: "key!", y: "key!", at: "cues!", tint: "tint", grow: "num" },
  window: { ...LIT, x: "key!", y: "key!", w: "key!", h: "key!", round: "key!", lean: "key", edge: "key", tint: "tint", glow: "key", fill: "key", view: "view", clip: "line", empty: "text" },
  road: { ...LIT, ground: "img!", go: "key!", places: "places!", named: "span", apart: "cue" },
  swarm: { ...LIT, of: "of!", start: "cue!", from: "road", into: "into" },
};
const PHOTO: Record<string, Kind> = { photo: "img!", close: "key!", pitch: "key", yaw: "key", roll: "key", light: "key", dust: "num", soft: "num", rich: "key" };

/** A written scene, told over these lines, as the engine draws it. `images` is every picture it may use. Throws SceneError, a sentence. */
export function readScene(raw: unknown, lines: SceneLine[], dur: number, images: ReadonlySet<string>): TimedScene {
  const cue = (v: unknown, w: string) => cueAt(v, lines, dur, w);
  const num = (v: unknown, w: string): number => { if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 20000) throw new SceneError(`${w}: expected a number.`); return v; };
  const text = (v: unknown, w: string): string => { if (typeof v !== "string" || !v.trim() || v.length > 400) throw new SceneError(`${w}: expected some words.`); return v; };
  const list = (v: unknown, w: string, most: number): unknown[] => { if (!Array.isArray(v) || !v.length || v.length > most) throw new SceneError(`${w}: expected a list of 1 to ${most}.`); return v; };
  const obj = (v: unknown, w: string): Record<string, unknown> => { if (!v || typeof v !== "object" || Array.isArray(v)) throw new SceneError(`${w}: expected its fields.`); return v as Record<string, unknown>; };
  const one = (v: unknown, w: string, of: string[]): string => { if (typeof v !== "string" || !of.includes(v)) throw new SceneError(`${w}: “${String(v)}” isn’t one of ${of.join(", ")}.`); return v; };
  const img = (v: unknown, w: string): string => { if (typeof v !== "string" || !images.has(v)) throw new SceneError(`${w}: there is no picture “${String(v)}”.`); return v; };
  const keyed = (v: unknown, w: string): Keyed => {
    if (typeof v === "number") return num(v, w);
    let was = -Infinity;
    return list(v, w, KEYS_MOST).map((k, i): [number, number, Ease?] => {
      if (!Array.isArray(k) || k.length < 2 || k.length > 3) throw new SceneError(`${w}: a key is a cue, a value and how it leaves.`);
      const t = cue(k[0], w), n = num(k[1], w);
      if (t < was) throw new SceneError(`${w}: key ${i + 1} (“${k[0]}”) comes before the one ahead of it.`);
      was = t;
      return k[2] === undefined ? [t, n] : [t, n, one(k[2], w, EASES) as Ease];
    });
  };
  const known = (o: Record<string, unknown>, w: string, fields: Record<string, unknown>) => { for (const k of Object.keys(o)) if (!(k in fields)) throw new SceneError(`${w}: “${k}” isn’t something it has.`); };
  const fields = (o: Record<string, unknown>, w: string, spec: Record<string, Kind>, deep: number): Record<string, unknown> => {
    const r: Record<string, unknown> = {};
    for (const [k, kind] of Object.entries(spec)) {
      const v = o[k], at = `${w}, ${k}`;
      if (v === undefined) { if (kind.endsWith("!")) throw new SceneError(`${at}: it needs one.`); continue; }
      switch (kind.replace("!", "")) {
        case "key": r[k] = keyed(v, at); break;
        case "cue": r[k] = cue(v, at); break;
        case "cues": r[k] = list(v, at, 12).map((x) => cue(x, at)); break;
        case "span": { const s = list(v, at, 2); if (s.length !== 2) throw new SceneError(`${at}: from when to when.`); r[k] = s.map((x) => cue(x, at)); break; }
        case "num": r[k] = num(v, at); break;
        case "text": r[k] = text(v, at); break;
        case "img": r[k] = img(v, at); break;
        case "tint": r[k] = one(v, at, TINTS); break;
        case "face": r[k] = one(v, at, ["quote", "say"]); break;
        case "of": r[k] = one(v, at, ["numbers", "lights"]); break;
        case "flag": if (v !== true) throw new SceneError(`${at}: true, or left out.`); r[k] = true; break;
        case "spot": { const s = list(v, at, 2); if (s.length !== 2) throw new SceneError(`${at}: across and down.`); r[k] = s.map((x) => num(x, at)); break; }
        case "view": r[k] = view(v, at, deep + 1); break;
        case "line": { const m = /^l(\d+)$/.exec(String(v)); if (!m || !lines[Number(m[1]) - 1]) throw new SceneError(`${at}: “${String(v)}” isn’t a line. Name the line whose shot has the clip, like l3.`); r[k] = v; break; }
        case "road": { const q = layer({ ...obj(v, at), kind: "road" }, at, deep); r[k] = q; break; }
        case "into": { const q = obj(v, at); known(q, at, { at: 1, img: 1, body: 1 }); const b = layer({ ...obj(q.body, at), kind: "body", img: q.img }, at, deep) as Body; r[k] = { at: cue(q.at, at), img: img(q.img, at), body: b }; break; }
        case "places": r[k] = list(v, at, 6).map((p, i): Road["places"][number] => {
          const q = obj(p, `${at} ${i + 1}`), n = `${at} ${i + 1}`;
          known(q, n, { img: 1, name: 1, far: 1, side: 1, size: 1, gap: 1 });
          if (q.side !== 1 && q.side !== -1) throw new SceneError(`${n}: its side is -1 (left) or 1 (right).`);
          return { img: img(q.img, n), name: text(q.name, n), far: num(q.far, n), side: q.side, size: num(q.size, n), ...(q.gap === undefined ? {} : { gap: num(q.gap, n) }) };
        }); break;
      }
    }
    return r;
  };
  function layer(v: unknown, w: string, deep: number): Layer {
    const o = obj(v, w), kind = one(o.kind, `${w}, kind`, Object.keys(FIELDS)) as Layer["kind"];
    known(o, w, { ...FIELDS[kind], kind: 1 });
    if (kind === "window" && o.view !== undefined && o.clip !== undefined) throw new SceneError(`${w}: a window has a view in it or a clip, not both.`);
    return { kind, ...fields(o, `${w} (${kind})`, FIELDS[kind], deep) } as unknown as Layer;
  }
  function view(v: unknown, w: string, deep = 0): View {
    if (deep > 2) throw new SceneError(`${w}: a window in a window in a window is as deep as it goes.`);
    const o = obj(v, w);
    if ("photo" in o) {
      known(o, w, { ...PHOTO, at: 1, detail: 1 });
      const at = list(o.at, `${w}, at`, 2);
      if (at.length !== 2) throw new SceneError(`${w}, at: across and down.`);
      const r = { ...fields(o, w, PHOTO, deep), at: at.map((x) => keyed(x, `${w}, at`)) } as Record<string, unknown>;
      if (o.detail !== undefined) {
        const q = obj(o.detail, `${w}, detail`); known(q, `${w}, detail`, { img: 1, box: 1 });
        const box = list(q.box, `${w}, detail`, 4); if (box.length !== 4) throw new SceneError(`${w}, detail: left, top, width and height.`);
        r.detail = { img: img(q.img, `${w}, detail`), box: box.map((x) => num(x, `${w}, detail`)) };
      }
      return r as unknown as View;
    }
    known(o, w, { layers: 1 });
    return { layers: list(o.layers, w, LAYERS_MOST).map((l, i) => layer(l, `${w}, layer ${i + 1}`, deep)) };
  }
  const o = obj(raw, "the scene");
  known(o, "the scene", { views: 1, told: 1, fast: 1 });
  let was = -Infinity;
  const views = list(o.views, "the scene", VIEWS_MOST).map((v, i) => {
    const q = obj(v, `view ${i + 1}`), w = `view ${i + 1}`;
    known(q, w, { from: 1, view: 1, credit: 1, fade: 1 });
    const from = cue(q.from, w);
    if (from < was) throw new SceneError(`${w} comes before the one ahead of it.`);
    was = from;
    let credit;
    if (q.credit !== undefined) { const k = obj(q.credit, `${w}, credit`); known(k, `${w}, credit`, { text: 1, from: 1, to: 1 }); credit = { text: text(k.text, `${w}, credit`), from: cue(k.from, `${w}, credit`), to: cue(k.to, `${w}, credit`) }; }
    const fade = q.fade === undefined ? undefined : num(q.fade, `${w}, fade`);
    if (fade !== undefined && (fade < 0 || fade > 5)) throw new SceneError(`${w}: a view comes up over 0 to 5 seconds.`);
    return { from, view: view(q.view, w), ...(fade ? { fade } : {}), ...(credit ? { credit } : {}) };
  });
  const told = new Set((o.told === undefined ? [] : list(o.told, "told", 60)).map((x) => { const m = /^l(\d+)$/.exec(String(x)); if (!m || !lines[Number(m[1]) - 1]) throw new SceneError(`told: “${String(x)}” isn’t a line.`); return Number(m[1]) - 1; }));
  const fast = (o.fast === undefined ? [] : list(o.fast, "fast", 20)).map((x): [number, number] => { const s = list(x, "fast", 2); return [cue(s[0], "fast"), cue(s[1], "fast")]; });
  return { lines: lines.map((l, i) => (told.has(i) ? { ...l, told: true } : l)), views, fast, dur };
}
