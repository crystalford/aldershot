/**
 * THE NEXT PART OF A FILM (src/film-script.ts, `addToPlan`), and FULL SCREEN
 * (src/ui/pages/film-player.ts).
 *
 * In the person's terms: more of the essay is pasted into the film it
 * belongs to and comes after what is there, which doesn't change; and the
 * film plays big, with its sound, without exporting it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { addToPlan, ROOM_IN_S, ROOM_OUT_S, scriptToPlan, ScriptError } from "../src/film-script.ts";
import { addToFilm, editShot, filmNow, getFilmPlan, openSampleScene } from "../src/film-store.ts";
import { ADD_PART, renderAddPart, renderFilm } from "../src/ui/pages/film.ts";
import { shotsNow } from "../src/film-player.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const base = () => scriptToPlan({ title: "Moon", script: "# One\n\nThe first part says this much about it." });

test("a part goes after what is there, in the last act, named by its heading; what is there is the same to the letter", () => {
  const was = base(), { plan, added } = addToPlan(was, "# The novel\n\nHe wrote a novel. Nobody would publish it.");
  assert.deepEqual([plan.sections.slice(0, 1), plan.acts, plan.claim], [was.sections, was.acts, was.claim]);
  assert.deepEqual([added, plan.sections[1].id, plan.sections[1].title, plan.sections[1].act], [["s2"], "s2", "The novel", 0]);
  assert.deepEqual([plan.sections[1].blocks.at(0)!, plan.sections[1].blocks.at(-1)!].map((b) => [b.sound.mode, b.dur]), [["breathe", ROOM_IN_S], ["breathe", ROOM_OUT_S]], "with room to arrive and to go");
  /* One that says what is seen gets no empty shots, and its clips stay on the shots they were written under. */
  const V = "https://www.youtube.com/watch?v=aaaaaaaaaaa", clips = addToPlan(was, `# On the door\n\n"Get out."\n[clip: The owner | ${V} | 0:10-0:14 | A | free | own sound]\n\n[quiet: The street | ${V} | 0:20-0:24 | A | free]\n[stutter]`);
  assert.ok(clips.plan.sections.at(-1)!.blocks.every((b) => b.sound.text !== "The picture comes up" && b.sound.text !== "It holds, and goes"));
  assert.equal(clips.plan.sections.at(-1)!.blocks.length, 2);
  assert.deepEqual(clips.links.map((l) => [l.section, l.i, l.link.atS]), [[clips.added[0], 0, 10], [clips.added[0], 1, 20]]);
  assert.deepEqual(clips.over.map((o) => o.i), [1]);
  const twice = addToPlan(plan, "# Three\n\nWords here.\n\n# Four\n\nMore words here.");
  assert.deepEqual(twice.added, ["s3", "s4"]);
  const acts = addToPlan(plan, "Act 2: The machine\n\nThe act has words.");
  assert.deepEqual([acts.plan.acts, acts.plan.sections.at(-1)!.act], [["Moon", "The machine"], 1]);
  assert.deepEqual(addToPlan({ ...was, sections: [{ ...was.sections[0], id: "s7" }] }, "Words.").added, ["s8"], "never an id that is taken");
  assert.throws(() => addToPlan(was, "  "), ScriptError);
  assert.throws(() => addToPlan(was, "It cost [check: how much]."), /check: how much/);
});

test("ACCEPTANCE: added to a film that has a scene, a changed shot and its music: all of it stands, the new part follows it, and the scene's music no longer goes round alone", async () => {
  const raw = new DatabaseSync(":memory:"); schema(raw);
  const db = fakeD1(raw) as unknown as D1Database, id = await openSampleScene(db, "u1"), plan = (await getFilmPlan(db, id))!;
  await editShot(db, id, plan, { section: "s1", i: 2 }, { line: "People hear that and start explaining it to me." });
  const before = await filmNow(db, id, (await getFilmPlan(db, id))!);
  assert.deepEqual(await addToFilm(db, id, "# The novel\n\nIn 1947 he wrote a novel. Nobody would publish it."), ["s2"]);
  const now = await filmNow(db, id, (await getFilmPlan(db, id))!);
  assert.deepEqual([now.film.sections[0], now.rules, now.scenes, now.film.problems], [before.film.sections[0], before.rules, before.scenes, []]);
  const shots = shotsNow(now);
  assert.ok(shots[0].stage, shots[0].label);
  assert.deepEqual([shots.at(-1)!.section, shots.at(-1)!.startS >= before.film.totalS], ["s2", true]);
  await assert.rejects(addToFilm(db, id, ""), ScriptError);
  assert.equal((await getFilmPlan(db, id))!.sections.length, 2, "and nothing is written when it can't be laid out");
  assert.deepEqual(await addToFilm(db, "no such film", "Words."), []);
});

test("the page has the box; words that can't be laid out come back in it with why; the route is the owner's of the film", () => {
  const html = renderFilm({ projectId: "p1", title: "t", plan: base(), rules: [] } as never);
  assert.ok(html.includes(ADD_PART) && html.includes('action="/p/p1/film/add"') && html.includes('id="s1"'));
  const back = renderAddPart({ projectId: "p1", title: "T", script: "It cost <b>", problem: "Why." });
  assert.ok(back.includes("It cost &lt;b&gt;</textarea>") && back.includes("Why.") && back.includes("<details class=\"film-add\" open"));
  const src = readFileSync(new URL("../src/index.ts", import.meta.url).pathname, "utf8"), r = src.slice(src.indexOf('app.post("/p/:id/film/add"'), src.indexOf("/** A section made a scene"));
  assert.ok(r.includes("await requireUser(c)") && r.includes('getProject(c.env.DB, c.req.param("id") ?? "", user.id)') && r.includes("e.message") && r.includes("422"));
});
