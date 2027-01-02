/**
 * The job pipeline (04-API-AND-JOBS.md §Job pipeline).
 *
 * Every long operation used to run inside `c.executionCtx.waitUntil`. That is
 * the right SHAPE — the response goes back immediately and the client polls
 * `/api/jobs` — but the wrong LIFETIME: waitUntil is still bounded by the
 * request's limits, so a long enough read is killed halfway with the job row
 * left saying "running" forever. A six-hour source is exactly that case.
 *
 * So work is described as a message rather than captured in a closure, and
 * `dispatch` decides where it runs:
 *
 *   - `env.JOBS` bound  → the queue, with its own lifetime and its own retries
 *   - otherwise         → waitUntil, exactly as before
 *
 * The fallback is not a lesser mode to be embarrassed about; it is what makes
 * the product work before the queue is provisioned, and it keeps local
 * development free of a queue emulator. Same code path either way, because
 * `runJob` is the only thing that ever performs the work.
 *
 * A message carries IDS, never objects. The consumer re-reads every row it
 * needs, so a message that sits in the queue for a minute cannot act on a
 * stale copy of a project the user has since edited.
 */

import { drawerOn, runPieces } from "./film-pieces.ts";
import { askSoundsOf, runSounds, studioOn } from "./film-studio-run.ts";
import { runPages } from "./page-words.ts";
import { runFrames } from "./photo-frame.ts";
import { runRead } from "./film-voiced.ts";
import { VoiceError } from "./voice-makers.ts";
import { keepError } from "./site-errors.ts";
import { fillOnceDirected } from "./film-crew-send.ts";
import { tellRenderFinished } from "./webhook.ts";
import { accountEnv } from "./own-key.ts";
import { runSaid } from "./said-find.ts";
import { runSubject } from "./said-by-year.ts";
import { advanceOriginals } from "./film-original-store.ts";
import { advanceHunt } from "./film-hunt-run.ts";
import { runDraft } from "./mail-draft.ts";
import { runPile, type PileWork } from "./pile-store.ts";
import type { Env } from "./env.ts";
import type { Plan } from "./plans.ts";
import { advance, createJob, failJob, finishJob, getJobs, startJob } from "./jobs.ts";
import { stepper } from "./job-steps.ts";
import { alignSource } from "./align-source.ts";
import { runJudge } from "./judge-run.ts";
import { runTake } from "./take-run.ts";
import { askTakes, runFilmTake } from "./film-take-run.ts";
import { runFilmWords } from "./film-words.ts";
import { runLifts } from "./film-lift.ts";
import { earsOn, runStraight, StraightNothing } from "./film-straight-store.ts";
import { runTrims, type TrimWant } from "./film-trim.ts";
import { behind } from "./read-ahead.ts";
import { runFilmLight } from "./film-light.ts";
import { runPlaces } from "./film-place.ts";
import { runPoses } from "./film-same-pose.ts";
import { askOpen, openHands, runOpen } from "./open-fetch.ts";
import { rantOn, runRants } from "./film-rant.ts";
import { eyesOn, runSeen } from "./seen.ts";
import { BackNothing, runBack } from "./film-backtalk.ts";
import { shotsNow } from "./film-player.ts";
import { runFilmFaces } from "./film-faces.ts";
import { runFilmNames } from "./film-names-store.ts";
import { runFilmDraw } from "./film-drawings.ts";
import { loopStep } from "./loop-run.ts";
import { runDepth } from "./film-depth.ts";
import { runTempo } from "./film-tempo.ts";
import { runReel } from "./film-reels.ts";
import { runRhythm } from "./film-rhythm-store.ts";
import { runVoice, runVoiceSearch } from "./film-voices.ts";
import { runSee, seeStopped } from "./film-reel-see.ts";
import { measureVideos } from "./moment-sound.ts";
import { AGAIN_AFTER_S, SOUNDS_AGAIN_S, runFilmRender } from "./film-render.ts";
import { runFilmShort } from "./film-short-make.ts";
import { LOOK_EVERY_S, runFilmPart, type LongAsk, type PartAsk } from "./film-long.ts";
import { runFilmCheck, type CheckAsk } from "./film-check.ts";
import { runFilmLook, type LookAsk } from "./film-looks.ts";
import { type FilmNow, filmNow, getFilmPlan } from "./film-store.ts";
import { attachProxy } from "./proxy.ts";
import { meter } from "./usage.ts";
import { nearingCap, underCap } from "./spend.ts";
import { payFirst } from "./balance.ts";
import { getSource } from "./sources.ts";
import { readSource } from "./ingest.ts";
import { runShortRender } from "./short-render.ts";
import { runRender } from "./render-job.ts";
import { runScore } from "./begin.ts";
import { runReactions, runOutline } from "./pass-jobs.ts";
import { carried, hasMoreToDo, runScoutPhase } from "./scout-job.ts";
import { runOver } from "./scout-store.ts";
import { runStage } from "./film-direct-run.ts";
import { sendJob } from "./job-start.ts";
import { NoScene, runScene } from "./scene-write.ts";
import { ModelCallFailed } from "./llm.ts";

/**
 * HOW MANY DELIVERIES A MESSAGE GETS, and it must equal `max_retries` on the
 * consumer in wrangler.jsonc. test/queue-retries.test.ts reads both and fails
 * if they drift, because drift in either direction is silent and bad.
 *
 * Set too HIGH here and the platform exhausts the message's retries before
 * this code ever reaches its last attempt — so the message leaves the queue
 * without this code having closed the job out, and the row sits on "running"
 * until reapStaleJobs gets to it twenty minutes to three hours later. That is
 * the silent partial failure the handoff's invariant 7 is about, and it
 * arrives by editing one number.
 *
 * There is a dead-letter queue now, which catches that and every other way a
 * message can leave without being handled, so the hole is covered twice. The
 * numbers must still agree: the DLQ is a backstop that reports a failure, and
 * agreeing numbers are what let the normal path report it with a reason.
 *
 * Set too LOW and jobs are declared failed with retries still unspent, which
 * is the cheap direction to be wrong in but still wrong: these fail mostly
 * because something was busy, and the retry is the fix.
 */
export const MAX_DELIVERIES = 3;

/** The queue a message lands on when the platform has given up on it. */
export const DEAD_LETTER_QUEUE = "aldershot-jobs-dlq";

/** Whether this delivery is the last one, so the job must be closed out. */
export const isLastDelivery = (attempts: number): boolean => attempts >= MAX_DELIVERIES;

/**
 * How long to wait before the next delivery.
 *
 * These fail almost entirely because something was busy — a container slot, a
 * rate limit — and retrying at once asks the same question a millisecond
 * later. The delay grows with the attempt and carries a little jitter, because
 * twenty videos uploaded together fail together and would otherwise retry
 * together too, in lockstep, for ever.
 *
 * Pure and exported so the schedule can be asserted rather than described: a
 * backoff that silently collapses to zero looks exactly like one that works
 * until the day everything retries at once.
 */
