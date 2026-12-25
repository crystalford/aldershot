/**
 * AN ACCOUNT WITH ITS OWN KEY CAN BE READ FOR.
 *
 * Acceptance in the person's terms: with their Claude key on the account,
 * Scout goes out, and a plan, an essay, three angles, a revision and an
 * arranged cut come back; the call goes to Claude on their key. And when a
 * Scout job dies, the run says so at once, where it used to say he was
 * still looking for an hour. Both found by the first real run on such an
 * account, 24 Dec 2026.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { runRead, cutOff } from "../src/llm.ts";
import { assistantText } from "../src/grounding.ts";
import { expandQueries } from "../src/scout-expand.ts";
import { decompose } from "../src/scout-decompose.ts";
import { resolveFor, resolveModel } from "../src/models.ts";
import { createJob, failJob, reapStaleJobs } from "../src/jobs.ts";
import { createRun } from "../src/scout-store.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const KEY = "sk-ant-api03-THE-PERSONS-OWN-KEY-0000";
/** Workers AI as it is: a name it doesn't have is refused, as the real one refused it. */
const workers = (seen: string[] = []) => ({ run: async (m: string) => { seen.push(m); if (!m.startsWith("@cf/")) throw new Error(`5007: No such model ${m} or task`); return { response: "{}", usage: { prompt_tokens: 1, completion_tokens: 1 } }; } });
/** Claude's half, standing in: what each call sent, and the answers in turn. */
async function withClaude<T>(answers: Array<{ text: string; out?: number }>, go: () => Promise<T>): Promise<{ got: T; sent: any[] }> {
  const sent: any[] = [], was = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), key: (init.headers as Record<string, string>)["x-api-key"], body: JSON.parse(String(init.body)) });
    const a = answers[Math.min(sent.length, answers.length) - 1];
    return new Response(JSON.stringify({ content: [{ type: "text", text: a.text }], usage: { input_tokens: 10, output_tokens: a.out ?? 20 } }));
  }) as never;
  try { return { got: await go(), sent }; } finally { globalThis.fetch = was; }
}
const ASK = { messages: [{ role: "system", content: "Rules." }, { role: "user", content: "Do it." }], response_format: { type: "json_schema", json_schema: { type: "object", required: ["a"] } }, max_tokens: 500 };

test("ACCEPTANCE: a Claude model is asked of Claude, on the person's key, and never of Workers AI; a Workers AI one still goes there", async () => {
  const raw = new DatabaseSync(":memory:"); schema(raw);
  const asked: string[] = [], env = { AI: workers(asked), OWN_ANTHROPIC_KEY: KEY, DB: fakeD1(raw) as never, ACCOUNT_ID: "u1" };
  const { got, sent } = await withClaude([{ text: '{"a":1}' }], () => runRead(env as never, "expand", "claude-opus-5-5", ASK));
  assert.deepEqual([asked, sent.length, sent[0].url, sent[0].key], [[], 1, "https://api.anthropic.com/v1/messages", KEY]);
  assert.equal(sent[0].body.model, "claude-opus-5-5");
  assert.deepEqual([sent[0].body.max_tokens, sent[0].body.messages], [500, [{ role: "user", content: "Do it." }]]);
  assert.ok(sent[0].body.system[0].text.startsWith("Rules.") && sent[0].body.system[0].text.includes('"required":["a"]'));
  assert.equal(assistantText(got), '{"a":1}');
  /* Once on the ledger, as the person's. */
  assert.deepEqual((raw.prepare("SELECT work, model, provider, paid_by FROM model_calls").all() as any[]).map((r) => ({ ...r })), [{ work: "expand", model: "claude-opus-5-5", provider: "anthropic", paid_by: "user" }]);
  await runRead(env as never, "scan", "@cf/zai-org/glm-5.3", ASK);
  assert.deepEqual(asked, ["@cf/zai-org/glm-5.3"]);
  assert.equal((raw.prepare("SELECT paid_by FROM model_calls WHERE work = 'scan'").get() as any).paid_by, "us");
});

test("a sentence round the object is taken off; an answer that isn't an object is handed on as it came; one that ran out of room is asked once more with double", async () => {
  const env = { AI: workers(), OWN_ANTHROPIC_KEY: KEY };
  const read = (t: string) => withClaude([{ text: t }], () => runRead(env as never, "x", "claude-opus-5-5", ASK)).then((r) => assistantText(r.got));
  assert.equal(await read('Here you go:\n```json\n{"a":{"b":2}}\n```\nHope it helps.'), '{"a":{"b":2}}');
  assert.equal(await read("No {really} not."), "No {really} not.");
  assert.equal(await read("Nothing."), "Nothing.");
  const twice = await withClaude([{ text: '{"a":', out: 500 }, { text: '{"a":1}', out: 40 }], () => runRead(env as never, "x", "claude-opus-5-5", ASK));
  assert.deepEqual([twice.sent.map((s) => s.body.max_tokens), assistantText(twice.got), cutOff(twice.got)], [[500, 1000], '{"a":1}', false]);
});

