/**
 * A LONG FILM, IN PARTS (decision 163): what each part of it is, worked out
 * from the one plan of the whole film. Pure: src/film-long.ts makes them.
 *
 * The owner, 29 Dec 2026: "Export films of two hours or more. This comes first,
 * it's blocking a release … Render each section as its own file, save it, then
 * join them without encoding again. Reuse sections that haven't changed, and
 * redo only the one that failed."
 *
 * A PART IS A SECTION. Its file has everything that is seen: the look, the
 * captions, the name of the section, whatever dissolves or is drawn. A section
 * past `PART_MOST_S` is cut into several, each at a cut, unless it is told as
 * one scene, which is drawn as one thing.
 *
 * WHAT IS HEARD IS DONE ONCE, over the whole film (container/parts.mjs). A
 * part's file has its sound beside it as it was before any of that.
 *
 * A PART IS KNOWN BY WHAT IT IS MADE FROM. The name of its file is a sum of
 * everything the encoder is told about it, counted from its own start, so
 * moving a section, or changing another one, doesn't make it a different part.
 */
import { layersFor } from "./film-layers.ts";
import type { FilmCut, FilmRenderPlan } from "./film-render.ts";

/** Longer than this and a film is made in parts. Under it, one go is about as quick: there is a machine to start for each part, and the joining after. */
export const LONG_S = 5 * 60;
/** And the most of a film one part has. The video is as slow as its longest part: at six minutes, one long section held up a quarter of an hour that was otherwise done. At two and a half a small change to one waited three minutes for the rest of it (decision 253). */
export const PART_MOST_S = 80;
/** Changed when the encoder makes a part another way, so the ones from before aren't used. */
export const PART_V = 2;

const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export interface FilmPart { /** Which of the film's cuts are in it: from, up to and not with. */ from: number; till: number; /** The section it is, and what that is called. */ section: string; title: string; secs: number; /** Which of a section's parts it is, where there is more than one. */ of?: [number, number] }

