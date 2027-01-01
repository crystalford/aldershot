/** WATCHED THROUGH, AND TALKED BACK TO (decision 220): what a rule can read is done on the shot it was said on, though one before it was taken out; the rest waits for Claude with its shot; nothing is dropped. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import { changeOver } from "../src/film-over-change.ts";
import { readRemarks, remarksSay, takeRemarks } from "../src/film-remarks.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { filmScript } from "../src/film-write.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, s = connectServer(db, "u1", "g1", "https://aldershot.test");
  await s.call("start_film", { title: "One", script: "# One\n\nThe first line.\n\nThe second line.\n\nThe third line.\n\nThe fourth line." });
  const id = (raw.prepare("SELECT project_id AS id FROM film_plans").get() as { id: string }).id, now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), sec = (await now()).film.sections[0].id;
  return { db, s, id, sec, now, take: (said: Array<[number, string]>) => takeRemarks(db, "u1", { id, title: "One" }, said.map(([i, text]) => ({ at: `${sec}:${i}`, s: i, text }))), script: async () => filmScript(await now()) };
}

test("ACCEPTANCE: said in a row while it plays, each lands on the shot it was said on, and a chat is given the rest with its shot", async () => {
  const w = await world(), got = await w.take([[0, "take this out"], [2, "let it land"], [3, "this one feels cold, I want it warmer"]]);
  assert.deepEqual([got.done, got.kept], [2, 1]);
  assert.match(await w.script(), /^# One\n\nThe second line\.\n\nThe third line\.\n\[let it land\]\n\nThe fourth line\.$/);
  const text = ((await w.s.call("get_film", { film_id: w.id })).content[0] as { text: string }).text;
  assert.match(text, /They have answered 1 question you haven't read/);
  const read = ((await w.s.call("read_answers", { film_id: w.id })).content[0] as { text: string }).text;
  assert.match(read, /this one feels cold, I want it warmer/); assert.match(read, /The fourth line\./); assert.match(read, /Said while watching it through/);
});

test("two things said on one shot are both done on it; one it can't do, or on a shot that is kept, goes to Claude", async () => {
  const w = await world();
  const two = await w.take([[1, "let it land"], [1, "make it black and white"]]);
  assert.equal(two.done, 2, JSON.stringify(two));
  assert.match(await w.script(), /The second line\.\n\[black and white\]\n\[let it land\]/);
  /* Gone back over: the shot it was changed on has moved up since. */
  const b = await world();
  assert.equal((await b.take([[1, "let it land"], [0, "take this out"], [1, "make it black and white"]])).done, 3);
  assert.match(await b.script(), /^# One\n\nThe second line\.\n\[black and white\]\n\[let it land\]\n\nThe third line\./);
  await changeOver(w.db, { id: w.id, title: "One" }, (await getFilmPlan(w.db, w.id))!, { section: w.sec, i: 2 }, { does: "keep", text: "", on: "", k: 0 });
  assert.deepEqual(await w.take([[2, "let it land"]]).then((r) => [r.done, r.kept]), [0, 1]);
});

test("what the page sends is read, and what isn't a remark isn't one; what came of it is a sentence", () => {
  assert.deepEqual(readRemarks([{ at: "s1:0", s: 2, text: "  a \n b " }, { at: "s1", s: 2, text: "x" }, { at: "s1:0", s: -1, text: "x" }, { at: "s1:0", s: 1, text: " " }, null, 4]), [{ at: "s1:0", s: 2, text: "a b" }]);
  assert.deepEqual(readRemarks("x"), []);
  assert.equal(readRemarks(Array.from({ length: 90 }, () => ({ at: "s1:0", s: 1, text: "x" }))).length, 60);
  assert.equal(remarksSay({ done: 1, kept: 2 }), "One thing is done. 2 are kept for Claude, for the next time you talk to it about this video.");
});
