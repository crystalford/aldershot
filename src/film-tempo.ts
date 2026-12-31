/**
 * THE BEAT OF A FILM'S MUSIC — how fast the track is and when its first
 * beat falls, measured once on the render machine (container/tempo.mjs),
 * so a montage can cut on its bars (src/film-montage.ts, the canvas's "Cut
 * to music") without anyone counting.
 *
 * ASKED FOR WHEN THE TRACK IS PUT ON, and written on the track's own row:
 * that a listening was asked for, then the tempo and the first beat, or
 * that no steady beat was found (which is an answer: plenty of music has
 * none, and a film isn't cut to a beat that isn't there), or a sentence
 * for why it couldn't be listened to. "Listen again" asks once more after a
 * failure. Nothing here is a model.
 *
 * THE FILM'S CLOCK AND THE TRACK'S ARE THE SAME CLOCK: the music starts
 * with the film and comes round again if the film is longer
 * (src/film-music.ts). So a beat's time in the film is its time in the
 * track, and `barsIn` reads the bar lines that fall inside a shot straight
 * off the tempo.
 */
import type { Env } from "./env.ts";
import { encoderFor } from "./encode.ts";
import { presignGet } from "./r2sign.ts";
import { meter } from "./usage.ts";

/** How long a listening may take before it is read as stopped. */
export const TEMPO_STALE_MS = 10 * 60 * 1000;
/** Beats in a bar. Nothing hears where a bar starts, so a bar is four beats from the first beat found. */
export const BAR_BEATS = 4;
/** The shortest a cut on the music may be: a bar faster than this is taken two at a time. */
export const BAR_LEAST_S = 1.2;

/** What a track's row says about its beat. */
export interface TempoRow {
  bpm: number | null;
  /** Seconds from the start of the track to its first beat. */
  beatS: number | null;
  /** It was listened to and has no steady beat. */
  none: boolean;
  /** Why it couldn't be listened to, when a listening failed. */
  why: string | null;
  /** When a listening was last asked for. */
  at: number | null;
}

export type TempoNow = { state: "found"; bpm: number; beatS: number } | { state: "none" } | { state: "failed"; why: string } | { state: "listening" } | { state: "unasked" };

export const TEMPO_STOPPED = "Listening for the beat stopped before it finished. Listen again.";
export const NO_MACHINE = "The render machine couldn’t be reached, so the track wasn’t listened to. Listen again in a minute.";
export const NOT_HEARD = "The track couldn’t be listened to. Listen again in a minute.";

export function tempoNow(r: TempoRow, now = Date.now()): TempoNow {
  if (r.bpm !== null && r.beatS !== null) return { state: "found", bpm: r.bpm, beatS: r.beatS };
  if (r.none) return { state: "none" };
  if (r.why) return { state: "failed", why: r.why };
  if (r.at === null) return { state: "unasked" };
  return now - r.at > TEMPO_STALE_MS ? { state: "failed", why: TEMPO_STOPPED } : { state: "listening" };
}

/** What the page says of it. */
export function tempoSays(t: TempoNow): string {
  if (t.state === "found") return `${Math.round(t.bpm)} beats a minute. A montage can cut on its bars.`;
  if (t.state === "none") return "No steady beat was found in it, so nothing can be cut to its beat.";
  if (t.state === "listening") return "Listening for its beat…";
  if (t.state === "failed") return t.why;
  return "Its beat hasn’t been listened for.";
}

/**
 * A listening is asked for: written on the row before any job is sent.
 * Answers false, and writes nothing, when the track has an answer already
 * or is being listened to right now.
 */
export async function askTempo(db: D1Database, musicId: string, now = Date.now()): Promise<boolean> {
  const r = await db.prepare("SELECT bpm, beat_s, tempo_none, tempo_why, tempo_at FROM film_music WHERE id = ? AND off = 0").bind(musicId).first<{ bpm: number | null; beat_s: number | null; tempo_none: number | null; tempo_why: string | null; tempo_at: number | null }>();
  if (!r) return false;
  const at = tempoNow({ bpm: r.bpm, beatS: r.beat_s, none: Boolean(r.tempo_none), why: r.tempo_why, at: r.tempo_at }, now);
  if (at.state === "found" || at.state === "none" || at.state === "listening") return false;
  await db.prepare("UPDATE film_music SET tempo_at = ?, tempo_why = NULL WHERE id = ?").bind(now, musicId).run();
  return true;
}

/** The call to the render machine, passed in so a test can stand in for it: a track's key in, what the machine said out, or a throw. */
export type Listen = (env: Env, name: string, key: string) => Promise<unknown>;

class NoMachine extends Error {}

