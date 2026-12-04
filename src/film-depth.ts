/**
 * A GENERATED STILL'S DEPTH, READ ONCE — which parts of it are near and
 * which are far, as a small grey picture kept beside the still.
 *
 * Two camera moves need it (src/depth-move.ts): parallax and a rack focus.
 * The render machine reads it (container/depth.py, POST /depth); it is kept
 * in storage next to the picture and named on the picture's own row, and
 * from then on the page and the render both draw from it. No model is asked
 * again however many times the shot is played, moved or rendered.
 *
 * READ WHEN A MOVE ASKS FOR IT, not when the picture is made: most stills
 * push in or drift and never need it, and reading one starts a machine. So
 * it is asked for when a shot with a picture is given a move that needs it,
 * and when a picture is made for a shot that already has one.
 *
 * IT CAN FAIL, AND SAYS SO (invariant 7). The row carries when the reading
 * was asked for, and then either where the depth is kept or the sentence
 * that says why there isn't one. A reading nobody finished is read as failed
 * after a while, like a drawing nobody finished. Until a still has its
 * depth, a shot that asks for parallax or a rack focus plays as the slow
 * push in (src/film-player.ts), and the shot's page says that it does.
 */
import type { Env } from "./env.ts";
import { encoderFor } from "./encode.ts";
import { meter } from "./usage.ts";

/** The model that reads depth (container/depth.py), as the cue sheet names it. */
export const DEPTH_MODEL_NAME = "Depth Anything V2";

/** Longer than a reading ever takes, a cold machine included. Past it, a reading nobody finished is a failure. */
export const DEPTH_STALE_MS = 10 * 60 * 1000;

/** What a picture's row says about its depth. */
export interface DepthRow {
  /** Where the depth picture is kept, once read. */
  depth: string | null;
  /** Why there isn't one, when a reading failed. */
  depthWhy: string | null;
  /** When a reading was last asked for. */
  depthAt: number | null;
}

export type DepthNow = { state: "none" } | { state: "reading" } | { state: "read"; key: string } | { state: "failed"; why: string };

export const DEPTH_STOPPED = "The reading stopped before it finished. Read it again.";

/** Where a row's depth stands at `now`. */
export function depthNow(r: DepthRow, now = Date.now()): DepthNow {
  if (r.depth) return { state: "read", key: r.depth };
  if (r.depthWhy) return { state: "failed", why: r.depthWhy };
  if (r.depthAt === null) return { state: "none" };
  return now - r.depthAt > DEPTH_STALE_MS ? { state: "failed", why: DEPTH_STOPPED } : { state: "reading" };
}

/** Where a picture's depth is kept: beside the picture, under the same prefix, so whoever can read the one can read the other. */
export const depthKey = (pictureKey: string): string => `${pictureKey.replace(/\.[a-z0-9]+$/i, "")}.depth.png`;

/** Where the page reads it from. */
export const depthSrc = (key: string): string => `/media/${key}`;

/**
 * A reading is asked for: written on the row before any job is sent, so a
 * depth being read is a fact in the database. Answers false, and writes
 * nothing, when the row has its depth already, is being read right now, or
 * isn't a finished picture.
 */
export async function askDepth(db: D1Database, drawingId: string, now = Date.now()): Promise<boolean> {
  const r = await db
    .prepare("SELECT state, picture, depth, depth_why, depth_at FROM film_drawings WHERE id = ?")
    .bind(drawingId)
    .first<{ state: string; picture: string | null; depth: string | null; depth_why: string | null; depth_at: number | null }>();
  if (!r || r.state !== "done" || !r.picture) return false;
  const at = depthNow({ depth: r.depth, depthWhy: r.depth_why, depthAt: r.depth_at }, now);
  if (at.state === "read" || at.state === "reading") return false;
  await db.prepare("UPDATE film_drawings SET depth_at = ?, depth_why = NULL WHERE id = ?").bind(now, drawingId).run();
  return true;
}

