/**
 * WHAT CLAUDE CHANGED, AS ONE SET (src/film-set.ts, decision 212).
 *
 * In the person's terms: a chat has changed my film while I was out. The page
 * says how many things are different and what they are, and goes on saying it
 * until I keep it or put it all back; and putting it back gives me the film I
 * had, its settings too.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import { answerSet, openSet, setNow } from "../src/film-set.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { watchFilm } from "../src/film-watch.ts";
import { getWide, setWide } from "../src/film-wide.ts";
import { getProject } from "../src/projects.ts";
import { setBar } from "../src/ui/pages/film-watch.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const SITE = "https://aldershot.io", SCRIPT = "# The plough\n\nThe grass held the soil for ten thousand years.\n\nThen the ploughs came.\n\n# After\n\nSome of them went west.";
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, s = connectServer(db, "u1", "g1", SITE);
  await s.call("start_film", { title: "The plough", script: SCRIPT });
  const id = (raw.prepare("SELECT project_id AS id FROM film_plans").get() as { id: string }).id;
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), mark = async () => watchFilm(await now()).mark!;
  const project = (await getProject(db, id, "u1"))!, sets = () => raw.prepare("SELECT how, settled_at IS NULL AS open FROM film_sets ORDER BY rowid").all() as Array<{ how: string | null; open: number }>;
  return { raw, db, s, id, now, mark, project, sets, set: async () => setNow(db, id, await now()) };
}
const plough = { shot: 2, starts: "Then the ploughs", text: "Then the big ploughs came." };

test("ACCEPTANCE: several calls from a chat are one set, from the film as it was before the first; making a film, reading one and a call that did nothing start none", async () => {
  const w = await world(), was = await w.mark();
  assert.equal(await w.set(), null, "a video a chat made has nothing to put back");
  for (const [t, a] of [["get_film", {}], ["film_style", {}], ["change_film_style", { switches: { captions: false } }], ["change_film_style", { switches: { read: false } }], ["change_shot", { ...plough, starts: "Nothing like it" }]] as const) await w.s.call(t, { film_id: w.id, ...a });
  assert.deepEqual(w.sets(), []);

  await w.s.call("change_film_style", { film_id: w.id, switches: { captions: true }, generated_look: "photo", finish: "cold" });
  await w.s.call("change_shot", { film_id: w.id, ...plough });
  assert.equal(w.sets().length, 1);
  const set = (await w.set())!;
  assert.deepEqual([set.n, (await openSet(w.db, w.id))!.film.mark], [4, was]);
  assert.deepEqual(set.says, ["Puts the cold finish on the video", "Captions are on for every spoken line", "Generated pictures are photoreal", "Says it another way: “Then the big ploughs came.”"]);
  assert.match(((await w.s.call("get_film", { film_id: w.id })).content[0] as { text: string }).text, /4 things changed from a chat are waiting on the film's page/);

  /* Another person's chat opens nothing on it. */
  await connectServer(w.db, "u2", "g2", SITE).call("change_film_style", { film_id: w.id, switches: { captions: false } });
  assert.equal((await w.set())!.n, 4);
});

test("ACCEPTANCE: putting it all back is the film he had, settings and words, and the set is answered; the next change is a new one", async () => {
  const w = await world();
  await setWide(w.db, w.id, "house", false);
  const was = await w.mark(), wide = await getWide(w.db, w.id);
  await w.s.call("change_film_style", { film_id: w.id, switches: { captions: true, score: false, pace: false, credits: false }, finish: "cold", generated_look: "clay", running_count: "Rain", scene_words: "slow" });
  await w.s.call("change_film_style", { film_id: w.id, switches: { pace: true }, room: "tight" });
  await w.s.call("change_shot", { film_id: w.id, ...plough });
  const set = (await w.set())!;
  assert.equal(await answerSet(w.db, w.project, set.id, set.mark, "back"), "done");
  assert.deepEqual(await getWide(w.db, w.id), wide, "every setting as it was, the house look he had off among them");
  assert.equal(await w.mark(), was);
  assert.equal(await w.set(), null);
  assert.deepEqual(w.sets().map((x) => x.how), ["back"]);
  await w.s.call("change_shot", { film_id: w.id, ...plough });
  assert.deepEqual([w.sets().length, (await w.set())!.n], [2, 1]);
});

test("ACCEPTANCE: kept, it is over and the film stays as it is; an answer about a film that has changed since, or about another set, does nothing", async () => {
  const w = await world();
  await w.s.call("change_film_style", { film_id: w.id, switches: { captions: true } });
  const early = (await w.set())!;
  await w.s.call("change_shot", { film_id: w.id, ...plough });
  for (const how of ["keep", "back"] as const) assert.equal(await answerSet(w.db, w.project, early.id, early.mark, how), "moved", how);
  const set = (await w.set())!, mark = await w.mark();
  assert.equal(await answerSet(w.db, w.project, "another", set.mark, "keep"), "moved");
  assert.equal((await w.set())!.n, 2);
  assert.equal(await answerSet(w.db, w.project, set.id, set.mark, "keep"), "done");
  assert.deepEqual([await w.set(), await w.mark(), w.sets().map((x) => x.how)], [null, mark, ["kept"]]);
  assert.equal(await answerSet(w.db, w.project, set.id, set.mark, "back"), "moved", "an old page can't put back what was kept");
});

test("a set there is nothing left of settles itself, so his own next edit isn't said to be Claude's", async () => {
  const w = await world();
  await w.s.call("change_film_style", { film_id: w.id, switches: { captions: true } });
  await w.s.call("change_film_style", { film_id: w.id, switches: { captions: false } });
  assert.equal(await w.set(), null);
  await setWide(w.db, w.id, "captions", true);
  assert.equal(await w.set(), null);
  assert.deepEqual(w.sets().map((x) => x.how), ["none"]);
});

test("the page says how many, the first few and how many more, with the three presses; nothing where there is no set; words from a film are words", () => {
  const s = { id: "s1", at: 1, n: 6, says: ["A", "B", "<b>C</b>", "D"], mark: "m1" }, html = setBar("p1", s);
  assert.match(html, /Claude changed 6 things[\s\S]*<li>A<\/li>[\s\S]*&lt;b&gt;C[\s\S]*And 2 more[\s\S]*See what changed[\s\S]*Keep it[\s\S]*Put it all back/);
  assert.match(html, /action="\/p\/p1\/film\/set"[\s\S]*name="id" value="s1"[\s\S]*name="mark" value="m1"/);
  assert.ok(!/role="alert"/.test(html) && /role="alert"/.test(setBar("p1", s, true)));
  assert.match(setBar("p1", { ...s, n: 1, says: ["A"] }), /Claude changed one thing/);
  assert.equal(setBar("p1", null), "");
});
