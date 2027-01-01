/**
 * AN OLD FILM, GONE THROUGH SHOT BY SHOT — the first of the montage's five
 * parts (docs/handoff/13-DECISIONS.md, decision 63).
 *
 * WHAT WAS MISSING. The Internet Archive's films came in whole
 * (src/stock-archive.ts): "Use this clip" put a twenty-minute film on a
 * four-second shot, playing from its first frame, which is a title card.
 * Finding the four seconds was left to the person and a slider. The sample
 * on the front page was cut by hand, and most of that hour was this.
 *
 * WHAT HAPPENS. "Find its shots" on an Archive item copies the film in once
 * and sends it to the render machine, which measures it
 * (container/shots.mjs): where each shot starts and ends, how it moves, how
 * sharp it is, and the best three seconds of it. Nothing here is a model, so
 * nothing here knows what a shot is OF: that is what the pictures on the page
 * are for. What the measuring can say is which ones will hold up on a
 * screen, and each says why.
 *
 * REASONS, NOT SCORES (invariant 3). Strong, Worth a look, Long shot, each
 * with the sentence that put it there. The numbers are kept with the film so
 * the sentence can be worked out again; they never reach a page.
 *
 * ONE FILE, MANY SHOTS. A shot that is used is a clip like any other
 * (src/film-clips.ts), whose file is the film's and whose start is the best
 * of the shot. It also has an end. An uploaded clip that is too short holds its last
 * frame; this file doesn't stop there, it goes on into the next shot, which
 * nobody chose. So the clip carries where its shot ends, and the player and
 * the encoder both stop on it.
 *
 * COPYING IS ALLOWED HERE (invariant 9): the Archive lets anyone download
 * these, and only items whose licence allows reuse are taken, read again by
 * their id before a byte is copied.
 */
import type { Env } from "./env.ts";
import { encoderFor } from "./encode.ts";
import { ulid } from "./id.ts";
import { presignGet } from "./r2sign.ts";
import { meter } from "./usage.ts";
import { archiveOpen, archiveRow, type ArchiveItem, type ArchiveProblem, type Fetcher } from "./stock-archive.ts";
import { stepper } from "./job-steps.ts";
import { keepError } from "./site-errors.ts";

/** The largest film copied in to be gone through: a feature's worth at a good size. */
export const REEL_MAX_BYTES = 700 * 1024 * 1024;
/** How long going through one may take before it is read as stopped. The queue gives a job fifteen minutes. */
export const REEL_STALE_MS = 16 * 60 * 1000;
const REEL_LOOK_MS = 11 * 60 * 1000;

/** One shot as the machine measured it, in seconds into the film. */
export interface ReelShot {
  from: number;
  to: number;
  /** Where the best three seconds of it start. */
  best: number;
  how: "cut" | "dissolve";
  light: number;
  contrast: number;
  sharp: number;
  move: number;
  panX: number;
  panY: number;
  jolt: number;
  /** Where its still is in the film's file of stills: offset and length in bytes. */
  still: [number, number] | null;
}

export interface Reel {
  id: string;
  projectId: string;
  itemId: string;
  title: string;
  credit: string;
  url: string;
  licence: string;
  key: string | null;
  stillsKey: string | null;
  seconds: number | null;
  /** The machine stopped reading before the film ended. */
  cut: boolean;
  shots: ReelShot[] | null;
  /** Where the picture is in the frame, for a film with black at its sides: left, top, right, bottom, as parts of it. Kept for the slow push, which has to fill the frame. */
  box: [number, number, number, number] | null;
  /** What each shot shows and what was picked for each line, as kept (src/film-reel-see.ts). */
  sees?: string | null;
  why: string | null;
  askedAt: number;
}

// ── what a shot is worth, and why ───────────────────────────────────────

export const BANDS = ["strong", "look", "long"] as const;
export type Band = (typeof BANDS)[number];
export const BAND_TEXT: Record<Band, string> = { strong: "Strong", look: "Worth a look", long: "Long shot" };

