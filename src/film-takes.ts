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

import { hasWords, isVolume } from "./film-plan.ts";
import { ulid } from "./id.ts";
import type { ComputedBlock, ComputedFilm, FilmPlan, SectionRule } from "./film-plan.ts";
import { WORDS_PER_S } from "./film-plan.ts";
import type { TakeVerdict } from "./take.ts";
import type { BlockRef } from "./film-needs.ts";
import type { Trim } from "./film-trim.ts";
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
  /** Where the voice starts and stops in the file, in ms, as the browser that recorded it heard it. */
  heard?: { in: number; out: number } | null;
  /** The words of the line where they were placed in the file, in seconds, once it is aligned. */
  words?: Array<{ w: string; s: number; e: number }>;
  /** Words taken out of it or its pauses shortened: what it was made from, whole (src/film-trim.ts). */
  trim?: Trim;
  /** The same recording as a studio would have heard it (src/film-studio.ts), which is what is played. */
  studio?: string;
  /** Turned up or down by the person, in dB, after everything else is done to it. It goes with this recording: another reading of the line starts level. */
  turned?: number;
}

/**
 * THE FILM STARTS ON YOUR FIRST WORD AND CUTS AFTER YOUR LAST (decision 103).
 *
 * A take is the whole recording, and it was played from where recording
 * started: the breath before the first word went into the film, and its shot
 * was the read rounded to a whole second with most of another after it. That
 * is the dead air the owner had just had taken out from after the clips.
 *
 * Where the words are is measured twice: by the browser, off the loudness of
 * the recording, the moment it stops; and by the aligner, word by word, a
 * little later. The aligner's is used once the take matches its line, except
 * that a soft first or last sound the browser heard just outside it is kept.
 * Nothing is cut out of the file. Null for a take nobody has measured, and
 * for somebody's recording, whose ends were chosen.
 */
export const TAKE_EDGE = { before: 0.05, after: 0.12, softIn: 0.3, softOut: 0.5 } as const;
export function takeSpan(t: FilmTake): { from: number; to: number } | null {
  if (t.voice) return null;
  const h = t.heard ? { from: t.heard.in / 1000, to: t.heard.out / 1000 } : null;
  const w = t.verdict === "matches" && t.words?.length ? { from: t.words[0].s, to: t.words[t.words.length - 1].e } : null;
  if (!h && !w) return null;
  const from = h && w ? (w.from - h.from <= TAKE_EDGE.softIn ? Math.min(w.from, h.from) : w.from) : (w ?? h)!.from;
  const to = h && w ? (h.to - w.to <= TAKE_EDGE.softOut ? Math.max(w.to, h.to) : w.to) : (w ?? h)!.to;
  if (!(to - from >= 0.2)) return null;
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return { from: r(Math.max(0, from - TAKE_EDGE.before)), to: r(t.durMs ? Math.min(to + TAKE_EDGE.after, Math.max(t.durMs / 1000, to)) : to + TAKE_EDGE.after) };
}

/**
 * How far into the read a share of the line is said, for cuts that follow its
 * words (src/film-pace.ts, `phraseStarts`): by where the words were placed.
 * Null until they are, and the line is taken to be read at an even pace.
 */
export function sayAt(t: FilmTake): ((share: number) => number) | null {
  const span = takeSpan(t), words = t.verdict === "matches" ? t.words ?? [] : [];
  if (!span || words.length < 2) return null;
  const all = words.reduce((n, w) => n + w.w.length + 1, 0);
  let run = 0;
  const marks = words.map((w) => { const at = { share: run / all, s: Math.max(0, w.s - span.from) }; run += w.w.length + 1; return at; });
  marks.push({ share: 1, s: Math.max(0, words[words.length - 1].e - span.from) });
  return (share) => {
    const k = Math.max(1, marks.findIndex((m) => m.share >= share)), a = marks[k - 1], b = marks[k];
    return b.share > a.share ? a.s + ((share - a.share) / (b.share - a.share)) * (b.s - a.s) : a.s;
  };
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
export const TAKE_MIMES = ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "video/webm", "video/mp4"] as const;
/** A filmed take has the camera's picture in it: the shot shows it, in step with the voice (src/film-player.ts). */
export const isFilmed = (t: Pick<FilmTake, "mime"> | null | undefined): boolean => Boolean(t?.mime?.startsWith("video/"));

/** The most a take of one line may weigh. A minute of a line read to camera at the booth's 2.5 Mbit/s is under 20 MB; sound alone, as the recorder sends it (48,000 samples a second, uncompressed), is under 6 MB a minute. */
export const TAKE_MOST_BYTES = { sound: 40 * 1024 * 1024, filmed: 90 * 1024 * 1024 };

/** What a take sent to the booth is, from the type the browser says it recorded: one of `TAKE_MIMES`, else the sound type every take used to be. Its file's ending and the most it may weigh go with it. */
export function takeFile(contentType: string | null | undefined): { mime: string; ext: string; most: number } {
  const base = String(contentType ?? "").split(";")[0].trim().toLowerCase();
  const mime = (TAKE_MIMES as readonly string[]).includes(base) ? base : "audio/webm";
  const ext = mime.endsWith("/mp4") ? "mp4" : mime === "audio/ogg" ? "ogg" : mime === "audio/wav" ? "wav" : "webm";
  return { mime, ext, most: mime.startsWith("video/") ? TAKE_MOST_BYTES.filmed : TAKE_MOST_BYTES.sound };
}

