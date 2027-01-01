/**
 * A job starts when it is asked for (src/job-start.ts, decision 240), and
 * everything the queue was good for still holds: so many goes, a wait between
 * them, and no job left saying it is running.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AT_ONCE, CUTS_FREE, letIn, ONE_PERSON, PLACE_MS, sendJob, woken, type Around, type Kept, type Places } from "../src/job-start.ts";
import { MAX_DELIVERIES } from "../src/queue.ts";

const body = (type = "film-part") => ({ type, jobId: "j1", userId: "u1" }) as never;
/** A runner, its storage and its clock. `run` is what the work does with its message. */
function runner(job: Kept | undefined, o: { room?: boolean; run?: (m: Message<never>) => void | Promise<void> } = {}) {
  const did: string[] = [], f = { job, did, wake: null as number | null, ran: [] as number[] };
  const around: Around = {
    keep: async (j) => { f.job = j; did.push("kept"); }, forget: async () => { f.job = undefined; f.wake = null; did.push("forgot"); }, wakeIn: async (ms) => { f.wake = ms; },
    enter: async (who) => { did.push(`in ${who}`); return o.room ?? true; }, leave: async () => { did.push("out"); },
    run: async (b) => { did.push("run"); const m = b.messages[0] as never as Message<never>; f.ran.push(m.attempts); await (o.run ?? ((x) => x.ack()))(m); },
    closeOut: async (b) => { did.push("closed"); b.messages[0].ack(); },
  };
  return Object.assign(f, { wakeUp: () => woken(f.job, around, MAX_DELIVERIES) });
}

test("it is done once and nothing of it is left; woken again with nothing to do, it does nothing", async () => {
  const r = runner({ body: body(), attempts: 0 });
  await r.wakeUp();
  assert.deepEqual([r.did, r.job, r.wake], [["in u1", "kept", "run", "out", "forgot"], undefined, null]);
  await r.wakeUp();
  assert.equal(r.ran.length, 1);
});

test("one that didn't work waits as long as it is told and goes again, as the next go", async () => {
  let goes = 0;
  const r = runner({ body: body(), attempts: 0 }, { run: (m) => (goes++ ? m.ack() : m.retry({ delaySeconds: 20 })) });
  await r.wakeUp();
  assert.deepEqual([r.wake, r.job?.attempts, r.job?.on], [20_000, 1, undefined]);
  await r.wakeUp();
  assert.deepEqual([r.ran, r.job], [[1, 2], undefined]);
});

test("ACCEPTANCE: one cut off halfway goes on and it isn't held against it; cut off every time, it is closed out and not run for ever", async () => {
  const cut = { run: () => { throw new Error("cut off"); } }, r = runner({ body: body(), attempts: 0 }, cut);
  for (let k = 0; k <= CUTS_FREE; k++) await assert.rejects(r.wakeUp());
  assert.deepEqual(r.ran, Array(CUTS_FREE + 1).fill(1));
  for (let k = 1; k < MAX_DELIVERIES; k++) await assert.rejects(r.wakeUp());
  await r.wakeUp();
  assert.deepEqual([r.ran.length, r.did.slice(-3), r.job], [CUTS_FREE + MAX_DELIVERIES, ["closed", "out", "forgot"], undefined]);
  assert.equal(r.did.filter((x) => x === "out").length, r.did.filter((x) => x.startsWith("in")).length, "its place is given back however it ended");
  /* One that said how it went and is waiting to go again wasn't cut off. */
  const w = runner({ body: body(), attempts: 0 }, { run: (m) => m.retry({ delaySeconds: 1 }) });
  for (let k = 0; k < MAX_DELIVERIES; k++) await w.wakeUp();
  assert.deepEqual([w.ran, w.job?.cut], [[1, 2, 3], 0]);
});

test("with no place it waits a few seconds and hasn't had a go; what looks in on a video is never kept waiting", async () => {
  const r = runner({ body: body(), attempts: 0 }, { room: false });
  await r.wakeUp();
  assert.deepEqual([r.ran.length, r.job?.attempts], [0, 0]);
  assert.ok(r.wake! >= 3000 && r.wake! < 5000);
  for (const t of ["film-render", "film-check"]) { const w = runner({ body: body(t), attempts: 0 }, { room: false }); await w.wakeUp(); assert.equal(w.ran.length, 1, t); }
});

test("so many at once, so many of them one person's, and a place nobody gave back is free again", () => {
  let places: Places = {};
  const go = (id: string, who: string, now = 0): boolean => { const r = letIn(places, id, who, now); places = r.places; return r.in; };
  for (let k = 0; k < ONE_PERSON; k++) assert.ok(go(`a${k}`, "a"));
  assert.equal(go("a-more", "a"), false);
  assert.ok(go("a0", "a"), "one that is in already stays in");
  for (let k = 0; k < AT_ONCE - ONE_PERSON; k++) assert.ok(go(`b${k}`, `b${k}`));
  assert.equal(go("c", "c"), false);
  assert.ok(go("c", "c", PLACE_MS + 1));
  assert.equal(Object.keys(places).length, 1);
  /* There are machines for all of them, and a few over. */
  const w = readFileSync("wrangler.jsonc", "utf8");
  assert.ok(Number(/"name": "aldershot-ffmpeg",[^{}]*?"max_instances": (\d+)/.exec(w)![1]) >= AT_ONCE + 5);
});

test("a job goes to a program of its own, and on the queue when there is none or it can't be reached", async () => {
  const took: unknown[] = [], queued: unknown[] = [];
  const JOBS = { send: async (m: unknown, o: unknown) => void queued.push([m, o]) }, JOB_RUNNER = (bad: boolean) => ({ newUniqueId: () => "x", get: () => ({ take: async (...a: unknown[]) => { if (bad) throw new Error("no"); took.push(a); } }) });
  await sendJob({ JOBS, JOB_RUNNER: JOB_RUNNER(false) } as never, body(), 12);
  assert.deepEqual([took, queued], [[[body(), 12]], []]);
  const was = console.error; console.error = () => undefined;
  try { await sendJob({ JOBS, JOB_RUNNER: JOB_RUNNER(true) } as never, body()); } finally { console.error = was; }
  await sendJob({ JOBS } as never, body(), 5);
  assert.deepEqual(queued, [[body(), undefined], [body(), { delaySeconds: 5 }]]);
});