const LISTEN: Listen = async (env, name, key) => {
  const encoder = encoderFor(env, name);
  if (!encoder) throw new NoMachine("no render machine");
  try {
    const url = (await presignGet(env, key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
    if (!url) throw new Error("couldn't give the machine a way to read the file");
    const res = await encoder.fetch("http://container/tempo", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
      /* A listening takes seconds. A machine that never answers is never let go, and is read as stopped after TEMPO_STALE_MS anyway. */
      signal: AbortSignal.timeout(TEMPO_STALE_MS / 2),
    });
    if (!res.ok) throw new Error(`the render machine answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return await res.json();
  } finally {
    await encoder.release?.().catch(() => undefined);
  }
};

/** What the machine said, read closed: a tempo in range with a first beat inside one beat of the start, or no beat, or nothing usable (null). */
export function readTempo(v: unknown): { bpm: number; beatS: number } | "none" | null {
  const o = v as { bpm?: unknown; first?: unknown } | null;
  if (!o || typeof o !== "object") return null;
  if (o.bpm === null && o.first === null) return "none";
  if (typeof o.bpm !== "number" || typeof o.first !== "number" || !Number.isFinite(o.bpm) || !Number.isFinite(o.first)) return null;
  if (o.bpm < 40 || o.bpm > 240 || o.first < 0 || o.first > 60 / o.bpm + 0.05) return null;
  return { bpm: o.bpm, beatS: o.first };
}

/**
 * THE LISTENING: the track to the render machine, and what comes back
 * written on its row. Every way it can not happen leaves a sentence on the
 * row instead; the machine's own words stay in the log. A row that has its
 * answer is left alone, so a job delivered twice listens once. Answers
 * whether the row now has an answer.
 */
export async function runTempo(env: Pick<Env, "DB"> & Partial<Env>, userId: string, projectId: string, musicId: string, listen: Listen = LISTEN): Promise<boolean> {
  const r = await env.DB
    .prepare(
      `SELECT m.r2_key, m.bpm, m.tempo_none FROM film_music m JOIN v2_projects p ON p.id = m.project_id
        WHERE m.id = ? AND m.project_id = ? AND p.user_id = ? AND p.deleted_at IS NULL`,
    )
    .bind(musicId, projectId, userId)
    .first<{ r2_key: string; bpm: number | null; tempo_none: number | null }>();
  if (!r) throw new Error("that track isn't here any more");
  if (r.bpm !== null || r.tempo_none) return true;
  const fail = async (why: string): Promise<boolean> => {
    await env.DB.prepare("UPDATE film_music SET tempo_why = ? WHERE id = ? AND bpm IS NULL").bind(why, musicId).run();
    return false;
  };
  let said: unknown;
  const started = Date.now();
  try {
    said = await listen(env as Env, `tempo-${musicId}`, r.r2_key);
  } catch (e) {
    console.log(`[film-tempo] ${musicId}: ${e instanceof Error ? e.message : String(e)}`);
    if (!(e instanceof NoMachine)) await meter(env.DB, { user_id: userId, job_type: "tempo", cpu_ms: Date.now() - started, outcome: "failed" }).catch(() => undefined);
    return fail(e instanceof NoMachine ? NO_MACHINE : NOT_HEARD);
  }
  /* The machine's seconds are on the meter whatever it heard. */
  await meter(env.DB, { user_id: userId, job_type: "tempo", cpu_ms: Date.now() - started, outcome: "found" }).catch(() => undefined);
  const read = readTempo(said);
  if (read === null) {
    console.log(`[film-tempo] ${musicId}: the machine answered something that isn't a tempo: ${JSON.stringify(said).slice(0, 200)}`);
    return fail(NOT_HEARD);
  }
  if (read === "none") await env.DB.prepare("UPDATE film_music SET tempo_none = 1, tempo_why = NULL WHERE id = ?").bind(musicId).run();
  else await env.DB.prepare("UPDATE film_music SET bpm = ?, beat_s = ?, tempo_none = 0, tempo_why = NULL WHERE id = ?").bind(read.bpm, read.beatS, musicId).run();
  return true;
}

/** A track's beat as a film cuts to it: the tempo, the first beat, and how long the track is before it comes round again (null when that isn't known). */
export interface Beat {
  bpm: number;
  beatS: number;
  loopS: number | null;
}

/** The beat a film cuts to: its music's, once listened to and found; null with no music, no answer yet, or no steady beat. */
export function beatOf(music: { durMs: number | null; tempo: TempoRow } | null): Beat | null {
  if (!music || music.tempo.bpm === null || music.tempo.beatS === null) return null;
  return { bpm: music.tempo.bpm, beatS: music.tempo.beatS, loopS: music.durMs ? music.durMs / 1000 : null };
}

/** How long one cut on the music lasts: a bar, or two when a bar is too quick to see a picture in. */
export function barS(bpm: number): number {
  const bar = (60 / bpm) * BAR_BEATS;
  return bar < BAR_LEAST_S ? bar * 2 : bar;
}

/** Every beat inside a shot, for a montage that builds up. */
export const beatsIn = (beat: Beat, startS: number, dur: number): number[] => barsIn(beat, startS, dur, 200, 60 / beat.bpm);

/**
 * THE BAR LINES INSIDE A SHOT: seconds into the shot at which a bar of the
 * film's music begins, for a shot from `startS` running `dur`, most `most`
 * of them. The track's clock is the film's; when the film is longer than
 * the track the track starts again, and so does its count of bars.
 */
export function barsIn(beat: Beat, startS: number, dur: number, most = 64, /** How far apart, where it isn't a bar. */ bar = barS(beat.bpm)): number[] {
  const out: number[] = [];
  const loop = beat.loopS && beat.loopS > bar ? beat.loopS : null;
  /* Walk the film's clock a pass of the track at a time. */
  for (let pass = loop ? Math.floor(startS / loop) : 0; out.length < most; pass++) {
    const base = loop ? pass * loop : 0, end = loop ? base + loop : Infinity;
    if (base >= startS + dur) break;
    const from = Math.max(startS, base);
    for (let k = Math.max(0, Math.ceil((from - base - beat.beatS) / bar - 1e-9)); out.length < most; k++) {
      const t = base + beat.beatS + k * bar;
      if (t >= end || t >= startS + dur - 1e-9) break;
      if (t >= startS - 1e-9) out.push(Math.round((t - startS) * 1000) / 1000);
    }
    if (!loop) break;
  }
  return out;
}
