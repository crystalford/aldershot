/**
 * YOUR VOICE ON A FILM — the booth, doc 22 (canvas changelog 29, row 6).
 *
 * A take of a line is a row: every one kept, the newest in use. The film
 * reads it the way it reads Scout's finds — as a rule derived from what is
 * stored, a "sound" rule saying the line is recorded, placed among the
 * person's own rules by time. The plan is never edited, so "recorded" can't
 * drift from the takes that make it true.
 *
 * WHAT A TAKE DOES NOT DO YET. The canvas fits each shot to the take ("shots
 * follow my voice") and checks the take against the line. Both need the take
 * measured — aligned to its words — rather than timed by the browser, which
 * is the mistake the cut's own recorder was rebuilt to stop making (see
 * /api/beats/:beatId/record). Until a film take is aligned, a recorded line
 * keeps its planned length.
 */

import { ulid } from "./id.ts";
import type { ComputedBlock, ComputedFilm, SectionRule } from "./film-plan.ts";
import type { BlockRef } from "./film-needs.ts";

export interface FilmTake {
  id: string;
  ref: BlockRef;
  r2Key: string;
  durMs: number | null;
  at: number;
}

/** Store a take's row. The audio is put in storage first, by the caller, so a row never points at nothing. */
export async function addFilmTake(
  db: D1Database,
  t: { projectId: string; ref: BlockRef; r2Key: string; durMs: number | null },
  now = Date.now(),
): Promise<string> {
  const id = ulid(now);
  await db
    .prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, t.projectId, t.ref.section, t.ref.i, t.r2Key, t.durMs, now)
    .run();
  return id;
}

/** Every take of every line, oldest first. */
export async function filmTakes(db: D1Database, projectId: string): Promise<FilmTake[]> {
  const { results } = await db
    .prepare("SELECT id, section, block, r2_key, dur_ms, created_at FROM film_takes WHERE project_id = ? ORDER BY created_at, rowid")
    .bind(projectId)
    .all<{ id: string; section: string; block: number; r2_key: string; dur_ms: number | null; created_at: number }>();
  return (results ?? []).map((r) => ({ id: r.id, ref: { section: r.section, i: r.block }, r2Key: r.r2_key, durMs: r.dur_ms, at: r.created_at }));
}

/** A recorded line, as the rule the film applies: the first take of a line makes it "rec". */
export function takeRules(takes: FilmTake[]): SectionRule[] {
  return takes.map((t) => ({ id: `take:${t.id}`, on: true, kind: "sound", section: t.ref.section, block: t.ref.i, sound: "rec", at: t.at }));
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
    const mine = s.blocks.map((b, i) => ({ b, i })).filter((x) => x.b.sound.mode === "vo");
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