/** Below these there is nothing on screen: black between reels, a white flash, a fade. */
const DARK = 14, EMPTY = 7;
/** Frame-to-frame change, by how much of it there is: none a person would see, some, a lot. The film's own grain sits under the first. */
const STILL = 0.0008, BUSY = 0.02;
/** How far the whole frame slides in a second, in the small frame's pixels (160 across), before the camera is said to move. */
const PAN = 1.2;
/** How much the frame is thrown about from one twelfth of a second to the next. */
const SHAKY = 1.3;

export interface JudgedShot extends ReelShot {
  /** Its place in the film, from 1. */
  n: number;
  secs: number;
  band: Band;
  why: string;
}

const secsSay = (s: number): string => (s < 1.95 ? `${s.toFixed(1)} seconds` : `${Math.round(s)} seconds`);

/** How it moves, said plainly. */
function moves(s: ReelShot): { say: string; still: boolean } {
  /* Measured as the way the view goes: positive is right, and down. The view, not the camera: ground running past a plough slides the same way. */
  const x = Math.abs(s.panX) >= PAN, y = Math.abs(s.panY) >= PAN;
  if (s.jolt < SHAKY && (x || y)) {
    const way = Math.abs(s.panX) >= Math.abs(s.panY) ? (s.panX > 0 ? "to the right" : "to the left") : s.panY > 0 ? "down" : "up";
    return { say: `The view moves ${way}.`, still: false };
  }
  if (s.move >= BUSY) return { say: "There is a lot of movement in it.", still: false };
  if (s.move >= STILL) return { say: "The camera holds and something moves.", still: false };
  return { say: "Almost nothing moves in it.", still: true };
}

/**
 * A FILM'S SHOTS, JUDGED: every one that has a picture in it, in the film's
 * order, with its band and its reason. What is wrong with a shot is said
 * before what is right with it, because that is what a person needs to know
 * before they use it.
 */
export function judgeShots(shots: readonly ReelShot[]): JudgedShot[] {
  const out: JudgedShot[] = [];
  for (const s of shots) {
    if (s.light < DARK || s.contrast < EMPTY) continue;
    const secs = Math.round((s.to - s.from) * 10) / 10, m = moves(s);
    const bad: string[] = [];
    if (secs < 1.5) bad.push(`Only ${secsSay(secs)} long.`);
    if (s.sharp < 0.4) bad.push("Soft: it may be out of focus, or a plain sky.");
    if (s.jolt >= SHAKY) bad.push("The picture jumps about.");
    if (s.light < 30) bad.push("Very dark.");
    const long = bad.length > 1 || secs < 1 || s.sharp < 0.25;
    const band: Band = long ? "long" : bad.length || m.still ? "look" : "strong";
    const good = [secs >= 1.5 ? `${secsSay(secs)}${s.sharp >= 0.8 ? ", sharp" : ""}.` : "", m.say, m.still && !bad.length ? "It could be a sign or a title, or a view that wants a slow push in." : ""];
    out.push({ ...s, n: out.length + 1, secs, band, why: [...bad, ...good].filter(Boolean).join(" ") });
  }
  return out;
}

/**
 * WHERE A SHOT COMES IN, for a stretch `needS` long: the best of it, moved
 * back when the stretch would run off its end. A shot shorter than the
 * stretch is used from its start, and stops where it stops.
 */
export function reelStart(s: Pick<ReelShot, "from" | "to" | "best">, needS: number): number {
  const last = s.to - Math.max(0, needS);
  return Math.round(Math.max(s.from, Math.min(s.best, last)) * 100) / 100;
}

// ── the machine's answer, read closed ───────────────────────────────────