/** What a shot is, whatever else changes round it: what is said and seen on it, as one number. */
const markOf = (s: PartShot): number => { let h = 2166136261; for (const c of `${s.what ?? ""}|${s.sound?.text ?? ""}|${s.clip?.src ?? ""}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
interface PartShot { section: string; sceneTitle: string; dur: number; scene?: unknown; stage?: unknown; what?: string; sound?: { text?: string }; clip?: { src?: string } | null }
/**
 * The film's parts, in order. The credits after the last section go with it.
 *
 * WHERE A LONG SECTION IS CUT depends on the shots and not on how long they
 * are together. Cut into even lengths, a shot made a second shorter moved
 * every cut after it, and every part of the section was made again. So of the
 * shots a part could end at, it ends at the one whose own number is lowest:
 * the same one, whatever was changed before it.
 */
export function filmParts(shots: ReadonlyArray<PartShot>, most = PART_MOST_S): FilmPart[] {
  const out: FilmPart[] = [], secs = (a: number, b: number): number => r3(shots.slice(a, b).reduce((n, s) => n + s.dur, 0));
  for (let a = 0; a < shots.length; ) {
    let b = a + 1;
    while (b < shots.length && (shots[b].section === shots[a].section || !shots[b].section)) b++;
    const cuts = [a], whole = shots.slice(a, b).some((s) => s.scene || s.stage);
    while (!whole && secs(cuts.at(-1)!, b) > most * 1.15) {
      const from = cuts.at(-1)!, all = Array.from({ length: b - from - 1 }, (_, k) => from + 1 + k), could = all.filter((at) => secs(from, at) >= most * 0.4 && secs(from, at) <= most && secs(at, b) >= most * 0.3);
      /* One shot longer than a part is a part by itself. */
      const at = could.length ? could.reduce((x, y) => (markOf(shots[y]) <= markOf(shots[x]) ? y : x)) : all.find((x) => secs(from, x) > most) ?? all.at(-1);
      if (at === undefined) break;
      cuts.push(at);
    }
    cuts.forEach((from, k) => { const till = cuts[k + 1] ?? b; out.push({ from, till, section: shots[a].section, title: shots[a].sceneTitle, secs: secs(from, till), ...(cuts.length > 1 ? { of: [k + 1, cuts.length] as [number, number] } : {}) }); });
    a = b;
  }
  return out;
}

/** The start of a shot, to be seen and not heard. */
const PEEK_S = 0.5;
function peekAt(c: FilmCut): FilmCut {
  const { cross: _c, voiceKey: _v, dissolve: _d, ...seen } = c;
  return { ...seen, end_s: r3(c.start_s + Math.min(PEEK_S, c.end_s - c.start_s)), ...(c.clip ? { clip: { ...c.clip, sound: false } } : {}), peek: true };
}
/** The film's plan from one cut up to another, as a film of its own: everything in it counted from where it starts. */
export function planOf(p: FilmRenderPlan, from: number, till: number): FilmRenderPlan {
  const len = (a: number, b: number): number => p.cuts.slice(a, b).reduce((n, c) => n + (c.end_s - c.start_s), 0), s0 = len(0, from), secs = r3(len(from, till)), s1 = s0 + secs, all = from === 0 && till === p.cuts.length;
  const inside = (t: number): boolean => t >= s0 - 0.0005 && t < s1 - 0.0005, spans = (xs: Array<[number, number]>): Array<[number, number]> => xs.flatMap(([a, b]): Array<[number, number]> => { const x = Math.max(a, s0), y = Math.min(b, s1); return y - x > 0.0005 ? [[r3(x - s0), r3(y - s0)]] : []; });
  /* Gone out of through an eye, the last one needs the start of what comes after it, which is in another part: half a second of it goes along to be looked at, and the encoder lets it go before anything is joined. */
  const last = p.cuts[till - 1], after = last?.cross?.next && till < p.cuts.length ? p.cuts[till] : null;
  const cuts = [...p.cuts.slice(from, till), ...(after ? [peekAt(after)] : [])], keys = new Set(cuts.flatMap((c) => (c.scene ? [c.scene.key] : [])));
  const scenes = Object.fromEntries(Object.entries(p.scenes ?? {}).filter(([k]) => keys.has(k)).map(([k, s]) => [k, s.clips ? { ...s, clips: Object.fromEntries(Object.entries(s.clips).map(([line, c]) => [line, { ...c, cut: c.cut - from }])) } : s]));
  const captions = (p.captions ?? []).filter((c) => inside(c.start_ms / 1000)).map((c) => ({ ...c, start_ms: Math.round(c.start_ms - s0 * 1000), end_ms: Math.round(c.end_ms - s0 * 1000) }));
  const carries = (p.carries ?? []).filter((c) => inside(c.at)).map((c) => { const key = c.key ?? p.cuts[c.cut]?.clipKey; return { ...c, at: r3(c.at - s0), cut: c.cut - from, ...(key && !(c.cut >= from && c.cut < till) ? { key } : {}) }; });
  const scores = (p.scores ?? []).filter((s) => inside(s.at)).map((s) => ({ ...s, at: r3(s.at - s0) })), beeps = (p.beeps?.times ?? []).filter(inside).map((t) => r3(t - s0)), steady = spans(p.steady ?? []);
  const h = p.house, music = p.music, rants = (p.rants ?? []).filter((x) => inside(x.at)).map((x) => ({ ...x, at: r3(x.at - s0), dur: r3(Math.min(x.dur, s1 - x.at)) }));
  const layers = layersFor(p.layers ?? [], s0, s1);
  const any = (f: (c: FilmCut) => unknown): boolean => cuts.some((c) => Boolean(f(c))), staged = keys.size > 0;
  /* What draws them goes with the parts that use it: a globe in one section is nothing to do with the others. */
  const { scenes: _s, scene, sceneFps, sceneFaces, captions: _c, captionStyle, carries: _k, scores: _o, scoreEngine, rants: _n, layers: _ls, beeps: _b, steady: _t, house: _h, music: _m, loop, engine, font, fps, push, pushFps, globe, globeFps, deep, deepFps, table, tableFps, reelView, markSvg, markFont, ...rest } = p;
  return {
    ...rest, cuts, durationS: secs,
    ...(loop && all ? { loop } : {}),
    ...(reelView && any((c) => c.clip?.view || c.mix?.view || c.montageClips?.pieces.some((x) => x?.view)) ? { reelView } : {}),
    ...(markSvg && any((c) => c.marks) ? { markSvg, markFont } : {}),
    ...(steady.length ? { steady } : {}),
    ...(engine && any((c) => c.motion) ? { engine, font, fps } : {}),
    ...(push && any((c) => c.push) ? { push, pushFps } : {}),
    ...(globe && any((c) => c.globe) ? { globe, globeFps } : {}),
    ...(deep && any((c) => c.deep) ? { deep, deepFps } : {}),
    ...(table && (staged || any((c) => c.table)) ? { table, tableFps } : {}),
    ...(staged ? { scenes, scene, sceneFps, sceneFaces } : {}),
    ...(scores.length ? { scores, scoreEngine } : {}),
    ...(rants.length ? { rants } : {}),
    ...(layers.length ? { layers } : {}),
    ...(captions.length ? { captions, captionStyle } : {}),
    ...(carries.length ? { carries } : {}),
    ...(beeps.length && p.beeps ? { beeps: { ...p.beeps, times: beeps, end: secs } } : {}),
    ...(h ? { house: { ...h, chapters: h.chapters.filter((c) => inside(c.start)).map((c) => ({ ...c, start: r3(c.start - s0) })), whooshes: h.whooshes.filter(inside).map((t) => r3(t - s0)), bed: h.bed ? { ...h.bed, end: secs, silent: spans(h.bed.silent) } : null } } : {}),
    /* The stretch of the track this has in the film, and not its first minute again. */
    ...(music ? { music: { ...music, spans: music.spans.flatMap((x) => { const a = Math.max(x.start, s0), b = Math.min(x.end, s1); return b - a > 0.0005 ? [{ ...x, start: r3(a - s0), end: r3(b - s0) }] : []; }), end: secs, ...(s0 > 0 ? { from: r3(s0) } : {}) } } : {}),
  } as FilmRenderPlan;
}

/** What one part's file is made from: everything that is seen in it, and its own sound before it is worked on. */
export type PartPlan = Omit<FilmRenderPlan, "enhance"> & { part: true };
export function partPlan(p: FilmRenderPlan, part: Pick<FilmPart, "from" | "till">): PartPlan {
  const { enhance: _e, steady: _s, music: _m, scores: _o, scoreEngine: _i, rants: _r, layers: _ls, beeps: _b, loop: _l, house, ...seen } = planOf(p, part.from, part.till);
  return { ...seen, ...(house ? { house: { ...house, bed: null, whooshes: [] } } : {}), part: true };
}
/** What the whole of it is joined from, beside the parts' own files: everything that is heard over them. */
export type JoinPlan = Omit<FilmRenderPlan, "cuts">;
export function joinPlan(p: FilmRenderPlan, from: number, till: number): JoinPlan {
  const { cuts: _c, captions: _p, captionStyle: _y, carries: _k, scenes: _s, scene: _n, sceneFps: _f, sceneFaces: _a, engine: _e, font: _o, fps: _q, push: _u, pushFps: _v, globe: _g, globeFps: _h, deep: _d, deepFps: _w, table: _t, tableFps: _x, reelView: _r, markSvg: _m, markFont: _z, house, ...heard } = planOf(p, from, till);
  return { ...heard, ...(house && (house.bed || house.whooshes.length) ? { house: { ...house, chapters: [] } } : {}) };
}

/** Slowed clips are smooth since decision 236: a part with one in it from before is made again, and the others aren't. */
const slowed = (c: FilmCut): boolean => /"rate":0\./.test(JSON.stringify([c.clip, c.mix, c.montageClips]));
/** A part's name: a sum of what it is made from. */
export async function partName(p: PartPlan): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([PART_V, p, ...(p.cuts.some(slowed) ? ["smooth"] : [])]))))].slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** Where a picture goes in a plan that is kept: by its place in storage, to be put in when the part is made. Nothing in a plan has this in it otherwise. */
export const PICTURE_AT = "aldershot-picture:";
export const pictureAt = (path: string): string => `${PICTURE_AT}${path}:`;
/** The places in a plan's own text, each once. */
export const picturesIn = (text: string): string[] => [...new Set([...text.matchAll(new RegExp(`${PICTURE_AT}([^:"\\\\<>&]+):`, "g"))].map((m) => m[1]))];
/** The plan with its pictures in it. */
export const withPictures = (text: string, by: ReadonlyMap<string, string>): string => text.replace(new RegExp(`${PICTURE_AT}([^:"\\\\<>&]+):`, "g"), (all, path: string) => by.get(path) ?? all);