/** Store a take's row. The audio is put in storage first, by the caller, so a row never points at nothing. */
export async function addFilmTake(
  db: D1Database,
  t: { projectId: string; ref: BlockRef; r2Key: string; durMs: number | null; mime?: string; layout?: TakeLayout | null; /** A line of somebody's recording: its length and its words are known, so it is measured already. */ voice?: TakeVoice; heard?: { in: number; out: number } | null },
  now = Date.now(),
): Promise<string> {
  const id = ulid(now);
  await db
    .prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at, mime, layout, voice, verdict, measured_ms, in_ms, out_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, t.projectId, t.ref.section, t.ref.i, t.r2Key, t.durMs, now, t.mime ?? "audio/webm", isFilmed({ mime: t.mime }) ? t.layout ?? TAKE_LAYOUT_FIRST : null, t.voice ? JSON.stringify(t.voice) : null, t.voice ? "matches" : null, t.voice ? t.durMs : null, t.heard?.in ?? null, t.heard?.out ?? null)
    .run();
  return id;
}

/** Every take of every line, oldest first. */
export async function filmTakes(db: D1Database, projectId: string): Promise<FilmTake[]> {
  const { results } = await db
    .prepare(
      "SELECT id, section, block, r2_key, dur_ms, created_at, verdict, reason, measured_ms, mime, layout, voice, in_ms, out_ms, words, trim, turned FROM film_takes WHERE project_id = ? ORDER BY created_at, rowid",
    )
    .bind(projectId)
    .all<{ id: string; section: string; block: number; r2_key: string; dur_ms: number | null; created_at: number; verdict: string | null; reason: string | null; measured_ms: number | null; mime: string | null; layout: string | null; voice: string | null; in_ms: number | null; out_ms: number | null; words: string | null; trim: string | null; turned: number | null }>();
  return (results ?? []).map((r) => ({
    id: r.id,
    ref: { section: r.section, i: r.block },
    r2Key: r.r2_key,
    durMs: r.dur_ms,
    ...(r.turned ? { turned: r.turned } : {}),
    at: r.created_at,
    verdict: r.verdict === "matches" || r.verdict === "drifted" || r.verdict === "unclear" ? r.verdict : null,
    reason: r.reason,
    measuredMs: r.measured_ms,
    mime: r.mime || "audio/webm",
    layout: takeLayout(r.layout),
    ...(r.voice ? { voice: JSON.parse(r.voice) as TakeVoice } : {}),
    ...(r.in_ms !== null && r.out_ms !== null ? { heard: { in: r.in_ms, out: r.out_ms } } : {}),
    ...(r.words ? { words: JSON.parse(r.words) as FilmTake["words"] } : {}),
    ...(r.trim ? { trim: JSON.parse(r.trim) as Trim } : {}),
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

/** What a browser says it heard, from its headers: two whole times in order, inside the recording. Anything else is nothing heard. */
export function heardIn(from: string | null | undefined, to: string | null | undefined, durMs: number | null): { in: number; out: number } | null {
  const a = Number(from ?? NaN), b = Number(to ?? NaN);
  return Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b - a >= 200 && (!durMs || b <= durMs + 250) ? { in: Math.round(a), out: Math.round(b) } : null;
}

/** How long each recorded line is on for, by shot: its first word to its last. A shot whose length was set by hand after the take keeps it. */
export function readsIn(takes: FilmTake[], setAt: Map<string, number> = new Map()): Map<string, number> {
  const newest = new Map<string, FilmTake>(), out = new Map<string, number>();
  for (const t of takes) newest.set(lineKey(t.ref), t);
  for (const [k, t] of newest) {
    const span = (setAt.get(k) ?? 0) > t.at ? null : takeSpan(t);
    if (span) out.set(k, Math.round((span.to - span.from) * 100) / 100);
  }
  return out;
}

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

/** What is off about a take, for the line it is of: nothing when it reads it, or when nobody has checked yet. */
export function takeSays(t: Pick<FilmTake, "verdict" | "reason">): string | null {
  if (!t.verdict || t.verdict === "matches" || !t.reason) return null;
  return `Check this one: ${t.reason.replace(/\.$/, "")}.`;
}

/** The recording in the film on a line, turned up or down. 0 is where Studio sound puts it. `heard` is the file it is heard from, cleaned up or not. False where that isn't a whole number of decibels in reach, or the line's recording is another by now. */
export async function turnTake(db: D1Database, projectId: string, ref: BlockRef, heard: string, by: number): Promise<boolean> {
  if (by !== 0 && !isVolume(by)) return false;
  const key = heard.replace(/^\/media\//, "").replace(/\.studio\d+\.flac$/, "");
  return Number((await db.prepare("UPDATE film_takes SET turned = ? WHERE project_id = ? AND section = ? AND block = ? AND r2_key = ? AND voice IS NULL").bind(by || null, projectId, ref.section, ref.i, key).run()).meta?.changes ?? 0) > 0;
}