/** How many shots a film may have here: a ninety-minute film cut fast. */
export const REEL_SHOTS_MOST = 1500;

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** What the machine said: shots in order, each inside the film. Null for anything else. */
export function readShots(v: unknown): { seconds: number; cut: boolean; shots: ReelShot[]; box: Reel["box"]; stills: Uint8Array | null } | null {
  const o = v as { seconds?: unknown; cut?: unknown; box?: unknown; shots?: unknown; stills?: unknown } | null;
  if (!o || typeof o !== "object" || !num(o.seconds) || o.seconds <= 0 || !Array.isArray(o.shots) || o.shots.length > REEL_SHOTS_MOST) return null;
  let stills: Uint8Array | null = null;
  if (typeof o.stills === "string" && o.stills) {
    try {
      stills = Uint8Array.from(atob(o.stills), (c) => c.charCodeAt(0));
    } catch {
      return null;
    }
  }
  const shots: ReelShot[] = [];
  let after = 0;
  for (const x of o.shots as Array<Record<string, unknown>>) {
    if (!x || typeof x !== "object") return null;
    const { from, to, best, light, contrast, sharp, move, panX, panY, jolt } = x;
    if (![from, to, best, light, contrast, sharp, move, panX, panY, jolt].every(num)) return null;
    if ((from as number) < after - 0.01 || (to as number) <= (from as number) || (to as number) > o.seconds + 1 || (best as number) < (from as number) - 0.01 || (best as number) > (to as number)) return null;
    after = to as number;
    const at = Array.isArray(x.still) && x.still.length === 2 && x.still.every((k) => Number.isInteger(k) && (k as number) >= 0) ? (x.still as [number, number]) : null;
    shots.push({ from: from as number, to: to as number, best: best as number, how: x.how === "dissolve" ? "dissolve" : "cut", light: light as number, contrast: contrast as number, sharp: sharp as number, move: move as number, panX: panX as number, panY: panY as number, jolt: jolt as number, still: at && stills && at[1] > 0 && at[0] + at[1] <= stills.length ? at : null });
  }
  const b = o.box as unknown[];
  const box = Array.isArray(b) && b.length === 4 && b.every((k) => num(k) && k >= 0 && k <= 1) && (b[0] as number) < (b[2] as number) && (b[1] as number) < (b[3] as number) ? (b as [number, number, number, number]) : null;
  return { seconds: o.seconds, cut: o.cut === true, shots, box, stills };
}

// ── kept ────────────────────────────────────────────────────────────────

type Row = { id: string; project_id: string; item_id: string; title: string; credit: string; from_url: string; licence: string; r2_key: string | null; stills_key: string | null; seconds: number | null; cut: number | null; shots: string | null; box: string | null; sees: string | null; why: string | null; asked_at: number };
const COLS = "id, project_id, item_id, title, credit, from_url, licence, r2_key, stills_key, seconds, cut, shots, box, sees, why, asked_at";
const reelOf = (r: Row): Reel => ({
  id: r.id, projectId: r.project_id, itemId: r.item_id, title: r.title, credit: r.credit, url: r.from_url, licence: r.licence, key: r.r2_key, stillsKey: r.stills_key, seconds: r.seconds, cut: Boolean(r.cut), shots: r.shots ? (JSON.parse(r.shots) as ReelShot[]) : null, box: r.box ? (JSON.parse(r.box) as Reel["box"]) : null, sees: r.sees, why: r.why, askedAt: r.asked_at,
});

/** The films gone through for this one, newest first. */
export async function filmReels(db: D1Database, projectId: string): Promise<Reel[]> {
  const { results } = await db.prepare(`SELECT ${COLS} FROM film_reels WHERE project_id = ? ORDER BY created_at DESC, rowid DESC`).bind(projectId).all<Row>();
  return (results ?? []).map(reelOf);
}
export async function filmReel(db: D1Database, projectId: string, id: string): Promise<Reel | null> {
  const r = await db.prepare(`SELECT ${COLS} FROM film_reels WHERE project_id = ? AND id = ?`).bind(projectId, id).first<Row>();
  return r ? reelOf(r) : null;
}

