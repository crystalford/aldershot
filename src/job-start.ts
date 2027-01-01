/**
 * A JOB STARTS WHEN IT IS ASKED FOR (decision 240).
 *
 * Jobs went through a queue whose consumers are added one at a time, and it
 * only looks at whether it needs another when one of them finishes. Jobs here
 * run for a minute or ten. So of nine parts of a video handed out in the same
 * second on 1 Jan 2027, with every machine there waiting, the first began at
 * once and the last eighty seconds later: two thirds of the time it took to
 * make them was standing in line for nothing.
 *
 * Now each job is given to a small program of its own (`JobRunner`,
 * src/job-objects.ts), which writes it down and wakes itself to do it. What
 * the queue was good for is kept, and is the same code: three goes at it with
 * the same waits between (`consume`), and one that used them up is closed out
 * by the same hand (`consumeDeadLetter`). Woken again after being cut off, as it
 * is by a new version of this app going out, it goes on, and what a machine was
 * making for it is the same piece of work (`key`, src/encode.ts).
 *
 * AND THE QUEUE'S ONE USE AS A DOOR IS A DOOR. `JobGate` lets so many run at
 * once, and so many of them be one person's: a hundred videos dropped in
 * together can't take every machine there is from somebody exporting one.
 *
 * Here with nothing of Cloudflare's in it, so that it can be tested.
 */
import type { Env } from "./env.ts";
import type { JobMessage } from "./queue.ts";

/** How many run at once, by everybody and by one person. Under the machines there are (wrangler.jsonc), so one asked for from a page finds one. */
export const AT_ONCE = 50, ONE_PERSON = 24;
/** One that never said it was done has its place back after this: longer than any may run. */
export const PLACE_MS = 16 * 60_000;
/** How long one that found no place waits before it asks again. */
export const ASK_AGAIN_MS = 3_000;
/** These look in on other jobs every few seconds and are what a person is watching: they are never kept out. */
const LOOKS_IN = new Set(["film-render", "film-check"]);

export type Places = Record<string, { who: string; till: number }>;
/** Whether there is a place for it, and everybody who has one after. */
export function letIn(had: Places, id: string, who: string, now: number): { in: boolean; places: Places } {
  const places = Object.fromEntries(Object.entries(had).filter(([, p]) => p.till > now)), all = Object.values(places);
  if (!places[id] && (all.length >= AT_ONCE || all.filter((p) => p.who === who).length >= ONE_PERSON)) return { in: false, places };
  return { in: true, places: { ...places, [id]: { who, till: now + PLACE_MS } } };
}

/** `on`: it was begun, and nobody has said how it went. `cut`: how many times that was so when it woke. */
export interface Kept { body: JobMessage; attempts: number; on?: true; cut?: number }
/** A job is cut off when a new version of this app goes out, which says nothing about the job: this many times don't count as goes at it. */
export const CUTS_FREE = 5;
export interface Around {
  keep(job: Kept): Promise<void>;
  /** Done with: nothing of it is left. */
  forget(): Promise<void>;
  wakeIn(ms: number): Promise<void>;
  enter(who: string): Promise<boolean>;
  leave(): Promise<void>;
  /** The queue's own two hands (src/queue.ts). */
  run(batch: MessageBatch<JobMessage>): Promise<void>;
  closeOut(batch: MessageBatch<JobMessage>): Promise<void>;
}

/** What it does when it wakes. `most` is how many goes a job has. */
export async function woken(job: Kept | undefined, o: Around, most: number): Promise<void> {
  if (!job) return;
  const gated = !LOOKS_IN.has(job.body.type);
  if (gated && !(await o.enter(job.body.userId))) return void (await o.wakeIn(ASK_AGAIN_MS + Math.floor(Math.random() * 1_000)));
  /* Written down before it is begun, so that one cut off halfway is known when it wakes. */
  const cut = (job.cut ?? 0) + (job.on ? 1 : 0), attempts = job.attempts + (job.on && cut <= CUTS_FREE ? 0 : 1);
  await o.keep({ body: job.body, attempts, cut, on: true });
  let again: number | null = null;
  const message = { id: job.body.jobId, timestamp: new Date(), body: job.body, attempts, ack() {}, retry(how?: { delaySeconds?: number }) { again = (how?.delaySeconds ?? 0) * 1000; } };
  const batch = { queue: "", messages: [message], ackAll() {}, retryAll() {} } as unknown as MessageBatch<JobMessage>;
  try { await (attempts > most ? o.closeOut(batch) : o.run(batch)); } finally { if (gated) await o.leave().catch(() => undefined); }
  if (again === null) await o.forget();
  else {
    await o.keep({ body: job.body, attempts, cut });
    await o.wakeIn(again);
  }
}

/** A job sent to be run, in so many seconds: to a program of its own, or to the queue where there are none or it can't be reached. */
export async function sendJob(env: Pick<Env, "JOBS" | "JOB_RUNNER">, msg: JobMessage, delay = 0): Promise<void> {
  if (env.JOB_RUNNER) {
    try { return await env.JOB_RUNNER.get(env.JOB_RUNNER.newUniqueId()).take(msg, delay); } catch (e) {
      if (!env.JOBS) throw e;
      console.error(`job ${msg.jobId}: no program to give it to, so it is queued`, e);
    }
  }
  await env.JOBS!.send(msg, delay ? { delaySeconds: delay } : undefined);
}
