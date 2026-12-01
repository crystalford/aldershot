/**
 * SKETCH, ON THE LIVE SITE — the failure of 1 Dec 2026, pinned.
 *
 * Every shot sent to Sketch came back "picked a design he doesn't draw:
 * undefined" or "wasn't a drawing". The model thinks before it answers and
 * the thinking is spent from the answer's budget; the call gave it 800
 * tokens, so the answer never arrived or arrived in half. Then each cut-off
 * answer was kept by the call cache, so "Fill again" was answered from the
 * store and failed the same way for ever.
 *
 * Three guarantees: the call has room for the thinking and asks once more
 * with twice the room when it is still cut off; an answer that was cut off
 * is never kept; and what the person is told is what happened — never a
 * design called "undefined".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fakeD1 } from "./helpers/fake-d1.ts";
import { chooseDrawing, DRAW_ROOM, DRAW_VERSION, jsonIn, readDrawing, type ShotBrief } from "../src/sketch-draw.ts";

const brief: ShotBrief = { what: "A timeline draws itself: 1955 broadcast → 1958 NASA → 1961 first American in space", line: "It started on television.", scene: "Before NASA, there was Disney" };
const GOOD = { design: "timeline", fields: [{ field: "items", text: "1955: broadcast\n1958: NASA" }] };
/** The model's answer as the provider returns it: thinking, then the answer, and what it spent. */
const reply = (content: string, spent: number) => ({ choices: [{ message: { content, reasoning_content: "Let me think about which design fits…" } }], usage: { prompt_tokens: 400, completion_tokens: spent } });

function world(answers: Array<(room: number) => unknown>) {
  const d = new DatabaseSync(":memory:");
  /* The two tables a routed call touches: the pool's health and the call cache. */
  const sql = readFileSync(join(import.meta.dirname, "..", "migrations", "schema.sql"), "utf8");
  for (const t of ["pool_health", "call_cache"]) {
    const ddl = sql.split(";").find((x) => new RegExp(`create table if not exists ${t}\\s*\\(`, "i").test(x));
    assert.ok(ddl, `migrations/schema.sql has no ${t}`);
    d.exec(ddl + ";");
  }
  const rooms: number[] = [];
  const env = {
    DB: fakeD1(d),
    AI: { run: async (_m: string, input: { max_tokens: number }) => { rooms.push(input.max_tokens); return answers[Math.min(rooms.length, answers.length) - 1](input.max_tokens); } },
  } as never;
  return { env, rooms };
}

test("what came back on the live site is said for what it was, never as a design called undefined", () => {
  /* The thinking used the whole budget: no answer at all. */
  const none = readDrawing(reply("", 800), brief);
  assert.deepEqual(none, { why: "Sketch came back with no answer." });
  /* Cut off part-way through the answer. */
  assert.deepEqual(readDrawing(reply('{"design":"timeline","fields":[{"field":"items","te', 800), brief), { why: "Sketch's answer wasn't a drawing." });
  /* An object with no design in it. */
  assert.deepEqual(readDrawing(reply('{"fields":[]}', 50), brief), { why: "Sketch's answer didn't say which design." });
  for (const r of [none, readDrawing({}, brief), readDrawing(null, brief), readDrawing({ response: null }, brief)]) assert.doesNotMatch(JSON.stringify(r), /undefined/);
  /* A design that isn't his is still named. */
  assert.deepEqual(readDrawing(reply('{"design":"hologram","fields":[]}', 50), brief), { why: "Sketch picked a design he doesn't draw: hologram." });
});

test("the answer is found wherever the model put it: alone, fenced, in a sentence, or already parsed", () => {
  const json = JSON.stringify(GOOD);
  for (const shape of [reply(json, 90), reply("```json\n" + json + "\n```", 90), reply("Here is the drawing: " + json + " Hope that helps.", 90), { response: json }, { response: GOOD }, GOOD]) {
    const r = readDrawing(shape, brief);
    assert.ok("drawing" in r, JSON.stringify(shape).slice(0, 80));
    assert.equal(r.drawing.design, "timeline");
  }
  assert.equal(jsonIn("no object here"), null);
  assert.equal(jsonIn("[1,2]") === null || Array.isArray(jsonIn("[1,2]")), true);
  assert.deepEqual(jsonIn('x {"a":{"b":1}} y'), { a: { b: 1 } });
});

test("the call has room for the thinking, and asks once more with twice the room when it is still cut off", async () => {
  assert.ok(DRAW_ROOM >= 4000, "an answer of a hundred tokens needs thousands for the thinking before it");
  /* Enough room: one call. */
  const fine = world([() => reply(JSON.stringify(GOOD), 1200)]);
  const a = await chooseDrawing(fine.env, brief);
  assert.ok("drawing" in a);
  assert.deepEqual(fine.rooms, [DRAW_ROOM]);
  /* Cut off, then answered with twice the room. */
  const tight = world([(room) => reply("", room), () => reply(JSON.stringify(GOOD), 7000)]);
  const b = await chooseDrawing(tight.env, { ...brief, what: `${brief.what} (again)` });
  assert.ok("drawing" in b);
  assert.deepEqual(tight.rooms, [DRAW_ROOM, DRAW_ROOM * 2]);
  /* Cut off twice: said, and not asked a third time. */
  const never = world([(room) => reply("", room)]);
  const c = await chooseDrawing(never.env, { ...brief, what: `${brief.what} (never)` });
  assert.deepEqual("why" in c && c.why, "Sketch ran out of room before he finished the drawing.");
  assert.deepEqual(never.rooms, [DRAW_ROOM, DRAW_ROOM * 2]);
  /* An answer that is wrong but whole is not asked again: more room wouldn't change it. */
  const wrong = world([() => reply('{"design":"hologram","fields":[]}', 300)]);
  const e = await chooseDrawing(wrong.env, { ...brief, what: `${brief.what} (wrong)` });
  assert.ok("why" in e && /hologram/.test(e.why));
  assert.deepEqual(wrong.rooms, [DRAW_ROOM]);
});

test("an answer that was cut off is never kept: asking again really asks again", async () => {
  /* The same shot, twice. First cut off both times; the second Fill must reach the model, not the store. */
  let good = false;
  const w = world([(room) => (good ? reply(JSON.stringify(GOOD), 900) : reply("", room))]);
  const first = await chooseDrawing(w.env, brief);
  assert.ok("why" in first);
  good = true;
  const again = await chooseDrawing(w.env, brief);
  assert.ok("drawing" in again, "the second ask was answered by the model");
  assert.equal(w.rooms.length, 3, "two cut-off calls, then one real one");
  /* And a whole answer IS kept: the same shot a third time asks nobody. */
  const third = await chooseDrawing(w.env, brief);
  assert.ok("drawing" in third);
  assert.equal(w.rooms.length, 3);
  assert.notEqual(DRAW_VERSION, "draw-1", "the first version's stored cut-off answers are left behind");
});