export type ReelNow = "ready" | "none" | "working" | "failed";
export const REEL_STOPPED = "Going through it stopped before it finished.";
export function reelNow(r: Pick<Reel, "shots" | "why" | "askedAt">, now = Date.now()): { state: ReelNow; why: string | null } {
  if (r.shots) return { state: judgeShots(r.shots).length ? "ready" : "none", why: null };
  if (r.why) return { state: "failed", why: r.why };
  return now - r.askedAt > REEL_STALE_MS ? { state: "failed", why: REEL_STOPPED } : { state: "working", why: null };
}

/**
 * A film is asked to be gone through: written down before any job is sent.
 * The same item asked for twice in one film is the same reel: `send` says
 * whether there is anything to do. One that failed is tried again, with
 * the copy it already has if it got that far.
 */
export async function askReel(db: D1Database, userId: string, projectId: string, item: ArchiveItem, now = Date.now()): Promise<{ id: string; send: boolean }> {
  const had = await db.prepare(`SELECT ${COLS} FROM film_reels WHERE project_id = ? AND item_id = ? ORDER BY created_at DESC LIMIT 1`).bind(projectId, item.id).first<Row>();
  if (had) {
    const at = reelNow(reelOf(had), now);
    if (at.state !== "failed") return { id: had.id, send: false };
    await db.prepare("UPDATE film_reels SET why = NULL, asked_at = ? WHERE id = ?").bind(now, had.id).run();
    return { id: had.id, send: true };
  }
  const id = ulid(now), row = archiveRow(item);
  await db
    .prepare("INSERT INTO film_reels (id, user_id, project_id, item_id, title, credit, from_url, licence, bytes, asked_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)")
    .bind(id, userId, projectId, item.id, item.title, row.credit, row.url, row.licence, now, now)
    .run();
  return { id, send: true };
}

// ── the job ─────────────────────────────────────────────────────────────

/** The call to the render machine, passed in so a test can stand in for it. */
export type LookThrough = (env: Env, name: string, key: string) => Promise<unknown>;
class NoMachine extends Error {}
/** The machine answered that it has never heard of this: it is still the version from before the last update. The live site's first try met it, four times in twenty minutes. */
export class OldMachine extends Error {}