export function backoffSeconds(attempts: number, rand: () => number = Math.random): number {
  const base = [20, 60, 180][Math.min(attempts - 1, 2)] ?? 180;
  return base + Math.floor(rand() * base * 0.4);
}

export type JobMessage =
  | {
      type: "transcribe";
      jobId: string;
      userId: string;
      sourceId: string;
      plan: Plan;
      diarize?: boolean;
      knownDurationS?: number;
    }
  | {
      type: "score";
      jobId: string;
      userId: string;
      sourceId: string;
      /*
       * Null for a clips-only request. Asking for clips creates no project —
       * "they land in your footage, tagged" — so the score still runs and
       * simply has nothing to attach beats to.
       */
      projectId: string | null;
      brief: string;
      upgrade?: boolean;
    }
  | { type: "render"; jobId: string; userId: string; projectId: string; renderId: string }
  /* A short is one clip from the library, with no project behind it. */
  | { type: "short-render"; jobId: string; userId: string; clipId: string; renderId: string }
  /*
   * The editing copy, as its own job.
   *
   * Deliberately NOT a step inside the read. A 480p pass over three hours of
   * 4K is minutes of work, and holding the transcript behind it would mean
   * staring at "reading it" long after the words were ready. The transcript
   * lands, the editor opens and plays the original, and the copy arrives
   * behind it. See src/proxy.ts.
   */
  | { type: "proxy"; jobId: string; userId: string; sourceId: string }
  /*
   * LINING UP THE WORDS, once per source.
   *
   * It runs on attach rather than on cut (see src/align-source.ts for why it
   * is not where doc 17 puts it), which means it is started by a link press
   * and must be cheap to ask for twice. `needsAlignment` is the guard and it
   * is checked again HERE, because the question is answered at dispatch time
   * and answered by rows that a second attach may have changed since.
   */
  | { type: "align"; jobId: string; userId: string; sourceId: string }
  /*
   * THE JUDGE, over the whole eval set at once.
   *
   * A job rather than a request because it is one model call per claim and
   * the set is meant to reach two hundred judgements — minutes of calls,
   * which is a thing to watch finish rather than a page to hold open.
   */
  | { type: "judge"; jobId: string; userId: string }
  /*
   * ALIGNING A RECORDED TAKE to the line it was meant to be. A job because
   * it is a container call; the recording is already stored and already
   * usable, so this only ever improves what is known about it.
   */
  | { type: "take"; jobId: string; userId: string; beatId: string }
  /* A take of a film's line: the same job, a different row (src/film-take-run.ts). */
  | { type: "film-take"; jobId: string; userId: string; takeId: string }
  /* Finding the words of a film's clips in their sound, a dozen at a time (src/film-words.ts). */
  | { type: "film-words"; jobId: string; userId: string; projectId: string }
  /* Taking lines' voices out of the person's own videos (src/film-lift.ts). */
  | { type: "film-lift"; jobId: string; userId: string; projectId: string }
  /* Trimming recorded lines (src/film-trim.ts). */
  | { type: "film-trim"; jobId: string; userId: string; projectId: string; wants: TrimWant[] }
  /* Having a voice read a film's lines (src/film-voiced.ts). */
  | { type: "film-read"; jobId: string; userId: string; projectId: string; /** One line, read over again: "section:block". */ line?: string; /** Every line, those they recorded as well. */ every?: true }
  /* Finding words on photos of pages (src/page-words.ts). */
  | { type: "film-page"; jobId: string; userId: string; projectId: string }
  /* Choosing the part of each photo that is shown, or of one (src/photo-frame.ts). */
  | { type: "film-frame"; jobId: string; userId: string; projectId: string; key?: string }
  /* Finding the faces in the clips marked for Face Lock, a few at a time (src/film-faces.ts). */
  | { type: "film-faces"; jobId: string; userId: string; projectId: string }
  /* Going through a film's clips for a name that is to be kept out of it (src/film-names-store.ts). */
  | { type: "film-names"; jobId: string; userId: string; projectId: string }
  /* Measuring the light in a film's clips, for matching them (src/film-light.ts). */
  | { type: "film-light"; jobId: string; userId: string; projectId: string }
  /* Looking at what place each of a film's clips is (src/film-place.ts). */
  | { type: "film-places"; jobId: string; userId: string; projectId: string }
  | { type: "film-poses"; jobId: string; userId: string; projectId: string }
  | { type: "film-piece"; jobId: string; userId: string; projectId: string }
  | { type: "film-rant"; jobId: string; userId: string; projectId: string }
  | { type: "film-open"; jobId: string; userId: string; projectId: string }
  | { type: "seen"; jobId: string; userId: string }
  | { type: "film-backtalk"; jobId: string; userId: string; projectId: string; backId: string }
  /* A whole script read in one go, sorted onto its lines (src/film-straight-store.ts). */
  | { type: "film-straight"; jobId: string; userId: string; projectId: string; straightId: string }
  | { type: "film-sound"; jobId: string; userId: string; projectId: string }
  /* Sketch drawing a film's shots. The rows already exist, one per shot, so a
     shot being drawn is stored before this is sent (src/film-drawings.ts). */
  | { type: "film-draw"; jobId: string; userId: string; projectId: string; ids: string[] }
  | { type: "loop"; jobId: string; userId: string; planId: string }
  /* The director deciding what is on screen for every untouched shot of a film (src/film-direct-run.ts). */
  /* thenFill: once directed, send the crew as Fill would (src/film-crew-send.ts) — a film made from one sentence. */
  | { type: "scene"; jobId: string; userId: string; projectId: string; section: string; note?: string; /** Parts to make after this one, in the same job (the film's style, asked of every scene). */ more?: string[] }
  | { type: "stage"; jobId: string; userId: string; projectId: string; thenFill?: boolean }
  /* Reading how deep one generated still is (src/film-depth.ts). The row says a reading was asked for before this is sent. */
  | { type: "film-depth"; jobId: string; userId: string; projectId: string; id: string }
  /* Listening for the beat of a film's music (src/film-tempo.ts). The track's row says a listening was asked for before this is sent. */
  | { type: "film-tempo"; jobId: string; userId: string; projectId: string; id: string }
  /* Going through an old film shot by shot (src/film-reels.ts). Its row is written before this is sent. */
  | { type: "film-rhythm"; jobId: string; userId: string; projectId: string; id: string }
  | { type: "film-reel"; jobId: string; userId: string; projectId: string; id: string }
  /* What each of its shots shows, and which suit each line, on the person's own Claude key (src/film-reel-see.ts). */
  | { type: "film-voice-search" | "film-voice"; jobId: string; userId: string; projectId: string; id: string }
  /* A pile of notes sorted into a script, or one written from it, on the person's own Claude key (src/pile-store.ts). */
  /* A reply to a letter, written and not sent, on the owner's own Claude key (src/mail-draft.ts). `id` is the conversation. */
  | { type: "mail-draft"; jobId: string; userId: string; id: string; note?: string }
  | { type: "pile"; jobId: string; userId: string; id: string; work: PileWork }
  /* One shot looked for with the person's own computer (src/film-hunt-run.ts): its first step, or the next now the computer has answered. */
  | { type: "film-hunt"; jobId: string; userId: string; projectId: string; id: string; starting: boolean }
  /* Clips of somebody else's looked for in the person's own videos (src/film-original-store.ts): as far as each goes with what is here. */
  | { type: "film-original"; jobId: string; userId: string; projectId: string; ids: string[] }
  | { type: "film-said"; jobId: string; userId: string; projectId: string; id: string }
  /* What somebody said about a subject, read by meaning (src/said-by-year.ts). The videos are the ones the page had when it was pressed. */
  | { type: "said-subject"; jobId: string; userId: string; projectId: string; id: string; videos: string[] }
  | { type: "film-reel-see"; jobId: string; userId: string; projectId: string; id: string }
  /* Measuring the sound of videos read before sound was measured (src/moment-sound.ts), asked for by a cut told to run calmest first. */
  | { type: "sound"; jobId: string; userId: string; sourceIds: string[] }
  /* A small copy of the film, to look at and listen to (src/film-check.ts): a row of its own, made before this is sent. */
  | CheckAsk
  /* One shot of it, finished, for the player (src/film-looks.ts). */
  | LookAsk
  /* A stretch of the film as a vertical short (src/film-short-make.ts): a render row of its own kind, made before this is sent. */
  | { type: "film-short"; jobId: string; userId: string; projectId: string; renderId: string }
  /* The film, rendered (src/film-render.ts): a render row of kind 'film', made before this is sent. */
  /* One part of a film too long to be made in one go (src/film-long.ts). */
  | PartAsk
  | { type: "film-render"; jobId: string; userId: string; projectId: string; renderId: string; /** Started again once, its machine having stopped. */ again?: true; /** Being made in parts: where that has got to. */ look?: LongAsk; /** Taken on from an earlier job (src/encode.ts, StillEncoding): the encoder's id for the render, and when it began. */ encodeId?: string; since?: number }
  | { type: "reactions"; jobId: string; userId: string; projectId: string; about: string }
  | { type: "outline"; jobId: string; userId: string; projectId: string; topic: string }
  /*
   * ONE PHASE OF A SCOUT RUN, and the message carries the run's id rather
   * than its state. A run is minutes of frontier calls, adapter fetches and
   * transcript scans; done in one invocation it would hit a worker's lifetime
   * and die halfway with the row on "running" and no error. One phase is
   * seconds, and a phase that dies is one message redelivered.
   */
  | {
      type: "scout";
      jobId: string;
      userId: string;
      runId: string;
      projectId: string;
      subject: string;
      brief: string;
      queriesPending?: unknown[];
      snowballed?: boolean;
      reading?: Record<string, { at?: number; tries?: number }>;
      steps?: number;
    };

