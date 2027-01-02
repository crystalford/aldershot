/**
 * DRAWN FROM SCRATCH (decision 274). The owner, 2 Jan 2027: "it's not just
 * like title templates. Like, how do we make new ones from scratch? … the
 * Claude session should be able to come up with something and then implement
 * it, right? I don't really want templates."
 *
 * A PIECE IS CODE, written for one video by whoever is connected to it. It
 * draws a frame when it is asked for one, with the line's own timing, the
 * footage on the shot, any typeface and a room in 3D to work with. Our machine
 * runs it in a browser that can reach nothing (drawing/draw.mjs) and keeps a
 * silent video of it, so what is seen on the page and what goes out are the
 * same file, and nobody's code ever runs on a page of ours.
 *
 * WHERE ONE GOES. On a shot, over whatever is there. Or for every title card,
 * every words-on-screen, every name or every caption in the video: written
 * once, and drawn for each. Between two shots (decision 276): the end of one and
 * the start of the next in one piece of code, however one is to become the
 * other. On several shots as one thing that carries on (decision 277): a map, a
 * timeline or a machine that grows, and a camera going on through it. And THE VIDEO'S LOOK is code the others share, so
 * a typeface or a way of moving is changed in one place.
 *
 * THE CODE IS WHAT IS KEPT, not the picture (invariant 1). A line recorded, a
 * clip moved, a word changed: it is drawn again for what the shot now is, and
 * it is known by everything it was drawn from. Until it is, the shot is what
 * it was without it.
 */
import type { Env } from "./env.ts";
import { encoderFor } from "./encode.ts";
import { type BlockRef, hasPicture } from "./film-needs.ts";
import type { ComputedBlock, ComputedFilm } from "./film-plan.ts";
import type { PlayShot } from "./film-player.ts";
import { holdAt } from "./face-lock.ts";
import { reelView, type ReelLook } from "./film-player.ts";
import { COUNTRIES } from "./geo-data.ts";
import { areaCalled, ringsOf } from "./geo.ts";
import { whereIs } from "./geo-places.ts";
import { markOf } from "./film-rev.ts";
import { type FilmTake, sayAt } from "./film-takes.ts";
import { isTitleCard } from "./film-title.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";
import { ulid } from "./id.ts";

/** Raised when how one is drawn changes: each is drawn again. */
export const PIECE_MADE = 1;
/** What one can be for. */
export const PIECE_FOR = ["shot", "cut", "titles", "words", "names", "captions", "look"] as const;
export type PieceFor = (typeof PIECE_FOR)[number];
export const FOR_SAYS: Record<PieceFor, string> = { shot: "On one shot", cut: "Between two shots", titles: "Every title card", words: "All words on the screen", names: "Every name", captions: "The captions", look: "The look the others share" };
export const CODE_MOST = 200_000, FONTS_MOST = 8, PIECE_MOST_S = 60, PIECE_TRIES = 2, PIECE_AGAIN_MS = 5 * 60_000;

export interface Piece { id: string; for: PieceFor; /** The shot, for one that is on a shot. */ ref?: BlockRef; name: string; code: string; fonts: string[]; /** What is under it is seen where it draws nothing. */ through: boolean; at: number; /** For a way into its shot: how many seconds of the one before it, and of it, it takes. */ span?: { before: number; after: number }; /** It is one thing on several shots: theirs all have this. */ series?: string; /** The places whose shapes it is handed. */ places?: string[] }
export const SPAN_MOST = 3, SPAN_USUAL = 0.5, PLACES_MOST = 30;
/** What is drawn from: everything that decides how it comes out, and nothing else. */
export interface PieceAsk {
  film: { dur: number; line: string; words: Array<{ say: string; from: number; to: number }>; items: Array<{ text: string; sub?: string; from: number; till: number }>; title?: string; section?: string; footage: boolean; /** For a way from one shot to the next: when the cut is. */ cut?: number; /** Which of the shots it is on this is, of how many, and how long it was on for before this one. */ step?: number; steps?: number; gone?: number; /** All of the shots it is on as one stretch, on the clock `gone` is on: what is said in it, and when. */ run?: { dur: number; words: Array<{ say: string; from: number; to: number }>; shots: Array<{ from: number; dur: number; line: string }> }; credit?: string; start?: number; n?: number; of?: number; total?: number; shots?: Array<{ start: number; dur: number; line: string; section: string }> };
  clips: Array<{ key: string; from: number; secs: number; still?: true; /** Filling the frame as it does in the video: the part of it that is seen. */ full?: { box?: number[]; push?: number; u?: number; exact?: true }; /** It waits on its first frame this long. */ lead?: number }>;
  places?: string[]; world?: true;
  through: boolean;
}
export interface PieceOn { id: string; for: PieceFor; name: string; mark: string; through: boolean; ask: PieceAsk; /** Where in the shot it comes on and goes, and where in its file that is, when it isn't all of both. */ at?: number; till?: number; from?: number; /** Its file, once it is drawn. */ src: string | null }
export interface Pieces { list: Piece[]; made: ReadonlyMap<string, string>; failed: ReadonlyMap<string, { why: string; tries: number; at: number }> }

