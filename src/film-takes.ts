/**
 * YOUR VOICE ON A FILM — the booth, doc 22 (canvas changelog 29, row 6).
 *
 * A take of a line is a row: every one kept, the newest in use. The film
 * reads it the way it reads Scout's finds — as a rule derived from what is
 * stored, a "sound" rule saying the line is recorded, placed among the
 * person's own rules by time. The plan is never edited, so "recorded" can't
 * drift from the takes that make it true.
 *
 * SHOTS FOLLOW YOUR VOICE, ONCE THE TAKE IS MEASURED. The canvas fits each
 * shot to the take and checks the take against the line. Both use the take
 * aligned to its words (src/film-take-run.ts), never the browser's timing —
 * the mistake the cut's own recorder was rebuilt to stop making (see
 * /api/beats/:beatId/record). Until a take is aligned its line is recorded
 * and its shot keeps the planned length.
 */

import { hasWords } from "./film-plan.ts";
import { ulid } from "./id.ts";
import type { ComputedBlock, ComputedFilm, FilmPlan, SectionRule } from "./film-plan.ts";
import { WORDS_PER_S } from "./film-plan.ts";
import type { TakeVerdict } from "./take.ts";
import type { BlockRef } from "./film-needs.ts";
import type { TakeVoice } from "./film-voices.ts";

export interface FilmTake {
  id: string;
  ref: BlockRef;
  r2Key: string;
  /** What the browser timed. Kept, never used for a length. */
  durMs: number | null;
  at: number;
  /** Null until the take is aligned to its line (src/film-take-run.ts). */
  verdict: TakeVerdict | null;
  reason: string | null;
  /** The read itself: first word's start to last word's end. */
  measuredMs: number | null;
  /** What was recorded: a sound type, or a video type when the take was filmed (`isFilmed`). Sound when it isn't said. */
  mime?: string;
  /** How a filmed take sits in its shot (`TAKE_LAYOUTS`). Null for sound, and for a take filmed before there was a choice, which filled the frame. */
  layout?: TakeLayout | null;
  /** Somebody's recording, not the person's own reading (src/film-voices.ts): whose. */
  voice?: TakeVoice | null;
}

/**
 * HOW IT SITS IN THE CUT — the canvas's recording view (Editor.dc.html,
 * `recLayouts`, `camBox`): the take fills the frame, sits in the top right
 * corner over the shot's own picture, or takes the right half beside it. A
 * film's voice is offered the first two on the canvas; side by side is the
 * canvas's word for a reaction, and a line read to camera beside its picture
 * is the same arrangement. The canvas starts at the corner.
 */
export const TAKE_LAYOUTS = [
  ["full", "Just you"],
  ["corner", "You over the footage"],
  ["side", "Side by side"],
] as const;
export type TakeLayout = (typeof TAKE_LAYOUTS)[number][0];
export const TAKE_LAYOUT_FIRST: TakeLayout = "corner";
/** A layout from what a browser or a form sent: one of `TAKE_LAYOUTS`, else null. */
export const takeLayout = (v: unknown): TakeLayout | null => (TAKE_LAYOUTS.some(([k]) => k === v) ? (v as TakeLayout) : null);

/** Change how the newest take of a line sits, when it was filmed. False when the line has no filmed take to change. */
export async function setTakeLayout(db: D1Database, projectId: string, ref: BlockRef, layout: TakeLayout): Promise<boolean> {
  const newest = (await filmTakes(db, projectId)).filter((t) => t.ref.section === ref.section && t.ref.i === ref.i).pop();
  if (!newest || !isFilmed(newest)) return false;
  await db.prepare("UPDATE film_takes SET layout = ? WHERE id = ? AND project_id = ?").bind(layout, newest.id, projectId).run();
  return true;
}

/** The types a take may be: what browsers' recorders make, sound only or filmed. */
export const TAKE_MIMES = ["audio/webm", "audio/mp4", "audio/ogg", "video/webm", "video/mp4"] as const;
/** A filmed take has the camera's picture in it: the shot shows it, in step with the voice (src/film-player.ts). */
export const isFilmed = (t: Pick<FilmTake, "mime"> | null | undefined): boolean => Boolean(t?.mime?.startsWith("video/"));

/** The most a take of one line may weigh. A minute of a line read to camera at the booth's 2.5 Mbit/s is under 20 MB; sound alone is far less. */
export const TAKE_MOST_BYTES = { sound: 25 * 1024 * 1024, filmed: 90 * 1024 * 1024 };