/**
 * Performs one job. The single place any long operation actually runs, whether
 * it arrived through the queue or through waitUntil.
 */
export async function runJob(env: Env, msg: JobMessage): Promise<void> {
  switch (msg.type) {
    case "transcribe": {
      const src = await getSource(env.DB, msg.sourceId, msg.userId);
      if (!src) return void (await failJob(env.DB, msg.jobId, "That video is no longer here."));
      /*
       * A place for the read to hand back follow-on work.
       *
       * Once the transcript exists, ingest starts whatever the user's brief
       * asked for (see sources.brief). We are already inside background work
       * here, so the right thing is to AWAIT that rather than fire it into a
       * waitUntil that this invocation may outlive — collecting the promises
       * keeps the consumer alive until the follow-up is really queued.
       *
       * In production dispatch() hands straight to env.JOBS and these resolve
       * immediately; this only does real waiting in dev, where there is no
       * queue and the work runs inline.
       */
      const after: Array<Promise<unknown>> = [];
      await readSource(env, src, {
        plan: msg.plan,
        diarize: msg.diarize,
        knownDurationS: msg.knownDurationS,
        jobId: msg.jobId,
        ctx: { waitUntil: (p) => void after.push(p) },
      });
      await Promise.allSettled(after);
      return;
    }
    case "score":
      return await runScore(env, {
        userId: msg.userId,
        sourceId: msg.sourceId,
        projectId: msg.projectId,
        brief: msg.brief,
        jobId: msg.jobId,
        upgrade: msg.upgrade,
      });
    /* Each render, when it has run, is announced to the person's webhook if it came out ready (src/webhook.ts). The announcing can't fail the render: it catches its own. */
    case "short-render":
      await runShortRender(env, {
        userId: msg.userId,
        clipId: msg.clipId,
        renderId: msg.renderId,
        jobId: msg.jobId,
      });
      await tellRenderFinished(env, msg.userId, msg.renderId, env.APP_ORIGIN);
      return;
    case "render":
      await runRender(env, {
        userId: msg.userId,
        projectId: msg.projectId,
        renderId: msg.renderId,
        jobId: msg.jobId,
      });
      await tellRenderFinished(env, msg.userId, msg.renderId, env.APP_ORIGIN);
      return;
    case "proxy": {
      const src = await getSource(env.DB, msg.sourceId, msg.userId);
      if (!src) return void (await failJob(env.DB, msg.jobId, "That video is no longer here."));
      await startJob(env.DB, msg.jobId, "making an editing copy");
      const out = await attachProxy(env, src, (label) => void advance(env.DB, msg.jobId, 50, label));

      /*
       * METERED whether it worked or not — a failed transcode still burned the
       * container time it burned. Every other job in this product writes a
       * usage row and this one did not, which left the cost panel blind to the
       * newest recurring cost in it.
       */
      await meter(env.DB, {
        user_id: msg.userId,
        job_id: msg.jobId,
        job_type: "proxy",
        cpu_ms: out.cpuMs,
        bytes_stored: out.bytes,
        /* WHETHER THE MONEY BOUGHT ANYTHING. Omitted until now on the
           reasoning that a proxy either exists or the job failed — true, and
           it left the cost panel unable to separate container time that made
           a copy from container time that made nothing. Decision 38 absorbs
           these; absorbing them silently is the part that was wrong. */
        outcome: out.ok ? "found" : "failed",
      });

      if (!out.ok) {
        /* A video with no editing copy is still a video you can cut, so this
           is a failure of the copy and not of the video. The sweep retries. */
        return void (await failJob(env.DB, msg.jobId, "Couldn't make an editing copy. It plays from the original."));
      }
      return void (await finishJob(env.DB, msg.jobId));
    }
    case "scout": {
      /*
       * Re-dispatches ITSELF rather than looping. Each delivery does one
       * phase; the planner reads rows to decide the next, so a run that dies
       * resumes by asking the same question again.
       */
      const next = await runScoutPhase(env, {
        runId: msg.runId,
        projectId: msg.projectId,
        userId: msg.userId,
        subject: msg.subject,
        brief: msg.brief,
        queriesPending: (msg.queriesPending ?? []) as never,
        snowballed: msg.snowballed,
        reading: msg.reading,
        steps: msg.steps,
      }, stepper(env.DB, msg.jobId, 0, 0));
      if (hasMoreToDo(next)) {
        await dispatch(env, { waitUntil: () => {} }, {
          ...msg,
          ...carried(next),
        });
        return;
      }
      /* Nothing more to do. The run's own row says it is done and why; one that ended without getting there has failed, and is closed as that, so no shot is left saying he is still out. */
      if (await runOver(env.DB, msg.runId)) return void (await finishJob(env.DB, msg.jobId));
      return void (await failJob(env.DB, msg.jobId, "Scout stopped partway through."));
    }
    case "align": {
      const src = await getSource(env.DB, msg.sourceId, msg.userId);
      if (!src) return void (await failJob(env.DB, msg.jobId, "That video is no longer here."));
      await startJob(env.DB, msg.jobId, "lining up the words");
      const out = await alignSource(env, msg.sourceId, (label, pct) =>
        void advance(env.DB, msg.jobId, pct, label),
      );
      /*
       * A RUN THAT PLACED NOTHING IS A FAILURE, and says so.
       *
       * alignSource already refuses to write `forced` in that case, so the
       * timings are still honest either way. This is the other half: a job
       * that finished green over a source that is no better than it was is
       * exactly the silent partial failure invariant 7 calls a P1.
       */
      if (!out.aligned) {
        return void (await failJob(
          env.DB,
          msg.jobId,
          "Couldn't line up the words. The cut still works, on the recogniser's own timings.",
        ));
      }
      /*
       * A PARTIAL RUN FINISHES, AND SAYS SO.
       *
       * Not a failure: most of the video did line up and those timings are
       * better than they were. But it is not a clean success either, and the
       * source has correctly refused to claim frame accuracy — so the job
       * saying nothing would leave that refusal with no explanation anywhere
       * a person could find it.
       */
      if (out.failedWindows) {
        console.log(
          `[align] ${msg.sourceId}: ${out.failedWindows} window(s) came back empty — ` +
            `${out.aligned} words lined up, ${out.kept} left on the recogniser's timings, ` +
            `so this source does not claim frame accuracy`,
        );
        await advance(
          env.DB,
          msg.jobId,
          100,
          "lined up most of it — some of the video kept its original timings",
        );
      }
      return void (await finishJob(env.DB, msg.jobId));
    }
    case "judge": {
      await startJob(env.DB, msg.jobId, "reading the claims");
      const out = await runJudge(env, msg.userId, {
        onProgress: (done, total) =>
          void advance(env.DB, msg.jobId, Math.round((done / total) * 100), "judging"),
      });
      await meter(env.DB, {
        user_id: msg.userId,
        job_id: msg.jobId,
        job_type: "judge",
        tokens_in: out.tokensIn,
        tokens_out: out.tokensOut,
        /* Empty when it looked and found nothing to answer about, which is
           a different fact from a run that failed. The model it used is in
           every row it wrote (eval_machine.model), where it belongs — a
           usage row is about cost. */
        outcome: out.judged ? "found" : "empty",
      });
      /* Nothing judged is a failure, not a quiet success: the set is there
         and nobody has an answer about it. */
      if (!out.judged) {
        return void (await failJob(
          env.DB,
          msg.jobId,
          out.claims ? "The judge answered nothing." : "Nothing has been labelled yet.",
        ));
      }
      return void (await finishJob(env.DB, msg.jobId));
    }
    case "take": {
      await startJob(env.DB, msg.jobId, "lining up the take");
      const take = await runTake(env, msg.userId, msg.beatId);
      /*
       * A TAKE THAT DOES NOT READ THE LINE IS A FINISHED JOB, not a failed
       * one. The recording is stored, usable, and now carries what it
       * turned out to be — which is the result. Failing here would put a
       * red line against a take the person may well want.
       */
      await finishJob(env.DB, msg.jobId);
      if (take.verdict !== "matches") {
        console.log(`[take] ${msg.beatId}: ${take.verdict} — ${take.reason}`);
      }
      return;
    }
    case "film-take": {
      await startJob(env.DB, msg.jobId, "lining up the take");
      const take = await runFilmTake(env, msg.userId, msg.takeId);
      /* As for a cut's take: a take that doesn't read its line is a finished
         job whose result is that it doesn't, never a failed one. */
      await finishJob(env.DB, msg.jobId);
      if (take.verdict !== "matches") console.log(`[film-take] ${msg.takeId}: ${take.verdict} — ${take.reason}`);
      return;
    }
    case "film-check": {
      const on = await runFilmCheck(env, msg, (m) => dispatch(env, { waitUntil: () => undefined }, m));
      if (on && "look" in on) return void (await dispatch(env, { waitUntil: () => undefined }, { ...msg, look: on.look, since: on.since }, on.look.joining ? 0 : LOOK_EVERY_S));
      if (on) await dispatch(env, { waitUntil: () => undefined }, { ...msg, encodeId: on.encodeId, since: on.since });
      return;
    }
    case "film-look":
      return await runFilmLook(env, msg);
    case "film-part": {
      const on = await runFilmPart(env, msg);
      if (on) await dispatch(env, { waitUntil: () => undefined }, { ...msg, encodeId: on.encodeId, since: on.since });
      return;
    }
    case "film-render": {
      const on = await runFilmRender(env, { userId: msg.userId, projectId: msg.projectId, renderId: msg.renderId, jobId: msg.jobId, ...(msg.since ? { since: msg.since } : {}), ...(msg.encodeId ? { encodeId: msg.encodeId, since: msg.since } : {}), ...(msg.look ? { look: msg.look, since: msg.since } : {}), ...(msg.again ? { again: true as const } : {}) }, (m) => dispatch(env, { waitUntil: () => undefined }, m));
      /* Its sound is still being cleaned up (src/film-studio.ts): this looks again shortly, and holds no place in between. */
      if (on && "sounds" in on) return void (await dispatch(env, { waitUntil: () => undefined }, { ...msg, since: on.since }, SOUNDS_AGAIN_S));
      /* Its machine stopped: from the beginning, once (src/film-render.ts). */
      if (on && "again" in on) return void (await dispatch(env, { waitUntil: () => undefined }, { type: "film-render", jobId: msg.jobId, userId: msg.userId, projectId: msg.projectId, renderId: msg.renderId, again: true }, AGAIN_AFTER_S));
      /* Made in parts (src/film-long.ts): this job looks in again in a few seconds, and holds no place in between. */
      if (on && "look" in on) return void (await dispatch(env, { waitUntil: () => undefined }, { ...msg, look: on.look, since: on.since }, on.look.joining ? 0 : LOOK_EVERY_S));
      /* Still going on the encoder after as long as one job may wait: a new job takes it on, and this one ends (src/encode.ts, StillEncoding). */
      if (on) return void (await dispatch(env, { waitUntil: () => undefined }, { ...msg, encodeId: on.encodeId, since: on.since }));
      await tellRenderFinished(env, msg.userId, msg.renderId, env.APP_ORIGIN);
      return;
    }
    case "loop": {
      /* A step of a plan's loop (src/loop-run.ts): starting it, or one round. Said on the plan page while it runs. */
      await startJob(env.DB, msg.jobId, "looking again");
      try {
        await loopStep(env, msg.userId, msg.planId, stepper(env.DB, msg.jobId, 5, 95));
      } catch (err) {
        console.log(`[loop] ${msg.planId}: ${err instanceof Error ? err.message : String(err)}`);
        return void (await failJob(env.DB, msg.jobId, "The round stopped before it finished. Run it again."));
      }
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "scene": {
      await startJob(env.DB, msg.jobId, "making the scene");
      try {
        /* One after another: a scene is one long ask of a model, and two at once on one key is how a key is refused. What is made stays made if a later one isn't; the job says which stopped (invariant 7). */
        const all = [msg.section, ...(msg.more ?? [])];
        for (const [i, section] of all.entries()) await runScene(env, msg.userId, msg.projectId, section, msg.note ?? "", msg.jobId, stepper(env.DB, msg.jobId, 5 + Math.round((90 * i) / all.length), 5 + Math.round((90 * (i + 1)) / all.length)));
      } catch (err) {
        console.log(`[scene] ${msg.projectId}: ${err instanceof Error ? err.name : "failed"}`);
        /* Its own sentence where there is one: why there is no scene, or what the model's provider said. */
        return void (await failJob(env.DB, msg.jobId, err instanceof NoScene || err instanceof ModelCallFailed ? err.message : "Making the scene stopped before it finished. Press it again."));
      }
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "stage": {
      await startJob(env.DB, msg.jobId, "directing the video");
      try {
        await runStage(env, msg.userId, msg.projectId, undefined, undefined, stepper(env.DB, msg.jobId, 5, 95));
      } catch (err) {
        console.log(`[stage] ${msg.projectId}: ${err instanceof Error ? err.message : String(err)}`);
        return void (await failJob(env.DB, msg.jobId, "Directing stopped before it finished. Press it again."));
      }
      await finishJob(env.DB, msg.jobId);
      /* Asked to fill once directed: the crew goes out for what each shot now shows. A failure here is the fill's, said on the film, never the direction's. */
      if (msg.thenFill) {
        try {
          await fillOnceDirected(env, { waitUntil: () => {} }, msg.userId, msg.projectId);
        } catch (err) {
          console.log(`[stage] ${msg.projectId}: the fill after directing didn't start: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      return;
    }
    case "film-draw": {
      await startJob(env.DB, msg.jobId, "drawing");
      const plan = await getFilmPlan(env.DB, msg.projectId);
      if (!plan) throw new Error("that video isn't here any more");
      const { film } = await filmNow(env.DB, msg.projectId, plan);
      const out = await runFilmDraw(env, msg.userId, msg.projectId, msg.ids, film, undefined, undefined, stepper(env.DB, msg.jobId, 2, 98));
      /* A shot Sketch couldn't draw is said on its own row and on the film
         page; the job that tried is still a finished job. */
      await finishJob(env.DB, msg.jobId);
      if (out.failed) console.log(`[film-draw] ${msg.projectId}: ${out.drawn} drawn, ${out.failed} not`);
      return;
    }
    case "film-lift": {
      await startJob(env.DB, msg.jobId, "taking your voice out of your videos");
      await runLifts(env, msg.userId, msg.projectId, undefined, (n, of) => advance(env.DB, msg.jobId, (n / of) * 100, `took your voice out for ${n} of ${of} ${of === 1 ? "line" : "lines"}`));
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "film-trim": {
      await startJob(env.DB, msg.jobId, "trimming");
      const out = await runTrims(env, msg.userId, msg.projectId, msg.wants, undefined, (n, of) => advance(env.DB, msg.jobId, (n / of) * 100, `trimmed ${n} of ${of} ${of === 1 ? "line" : "lines"}`));
      /* What was done is on its lines. What wasn't is said, and never as done (invariant 7). */
      if (out.wrong.length) return void (await failJob(env.DB, msg.jobId, out.wrong.length === 1 ? out.wrong[0] : `${out.done} of ${msg.wants.length} lines were trimmed. ${out.wrong[0]}`));
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "film-read": {
      await startJob(env.DB, msg.jobId, "reading your lines");
      let got = { left: 0 }, why: string | null = null;
      try {
        got = await runRead(env, msg.userId, msg.projectId, { jobId: msg.jobId, line: msg.line, every: msg.every, step: (n, of) => advance(env.DB, msg.jobId, (n / of) * 100, `read ${n} of ${of} ${of === 1 ? "line" : "lines"}`) });
      } catch (err) {
        /* Said as it is, with what was read before it kept. Nothing is tried again by itself: a key turned down or an account with nothing left would be asked three times more. */
        if (!(err instanceof VoiceError)) throw err;
        why = err.message;
      }
      /* Each is lined up with its words as a recording is, and its shot takes its length. */
      const plan = await getFilmPlan(env.DB, msg.projectId);
      if (plan && env.JOBS) await askTakes(env.DB, (m) => sendJob(env, m), msg.userId, (await filmNow(env.DB, msg.projectId, plan)).takes);
      if (why !== null) return void (await failJob(env.DB, msg.jobId, why));
      await finishJob(env.DB, msg.jobId);
      /* The rest of a long film, as a job of its own. */
      if (got.left > 0 && env.JOBS) {
        const next = await createJob(env.DB, { user_id: msg.userId, type: "read", ref_id: msg.projectId });
        await sendJob(env, { ...msg, jobId: next.id });
      }
      return;
    }
    case "film-page": {
      await startJob(env.DB, msg.jobId, "reading a page");
      const got = await runPages(env, msg.userId, msg.projectId, { onProgress: (n, of) => advance(env.DB, msg.jobId, (n / of) * 100, `read ${n} of ${of} ${of === 1 ? "page" : "pages"}`) });
      await finishJob(env.DB, msg.jobId);
      if (got.done && got.left > 0 && env.JOBS) {
        const next = await createJob(env.DB, { user_id: msg.userId, type: "page", ref_id: msg.projectId });
        await sendJob(env, { ...msg, jobId: next.id });
      }
      return;
    }
    case "film-frame": {
      await startJob(env.DB, msg.jobId, "looking at your photos");
      const got = await runFrames(env, msg.userId, msg.projectId, { key: msg.key, onProgress: (n, of) => advance(env.DB, msg.jobId, (n / of) * 100, `looked at ${n} of ${of} ${of === 1 ? "photo" : "photos"}`) });
      await finishJob(env.DB, msg.jobId);
      if (got.done && got.left > 0 && env.JOBS) {
        const next = await createJob(env.DB, { user_id: msg.userId, type: "frame", ref_id: msg.projectId });
        await sendJob(env, { type: "film-frame", jobId: next.id, userId: msg.userId, projectId: msg.projectId });
      }
      return;
    }
    case "film-words": {
      await startJob(env.DB, msg.jobId, "finding the words in its clips");
      const got = await runFilmWords(env, msg.userId, msg.projectId, undefined, undefined, (n, of) => advance(env.DB, msg.jobId, (n / of) * 100, `found the words in ${n} of ${of} clips`));
      await finishJob(env.DB, msg.jobId);
      /* The next few, as a job of their own; none when nothing could be done with these. */
      if (got.done && got.left > 0 && env.JOBS) {
        const next = await createJob(env.DB, { user_id: msg.userId, type: "words", ref_id: msg.projectId });
        await sendJob(env, { ...msg, jobId: next.id });
      }
      return;
    }
    case "film-faces": {
      await startJob(env.DB, msg.jobId, "finding who and what is in its clips");
      const got = await runFilmFaces(env, msg.userId, msg.projectId, undefined, undefined, (n, of) => advance(env.DB, msg.jobId, (n / of) * 100, `found where to look in ${n} of ${of}`));
      await finishJob(env.DB, msg.jobId);
      if (got.done && got.left > 0 && env.JOBS) {
        const next = await createJob(env.DB, { user_id: msg.userId, type: "faces", ref_id: msg.projectId });
        await sendJob(env, { ...msg, jobId: next.id });
      }
      return;
    }
    case "film-names": {
      await startJob(env.DB, msg.jobId, "listening for the names");
      const got = await runFilmNames(env, msg.userId, msg.projectId, undefined, undefined, (n, of) => advance(env.DB, msg.jobId, (n / of) * 100, `went through ${n} of ${of} clips`));
      await finishJob(env.DB, msg.jobId);
      if (got.done && got.left > 0 && env.JOBS) {
        const next = await createJob(env.DB, { user_id: msg.userId, type: "names", ref_id: msg.projectId });
        await sendJob(env, { ...msg, jobId: next.id });
      }
      return;
    }
    case "film-light": {
      await startJob(env.DB, msg.jobId, "looking at the light in its clips");
      const got = await runFilmLight(env, msg.userId, msg.projectId, undefined, undefined, (n, of) => advance(env.DB, msg.jobId, (n / of) * 100, `looked at the light in ${n} of ${of} clips`));
      await finishJob(env.DB, msg.jobId);
      if (got.done && got.left > 0 && env.JOBS) {
        const next = await createJob(env.DB, { user_id: msg.userId, type: "light", ref_id: msg.projectId });
        await sendJob(env, { ...msg, jobId: next.id });
      }
      return;
    }
    case "film-sound": {
      await startJob(env.DB, msg.jobId, "cleaning up the sound");
      const did = await runSounds(env, msg, studioOn(env, msg.userId), (left) => advance(env.DB, msg.jobId, 5, `cleaning up the sound: ${left} left`));
      await finishJob(env.DB, msg.jobId);
      if (did.more) await askSoundsOf(env.DB, (m) => sendJob(env, m), msg.userId, msg.projectId);
      return;
    }
    case "film-backtalk": {
      await startJob(env.DB, msg.jobId, "listening to what you said");
      try { await runBack(env, msg, earsOn(env, msg.userId, msg.jobId), (m) => sendJob(env, m), (pct, what) => advance(env.DB, msg.jobId, pct, what)); } catch (e) {
        if (e instanceof BackNothing) return void (await failJob(env.DB, msg.jobId, e.message));
        throw e;
      }
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "film-straight": {
      await startJob(env.DB, msg.jobId, "listening to it");
      try { await runStraight(env, msg.userId, msg.projectId, msg.straightId, earsOn(env, msg.userId, msg.jobId), (m) => sendJob(env, m), (pct, what) => advance(env.DB, msg.jobId, pct, what)); } catch (e) {
        if (e instanceof StraightNothing) return void (await failJob(env.DB, msg.jobId, e.message));
        throw e;
      }
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "film-places": {
      await startJob(env.DB, msg.jobId, "looking at where its clips were filmed");
      const got = await runPlaces(env, msg.userId, msg.projectId, undefined, undefined, (n, of) => advance(env.DB, msg.jobId, (n / of) * 100, `looked at ${n} of ${of} clips`));
      await finishJob(env.DB, msg.jobId);
      if (got.done && got.left > 0 && env.JOBS) {
        const next = await createJob(env.DB, { user_id: msg.userId, type: "places", ref_id: msg.projectId });
        await sendJob(env, { ...msg, jobId: next.id });
      }
      return;
    }
    case "seen": {
      await startJob(env.DB, msg.jobId, "looking at your footage");
      const r = await runSeen(env, msg.userId, eyesOn(env, msg.userId), (done, of) => advance(env.DB, msg.jobId, Math.round((99 * done) / Math.max(1, of)), `looked at ${done} of ${of}`));
      await finishJob(env.DB, msg.jobId);
      if (r.more) {
        const next = await createJob(env.DB, { user_id: msg.userId, type: "seen", ref_id: msg.userId });
        await sendJob(env, { type: "seen", jobId: next.id, userId: msg.userId });
      }
      return;
    }
    case "film-piece": {
      await startJob(env.DB, msg.jobId, "drawing what was made for it");
      const own = await env.DB.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(msg.projectId, msg.userId).first(), plan = own ? await getFilmPlan(env.DB, msg.projectId) : null, now = plan ? await filmNow(env.DB, msg.projectId, plan) : null, by = drawerOn(env, msg.userId), t0 = Date.now();
      if (!by) return void (await failJob(env.DB, msg.jobId, "There is no machine to draw on here."));
      const pass = (x: FilmNow | null) => runPieces(env, msg, x ? { shots: shotsNow(x), ...(x.pieces ? { pieces: x.pieces } : {}) } : null, by, undefined, (n, of) => advance(env.DB, msg.jobId, (n / of) * 100, `drawn ${n} of ${of}`));
      const got = await pass(now);
      /* And what waited for those: the way from one shot to the next, and anything put in meanwhile. */
      for (let k = 0; k < 3 && got.made && plan; k++) { const more = await pass(await filmNow(env.DB, msg.projectId, (await getFilmPlan(env.DB, msg.projectId)) ?? plan)); got.made += more.made; got.failed += more.failed; if (!more.made) break; }
      await meter(env.DB, { user_id: msg.userId, job_id: msg.jobId, job_type: "piece", cpu_ms: Date.now() - t0, outcome: got.made ? "found" : "failed" });
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "film-rant": {
      await startJob(env.DB, msg.jobId, "making music out of what they said");
      const own = await env.DB.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(msg.projectId, msg.userId).first();
      await runRants(env, msg, async () => { const plan = own ? await getFilmPlan(env.DB, msg.projectId) : null; return plan ? shotsNow(await filmNow(env.DB, msg.projectId, plan)) : null; }, rantOn(env, msg.userId));
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "film-open": {
      await startJob(env.DB, msg.jobId, "bringing in what was linked");
      const own = await env.DB.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(msg.projectId, msg.userId).first();
      const got = own ? await runOpen(env, msg, openHands(env, msg.userId)) : { put: 0, failed: 0, left: 0 };
      await finishJob(env.DB, msg.jobId);
      if (got.left && env.JOBS) await askOpen(env.DB, (m) => sendJob(env, m), msg.userId, msg.projectId);
      return;
    }
    case "film-poses": {
      await startJob(env.DB, msg.jobId, "looking for two clips in the same pose");
      const got = await runPoses(env, msg.userId, msg.projectId, undefined, undefined, (n, of) => advance(env.DB, msg.jobId, (n / of) * 100, `gone through ${n} of ${of} clips`));
      await finishJob(env.DB, msg.jobId);
      if (got.done && got.left > 0 && env.JOBS) {
        const next = await createJob(env.DB, { user_id: msg.userId, type: "poses", ref_id: msg.projectId });
        await sendJob(env, { ...msg, jobId: next.id });
      }
      return;
    }
    case "film-depth": {
      await startJob(env.DB, msg.jobId, "reading its depth");
      await runDepth(env, msg.userId, msg.projectId, msg.id);
      /* A depth that couldn't be read is said on the picture's own row and on
         the shot's page; the job that tried is still a finished job. */
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "film-tempo": {
      await startJob(env.DB, msg.jobId, "listening for its beat");
      await runTempo(env, msg.userId, msg.projectId, msg.id);
      /* A track that couldn't be listened to says so on its own row and on the Rules tab; the job that tried is still a finished job. */
      await finishJob(env.DB, msg.jobId);
      return;
    }
    /* A video that couldn't be measured says why on its own row and page. */
    case "film-rhythm": {
      await startJob(env.DB, msg.jobId, "watching how it is cut");
      await runRhythm(env, msg);
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "film-reel": {
      await startJob(env.DB, msg.jobId, "copying the video in");
      await runReel(env, msg);
      /* A film that couldn't be gone through says why on its own row and page; the job that tried is still a finished job. */
      await finishJob(env.DB, msg.jobId);
      return;
    }
    /* A recording that couldn't be found, copied or written down says why on its own row and page (src/film-voices.ts); the job that tried is a finished job. */
    case "film-voice-search": {
      await startJob(env.DB, msg.jobId, "asking the Library of Congress");
      await runVoiceSearch(env, msg);
      await finishJob(env.DB, msg.jobId);
      return;
    }
    /* A search that found nothing, or couldn't be made, says so on its own row and on the shot (src/said-find.ts); the job that tried is a finished job. */
    case "film-hunt": {
      await startJob(env.DB, msg.jobId, "Scout is looking for a clip");
      await advanceHunt(env, msg.id, msg.starting);
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "film-short": {
      await runFilmShort(env, msg);
      await tellRenderFinished(env, msg.userId, msg.renderId, env.APP_ORIGIN);
      return;
    }
    case "film-original": {
      await startJob(env.DB, msg.jobId, "Looking for it in their own videos");
      await advanceOriginals(env.DB, msg.projectId, msg.ids);
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "film-said": {
      await startJob(env.DB, msg.jobId, "Claude is searching the web");
      await runSaid(env, msg);
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "said-subject": {
      await startJob(env.DB, msg.jobId, "Claude is thinking of how it gets said");
      await runSubject(env, msg, msg.videos, stepper(env.DB, msg.jobId, 5, 95));
      await finishJob(env.DB, msg.jobId);
      return;
    }
    /* What went wrong is written on the pile, as with a search above. */
    case "mail-draft": {
      await startJob(env.DB, msg.jobId, "Claude is writing a reply");
      await runDraft(env, msg);
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "pile": {
      await startJob(env.DB, msg.jobId, msg.work === "sort" ? "Claude is sorting it" : "Claude is writing a draft");
      await runPile(env, msg);
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "film-voice": {
      await startJob(env.DB, msg.jobId, "copying the recording in");
      await runVoice(env, msg);
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "film-reel-see": {
      await startJob(env.DB, msg.jobId, "looking at the shots");
      try {
        const plan = await getFilmPlan(env.DB, msg.projectId);
        if (!plan) throw new Error("no film");
        await runSee(env, msg.userId, msg.projectId, msg.id, (await filmNow(env.DB, msg.projectId, plan)).film, msg.jobId, stepper(env.DB, msg.jobId, 5, 95));
      } catch (err) {
        console.log(`[film-reel-see] ${msg.id}: ${err instanceof Error ? err.message : "failed"}`);
        return void (await failJob(env.DB, msg.jobId, seeStopped(err)));
      }
      await finishJob(env.DB, msg.jobId);
      return;
    }
    case "sound": {
      await startJob(env.DB, msg.jobId, "measuring the sound");
      const out = await measureVideos(env, msg.userId, msg.sourceIds, undefined, undefined, stepper(env.DB, msg.jobId, 2, 98));
      /* A video that couldn't be measured stays as it was, and its moments say their sound isn't measured; the job that tried is still a finished job. */
      await finishJob(env.DB, msg.jobId);
      if (out.failed) console.log(`[sound] ${out.measured} measured, ${out.failed} not`);
      return;
    }
    case "reactions":
      return await runReactions(env, msg);
    case "outline":
      return await runOutline(env, msg);
  }
}

/**
 * Sends a job to wherever it runs.
 *
 * `ctx` is the request's execution context, needed only for the fallback. It
 * is a parameter rather than read off a global so the queue consumer — which
 * has no request — can call `runJob` directly without pretending to have one.
 */
export async function dispatch(
  env: Env,
  ctx: { waitUntil(p: Promise<unknown>): void },
  msg: JobMessage,
  /** In how many seconds, for a job that is looking in on something and not doing it. */
  delay = 0,
): Promise<void> {
  /*
   * THE SPEND CAP, AT THE ONE DOOR EVERY JOB GOES THROUGH.
   *
   * doc 10: "a monthly spend cap per account; nothing runs past it without
   * the user raising it". Metering was entirely retrospective — every job
   * wrote what it cost and nothing ever read those rows back to decide
   * anything — so an account could run up any bill at all and the first
   * anybody would know was the invoice.
   *
   * Here rather than at each call site because there are a dozen of those
   * and they will keep arriving; dispatch is the only thing all of them have
   * in common. The job row is already written by the time we get here, so
   * the refusal lands on the job the person is watching, with the sentence
   * that says what to do about it.
   */
  /* A page that reads ahead (src/read-ahead.ts) hands on the database and not its memory of it: the job is still going when the page is gone. */
  env = { ...env, DB: behind(env.DB) };
  const cap = await underCap(env.DB, msg.userId, Date.now(), payFirst(env));
  if (!cap.allowed) {
    await failJob(env.DB, msg.jobId, cap.says);
    return;
  }
  if (nearingCap(cap)) {
    console.log(`[spend] ${msg.userId} is at ${cap.says}`);
  }

  if (env.JOBS || env.JOB_RUNNER) return await sendJob(env, msg, delay);
  /*
   * THE FALLBACK HAD NO CATCH, and that is the one failure mode this whole
   * file exists to prevent.
   *
   * On the queue path a throw is caught by `consume`, retried, and closed out
   * honestly on the last delivery — and the dead-letter queue is behind that.
   * On the waitUntil path there was nothing: the promise rejected, the
   * runtime swallowed it, and the job row said "queued" for ever with no
   * error anywhere and nothing in the log.
   *
   * Found by running a Scout job for the first time. The POST returned 200,
   * the row said queued, no beats were written, and the wrangler log had not
   * one line about it — which is invariant 7's silent partial failure
   * arriving through the path every local developer uses, and the path
   * production uses until the queue is provisioned.
   *
   * No retry here on purpose: waitUntil has no redelivery to retry WITH, so
   * the honest thing is one attempt and a recorded failure.
   */
  ctx.waitUntil(
    (delay ? new Promise((r) => setTimeout(r, delay * 1000)) : Promise.resolve()).then(() => runJob(env, msg)).catch(async (err) => {
      const reason = err instanceof Error ? err.message : String(err);
      console.error(`job ${msg.jobId} (${msg.type}) failed outside the queue:`, err);
      try {
        const [job] = await getJobs(env.DB, [msg.jobId]);
        if (job && job.state !== "ready" && job.state !== "failed") {
          await failJob(env.DB, msg.jobId, `That didn't finish: ${reason}`);
        }
      } catch (writeErr) {
        /* The database is the last thing left. reapStaleJobs is the backstop
           it has always been — slower, and not silent. */
        console.error(`job ${msg.jobId}: could not record the failure`, writeErr);
      }
    }),
  );
}

/**
 * The queue consumer.
 *
 * Each message is acked or retried on its own: one poisonous job must not take
 * the batch down with it. A message that has exhausted its retries marks the
 * job failed rather than leaving a row saying "running" forever — a job that
 * silently stops is the worst outcome for a surface built around watching
 * progress.
 */
export async function consume(batch: MessageBatch<JobMessage>, env: Env): Promise<void> {
  /* ONE DEFAULT EXPORT SERVES EVERY QUEUE, so the handler has to ask which
     one it is on. Without this the dead-letter queue would be consumed by
     runJob — which would re-run the work that already failed three times, and
     a message the platform gave up on would quietly become a fourth attempt. */
  if (batch.queue === DEAD_LETTER_QUEUE) return consumeDeadLetter(batch, env);

  for (const message of batch.messages) {
    try {
      /* Each job runs on its own account's environment: with that account's
         model key on it, when it has one (src/own-key.ts). A copy, so one
         job's key never reaches the next message in the batch. */
      await runJob(await accountEnv(env, message.body?.userId, (message.body as { jobId?: string } | undefined)?.jobId), message.body);
      message.ack();
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      /* Thrown out to the queue: kept in the site's error log, each time (src/site-errors.ts). */
      await keepError(env.DB, { where: `job ${message.body?.type ?? "unknown"}`, message: reason, stack: err instanceof Error ? err.stack ?? null : null, userId: message.body?.userId ?? null });

      // `attempts` counts this delivery, so on the last allowed one there is
      // no retry left to wait for and the job has to be closed out honestly.
      // Whatever was busy has now been busy for four minutes, so this is a
      // real failure rather than a queue that gave up too early.
      if (isLastDelivery(message.attempts)) {
        const [job] = await getJobs(env.DB, [message.body.jobId]);
        if (job && job.state !== "ready" && job.state !== "failed") {
          await failJob(env.DB, message.body.jobId, `That didn't finish: ${reason}`);
        }
        message.ack();
      } else {
        message.retry({ delaySeconds: backoffSeconds(message.attempts) });
      }
    }
  }
}

/**
 * THE DEAD-LETTER QUEUE: the last thing between a job and a lie.
 *
 * `labs/OPERATIONS.md`: "Queues delete on retry exhaustion unless a
 * dead-letter queue exists — that is exactly how '300 processed, 200 didn't'
 * happens. Every consumer gets a DLQ; the DLQ consumer writes
 * `failed_terminal` and alerts."
 *
 * `consume` already closes a job out on its own last delivery, and while the
 * two retry counts agree that covers the ordinary case. This covers the rest
 * of them, and there are more than one: the worker is evicted mid-message,
 * `failJob` itself throws so the ack is never reached, the platform's own
 * count is changed in a file nobody thinks of as code, or a message is
 * malformed enough that `runJob` cannot even find a job id.
 *
 * IT DOES THE SMALLEST POSSIBLE THING, on purpose. A dead-letter queue with
 * its own dead-letter queue is turtles, so this consumer has to be the one
 * that cannot fail: it reads one row and writes one row, with no model call,
 * no R2, no container and no fetch. Where it still fails, `reapStaleJobs`
 * remains the backstop it has always been — slower, and not silent.
 *
 * It does NOT retry the work. A message arrives here because the work failed
 * three times; a fourth attempt would spend money to reach the same place and
 * delay the honest answer by another four minutes.
 */
export async function consumeDeadLetter(batch: MessageBatch<JobMessage>, env: Env): Promise<void> {
  for (const message of batch.messages) {
    const jobId = message.body?.jobId;
    if (!jobId) {
      /* A message with no job id cannot be reported against anything. Acked
         rather than retried, because it will be just as unidentifiable in
         thirty seconds, and left in the log as the only trace it can have. */
      console.error("dead-letter: a message with no job id", JSON.stringify(message.body ?? null));
      message.ack();
      continue;
    }

    try {
      const [job] = await getJobs(env.DB, [jobId]);
      /* A job that finished on a later delivery while an earlier one was
         still in flight is not a failure. Overwriting "ready" with a failure
         would turn a working job into a broken one on the strength of a
         message the platform could not deliver. */
      if (job && job.state !== "ready" && job.state !== "failed") {
        await failJob(env.DB, jobId, "That didn't finish, and the retries ran out.");
      }
      /* Logged whether or not a row was written: invariant 7's "none failed
         silently" is about the operator as much as the user, and
         10-OPERATIONS-AND-PRICING.md pages on ANY dead-letter message. */
      console.error(`dead-letter: job ${jobId} (${message.body.type}) exhausted its retries`);
      await keepError(env.DB, { where: `dead-letter ${message.body.type}`, message: "exhausted its retries", userId: message.body.userId ?? null });
      message.ack();
    } catch (err) {
      /* The one write failed. Retried, because a busy database in a consumer
         this small is the likeliest reason and the next delivery is cheap. */
      console.error(`dead-letter: could not close out job ${jobId}`, err);
      message.retry({ delaySeconds: backoffSeconds(message.attempts) });
    }
  }
}