test("ACCEPTANCE: Scout's reading and his searches work on an account with its own key", async () => {
  const env = { AI: workers(), OWN_ANTHROPIC_KEY: KEY } as never;
  assert.equal(resolveModel("reason", env, "upgrade").provider, "anthropic", "which is what the key buys");
  const beats = [{ id: "f:s2:3", role: "context" as never, behaviour: "Wernher von Braun explaining his rocket on Disney\u2019s Man in Space, 1955" }];
  const { got } = await withClaude([{ text: JSON.stringify({ queries: [{ beat_id: "f:s2:3", family: "direct", query: "von Braun Man in Space 1955 rocket", hyde: "" }] }) }], () => expandQueries(env, { subject: "The moon child", beats, vocabulary: [], alreadyTried: [] } as never));
  assert.ok(got.queries.some((q) => q.family === "direct" && q.query.includes("Man in Space")), JSON.stringify(got));
  /* The plan's own second ask carries what was answered, quoted back in one turn: Claude is never sent an answer of its own to go on from. */
  const { sent } = await withClaude([{ text: '{"beats":[]}' }], () => decompose(env, { claim: "x", brief: "x" } as never).catch(() => null));
  assert.ok(sent.length >= 1 && sent.every((s) => s.body.messages.length === 1 && s.body.messages[0].role === "user"));
  const turn = await withClaude([{ text: "{}" }], () => runRead({ AI: workers(), OWN_ANTHROPIC_KEY: KEY } as never, "decompose", "claude-opus-5-5", { messages: [{ role: "system", content: "S" }, { role: "user", content: "One." }, { role: "assistant", content: "Two." }, { role: "user", content: "Three." }], max_tokens: 10 }));
  assert.deepEqual(turn.sent[0].body.messages, [{ role: "user", content: "One.\n\nYou answered:\nTwo.\n\nThree." }]);
  /* Everything else that reads through here can be handed a Claude model too. */
  for (const c of ["direct", "arrange"] as const) assert.ok(resolveFor(c, env).id.startsWith("claude-"), c);
});

test("ACCEPTANCE: when a Scout job fails, however it fails, its run has failed at once; a run that finished, or whose job is still going, is left alone", async () => {
  const open = async () => { const raw = new DatabaseSync(":memory:"); schema(raw); const db = fakeD1(raw) as unknown as D1Database; return { raw, db, status: (id: string) => ({ ...(raw.prepare("SELECT status, finished_at FROM scout_runs WHERE id = ?").get(id) as any) }) }; };
  const w = await open();
  const send = async () => { const run = await createRun(w.db, { projectId: "p1", trigger: "fill", brief: "x" }); const job = await createJob(w.db, { user_id: "u1", type: "scout", ref_id: run }); return { run, job: job.id }; };
  const a = await send(), b = await send(), c = await send();
  w.raw.prepare("UPDATE scout_runs SET status = 'done', finished_at = 5 WHERE id = ?").run(c.run);
  await failJob(w.db, a.job, "That didn't finish: 5007");
  assert.equal(w.status(a.run).status, "failed");
  assert.ok(w.status(a.run).finished_at > 0);
  assert.notEqual(w.status(b.run).status, "failed");
  await failJob(w.db, c.job, "late");
  assert.deepEqual(w.status(c.run), { status: "done", finished_at: 5 });
  /* A job nobody closed out is taken for dead by the reaper, and its run with it. */
  w.raw.prepare("UPDATE jobs SET created_at = 1, started_at = 1 WHERE id = ?").run(b.job);
  await reapStaleJobs(w.db, "u1");
  assert.equal(w.status(b.run).status, "failed");
  /* And where the run can't be marked, the job is still closed out, and it is written down. */
  const x = await open(), run = await createRun(x.db, { projectId: "p1", trigger: "fill", brief: "x" }), job = await createJob(x.db, { user_id: "u1", type: "scout", ref_id: run });
  x.raw.prepare("DROP TABLE scout_runs").run();
  await failJob(x.db, job.id, "died");
  assert.equal((x.raw.prepare("SELECT state FROM jobs WHERE id = ?").get(job.id) as any).state, "failed");
  assert.equal((x.raw.prepare("SELECT COUNT(*) AS n FROM site_errors WHERE where_ = 'scout run left open'").get() as any).n, 1);
});
