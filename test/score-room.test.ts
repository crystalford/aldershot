/**
 * THE SCORER'S ROOM.
 *
 * In the person's terms: they attach a video, say what to keep, and get a
 * cut. On 11 Dec 2026 the first run, for real, got "no matches — try
 * different words" for a video with three moments in it, because the model
 * spent all 8000 tokens of its room thinking and the answer never arrived.
 * A cut-off answer is asked for once more with twice the room; when nothing
 * can be read of it even then, the pass fails and says why, and never says
 * nothing was found.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { RAN_OUT, SCORE_ROOM, scorePass, setScoreRetryMs } from "../src/score.ts";
import { cutOff, runRead } from "../src/llm.ts";

setScoreRetryMs(1);
const seg = (idx: number, text: string) => ({ id: `s${idx}`, source_id: "S1", idx, start_ms: idx * 10_000, end_ms: idx * 10_000 + 9_000, speaker: null, text, words: null });
const transcript = [seg(0, "So here is what I am trying to work out."), seg(1, "If I leave on Friday, the passport has to arrive by Thursday.")];
const found = (n = 1) => JSON.stringify({ clips: Array.from({ length: n }, (_, k) => ({ start_ms: k * 10_000, end_ms: k * 10_000 + 9_000, why: "the working out", score: 80 })), action: "keep" });
/* A model that answers each ask from a list: what it said, and how many tokens it spent saying it (null: all it was given). */
function model(answers: Array<{ response: string; spent: number | null } | Error>) {
  const asked: number[] = [];
  const env = {
    AI: {
      run: async (_m: string, input: Record<string, unknown>) => {
        const room = Number(input.max_tokens);
        const a = answers[Math.min(asked.length, answers.length - 1)];
        asked.push(room);
        if (a instanceof Error) throw a;
        return { response: a.response, usage: { prompt_tokens: 100, completion_tokens: a.spent ?? room } };
      },
    },
    MODEL_REASON: undefined,
  } as never;
  return { env, asked };
}

test("the scorer has twice the room it had, and an answer that fits is asked for once", async () => {
  assert.equal(SCORE_ROOM, 16000);
  const m = model([{ response: found(), spent: 900 }]);
  const out = await scorePass(m.env, transcript, "keep the parts where I am working something out");
  assert.deepEqual(m.asked, [SCORE_ROOM]);
  assert.deepEqual([out.clips.length, out.tokensIn, out.tokensOut], [1, 100, 900]);
});

test("an answer that spent all its room is asked for once more with twice the room, and the second answer is the one read", async () => {
  const m = model([{ response: '{"clips": [{"start_ms": 0, "end', spent: null }, { response: found(2), spent: 20000 }]);
  const out = await scorePass(m.env, transcript, "keep the parts where I am working something out");
  assert.deepEqual(m.asked, [SCORE_ROOM, SCORE_ROOM * 2]);
  assert.equal(out.clips.length, 2);
});

test("cut off twice with nothing to read: the pass fails and says the model ran out of room — it never says nothing was found", async () => {
  const m = model([{ response: "", spent: null }]);
  await assert.rejects(() => scorePass(m.env, transcript, "keep the parts where I am working something out"), (e: Error) => e.message === RAN_OUT);
  assert.deepEqual(m.asked, [SCORE_ROOM, SCORE_ROOM * 2], "twice, and no more");
  assert.equal(RAN_OUT, "the model ran out of room before it finished its answer");
  /* An answer that fits and finds nothing is nothing found, and is not a failure. */
  const none = model([{ response: JSON.stringify({ clips: [], action: "keep" }), spent: 400 }]);
  assert.equal((await scorePass(none.env, transcript, "keep the parts about the weather")).clips.length, 0);
  /* Nor is a second, roomier answer that finished and found nothing, however much it spent on the way. */
  const thought = model([{ response: "", spent: null }, { response: JSON.stringify({ clips: [], action: "keep" }), spent: SCORE_ROOM + 5000 }]);
  assert.equal((await scorePass(thought.env, transcript, "keep the parts about the weather")).clips.length, 0);
});

