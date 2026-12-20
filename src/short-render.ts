/**
 * Rendering one short.
 *
 * Clipping's lede is "Scored vertical shorts, captions burned in" and it has
 * never rendered anything: `runShorts` finds moments and writes clip rows, the
 * card stretched a 16:9 still into a 9:16 box, and its play button was a
 * `<span>`. A quarter of the nav produced database rows and called them shorts.
 *
 * This is deliberately NOT the cut renderer. A cut render belongs to a project
 * and takes its ranges from that project's beats; a short is one moment from
 * the library with no project behind it, because Clipping produces material
 * rather than edits. Same container, same plan shape, same R2 destination —
 * a different way of arriving at the one cut it contains.
 *
 * On demand, never automatic. Rendering eight shorts because a scoring pass
 * found eight would spend real money on videos nobody asked for, and this
 * product's stated rule is that nothing renders until you say so.
 */

import { reframeOf } from "./render-job.ts";
import type { Reframe } from "./edl.ts";
import { parseWords, wordEndMs, wordStartMs } from "./cuts.ts";
import { plainWhy } from "./plain-why.ts";
import type { Env } from "./env.ts";
import { lengthVerdict } from "./length.ts";
import { advance, failJob, finishJob, startJob } from "./jobs.ts";
import { Cancelled, encode, EncodeError, encoderFor } from "./encode.ts";
import { putFromResponse } from "./r2stream.ts";
import { captionCues, type RenderPlan } from "./edl.ts";
import { presignGet } from "./r2sign.ts";
import { getSegments } from "./sources.ts";
import { ulid } from "./id.ts";
import { meter } from "./usage.ts";

/** What a short that broke says when the machine's own account of it isn't something to show (src/plain-why.ts). */
export const SHORT_FAILED = "Couldn't make that short. Try again; if it happens twice, it's ours to fix.";

export interface ShortRenderOpts {
  userId: string;
  clipId: string;
  renderId: string;
  jobId: string;
}