const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const keyOf = (src: string): string => src.replace(/^\/media\//, "").split("#")[0]!;

/** When each word of a line is said: as its recording says them, or spread over the time it takes by how long each is. */
export function wordTimes(line: string, secs: number, at: ((share: number) => number) | null): Array<{ say: string; from: number; to: number }> {
  const all = line.replace(/\s+/g, " ").trim().split(" ").filter(Boolean), of = all.reduce((n, w) => n + w.length + 1, 0) || 1;
  let run = 0;
  const from = all.map((w) => { const s = run / of; run += w.length + 1; return r3(at ? at(s) : s * secs); });
  return all.map((say, k) => ({ say, from: from[k]!, to: from[k + 1] ?? r3(Math.max(from[k]!, secs)) }));
}

/** The clips on a shot, as code is handed them: each from where it plays. */
function footageOf(s: PlayShot): PieceAsk["clips"] {
  const one = (src: string | null | undefined, from: number, video: boolean): PieceAsk["clips"] => (src?.startsWith("/media/") ? [{ key: keyOf(src), from: r3(from), secs: r3(s.dur), ...(video ? {} : { still: true as const }) }] : []);
  if (s.montage) return s.montage.cuts.flatMap((c) => one(c.image, c.from ?? 0, Boolean(c.video))).slice(0, 8);
  if (s.look === "clip" && s.clip) return one(s.clip.src, s.clip.fromS, true);
  return one(s.image, 0, false);
}

/** What is on the screen at the end of a shot, or as it starts, for the way from one to the next: filling the frame as it does there. Null where nothing filmed is. */
function edgeOf(s: PlayShot, end: boolean, secs: number): PieceAsk["clips"][number] | null {
  const own = (s.pieces ?? []).find((p) => p.for === "shot" && p.src && !p.through), from0 = end ? Math.max(0, s.dur - secs) : 0;
  if (own) return { key: keyOf(own.src!), from: r3(from0), secs: r3(secs), full: {} };
  const one = (src: string | null | undefined, from: number, view: ReelLook | undefined, video: boolean, u: number): PieceAsk["clips"][number] | null => {
    if (!src?.startsWith("/media/") || view?.place) return null;
    const at = r3(Math.max(0, from)), full = view?.hold ? { box: [...holdAt(view.hold, at)], exact: true as const } : view ? { box: view.box, push: view.push, u: r3(u) } : {};
    return { key: keyOf(src), from: at, secs: r3(secs), ...(video ? {} : { still: true as const }), full };
  };
  if (s.montage) {
    if (s.montage.together) return null;
    const n = s.montage.cuts.length, starts = s.montage.edges ?? s.montage.cuts.map((_, k) => (k * s.dur) / n), k = end ? n - 1 : 0, c = s.montage.cuts[k]!;
    return one(c.image, (c.from ?? 0) + Math.max(0, from0 - starts[k]!) * (c.view?.rate ?? 1), c.view, Boolean(c.video), end ? 1 : 0);
  }
  if (s.look === "clip" && s.clip) return one(s.clip.src, s.clip.fromS + from0 * (s.clip.view?.rate ?? 1), s.clip.view, true, end ? 1 : 0);
  return s.look === "picture" ? one(s.image, 0, undefined, false, 0) : null;
}

/** The shots one drawing is on, end to end as if they were one: a designed sequence is timed to what is said anywhere in it. */
const runOf = (all: ReadonlyArray<{ dur: number; line: string; words: Array<{ say: string; from: number; to: number }> }>): NonNullable<PieceAsk["film"]["run"]> => {
  let at = 0;
  const shots = all.map((x) => { const from = at; at += x.dur; return { from: r3(from), dur: r3(x.dur), line: x.line }; });
  return { dur: r3(at), shots, words: all.flatMap((x, k) => x.words.map((w) => ({ say: w.say, from: r3(shots[k]!.from + w.from), to: r3(shots[k]!.from + w.to) }))) };
};
/** The film's shots with what was drawn for each on it, and what that takes the place of gone. */
export function withPieces(shots: PlayShot[], film: ComputedFilm, pieces: Pieces | undefined, takes: readonly FilmTake[] = []): PlayShot[] {
  if (!pieces?.list.some((p) => p.for !== "look")) return shots;
  const newest = (f: PieceFor, k?: string): Piece | undefined => pieces.list.filter((p) => p.for === f && (!k || (p.ref && `${p.ref.section}:${p.ref.i}` === k))).at(-1), look = newest("look");
  const blocks = new Map<string, ComputedBlock>(film.sections.flatMap((s) => s.blocks.map((b, i) => [`${s.id}:${i}`, b] as const))), take = new Map(takes.map((t) => [`${t.ref.section}:${t.ref.i}`, t])), mine = shots.filter((s) => s.section), total = r3(Math.max(0, ...shots.map((s) => s.startS + s.dur)));
  const titles = newest("titles"), words = newest("words"), names = newest("names"), captions = newest("captions");
  /* What is one thing on several shots: which it has been on so far, and for how long. */
  const series = new Map<string, Array<{ k: string; dur: number; line: string; words: Array<{ say: string; from: number; to: number }> }>>();
  const saidOn = (s: PlayShot, k: string): Array<{ say: string; from: number; to: number }> => { const t = take.get(k); return wordTimes(s.sound.text || "", blocks.get(k)?.readS ?? Math.max(0.1, s.dur - (s.breath ?? 0)), t && s.sound.take ? sayAt(t) : null); };
  for (const s of shots) { const k = `${s.section}:${s.shot - 1}`, p = s.section && !s.scene ? newest("shot", k) : undefined; if (p?.series) series.set(p.series, [...(series.get(p.series) ?? []), { k, dur: s.dur, line: s.sound.text || "", words: saidOn(s, k) }]); }
  const on = shots.map((s) => {
    if (!s.section || s.scene || s.dur < 0.2) return s;
    const k = `${s.section}:${s.shot - 1}`, b = blocks.get(k), own = newest("shot", k), card = Boolean(b && isTitleCard(b)), notes = (s.notes ?? []).filter((n) => !n.behind), out = { ...s, pieces: [] as PieceOn[] };
    const line = s.sound.text || "", said = saidOn(s, k), footage = footageOf(s);
    const put = (p: Piece, items: PieceAsk["film"]["items"], through: boolean): void => {
      const all = `${p.code}\n${look?.code ?? ""}`, uses = (w: string): boolean => new RegExp(`\\b${w}\\b`).test(all), [title, sub] = (s.what || "").split(/\s+\/\s+/), run = p.series ? series.get(p.series) ?? [] : [], step = run.findIndex((x) => x.k === k);
      const ask: PieceAsk = {
        film: {
          dur: Math.round(Math.min(PIECE_MOST_S, s.dur) * 30) / 30, line, words: said, items, footage: footage.length > 0,
          ...(card ? { title: [title, sub].filter(Boolean).join("\n") } : {}), ...(s.sceneTitle ? { section: s.sceneTitle } : {}), ...(s.credit ? { credit: s.credit } : {}),
          ...(step >= 0 ? { step: step + 1, steps: run.length, ...(uses("gone") ? { gone: r3(run.slice(0, step).reduce((n, x) => n + x.dur, 0)) } : {}), ...(/\brun\b/.test(p.code) ? { run: runOf(run) } : {}) } : {}),
          /* Where it is in the video only for code that asks: otherwise moving anything before it would have it all drawn again. */
          ...(uses("start") ? { start: r3(s.startS) } : {}), ...(uses("n") ? { n: mine.indexOf(s) + 1 } : {}), ...(uses("of") ? { of: mine.length } : {}), ...(uses("total") ? { total } : {}), ...(uses("shots") ? { shots: mine.map((x) => ({ start: r3(x.startS), dur: r3(x.dur), line: x.sound.text || "", section: x.sceneTitle })) } : {}),
        },
        clips: uses("clips") || uses("pictures") ? footage : [], ...(p.places?.length ? { places: p.places } : {}), ...(uses("world") ? { world: true as const } : {}), through,
      };
      const mark = markOf(JSON.stringify([PIECE_MADE, p.code, p.fonts, look?.code ?? "", look?.fonts ?? [], ask]));
      out.pieces.push({ id: p.id, for: p.for, name: p.name, mark, through, ask, src: pieces.made.has(mark) ? `/media/${pieces.made.get(mark)}` : null });
    };
    /* What it stands in for goes only once it is here. */
    const here = (): boolean => Boolean(out.pieces.at(-1)?.src);
    if (own) { put(own, notes.map((n) => ({ text: n.text, from: r3(n.at), till: r3(n.till) })), own.through); if (here()) { if (card) delete out.title; /* It is the shot's picture now: nothing says there isn't one. */ if (!own.through) Object.assign(out, { label: "", faint: false }, card ? { drawing: null } : {}); } }
    if (titles && card && !own) { put(titles, [], Boolean(s.title)); if (here()) { delete out.title; } }
    if (words && notes.length) { put(words, notes.map((n) => ({ text: n.text, from: r3(n.at), till: r3(n.till) })), true); if (here()) out.notes = (s.notes ?? []).filter((n) => n.behind); }
    if (names && s.speaker) { put(names, [{ text: s.speaker.name, sub: s.speaker.sub, from: 0, till: r3(s.dur) }], true); if (here()) delete out.speaker; }
    if (captions && s.captions && line) { put(captions, [], true); if (here()) out.captions = false; }
    return out.pieces.length ? out : s;
  });
  /* THE WAY FROM ONE TO THE NEXT: one file, its first part over the end of the one and the rest over the start of the other. */
  const cuts = pieces.list.filter((p) => p.for === "cut" && p.ref);
  if (!cuts.length) return on;
  on.forEach((s, k) => {
    const key = `${s.section}:${s.shot - 1}`, p = cuts.filter((c) => `${c.ref!.section}:${c.ref!.i}` === key).at(-1), was = on[k - 1];
    if (!p || !was?.section || s.scene || was.scene) return;
    /* What it goes from or into is still to be drawn: it waits, and isn't drawn twice. */
    if ([was, s].some((x) => (x.pieces ?? []).some((q) => q.for === "shot" && !q.through && !q.src && !pieces.failed.has(q.mark)))) return;
    const before = Math.round(Math.min(p.span?.before ?? SPAN_USUAL, was.dur / 2) * 30) / 30, after = Math.round(Math.min(p.span?.after ?? SPAN_USUAL, s.dur / 2) * 30) / 30, dur = Math.round((before + after) * 30) / 30, a = edgeOf(was, true, before), b = edgeOf(s, false, after);
    if (!a || !b || dur < 0.1) return;
    const line = s.sound.text || "", words = wordTimes(line, Math.max(0.1, s.dur - (s.breath ?? 0)), null).map((w) => ({ say: w.say, from: r3(w.from + before), to: r3(w.to + before) }));
    const ask: PieceAsk = { film: { dur, cut: before, line, words: /\b(words|at)\b/.test(p.code) ? words : [], items: [], footage: true, ...(s.sceneTitle ? { section: s.sceneTitle } : {}) }, clips: [a, { ...b, lead: before }], ...(p.places?.length ? { places: p.places } : {}), through: false };
    const mark = markOf(JSON.stringify([PIECE_MADE, p.code, p.fonts, look?.code ?? "", look?.fonts ?? [], ask])), made = pieces.made.get(mark), one: PieceOn = { id: p.id, for: "cut", name: p.name, mark, through: false, ask, src: made ? `/media/${made}` : null };
    /* Another way across the same cut gives way to it once it is here. */
    const { leave: _l, ...left } = was, { enter: _e, ...into } = s;
    on[k - 1] = { ...(made ? left : was), pieces: [...(was.pieces ?? []), { ...one, at: r3(was.dur - before), till: was.dur, from: 0 }] } as typeof was;
    on[k] = { ...(made ? into : s), pieces: [...(s.pieces ?? []), { ...one, at: 0, till: after, from: before }] } as typeof s;
  });
  return on;
}

/** A shot something was made for has its picture, and nobody is asked for one: what covers the shot is what is seen. */
export function picturesMade(film: ComputedFilm, pieces: Pieces | undefined): ComputedFilm {
  const at = new Set(pieces?.list.flatMap((p) => (p.for === "shot" && p.ref && !p.through ? [`${p.ref.section}:${p.ref.i}`] : [])) ?? []);
  return at.size ? { ...film, sections: film.sections.map((s) => ({ ...s, blocks: s.blocks.map((b, i) => (at.has(`${s.id}:${i}`) && !hasPicture(b) ? { ...b, picture: { ...b.picture, status: "approved" as const } } : b)) })) } : film;
}

// ── kept ─────────────────────────────────────────────────────────────────

/** "0.5,1": seconds of the shot before, and of the one it goes into. */
const readSpan = (t: string): { before: number; after: number } => { const [a, b] = t.split(",").map(Number); return { before: a! >= 0 ? a! : SPAN_USUAL, after: b! >= 0 ? b! : SPAN_USUAL }; };
const readFonts = (t: string | null): string[] => { try { const v = JSON.parse(t ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; } };
export async function piecesOf(db: D1Database, projectId: string): Promise<Pieces> {
  const [{ results: rows }, { results: drawn }] = await Promise.all([
    db.prepare("SELECT id, for_, section, block, name, code, fonts, through, created_at, span, series, places FROM film_pieces WHERE project_id = ? AND off = 0 ORDER BY created_at, rowid").bind(projectId).all<{ id: string; for_: PieceFor; section: string | null; block: number | null; name: string; code: string; fonts: string | null; through: number; created_at: number; span: string | null; series: string | null; places: string | null }>(),
    db.prepare("SELECT mark, r2_key, why, tries, created_at FROM film_drawn WHERE project_id = ?").bind(projectId).all<{ mark: string; r2_key: string | null; why: string | null; tries: number; created_at: number }>(),
  ]);
  return {
    list: (rows ?? []).map((r) => ({ id: r.id, for: r.for_, ...(r.section !== null && r.block !== null ? { ref: { section: r.section, i: r.block } } : {}), name: r.name, code: r.code, fonts: readFonts(r.fonts), through: !!r.through, at: r.created_at, ...(r.span ? { span: readSpan(r.span) } : {}), ...(r.series ? { series: r.series } : {}), ...(r.places ? { places: readFonts(r.places) } : {}) })),
    made: new Map((drawn ?? []).flatMap((x) => (x.r2_key ? [[x.mark, x.r2_key] as const] : []))),
    failed: new Map((drawn ?? []).flatMap((x) => (x.r2_key ? [] : [[x.mark, { why: x.why ?? "It couldn't be drawn.", tries: x.tries, at: x.created_at }] as const]))),
  };
}
/** One put in the video. The one that was there before it stays, under it, and comes back when this is taken off. */
export async function addPiece(db: D1Database, projectId: string, p: Omit<Piece, "id" | "at">, now = Date.now()): Promise<string> {
  const id = ulid(now);
  await db.prepare("INSERT INTO film_pieces (id, project_id, for_, section, block, name, code, fonts, through, off, created_at, span, series, places) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)").bind(id, projectId, p.for, p.ref?.section ?? null, p.ref?.i ?? null, p.name, p.code, JSON.stringify(p.fonts), p.through ? 1 : 0, now, p.span ? `${p.span.before},${p.span.after}` : null, p.series ?? null, p.places?.length ? JSON.stringify(p.places) : null).run();
  return id;
}
/** The ones there are, a thing that is on several shots once. */
export const onceEach = (list: readonly Piece[]): Piece[] => list.filter((p, k) => !p.series || list.findIndex((q) => q.series === p.series) === k);
/** And all the rows it is. */
export const allOf = (list: readonly Piece[], p: Piece): Piece[] => (p.series ? list.filter((q) => q.series === p.series) : [p]);
/** One taken off, and with it the rest of what it is one thing with. */
export async function dropPiece(db: D1Database, projectId: string, id: string): Promise<boolean> {
  return Number((await db.prepare("UPDATE film_pieces SET off = 1 WHERE project_id = ?2 AND off = 0 AND (id = ?1 OR series = (SELECT series FROM film_pieces WHERE id = ?1 AND project_id = ?2))").bind(id, projectId).run()).meta?.changes ?? 0) > 0;
}

/** The ones not drawn yet, and worth trying now: each once, however many shots it is the same on. */
export function piecesLeft(shots: readonly PlayShot[], p: Pieces | undefined, at = Date.now()): PieceOn[] {
  const out = new Map<string, PieceOn>();
  for (const x of shots.flatMap((s) => s.pieces ?? [])) { const f = p?.failed.get(x.mark); if (!x.src && !(f && (f.tries >= PIECE_TRIES || at - f.at < PIECE_AGAIN_MS))) out.set(x.mark, x); }
  return [...out.values()];
}
/** What is wrong with the ones that couldn't be, by the name of each. */
export const piecesWrong = (shots: readonly PlayShot[], p: Pieces | undefined): Array<{ name: string; why: string; shot: PlayShot }> =>
  shots.flatMap((shot) => (shot.pieces ?? []).flatMap((x) => { const f = p?.failed.get(x.mark); return !x.src && f ? [{ name: x.name, why: f.why, shot }] : []; }));

const STUCK_MS = 15 * 60_000;
/** Asked for, where there is one to draw and nobody is at it. */
export async function askPieces(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, left: readonly PieceOn[], at = Date.now()): Promise<number> {
  if (!left.length) return 0;
  const j = await latestJobFor(db, projectId, userId, ["piece"]);
  if (j && (j.state === "queued" || j.state === "running") && at - j.created_at < STUCK_MS) return left.length;
  const job = await createJob(db, { user_id: userId, type: "piece", ref_id: projectId });
  await send({ type: "film-piece", jobId: job.id, userId, projectId });
  return left.length;
}

// ── drawn ────────────────────────────────────────────────────────────────

/** What is sent to be drawn. */
export interface ToDraw { code: string; look?: string; fonts: string[]; ask: PieceAsk }
export interface Looked { sheet: Uint8Array | null; at: number[]; says: string[]; problem?: string; frameMs?: number }
export interface Drawer { look(d: ToDraw, at: number[]): Promise<Looked>; make(d: ToDraw, key: string, onPct?: (n: number) => void): Promise<void> }
/** Its own code is what is wrong: said as it is, since whoever wrote it can put it right. */
export class TheirCode extends Error {}

/** Any family Google Fonts has, as it is asked for there: "Abril Fatface", "Inter:wght@400;700", "Archivo:wdth,wght@62..125,100..900". */
export const fontAsked = (f: string): string | null => { const t = f.trim(); return /^[A-Za-z0-9][A-Za-z0-9 ]{0,59}(:[a-z,A-Z]{1,40}@[0-9.,;-]{1,200})?$/.test(t) ? t.replace(/ /g, "+") : null; };
export interface FontFile { family: string; weight: string; style: string; stretch?: string; range?: string; data: string }
/** Each face's file, out of what the stylesheet lists: the letters of the Latin alphabet and its accents. */
export function facesIn(css: string): Array<Omit<FontFile, "data"> & { url: string }> {
  return [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g)].filter((m) => m[1] === "latin" || m[1] === "latin-ext").flatMap((m) => {
    const of = (p: string): string => new RegExp(`${p}:\\s*([^;]+);`).exec(m[2]!)?.[1]?.trim() ?? "", url = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.woff2)\)/.exec(m[2]!)?.[1];
    return url ? [{ family: of("font-family").replace(/['"]/g, ""), weight: of("font-weight") || "400", style: of("font-style") || "normal", ...(of("font-stretch") ? { stretch: of("font-stretch") } : {}), ...(of("unicode-range") ? { range: of("unicode-range") } : {}), url }] : [];
  });
}
const b64 = (b: Uint8Array): string => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
/** The faces some families are made of, fetched once and kept for everybody. */
export async function fontsFor(media: R2Bucket | undefined, families: readonly string[], get: typeof fetch = (u, i) => fetch(u, i)): Promise<FontFile[]> {
  const out: FontFile[] = [];
  for (const f of [...new Set(families)].slice(0, FONTS_MOST)) {
    const q = fontAsked(f);
    if (!q) throw new TheirCode(`“${f.slice(0, 60)}” isn't a typeface as Google Fonts names one. Write the family, like Abril Fatface, and after a colon what it should come in, like Inter:wght@400;700.`);
    const kept = `fonts/${markOf(q)}.json`, had = await media?.get(kept);
    if (had) { out.push(...(await had.json<FontFile[]>())); continue; }
    const css = await get(`https://fonts.googleapis.com/css2?family=${q}`, { headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" }, signal: AbortSignal.timeout(15_000) });
    if (css.status === 400 || css.status === 404) throw new TheirCode(`Google Fonts has no “${f}”, or not in what was asked for. Check the name, and give the weights it has in order.`);
    if (!css.ok) throw new Error(`Google Fonts answered ${css.status}`);
    const faces = facesIn(await css.text()).slice(0, 24);
    if (!faces.length) throw new TheirCode(`“${f}” has no Latin letters in it.`);
    const files = await Promise.all(faces.map(async ({ url, ...x }) => { const r = await get(url, { signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`a typeface answered ${r.status}`); return { ...x, data: b64(new Uint8Array(await r.arrayBuffer())) }; }));
    await media?.put(kept, JSON.stringify(files), { httpMetadata: { contentType: "application/json" } });
    out.push(...files);
  }
  return out;
}

export interface Shape { /** Longitude and latitude of its middle, or of it. */ at: [number, number]; rings?: Array<Array<[number, number]>>; km2?: number }
/** Real places, by name: a country, a state or a province with its outline, and a town where it is. Nobody has to remember a coordinate, or make one up. */
export async function shapesOf(names: readonly string[], find: typeof whereIs = whereIs): Promise<Record<string, Shape>> {
  const out: Record<string, Shape> = {};
  await Promise.all([...new Set(names)].slice(0, PLACES_MOST).map(async (n) => {
    const a = areaCalled(n);
    if (a) { const rings = ringsOf(a.outline), x = rings[0]!.map((p) => p[0]), y = rings[0]!.map((p) => p[1]); out[n] = { at: [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2], rings, km2: a.km2 }; return; }
    const at = await find(n);
    if (!at) throw new TheirCode(`“${n}” couldn't be found on a map. Give a country, a state or a province, or a town with the state or country it is in, like Dalhart, Texas.`);
    out[n] = { at };
  }));
  return out;
}

/** Our machine for it: one of the person's own, which nobody else's code runs on. */
export function drawerOn(env: Env, userId: string): Drawer | null {
  const machine = (n = 0) => encoderFor(env, `draw-${userId}-${n}`);
  if (!env.DRAW && !env.DRAW_URL) return null;
  const body = async (d: ToDraw): Promise<Record<string, unknown>> => ({
    code: d.code, ...(d.look ? { look: d.look } : {}), film: d.ask.film, through: d.ask.through, ...(d.ask.places?.length ? { places: await shapesOf(d.ask.places) } : {}), ...(d.ask.world ? { world: COUNTRIES.map((o) => ({ name: o[0], rings: ringsOf(o) })) } : {}), ...(d.ask.clips.some((c) => c.full) ? { reelView: reelView.toString() } : {}), fonts: await fontsFor(env.MEDIA, d.fonts),
    clips: await Promise.all(d.ask.clips.map(async ({ key, ...c }) => { const url = (await presignGet(env, key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null); if (!url) throw new Error("the clip can't be read from storage"); return { ...c, url }; })),
  });
  return {
    async look(d, at) {
      const m = machine();
      if (!m) throw new Error("there is no machine for it here");
      const res = await m.fetch("http://container/look", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...(await body(d)), at }), signal: AbortSignal.timeout(50_000) });
      const r = (await res.json()) as { sheet?: string; at?: number[]; says?: string[]; problem?: string; error?: string; frameMs?: number };
      if (!res.ok || (r.problem && !r.says)) throw new Error(r.error ?? r.problem ?? `the machine answered ${res.status}`);
      return { sheet: r.sheet ? Uint8Array.from(atob(r.sheet), (c) => c.charCodeAt(0)) : null, at: r.at ?? [], says: r.says ?? [], ...(r.problem ? { problem: r.problem } : {}), ...(r.frameMs ? { frameMs: r.frameMs } : {}) };
    },
    async make(d, key, onPct) {
      const id = markOf(key), m = machine(1 + (parseInt(id.slice(0, 4), 36) % 3));
      if (!m) throw new Error("there is no machine for it here");
      const sent = await m.fetch("http://container/draw", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...(await body(d)), id }), signal: AbortSignal.timeout(90_000) });
      if (!sent.ok) throw new Error(`the machine answered ${sent.status}`);
      await sent.body?.cancel();
      for (const until = Date.now() + 14 * 60_000; ;) {
        await new Promise((r) => setTimeout(r, 2000));
        const res = await m.fetch(`http://container/draw?id=${id}`, { signal: AbortSignal.timeout(30_000) }), s = (await res.json()) as { state?: string; done?: number; problem?: string; theirs?: boolean };
        if (s.state === "ready") break;
        if (s.state !== "running") throw s.theirs ? new TheirCode(s.problem) : new Error(s.problem ?? "the machine stopped partway");
        if (Date.now() > until) throw new TheirCode("It was still being drawn after fourteen minutes. Each frame takes too long: draw less in one, or make the shot shorter.");
        onPct?.(s.done ?? 0);
      }
      const file = await m.fetch(`http://container/file?id=${id}`, { signal: AbortSignal.timeout(120_000) });
      if (!file.ok || !file.body) throw new Error("what was drawn couldn't be collected");
      await env.MEDIA.put(key, file.body, { httpMetadata: { contentType: "video/mp4" } });
    },
  };
}

/** Each that is left, drawn and kept, three at a time. One that fails is kept as failed, with what was wrong, and holds nothing else up. */
export async function runPieces(env: Pick<Env, "DB">, o: { userId: string; projectId: string }, now: { shots: PlayShot[]; pieces?: Pieces } | null, by: Drawer, clock = Date.now, onDone: (n: number, of: number) => Promise<unknown> = async () => {}): Promise<{ made: number; failed: number }> {
  const left = now ? piecesLeft(now.shots, now.pieces, clock()) : [], look = now?.pieces?.list.filter((p) => p.for === "look").at(-1), code = new Map(now?.pieces?.list.map((p) => [p.id, p]) ?? []);
  let made = 0, failed = 0;
  const one = async (x: PieceOn): Promise<void> => {
    const p = code.get(x.id)!, key = `u/${o.userId}/films/${o.projectId}/drawn/${x.mark}.mp4`;
    const keep = (file: string | null, why: string | null, tries: number): Promise<unknown> => env.DB.prepare("INSERT INTO film_drawn (project_id, mark, r2_key, why, tries, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(project_id, mark) DO UPDATE SET r2_key = excluded.r2_key, why = excluded.why, tries = tries + excluded.tries, created_at = excluded.created_at").bind(o.projectId, x.mark, file, why, tries, clock()).run();
    try {
      await by.make({ code: p.code, ...(look ? { look: look.code } : {}), fonts: [...(look?.fonts ?? []), ...p.fonts], ask: x.ask }, key);
      await keep(key, null, 0);
      made++;
    } catch (e) {
      /* What is wrong in the code will be wrong again: it isn't tried twice. */
      const theirs = e instanceof TheirCode;
      if (!theirs) console.error("[draw] it couldn't be drawn", e);
      await keep(null, theirs ? e.message.slice(0, 600) : "Our machine couldn't draw it.", theirs ? PIECE_TRIES : 1);
      failed++;
    }
    await onDone(made + failed, left.length);
  };
  for (let k = 0; k < left.length; k += 3) await Promise.all(left.slice(k, k + 3).map(one));
  return { made, failed };
}