test("moments read from a cut-off answer are real and are kept; and when the bigger ask can't be made, the first answer stands", async () => {
  /* Cut off both times, but the second got one whole moment out before it was. */
  const part = model([{ response: "", spent: null }, { response: found(1), spent: null }]);
  assert.equal((await scorePass(part.env, transcript, "keep the working out")).clips.length, 1);
  /* The bigger ask is refused (a model that takes no more room): what the first answer held is kept. */
  const refused = model([{ response: found(1), spent: null }, new Error("max_tokens too large")]);
  const out = await scorePass(refused.env, transcript, "keep the working out");
  assert.deepEqual([refused.asked, out.clips.length, out.tokensOut], [[SCORE_ROOM, SCORE_ROOM * 2], 1, SCORE_ROOM]);
  /* Refused, and the first held nothing: it ran out of room. */
  const empty = model([{ response: "", spent: null }, new Error("max_tokens too large")]);
  await assert.rejects(() => scorePass(empty.env, transcript, "keep the working out"), (e: Error) => e.message === RAN_OUT);
});

// ── the seam every such call goes through ────────────────────────────────

test("runRead: a whole answer is one call; a cut-off one is asked once more with twice the room, both on the ledger, and still cut off it is remembered as that", async () => {
  const calls: Array<Record<string, unknown>> = [];
  const ledger: unknown[] = [];
  const envOf = (answers: Array<{ spent: number | null } | Error>) => ({
    AI: {
      run: async (_m: string, input: Record<string, unknown>) => {
        const a = answers[Math.min(calls.length, answers.length - 1)];
        calls.push(input);
        if (a instanceof Error) throw a;
        return { response: `answer ${calls.length}`, usage: { prompt_tokens: 10, completion_tokens: a.spent ?? Number(input.max_tokens) } };
      },
    },
    DB: { prepare: () => ({ bind: (...v: unknown[]) => ({ run: async () => void ledger.push(v) }) }) },
  }) as never;
  const ask = async (answers: Array<{ spent: number | null } | Error>, input: Record<string, unknown> = { messages: [], max_tokens: 4000, response_format: { type: "json_schema" } }) => {
    calls.length = 0;
    ledger.length = 0;
    const raw = (await runRead(envOf(answers), "plan", "m1", input)) as { response: string };
    return { raw, rooms: calls.map((c) => c.max_tokens), ledger: ledger.length };
  };
  /* Whole: one call, not marked. */
  let r = await ask([{ spent: 300 }]);
  assert.deepEqual([r.raw.response, r.rooms, cutOff(r.raw), r.ledger], ["answer 1", [4000], false, 1]);
  /* Cut off, then whole with twice the room: the second is returned, everything else about the ask unchanged. */
  r = await ask([{ spent: null }, { spent: 5000 }]);
  assert.deepEqual([r.raw.response, r.rooms, cutOff(r.raw), r.ledger], ["answer 2", [4000, 8000], false, 2]);
  assert.deepEqual(calls[1], { messages: [], max_tokens: 8000, response_format: { type: "json_schema" } });
  /* Cut off twice: the second is returned, marked, and nobody is asked a third time. */
  r = await ask([{ spent: null }]);
  assert.deepEqual([r.raw.response, r.rooms, cutOff(r.raw), r.ledger], ["answer 2", [4000, 8000], true, 2]);
  /* The bigger ask can't be made: the first answer is returned, marked. */
  r = await ask([{ spent: null }, new Error("too large")]);
  assert.deepEqual([r.raw.response, r.rooms, cutOff(r.raw)], ["answer 1", [4000, 8000], true]);
  /* A call that names no budget can't be measured, and is asked once. */
  r = await ask([{ spent: 99999 }], { messages: [] });
  assert.deepEqual([r.rooms, cutOff(r.raw)], [[undefined], false]);
  /* The first ask failing is the caller's to hear about, as before. */
  await assert.rejects(() => ask([new Error("busy")]), /busy/);
  /* Only answers this handed back are ever marked. */
  assert.deepEqual([cutOff(null), cutOff("x"), cutOff({})], [false, false, false]);
});

test("a model that didn't answer in time still says so, and one that failed once is asked again as before", async () => {
  const slow = model([new Error("busy"), { response: found(), spent: 500 }]);
  assert.equal((await scorePass(slow.env, transcript, "keep the working out")).clips.length, 1);
  assert.deepEqual(slow.asked, [SCORE_ROOM, SCORE_ROOM]);
  const hung = { AI: { run: () => new Promise(() => {}) }, MODEL_REASON: undefined } as never;
  await assert.rejects(() => scorePass(hung, transcript, "keep the working out", { windowTimeoutMs: 20 }), (e: Error) => e.message === "the model didn't answer in time");
});
