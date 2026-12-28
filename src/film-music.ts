/**
 * MUSIC UNDER A FILM.
 *
 * A film's plan has always had music in it: a shot whose sound is "breathe"
 * is a shot where music carries the picture ("Music up under the title"),
 * and the canvas's Sound line says "music ducked under your voice". Nothing
 * played any. This is the track.
 *
 * ONE TRACK, THE PERSON'S OWN FILE. They upload it under Rules; the newest
 * one not taken off is the film's. Nothing here finds or licenses music: a
 * library to choose from waits on a licence (12-DEFERRED), and bringing the
 * file is the person's say that it is theirs to use, as with a clip.
 *
 * WHERE IT IS HEARD is worked out from the plan, never stored (invariant 1):
 *   - a "breathe" shot, and the credits: at its full level;
 *   - a shot with words — yours, someone else's, or a clip's own sound: low
 *     under them;
 *   - a "silence" shot: not at all. Silence in the plan is a choice.
 * It runs with the film's clock from the film's start and comes round again
 * if the film is longer than it is. The level moves over `MUSIC_RAMP_S`,
 * never in a step, and over the film's last `MUSIC_OUT_S` it fades to
 * nothing, so the film ends rather than the track being cut. The player and the encoder are both given the same
 * levels, so what is heard in the room is what is rendered.
 *
 * KEPT, NEVER DELETED (invariant 6): taking the music off marks the row.
 */
import { DEAD_S } from "./film-pace.ts";
import type { PlayShot } from "./film-player.ts";
import type { TempoRow } from "./film-tempo.ts";

export const MUSIC_MIMES: readonly string[] = ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/wav", "audio/x-wav", "audio/ogg", "audio/flac"];
export const MUSIC_MAX_BYTES = 40 * 1024 * 1024;
/** How loud the track is, as a share of its own level: carrying a shot, under words, and in a silence. */
export const MUSIC_FULL = 0.6;
export const MUSIC_UNDER = 0.12;
/** Seconds a change of level takes. */
export const MUSIC_RAMP_S = 0.5;
/** Seconds the music takes to fade out at the film's end, so the film ends and the track isn't cut off. */
export const MUSIC_OUT_S = 2;
/** How much of its level the music has at a moment of the film, for that fade: 1 until the last `MUSIC_OUT_S`, then down to 0 at the end. */
export const musicOut = (t: number, totalS: number): number => Math.max(0, Math.min(1, (totalS - t) / MUSIC_OUT_S));

export interface FilmMusic {
  id: string;
  key: string;
  mime: string;
  /** What the file was called, for the page. */
  name: string;
  durMs: number | null;
  at: number;
  /** What is known of its beat (src/film-tempo.ts). */
  tempo: TempoRow;
}

/** The film's music: the newest track not taken off, or null. */
export async function filmMusic(db: D1Database, projectId: string): Promise<FilmMusic | null> {
  const r = await db
    .prepare("SELECT id, r2_key, mime, name, dur_ms, created_at, bpm, beat_s, tempo_none, tempo_why, tempo_at FROM film_music WHERE project_id = ? AND off = 0 ORDER BY created_at DESC, id DESC LIMIT 1")
    .bind(projectId)
    .first<{ id: string; r2_key: string; mime: string; name: string | null; dur_ms: number | null; created_at: number; bpm: number | null; beat_s: number | null; tempo_none: number | null; tempo_why: string | null; tempo_at: number | null }>();
  return r ? { id: r.id, key: r.r2_key, mime: r.mime, name: r.name ?? "", durMs: r.dur_ms ?? null, at: Number(r.created_at), tempo: { bpm: r.bpm ?? null, beatS: r.beat_s ?? null, none: Boolean(r.tempo_none), why: r.tempo_why ?? null, at: r.tempo_at ?? null } } : null;
}

