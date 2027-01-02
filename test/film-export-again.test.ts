/**
 * AN EXPORT WHOSE MACHINE STOPPED IS STARTED AGAIN, ONCE (decision 194), and
 * the last film that finished stays on its page while another is made.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { AGAIN_AFTER_S, AGAIN_STAGE, FILM_RENDER_DEADLINE_MS, latestFilmRender, runFilmRender } from "../src/film-render.ts";
import { runJob, type JobMessage } from "../src/queue.ts";
import { connectServer } from "../src/connect-tools.ts";
import { createRender } from "../src/render-job.ts";
import { createJob } from "../src/jobs.ts";
import { EXPORT, renderFilmExport } from "../src/ui/pages/film-export.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

/* A stand-in for the render machine: each render either stops half way, as one does when it is taken away, or finishes. */
async function world(ends: Array<"stops" | "ready">) {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, plan, is_owner, created_at) VALUES ('ann', 'ann@example.invalid', 'studio', 1, 1)").run();
  const chat = connectServer(db, "ann", "grant", "https://aldershot.io", null, null, undefined, async () => {});
  const r = await chat.call("start_film", { title: "F", script: "One line of it.\n\nAnother line." } as never), id = /\/p\/([^/]+)\/film/.exec((r.content as Array<{ text: string }>)[0].text)![1];
  const sent: Array<{ m: JobMessage; delay: number }> = [], asked: string[] = [];
  const env = { DB: db, RENDER_URL: "http://machine", MEDIA_PUBLIC_BASE: "http://media", MEDIA: { put: async () => ({ size: 3 }), get: async () => null, head: async () => null, delete: async () => {} }, JOBS: { send: async (m: JobMessage, o?: { delaySeconds?: number }) => { sent.push({ m, delay: o?.delaySeconds ?? 0 }); } } } as never;
  const render = await createRender(db, { user_id: "ann", project_id: id, format: "mp4_1080", aspect: "16:9", kind: "film" });
  const job = await createJob(db, { user_id: "ann", type: "render", ref_id: render.id });
  let n = -1;
  const machine = async (u: string | URL | Request): Promise<Response> => {
    const at = new URL(String(u instanceof Request ? u.url : u)).pathname; asked.push(at);
    if (at === "/render") { n += 1; return Response.json({ id: `e${n}` }); }
    if (at === "/render/status") return Response.json(ends[n] === "stops" ? { error: "ffmpeg exited 255 with no output", pct: 30 } : { ready: true, pct: 100, stage: "ready", done: 1, total: 1 });
    return new Response("mp4", { headers: { "x-duration-s": "5" } });
  };
  const run = async (m: JobMessage) => { const was = globalThis.fetch; globalThis.fetch = machine as typeof fetch; try { await runJob(env, m); } finally { globalThis.fetch = was; } };
  const first = { type: "film-render", jobId: job.id, userId: "ann", projectId: id, renderId: render.id } as JobMessage;
  const stage = () => (raw.prepare("SELECT state, stage_label, error FROM jobs WHERE id = ?").get(job.id) as { state: string; stage_label: string; error: string | null });
  return { raw, db, id, env, sent, asked, run, first, stage, renderId: render.id, jobId: job.id, renders: () => sent.filter((s) => s.m.type === "film-render") };
}

test("a render whose machine stopped is put back to start from the beginning, in a little while, and says so", async () => {
  const w = await world(["stops", "ready"]);
  await w.run(w.first);
  assert.deepEqual(w.renders(), [{ m: { ...w.first, again: true }, delay: AGAIN_AFTER_S }], "with nothing carried over from the machine that is gone");
  assert.deepEqual([w.stage().state, w.stage().stage_label, w.stage().error], ["running", AGAIN_STAGE, null]);
  assert.equal((await latestFilmRender(w.db, w.id))!.state, "running", "nobody is told it failed");
  await w.run(w.renders()[0].m);
  const done = (await latestFilmRender(w.db, w.id))!;
  assert.deepEqual([done.error, done.state, Boolean(done.r2Key), w.stage().state], [null, "ready", true, "ready"]);
  assert.equal(w.asked.filter((x) => x === "/render").length, 2);
});

test("once: stopped a second time, it has failed and says why", async () => {
  const w = await world(["stops", "stops"]);
  await w.run(w.first);
  await w.run(w.renders()[0].m);
  assert.equal(w.renders().length, 1, "not a third time");
  assert.deepEqual([(await latestFilmRender(w.db, w.id))!.state, w.stage().state], ["failed", "failed"]);
  assert.ok(w.stage().error);
});

test("not when the person stopped it, and not when it has already had its hour", async () => {
  const w = await world(["stops"]);
  const was = globalThis.fetch;
  globalThis.fetch = (async (u: string) => {
    if (new URL(u).pathname === "/render") return Response.json({ id: "e" });
    w.raw.prepare("UPDATE jobs SET state = 'failed', error = 'You stopped this.' WHERE id = ?").run(w.jobId);
    return Response.json({ error: "stopped", pct: 1 });
  }) as typeof fetch;
  try { await runJob(w.env, w.first); } finally { globalThis.fetch = was; }
  assert.equal(w.renders().length, 0);
  const late = await world(["stops"]);
  globalThis.fetch = (async () => Response.json({ error: "x", pct: 1 })) as typeof fetch;
  try { assert.equal(await runFilmRender(late.env, { userId: "ann", projectId: late.id, renderId: late.renderId, jobId: late.jobId, encodeId: "e0", since: Date.now() - FILM_RENDER_DEADLINE_MS - 1000 }), undefined); } finally { globalThis.fetch = was; }
});

test("the last video that finished stays on the page while another is made, and when that one fails", () => {
  const good = { id: "a", state: "ready" as const, r2Key: "u/ann/renders/a.mp4", durationS: 5, bytes: 1, error: null, createdAt: 0, stage: null, pct: 100, lufs: null, truePeak: null };
  const d = { projectId: "p1", title: "T", length: "5:00", checks: [], files: [], zipName: "t.zip", renderLength: "5:00", kept: [{ id: "a", r2Key: good.r2Key, durationS: 5, createdAt: 0, stood: null }] };
  const failed = { ...good, id: "b", state: "failed" as const, r2Key: null, error: "It stopped." }, going = { ...failed, state: "running" as const, error: null, stage: "cutting", pct: 40 };
  for (const r of [failed, going]) {
    const html = renderFilmExport({ ...d, render: r, lastGood: good, exp: { moved: true } });
    assert.ok(html.includes('data-kept="a"') && html.includes("/media/u/ann/renders/a.mp4?download=1") && html.includes(EXPORT.oldWas), r.state);
    assert.ok(renderFilmExport({ ...d, render: r, lastGood: good }).includes(EXPORT.oldNow), "and says when it is still the video");
  }
  assert.ok(renderFilmExport({ ...d, render: failed, lastGood: good }).includes("It stopped."));
  assert.doesNotMatch(renderFilmExport({ ...d, render: going, lastGood: good }), /film\/render"/, "no second export while one runs");
  assert.ok(!renderFilmExport({ ...d, render: failed, lastGood: null, kept: [] }).includes(EXPORT.old), "and nothing is said of one there isn't");
});