const LOOK: LookThrough = async (env, name, key) => {
  const encoder = encoderFor(env, name);
  if (!encoder) throw new NoMachine("no render machine");
  try {
    const url = (await presignGet(env, key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
    if (!url) throw new Error("couldn't give the machine a way to read the file");
    const res = await encoder.fetch("http://container/shots", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(REEL_LOOK_MS),
    });
    if (res.status === 404) throw new OldMachine("the render machine is still the version from before the last update");
    if (!res.ok) throw new Error(`the render machine answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return await res.json();
  } finally {
    await encoder.release?.().catch(() => undefined);
  }
};

export const REEL_PROBLEMS = {
  copy: "The video couldn’t be copied from the Internet Archive. Try again in a minute.",
  machine: "The render machine couldn’t be reached, so the video wasn’t gone through. Try again in a minute.",
  updating: "The render machine is being updated, so the video wasn’t gone through yet. It is copied in. Try again in half an hour.",
  look: "The video was copied in and couldn’t be read. Try again, or choose another copy of it.",
} as const;

/**
 * THE GOING THROUGH: copied in if it isn't here yet, measured, and written on
 * its row. Every way it can not happen leaves a sentence on the row; the
 * reason in full stays in the log. A row that has its answer is left alone,
 * so a job delivered twice does the work once (invariant 5).
 */
export async function runReel(
  env: Pick<Env, "DB" | "MEDIA"> & Partial<Env>,
  msg: { userId: string; projectId: string; id: string; jobId: string },
  look: LookThrough = LOOK,
  get: Fetcher = (u, init) => fetch(u, init),
): Promise<boolean> {
  const db = env.DB, step = stepper(db, msg.jobId);
  const row = await db
    .prepare(`SELECT ${COLS.split(", ").map((c) => `r.${c}`).join(", ")} FROM film_reels r JOIN v2_projects p ON p.id = r.project_id WHERE r.id = ? AND r.project_id = ? AND p.user_id = ? AND p.deleted_at IS NULL`)
    .bind(msg.id, msg.projectId, msg.userId)
    .first<Row>();
  if (!row) throw new Error("that video isn't here any more");
  if (row.shots) return true;
  /* The person gets a sentence; the reason itself goes to the log and to the owner's list of what went wrong, scrubbed. The first failure on the live site was in neither place anybody could look. */
  const fail = async (why: string, because: string): Promise<boolean> => {
    console.log(`[film-reel] ${msg.id}: ${because}`);
    await keepError(db, { where: "job film-reel", message: because.replace(/https?:\/\/\S+/g, "<address>"), userId: msg.userId });
    await db.prepare("UPDATE film_reels SET why = ? WHERE id = ? AND shots IS NULL").bind(why, msg.id).run();
    return false;
  };

  let key = row.r2_key;
  if (!key) {
    await step("copying the video in", 0, 10);
    const got = await archiveOpen(get, row.item_id, REEL_MAX_BYTES);
    if ("problem" in got) {
      return fail(REEL_PROBLEMS.copy, `the Archive said ${got.problem}`);
    }
    key = `u/${msg.userId}/films/${msg.projectId}/reels/${msg.id}.mp4`;
    try {
      /* Storage is told the length before the first byte, so a copy that stops short fails whole. */
      const exact = new FixedLengthStream(got.size);
      const piped = got.body.pipeTo(exact.writable);
      await Promise.all([env.MEDIA.put(key, exact.readable, { httpMetadata: { contentType: "video/mp4" } }), piped]);
    } catch (e) {
      const because = e instanceof Error ? e.message : String(e);
      return fail(REEL_PROBLEMS.copy, `the copy stopped, ${because}`);
    }
    await db.prepare("UPDATE film_reels SET r2_key = ?, bytes = ? WHERE id = ?").bind(key, got.size, msg.id).run();
  }

  await step("going through it, shot by shot", 4, 10);
  const started = Date.now();
  let said: unknown;
  try {
    said = await look(env as Env, `shots-${msg.id}`, key);
  } catch (e) {
    if (!(e instanceof NoMachine)) await meter(db, { user_id: msg.userId, job_type: "shots", cpu_ms: Date.now() - started, outcome: "failed" }).catch(() => undefined);
    return fail(e instanceof NoMachine ? REEL_PROBLEMS.machine : e instanceof OldMachine ? REEL_PROBLEMS.updating : REEL_PROBLEMS.look, e instanceof Error ? e.message : String(e));
  }
  await meter(db, { user_id: msg.userId, job_type: "shots", cpu_ms: Date.now() - started, outcome: "found" }).catch(() => undefined);
  const read = readShots(said);
  if (!read) {
    return fail(REEL_PROBLEMS.look, `the machine answered something that isn't a video's shots: ${JSON.stringify(said).slice(0, 200)}`);
  }
  let stillsKey: string | null = null;
  if (read.stills) {
    stillsKey = key.replace(/\.mp4$/, ".stills");
    await env.MEDIA.put(stillsKey, read.stills, { httpMetadata: { contentType: "application/octet-stream" } });
  }
  await db
    .prepare("UPDATE film_reels SET shots = ?, box = ?, seconds = ?, cut = ?, stills_key = ?, why = NULL WHERE id = ?")
    .bind(JSON.stringify(read.shots), read.box ? JSON.stringify(read.box) : null, read.seconds, read.cut ? 1 : 0, stillsKey, msg.id)
    .run();
  return true;
}

export type ReelProblem = ArchiveProblem;