/** What a take sent to the booth is, from the type the browser says it recorded: one of `TAKE_MIMES`, else the sound type every take used to be. Its file's ending and the most it may weigh go with it. */
export function takeFile(contentType: string | null | undefined): { mime: string; ext: string; most: number } {
  const base = String(contentType ?? "").split(";")[0].trim().toLowerCase();
  const mime = (TAKE_MIMES as readonly string[]).includes(base) ? base : "audio/webm";
  const ext = mime.endsWith("/mp4") ? "mp4" : mime === "audio/ogg" ? "ogg" : "webm";
  return { mime, ext, most: mime.startsWith("video/") ? TAKE_MOST_BYTES.filmed : TAKE_MOST_BYTES.sound };
}

/** Store a take's row. The audio is put in storage first, by the caller, so a row never points at nothing. */
export async function addFilmTake(
  db: D1Database,
  t: { projectId: string; ref: BlockRef; r2Key: string; durMs: number | null; mime?: string; layout?: TakeLayout | null; /** A line of somebody's recording: its length and its words are known, so it is measured already. */ voice?: TakeVoice },
  now = Date.now(),
): Promise<string> {
  const id = ulid(now);
  await db
    .prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at, mime, layout, voice, verdict, measured_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, t.projectId, t.ref.section, t.ref.i, t.r2Key, t.durMs, now, t.mime ?? "audio/webm", isFilmed({ mime: t.mime }) ? t.layout ?? TAKE_LAYOUT_FIRST : null, t.voice ? JSON.stringify(t.voice) : null, t.voice ? "matches" : null, t.voice ? t.durMs : null)
    .run();
  return id;
}

/** Every take of every line, oldest first. */
export async function filmTakes(db: D1Database, projectId: string): Promise<FilmTake[]> {
  const { results } = await db
    .prepare(
      "SELECT id, section, block, r2_key, dur_ms, created_at, verdict, reason, measured_ms, mime, layout, voice FROM film_takes WHERE project_id = ? ORDER BY created_at, rowid",
    )
    .bind(projectId)
    .all<{ id: string; section: string; block: number; r2_key: string; dur_ms: number | null; created_at: number; verdict: string | null; reason: string | null; measured_ms: number | null; mime: string | null; layout: string | null; voice: string | null }>();
  return (results ?? []).map((r) => ({
    id: r.id,
    ref: { section: r.section, i: r.block },
    r2Key: r.r2_key,
    durMs: r.dur_ms,
    at: r.created_at,
    verdict: r.verdict === "matches" || r.verdict === "drifted" || r.verdict === "unclear" ? r.verdict : null,
    reason: r.reason,
    measuredMs: r.measured_ms,
    mime: r.mime || "audio/webm",
    layout: takeLayout(r.layout),
    ...(r.voice ? { voice: JSON.parse(r.voice) as TakeVoice } : {}),
  }));
}

/**
 * SHOTS FOLLOW YOUR VOICE — the canvas's `fitDur`, word for word.
 *
 * The shot keeps the room it was planned with after the words; only the
 * read's length changes it. "Room" is the planned length less what the line
 * would take at 150 words a minute, and never under 0.8 s, so a shot planned
 * tight still breathes after the last word. Whole seconds, 2 to 120.
 */
export function fitSecs(plannedS: number, readS: number, line: string): number {
  /* Counted the canvas's way — whitespace-separated, a dash included — so the
     same line gives the same length here and in the prototype. */
  const est = line.split(/\s+/).filter(Boolean).length / WORDS_PER_S;
  const room = Math.max(0.8, plannedS - est);
  return Math.max(2, Math.min(120, Math.round(readS + room)));
}

/** A take worth fitting a shot to: measured, and a reading of this line. */
const measured = (t: FilmTake) => !!t.measuredMs && t.measuredMs > 0 && (t.verdict === "matches" || t.verdict === "unclear");

/**
 * Each recorded line, as the rule the film applies — from its newest take,
 * which is the one in use. The line is "rec"; and once that take is measured
 * and reads the line, the shot is fitted to it. A newest take not measured
 * yet, or one that reads something else, leaves the planned length: an
 * older take's fit is never carried onto a newer recording.
 *
 * `setAt` is when each shot's length was last set by hand (shotEditTimes).
 * A length set after the take was recorded is the last word on the shot, so
 * that take marks the line recorded and sizes nothing; a take recorded after
 * it fits the shot again, keeping the room the hand length left.
 */