/** An 8-bit grey PNG's size, read from its first bytes; null when the bytes are anything else. */
export function greyPngSize(bytes: Uint8Array): { w: number; h: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 33 || sig.some((b, i) => bytes[i] !== b)) return null;
  if (String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]) !== "IHDR") return null;
  const n = (o: number) => ((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0;
  const w = n(16), h = n(20);
  /* Eight bits, grey, and a size a depth picture could be. */
  if (bytes[24] !== 8 || bytes[25] !== 0 || w < 14 || h < 14 || w > 4096 || h > 4096) return null;
  return { w, h };
}

/** The call to the render machine, passed in so a test can stand in for it: a picture in, a grey PNG out, or a throw. */
export type ReadDepth = (env: Env, name: string, picture: { bytes: Uint8Array; mime: string }) => Promise<Uint8Array>;

/** Said when the machine that reads depth isn't there at all. */
export const NO_MACHINE = "The render machine couldn’t be reached, so the picture’s depth wasn’t read. Read it again in a minute.";
/** Said for anything else that goes wrong: the machine's own words stay in the log. */
export const NOT_READ = "The picture’s depth couldn’t be read. Read it again in a minute.";

class NoMachine extends Error {}

const b64 = (bytes: Uint8Array): string => {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

const READ: ReadDepth = async (env, name, picture) => {
  const encoder = encoderFor(env, name);
  if (!encoder) throw new NoMachine("no render machine");
  try {
    const res = await encoder.fetch("http://container/depth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ picture: `data:${picture.mime};base64,${b64(picture.bytes)}` }),
      /* A reading takes seconds. A machine that never answers is never let go, and is read as stopped after DEPTH_STALE_MS anyway. */
      signal: AbortSignal.timeout(DEPTH_STALE_MS / 2),
    });
    if (!res.ok) throw new Error(`the render machine answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return new Uint8Array(await res.arrayBuffer());
  } finally {
    /* One reading is all this machine was started for. */
    await encoder.release?.().catch(() => undefined);
  }
};

/**
 * THE READING: the picture from storage, to the render machine, and what
 * comes back kept beside it and named on the row. Every way it can not
 * happen leaves a sentence on the row instead. Answers whether it was read.
 *
 * A row that already has its depth is left alone, so a job delivered twice
 * reads once. What the machine sends back is checked to be a grey PNG before
 * it is kept: an error page stored as a depth picture would be read by every
 * player and every render as a picture that won't open.
 */
export async function runDepth(env: Pick<Env, "DB"> & Partial<Env>, userId: string, projectId: string, drawingId: string, read: ReadDepth = READ): Promise<boolean> {
  const r = await env.DB
    .prepare(
      `SELECT d.state, d.picture, d.mime, d.depth FROM film_drawings d JOIN v2_projects p ON p.id = d.project_id
        WHERE d.id = ? AND d.project_id = ? AND p.user_id = ? AND p.deleted_at IS NULL`,
    )
    .bind(drawingId, projectId, userId)
    .first<{ state: string; picture: string | null; mime: string | null; depth: string | null }>();
  if (!r) throw new Error("that picture isn't here any more");
  if (r.depth) return true;
  const fail = async (why: string): Promise<boolean> => {
    await env.DB.prepare("UPDATE film_drawings SET depth_why = ? WHERE id = ? AND depth IS NULL").bind(why, drawingId).run();
    return false;
  };
  if (r.state !== "done" || !r.picture || !r.mime) return fail("There’s no picture here to read.");
  const object = env.MEDIA ? await env.MEDIA.get(r.picture).catch(() => null) : null;
  if (!object) return fail("The picture isn’t in storage any more. Generate another.");
  const bytes = new Uint8Array(await object.arrayBuffer());
  const started = Date.now();
  let png: Uint8Array;
  try {
    png = await read(env as Env, `depth-${drawingId}`, { bytes, mime: r.mime });
  } catch (e) {
    await meter(env.DB, { user_id: userId, job_type: "depth", cpu_ms: Date.now() - started, outcome: "failed" }).catch(() => undefined);
    if (!(e instanceof NoMachine)) console.log(`[film-depth] ${drawingId}: ${e instanceof Error ? e.message : String(e)}`);
    return fail(e instanceof NoMachine ? NO_MACHINE : NOT_READ);
  }
  /* The machine's time was spent whether or not what it sent can be used. */
  const size = greyPngSize(png);
  await meter(env.DB, { user_id: userId, job_type: "depth", cpu_ms: Date.now() - started, bytes_stored: size ? png.length : 0, outcome: size ? "found" : "failed" }).catch(() => undefined);
  if (!size) {
    console.log(`[film-depth] ${drawingId}: what came back isn't a grey PNG (${png.length} bytes)`);
    return fail(NOT_READ);
  }
  const key = depthKey(r.picture);
  try {
    await env.MEDIA!.put(key, png, { httpMetadata: { contentType: "image/png" } });
  } catch {
    return fail("The picture’s depth was read, and couldn’t be kept. Read it again.");
  }
  await env.DB.prepare("UPDATE film_drawings SET depth = ?, depth_why = NULL WHERE id = ?").bind(key, drawingId).run();
  return true;
}
