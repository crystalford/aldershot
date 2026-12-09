/**
 * A CLIP OF YOUR OWN ON A FILM'S SHOT — real footage that plays in the film.
 *
 * Until 9 Dec 2026 a film had no moving footage in it at all: a shot that
 * is you on camera was a line-drawn figure, a shot from your archive was a
 * card saying what it would show, and nothing could change either. The
 * canvas's way for both is a file: "Upload a take" on a shot of you,
 * "Upload a clip" on a shot of your archive (design/canvas/Studio.dc.html,
 * the ways under Yours).
 *
 * THE CLIP IS THE SHOT'S PICTURE. It plays from its start for the shot's
 * length. If it is shorter than the shot its last frame holds; if it is
 * longer the shot ends where the shot ends. The shot's length is still the
 * solver's (invariant 2): a clip never moves another shot.
 *
 * ITS SOUND ISN'T USED YET. The picture plays under your recorded line, or
 * under silence, as every other picture does. The canvas has "Use its own
 * sound" for a clip; that is a rule about the shot's sound and is not built.
 *
 * KEPT, NEVER DELETED (invariant 6). Every clip uploaded to a shot is a row.
 * The newest that hasn't been taken off is the one in the film. "Take it
 * off" marks the row; the file stays.
 *
 * A clip is not read: no words are taken from it and it isn't charged as
 * footage. It is a picture that moves. Footage that is read lives in the
 * library; a moment from the library as a shot is the next step, and will
 * be a row here that points at a video and a place in it instead of a file.
 */
import type { ComputedFilm, SectionRule } from "./film-plan.ts";
import type { BlockRef } from "./film-needs.ts";
import { ulid } from "./id.ts";

/** The kinds of shot a clip of your own can be the picture of: you on camera, and your archive. */
export const CLIP_KINDS: readonly string[] = ["you", "archive"];
/** What the upload is called on each, in the canvas's words. */
export const CLIP_ASK: Record<string, string> = { you: "Upload a take", archive: "Upload a clip" };

/** The largest clip taken in one upload. A longer shot than this is footage to read, and goes in the library. */
export const CLIP_MAX_BYTES = 95 * 1024 * 1024;
/** What a clip can be. */
export const CLIP_MIMES: readonly string[] = ["video/mp4", "video/quicktime", "video/webm"];

export interface FilmClip {
  id: string;
  ref: BlockRef;
  /** Where the file is kept. */
  key: string;
  mime: string;
  /** How long the browser says it is. Used to show it; the render holds or trims by what the file really is. */
  durMs: number | null;
  at: number;
}

/** Every clip still on a shot, oldest first: the last of a shot's is the one in the film. */
export async function filmClips(db: D1Database, projectId: string): Promise<FilmClip[]> {
  const { results } = await db
    .prepare("SELECT id, section, block, r2_key, mime, dur_ms, created_at FROM film_clips WHERE project_id = ? AND off = 0 ORDER BY created_at, rowid")
    .bind(projectId)
    .all<{ id: string; section: string; block: number; r2_key: string; mime: string; dur_ms: number | null; created_at: number }>();
  return (results ?? []).map((r) => ({ id: r.id, ref: { section: r.section, i: r.block }, key: r.r2_key, mime: r.mime, durMs: r.dur_ms, at: r.created_at }));
}

/** A clip, put on a shot: the file is already stored when this is written, so a row never points at nothing. */
export async function addFilmClip(db: D1Database, c: { projectId: string; ref: BlockRef; key: string; mime: string; durMs: number | null }, now = Date.now()): Promise<string> {
  const id = ulid(now);
  await db
    .prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)")
    .bind(id, c.projectId, c.ref.section, c.ref.i, c.key, c.mime, c.durMs, now)
    .run();
  return id;
}

/** Take a shot's clips off it: every one still on, so an older one doesn't come back in its place. Answers how many. */
export async function dropFilmClips(db: D1Database, projectId: string, ref: BlockRef): Promise<number> {
  const out = await db.prepare("UPDATE film_clips SET off = 1 WHERE project_id = ? AND section = ? AND block = ? AND off = 0").bind(projectId, ref.section, ref.i).run();
  return Number(out.meta?.changes ?? 0);
}

/** The clip in the film on a shot: its newest. */
export function clipOf(clips: FilmClip[], ref: BlockRef): FilmClip | null {
  let out: FilmClip | null = null;
  for (const c of clips) if (c.ref.section === ref.section && c.ref.i === ref.i) out = c;
  return out;
}

/** Where the page reads a clip from: the media route, which checks whose it is. */
export const clipSrc = (c: FilmClip): string => `/media/${c.key}`;

/**
 * A SHOT WITH A CLIP HAS ITS PICTURE. Said as a rule, the way a drawing
 * Sketch finished is (src/film-drawings.ts, `drawingRules`), so everything
 * that asks what the film needs — the To do list, Fill, the milestones, the
 * check before it goes out — reads the shot as filled without knowing what
 * a clip is. Only on a shot that is still one a clip can fill: `film` is
 * the film as it stands without clips, so a shot since turned into a drawing
 * isn't called filled by a clip it no longer shows.
 */
export function clipRules(film: ComputedFilm, clips: FilmClip[]): SectionRule[] {
  const out = new Map<string, SectionRule>();
  for (const c of clips) {
    const b = film.sections.find((s) => s.id === c.ref.section)?.blocks[c.ref.i];
    if (!b || !CLIP_KINDS.includes(b.picture.kind)) continue;
    out.set(`${c.ref.section}:${c.ref.i}`, { id: `clip:${c.id}`, on: true, kind: "picture", section: c.ref.section, block: c.ref.i, status: "have", at: c.at });
  }
  return [...out.values()];
}