export async function addFilmMusic(db: D1Database, m: { projectId: string; key: string; mime: string; name: string; durMs: number | null }, now = Date.now()): Promise<string> {
  const id = crypto.randomUUID();
  await db
    .prepare("INSERT INTO film_music (id, project_id, r2_key, mime, name, dur_ms, off, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)")
    .bind(id, m.projectId, m.key, m.mime, m.name.slice(0, 120), m.durMs, now)
    .run();
  return id;
}

/** Take the film's music off: every track of it, so an older one doesn't come back. Says how many were on. */
export async function dropFilmMusic(db: D1Database, projectId: string): Promise<number> {
  const r = await db.prepare("UPDATE film_music SET off = 1 WHERE project_id = ? AND off = 0").bind(projectId).run();
  return Number(r.meta?.changes ?? 0);
}

export const musicSrc = (m: Pick<FilmMusic, "key">): string => `/media/${m.key}`;

/** How loud the music is on one shot. The one place that decides it: the player's script is given this function's answers, shot by shot. */
export function musicLevel(s: Pick<PlayShot, "look" | "sound" | "music" | "clip">): number {
  if (s.look === "credits") return MUSIC_FULL;
  /* Out under a line cut in to answer somebody, so the line is all there is; and out where the script says. */
  if (s.music === "none" || s.music === "out" || s.clip?.cutin || s.clip?.linger) return 0;
  if (s.sound.mode === "breathe") return MUSIC_FULL;
  if (s.sound.mode === "silence") return 0;
  return MUSIC_UNDER;
}

/** The film's music levels as runs of time: neighbours at the same level joined, in film time. What the encoder is sent. */
export function musicSpans(shots: PlayShot[]): Array<{ start: number; end: number; level: number; dead?: true }> {
  const out: Array<{ start: number; end: number; level: number; dead?: true }> = [];
  const run = (start: number, end: number, level: number, dead = false): void => {
    const last = out[out.length - 1];
    if (last && last.level === level && Math.abs(last.end - start) < 0.001) last.end = end;
    else out.push({ start, end, level, ...(dead ? { dead: true as const } : {}) });
  };
  for (const s of shots) {
    const cut = s.dead === undefined ? s.dur : s.dead;
    if (cut > 0) run(s.startS, s.startS + cut, musicLevel(s));
    if (cut < s.dur) run(s.startS + cut, s.startS + s.dur, 0, true);
  }
  return out;
}

/**
 * STOPS DEAD (decision 128): everything playing stops at once on the last
 * word before a line, there is a moment of nothing, and the line is said into
 * it. Not a fade: a fade is the music ending, and this is it being taken away.
 * The shot before is told when; the moment itself is a breath (film-pace.ts).
 */
/** A hair after the last word, so its end isn't clipped. */
const AFTER_WORD_S = 0.12;
export function stopsDead(shots: PlayShot[]): PlayShot[] {
  return shots.map((s, k) => {
    const next = shots[k + 1];
    if (next?.music !== "out" || s.music === "out" || !s.section) return s;
    /* Where somebody is heard in a clip, their last word is known; under a line of ours it is where the breath starts. */
    const said = s.clip?.sound && s.heard ? s.heard.to : s.dur - Math.min(DEAD_S, s.breath ?? 0);
    return { ...s, dead: Math.round(Math.max(0, Math.min(s.dur - 0.05, said + (s.dur - said > 0.3 ? AFTER_WORD_S : 0))) * 100) / 100 };
  });
}

/** What the Rules page says the music does, counted from the film as it stands. */
export function musicSays(shots: PlayShot[]): string {
  const full = shots.filter((s) => s.look !== "credits" && musicLevel(s) === MUSIC_FULL).length;
  const none = shots.filter((s) => musicLevel(s) === 0).length;
  const carries = full ? `It carries ${full} ${full === 1 ? "shot" : "shots"} with no words and the credits` : "It carries the credits";
  return `${carries}, plays low under every line, and stops for ${none ? `the ${none} ${none === 1 ? "shot" : "shots"} planned as silence` : "any shot planned as silence"}.`;
}
