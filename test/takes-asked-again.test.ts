/** A recording nobody lined up with its line is asked for again, or its shot stays the length it was planned with and the voice is cut off. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { askTakes } from "../src/film-take-run.ts";
import type { FilmTake } from "../src/film-takes.ts";
import type { JobMessage } from "../src/queue.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const MIN = 60_000;
const take = (id: string, i: number, over: Partial<FilmTake> = {}): FilmTake => ({ id, ref: { section: "s1", i }, r2Key: id, durMs: null, at: 1, verdict: null, reason: null, measuredMs: null, ...over });
const world = () => {
  const raw = new DatabaseSync(":memory:"); schema(raw);
  const sent: string[] = [], T = Date.now();
  const ask = async (takes: FilmTake[], min = 0) => { sent.length = 0; await askTakes(fakeD1(raw) as unknown as D1Database, async (m: JobMessage) => { sent.push((m as { takeId: string }).takeId); }, "u1", takes, T + min * MIN); return [...sent]; };
  return { raw, ask };
};

test("only the newest take of a line, and only one that hasn't been lined up", async () => {
  const { ask } = world();
  assert.deepEqual(await ask([take("old", 0), take("new", 0), take("done", 1, { verdict: "matches" }), take("other", 2, { verdict: "different" as FilmTake["verdict"] }), take("theirs", 3, { voice: { who: "x" } as unknown as FilmTake["voice"] })]), ["new"]);
});

test("not while it is being done, again a while after it failed, and not for ever", async () => {
  const { raw, ask } = world(), t = [take("a", 0)];
  assert.deepEqual(await ask(t), ["a"]);
  assert.deepEqual(await ask(t, 10), [], "still going");
  assert.deepEqual(await ask(t, 30), ["a"], "never came back");
  const fail = (): void => void raw.exec("UPDATE jobs SET state = 'failed', finished_at = created_at");
  fail();
  assert.deepEqual(await ask(t, 1), [], "only just failed");
  for (let n = 2; n < 6; n++) { assert.deepEqual(await ask(t, 10), ["a"]); fail(); }
  assert.deepEqual(await ask(t, 1000), [], "six is enough");
});