export async function runShortRender(env: Env, opts: ShortRenderOpts): Promise<void> {
  const { jobId, renderId } = opts;
  /*
   * A SHORT IS A FULL ENCODE ON A STANDARD-4, AND IT WAS BOOKED AT $0.00.
   *
   * This job recorded bytes_stored and nothing else — no container time at
   * all — so a 15-minute-ceilinged export on four vCPUs and twelve GiB cost
   * nothing in the ledger while costing real money on the invoice.
   *
   * Wall-clock, like every other container job, because memory and disk bill
   * on the provisioned size for every second the instance is awake. See the
   * note beside computeCost in src/usage.ts.
   */
  const t0 = Date.now();

  const fail = async (message: string) => {
    await env.DB.prepare(`UPDATE renders SET state='failed', error=? WHERE id=?`).bind(message, renderId).run();
    /* A failed encode still burned the container time it burned. The proxy job
       already meters its failures for exactly this reason (src/queue.ts); a
       render that dies at 90% is not free, and a ledger that says it was is
       how the expensive failures stay invisible. */
    await meter(env.DB, {
      user_id: opts.userId,
      job_id: jobId,
      job_type: "shorts",
      cpu_ms: Date.now() - t0,
      outcome: "failed",
    }).catch(() => {
      /* Never let the bookkeeping stop the failure being reported. */
    });
    await failJob(env.DB, jobId, message);
  };

  try {
    await startJob(env.DB, jobId, "putting it together");

    const render = await env.DB
      .prepare(`SELECT * FROM renders WHERE id=? AND user_id=?`)
      .bind(renderId, opts.userId)
      .first<{ format: string; aspect: string; caption_style: string | null; reframe: string | null }>();
    if (!render) return void (await fail("That export isn't there any more."));

    const clip = await env.DB
      .prepare(
        `SELECT c.id, c.start_ms, c.end_ms, c.quote, s.r2_key AS source_key, s.id AS source_id
           FROM v2_clips c JOIN sources s ON s.id = c.source_id
          WHERE c.id=? AND c.user_id=? AND c.deleted_at IS NULL`,
      )
      .bind(opts.clipId, opts.userId)
      .first<{ start_ms: number; end_ms: number; quote: string; source_key: string; source_id: string }>();
    if (!clip) return void (await fail("That clip isn't there any more."));

    /* Presigned, like every other container read. /media requires a session
       and the container has none. */
    const url =
      (await presignGet(env, clip.source_key, 7200)) ??
      (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${clip.source_key}` : null);
    if (!url) return void (await fail("Couldn't give the encoder a way to read your footage."));

    /*
     * Captions come from the transcript lines this clip actually covers, timed
     * against the SHORT's clock rather than the source's — the cue for a line
     * 22 minutes into a video has to start at 0 in a 30-second short.
     * captionCues does exactly that reduction, which is why it was worth
     * lifting out of buildSrt rather than reimplementing here.
     */
    const wantsCaptions = Boolean(render.caption_style && render.caption_style !== "None");
    let captions: ReturnType<typeof captionCues> = [];
    const byWord = render.caption_style === "Word by word";

    if (wantsCaptions) {
      const segments = await getSegments(env.DB, clip.source_id);
      const covered = segments.filter((sg) => sg.end_ms > clip.start_ms && sg.start_ms < clip.end_ms);
      captions = captionCues({
        /* Lines of a transcript, timed — not cuts. captionCues takes exactly
           that now (its TimedText), so there is nothing to invent here. */
        cuts: covered.map((sg) => {
          const start_ms = Math.max(sg.start_ms, clip.start_ms), end_ms = Math.min(sg.end_ms, clip.end_ms);
          /* A word at a time needs each word's own time: the line's words that fall inside the short. A line with none is captioned whole, as before. */
          const words = byWord ? parseWords(sg.words).filter((x) => wordStartMs(x) >= start_ms && wordEndMs(x) <= end_ms) : [];
          return { start_ms, end_ms, text: sg.text, ...(words.length ? { words } : {}) };
        }),
      }, byWord ? "words" : "lines");
    }

    await advance(env.DB, jobId, 40, "putting it together");

    const plan: RenderPlan & { cuts: Array<{ key: string; start_s: number; end_s: number; url: string }> } = {
      cuts: [{ key: clip.source_key, start_s: clip.start_ms / 1000, end_s: clip.end_ms / 1000, url }],
      format: render.format,
      aspect: render.aspect,
      durationS: (clip.end_ms - clip.start_ms) / 1000,
      ...(wantsCaptions ? { captions, captionStyle: render.caption_style as string } : {}),
      /* A short made before Reframe has none, and stays cut from the middle. */
      ...(render.reframe ? { reframe: reframeOf(render.reframe) } : {}),
    };

    /* Same conversation as a full export — see src/encode.ts. A short is one
       cut, so its part count is 1 and the percentage it reports is the
       encoder's own stage rather than a count. */
    const container = encoderFor(env, `short-${opts.clipId}`);
    if (!container) return void (await fail("Rendering isn't available yet — the encoder isn't running."));

    const res = await encode(container, plan, {
      deadlineMs: 15 * 60 * 1000,
      cancelled: async () => {
        const row = await env.DB.prepare(`SELECT state FROM jobs WHERE id=?`).bind(jobId).first<{ state: string }>();
        return !row || row.state === "failed";
      },
      onProgress: (st) => advance(env.DB, jobId, 40 + Math.round((st.pct / 100) * 38), st.stage),
    });

    await advance(env.DB, jobId, 80, "saving it");

    /* Streamed, and with a length R2 will accept — see src/r2stream.ts. The
       same line in the cut render failed a finished encode at its last step. */
    const key = `u/${opts.userId}/shorts/${renderId}.mp4`;
    const size = await putFromResponse(env.MEDIA, key, res, { contentType: "video/mp4" });

    /*
     * MEASURED, NOT ASSUMED. This wrote `Math.round(plan.durationS)` — the
     * length the short was REQUESTED to be — so the row described the plan
     * rather than the file, and a short that came out short said nothing at
     * all. The container forwards the same `x-duration-s` the full export
     * reads; there was no reason this path was not reading it.
     */
    const measuredS = Math.round(Number(res.headers.get("x-duration-s")) || 0);
    /* How much of it followed a face: "1/1", or "0/1" when none was found and the middle was kept. */
    const followed = res.headers.get("x-reframe");
    if (followed) console.log(`[short] ${renderId} followed the speaker in ${followed} part(s)`);
    const promisedS = Math.round(plan.durationS);
    const long = lengthVerdict({ promisedMs: plan.durationS * 1000, measuredS: measuredS || null });
    if (!long.ok) console.log(`[short] length: ${long.says}`);

    await env.DB
      .prepare(`UPDATE renders SET state='ready', r2_key=?, bytes=?, duration_s=?, promised_s=? WHERE id=?`)
      .bind(key, size, measuredS || promisedS, promisedS, renderId)
      .run();

    await meter(env.DB, {
      user_id: opts.userId,
      job_id: jobId,
      job_type: "shorts",
      cpu_ms: Date.now() - t0,
      bytes_stored: size,
    });

    await finishJob(env.DB, jobId);
  } catch (err) {
    /* Stopped is not broken — the rows already carry the true reason. */
    if (err instanceof Cancelled) return;
    /* Already a sentence a person can act on. */
    if (err instanceof EncodeError) return void (await fail(plainWhy(err, SHORT_FAILED, "short render")));
    await fail(plainWhy(err, SHORT_FAILED, "short render"));
  }
}

/** The render row a short's job writes into. */
export async function createShortRender(
  db: D1Database,
  opts: { userId: string; clipId: string; aspect: string; captionStyle: string; format?: string; reframe?: Reframe },
): Promise<string> {
  const id = ulid();
  await db
    .prepare(
      `INSERT INTO renders (id,project_id,user_id,kind,format,aspect,caption_style,clip_id,r2_key,stream_uid,duration_s,bytes,state,error,created_at,reframe)
       VALUES (?,NULL,?,'short',?,?,?,?,NULL,NULL,NULL,NULL,'queued',NULL,?,?)`,
    )
    .bind(id, opts.userId, opts.format ?? "mp4_1080", opts.aspect, opts.captionStyle, opts.clipId, Date.now(), opts.reframe ?? "follow")
    .run();
  return id;
}