export function takeRules(takes: FilmTake[], plan: FilmPlan, setAt: Map<string, number> = new Map()): SectionRule[] {
  const newest = new Map<string, FilmTake>();
  for (const t of takes) newest.set(lineKey(t.ref), t);
  /* A take is of a line. A shot that has been made music or silence since (src/film-plan.ts, HEARS) has no line for it to be of: the take waits, and is the line's again if the line comes back. */
  const said = (t: FilmTake) => {
    const b = plan.sections.find((s) => s.id === t.ref.section)?.blocks[t.ref.i];
    return !b || hasWords(b);
  };
  return [...newest.values()].filter(said).map((t) => {
    const planned = plan.sections.find((s) => s.id === t.ref.section)?.blocks[t.ref.i];
    const byHand = (setAt.get(`${t.ref.section}:${t.ref.i}`) ?? 0) > t.at;
    const secs = planned && measured(t) && !byHand ? fitSecs(planned.dur, (t.measuredMs as number) / 1000, planned.sound.text) : undefined;
    return { id: `take:${t.id}`, on: true, kind: "sound", section: t.ref.section, block: t.ref.i, sound: "rec", at: t.at, ...(t.voice ? { voiced: true as const } : {}), ...(secs ? { secs } : {}) };
  });
}

/** What the booth says about a measured take, in the canvas's words: how long, and what that did to the shot. */
export function fitSays(plannedS: number, t: FilmTake, line: string): string | null {
  if (!measured(t)) return null;
  const read = (t.measuredMs as number) / 1000;
  const fit = fitSecs(plannedS, read, line);
  const took = `${read.toFixed(1)}s`;
  if (fit === plannedS) return `${took} — it fits the ${plannedS}-second shot.`;
  if (fit > plannedS) return `${took} — ${Math.round(read - plannedS)}s longer than the shot. The shot grows to ${fit}s.`;
  return `${took} — the shot tightens to ${fit}s around it.`;
}

/** The takes of one line, newest first. */
export const takesOf = (takes: FilmTake[], ref: BlockRef): FilmTake[] =>
  takes.filter((t) => t.ref.section === ref.section && t.ref.i === ref.i).reverse();

// ── the lines, in the order the film plays them ─────────────────────────────

export interface Line {
  ref: BlockRef;
  block: ComputedBlock;
  /** The section's title and its act, for "Act 1 · Cheap science fiction". */
  sectionTitle: string;
  act: number;
  /** Its place among the section's own lines, from 0, and how many there are. */
  inSection: number;
  ofSection: number;
}

/** Every line of yours in the film: narration, in film order. */
export function linesOf(film: ComputedFilm): Line[] {
  return film.sections.flatMap((s) => {
    const mine = s.blocks.map((b, i) => ({ b, i })).filter((x) => x.b.sound.mode === "vo" && !x.b.sound.voiced);
    return mine.map((x, k) => ({ ref: { section: s.id, i: x.i }, block: x.b, sectionTitle: s.title, act: s.act, inSection: k, ofSection: mine.length }));
  });
}

export const lineKey = (r: BlockRef) => `${r.section}:${r.i}`;

/** "s2:0" → a line of the film, or null when it isn't one. */
export function readLine(film: ComputedFilm, v: string | null | undefined): BlockRef | null {
  const m = /^([A-Za-z0-9_.-]+):(\d+)$/.exec(v ?? "");
  if (!m) return null;
  const ref = { section: m[1], i: Number(m[2]) };
  return linesOf(film).some((l) => lineKey(l.ref) === lineKey(ref)) ? ref : null;
}

/**
 * The line to open on: the one asked for, else the first not yet recorded,
 * else the first line. Null only for a film with no lines of yours at all.
 */
export function boothLine(film: ComputedFilm, asked: BlockRef | null): BlockRef | null {
  const lines = linesOf(film);
  if (asked) return asked;
  return (lines.find((l) => l.block.sound.status !== "rec") ?? lines[0])?.ref ?? null;
}

/** After a take of `ref`, the next line not yet recorded, looking forward first and then from the top. */
export function nextUnrecorded(film: ComputedFilm, ref: BlockRef): BlockRef | null {
  const lines = linesOf(film);
  const at = lines.findIndex((l) => lineKey(l.ref) === lineKey(ref));
  const open = (l: Line) => l.block.sound.status !== "rec" && lineKey(l.ref) !== lineKey(ref);
  return (lines.slice(at + 1).find(open) ?? lines.slice(0, Math.max(at, 0)).find(open))?.ref ?? null;
}
