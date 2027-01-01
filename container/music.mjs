/**
 * THE MUSIC, MADE ON A THREAD OF ITS OWN.
 *
 * The samples of a film's own music are worked out here, by the same code the
 * page plays (src/scene-score.ts). That is about three seconds of hard sums
 * for three minutes of music on a fast machine, and it was done on the thread
 * that answers the Worker. A film of twenty-four minutes had eight stretches
 * of it, one after another, and for all of that time the machine answered
 * nothing: the Worker asked how it was getting on, got no reply, and called
 * the export failed (1 Jan 2027, "The encoder stopped answering (500)").
 *
 * Here each stretch has a thread of its own, a few of them at once, and the
 * thread that answers is never held.
 */
import { availableParallelism, cpus } from "node:os";
import { writeFileSync } from "node:fs";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

/** How many are made at once. Each holds its stretch in memory: a long one is a few hundred megabytes. */
export const MAKERS = Math.max(1, Math.min(3, (availableParallelism?.() ?? cpus().length) - 1));

/** One stretch of music, made and written to `path` as samples, left and right in turn. */
export const makeMusic = (job) => new Promise((ok, no) => {
  const w = new Worker(new URL(import.meta.url), { workerData: { music: job } });
  let done = false;
  w.once("message", () => { done = true; ok(job); });
  w.once("error", (e) => no(new Error(`the music couldn't be made: ${e.message}`)));
  w.once("exit", (code) => { if (!done) no(new Error(`the music couldn't be made: its thread stopped (${code})`)); });
});

/** All of them, a few at a time. One that can't be made fails the lot, once the others that were begun are let finish. */
export async function makeAll(jobs, most = MAKERS) {
  const left = [...jobs], wrong = [];
  await Promise.all(Array.from({ length: Math.min(most, left.length) }, async () => {
    while (left.length && !wrong.length) await makeMusic(left.shift()).catch((e) => wrong.push(e));
  }));
  if (wrong.length) throw wrong[0];
}

if (!isMainThread && workerData?.music) {
  const { engine, score, hz, path } = workerData.music;
  const [l, r] = new Function("__name", "return (" + engine + ")()")((f) => f).make(score, hz);
  const raw = new Float32Array(l.length * 2);
  for (let i = 0; i < l.length; i++) { raw[i * 2] = l[i]; raw[i * 2 + 1] = r[i]; }
  writeFileSync(path, Buffer.from(raw.buffer));
  parentPort.postMessage("made");
}
