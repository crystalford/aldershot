/**
 * The director (src/film-director.ts): one pass over the whole script that
 * decides what is on screen for every untouched shot, held to rules after.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { createFilmFromScript, editShot, filmNow, getFilmPlan } from "../src/film-store.ts";
import { DEPICT_EVERY, FIND_EVERY, WORDS_MAX, quotesBacked, readStage, rhythm, shotEdit, stageShots, stageSays, stageSystem, type StageShot, type Show } from "../src/film-director.ts";
import { runStage } from "../src/film-direct-run.ts";
import { renderFilm, DIRECT_PRESS, DIRECTING } from "../src/ui/pages/film.ts";
import { CAPABILITIES } from "../src/models.ts";
import { setBudget } from "../src/film-budget.ts";

const SCRIPT = [
  "# The launch",
  "On the fourth of October a ball of aluminium went up from Baikonur. It beeped.",
  "It beeped and the world listened.",
  "# The reply",
  "Newspapers ran the story the next morning under enormous headlines.",
  "Engineers in America were told to catch up. They did, in four months.",
].join("\n\n");

function fresh() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  raw.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@b.c', 1)").run();
  return { raw, db: fakeD1(raw) as unknown as D1Database };
}

const shot = (id: string, section: string, line: string, ask = true): StageShot => ({ id, ref: { section, i: Number(id.slice(1)) }, scene: section, line, ask });

test("every shot of a pasted script is untouched, and a shot the person changed is theirs", async () => {
  const { db } = fresh();
  const id = await createFilmFromScript(db, "u1", { title: "Sputnik", script: SCRIPT });
  const plan = (await getFilmPlan(db, id))!;
  let shots = stageShots((await filmNow(db, id, plan)).film);
  assert.ok(shots.length >= 4);
  assert.ok(shots.every((s) => s.ask), "a script's shots all start as “A drawing for …”");
  assert.deepEqual(shots.map((s) => s.id), shots.map((_, i) => `r${i + 1}`));

  await editShot(db, id, plan, shots[1].ref, { kind: "sketch", what: "My own drawing of a beeping ball" });
  /* The plan as it stands now carries the edit (getFilmPlan applies the shot rules). */
  const edited = (await getFilmPlan(db, id))!;
  shots = stageShots((await filmNow(db, id, edited)).film);
  assert.equal(shots[1].ask, false, "changed by the person: left alone");
  assert.equal(shots.filter((s) => s.ask).length, shots.length - 1);
});

test("the answer is read closed: unknown, repeated, empty, quoted out of thin air, or a shot not asked about, and it's dropped", () => {
  const asked = [shot("r1", "a", "It beeped and the world listened."), shot("r2", "a", "Newspapers ran enormous headlines."), shot("r3", "b", "Context", false)];
  const answer = JSON.stringify({
    shots: [
      { shot: "r1", show: "words", what: "The line, big." },
      { shot: "r1", show: "draw", what: "Again" },
      { shot: "r2", show: "draw", what: "A headline reading “Russians launch a moon into the sky tonight”" },
      { shot: "r3", show: "find", what: "Something" },
      { shot: "r9", show: "draw", what: "Nowhere" },
      { shot: "r2", show: "film", what: "Not a show" },
    ],
  });
  const out = readStage({ response: "```json\n" + answer + "\n```" }, asked);
  assert.deepEqual([...out.directed], [["r1", { show: "words", what: "The line, big." }]]);
  assert.equal(out.dropped, 5);
  assert.ok(quotesBacked("A headline: “ran enormous headlines”", "Newspapers ran enormous headlines."));
  assert.ok(!quotesBacked("A post saying “we will beat them by spring”", "Engineers were told to catch up."));
  assert.ok(quotesBacked("A drawing of a beeping ball, no quote in it", "anything"));
});

test("the rules on top: words short, once a section, never twice running; a depiction only where allowed and at most one in four; something to find at most one in three", () => {
  const long = "word ".repeat(WORDS_MAX + 1).trim();
  const shots = [shot("r1", "a", "Short line one."), shot("r2", "a", "Short line two."), shot("r3", "a", long), shot("r4", "b", "Short."), shot("r5", "b", "Short too.")];
  const pick = (shows: Show[]) => new Map(shots.map((s, i) => [s.id, { show: shows[i], what: `What ${i}` }]));
  assert.deepEqual(rhythm(shots, pick(["words", "words", "words", "words", "words"]), { depict: true }).map((d) => d.show), ["words", "draw", "draw", "words", "draw"]);
  assert.deepEqual(rhythm(shots, pick(["depict", "depict", "draw", "draw", "depict"]), { depict: false }).map((d) => d.show), ["draw", "draw", "draw", "draw", "draw"]);
  const many = Array.from({ length: 12 }, (_, i) => shot(`r${i + 1}`, `s${i}`, "A line."));
  const all = (show: Show) => rhythm(many, new Map(many.map((s) => [s.id, { show, what: "x" }])), { depict: true });
  assert.equal(all("depict").filter((d) => d.show === "depict").length, Math.ceil(12 / DEPICT_EVERY));
  assert.equal(all("find").filter((d) => d.show === "find").length, Math.ceil(12 / FIND_EVERY));
  assert.deepEqual(all("find").slice(0, 4).map((d) => d.show), ["find", "draw", "draw", "find"], "spread, not bunched");
  /* Each rule on its own. */
  const alone = [shot("r1", "x", long), shot("r2", "y", "Short."), shot("r3", "y", "Something between."), shot("r4", "y", "Short again.")];
  assert.deepEqual(
    rhythm(alone, new Map([["r1", { show: "words" as Show, what: "x" }], ["r2", { show: "words" as Show, what: "x" }], ["r3", { show: "draw" as Show, what: "x" }], ["r4", { show: "words" as Show, what: "x" }]]), { depict: true }).map((d) => d.show),
    ["draw", "words", "draw", "draw"],
    "a long line is never its own picture; a second in the same section isn't either, even apart",
  );
  /* A shot the model wasn't asked about, or didn't answer for, isn't directed. */
  assert.deepEqual(rhythm(shots, new Map([["r2", { show: "draw" as Show, what: "x" }]]), { depict: true }).map((d) => d.ref.i), [2]);
});

test("each decision is written the way the shot's page writes it", () => {
  const ref = { section: "a", i: 0 };
  assert.deepEqual(shotEdit({ ref, show: "draw", what: "A map" }), { kind: "sketch", what: "A map" });
  assert.deepEqual(shotEdit({ ref, show: "find", what: "The launch" }), { kind: "wanted", what: "The launch" });
  assert.deepEqual(shotEdit({ ref, show: "depict", what: "A dark steppe" }), { kind: "gen", what: "A dark steppe" });
  assert.deepEqual(shotEdit({ ref, show: "words", what: "The line" }), { kind: "sketch", what: "The line", device: "kinetic" });
  assert.match(stageSystem(false), /depict: not available/);
  assert.doesNotMatch(stageSystem(true), /not available/);
  assert.equal(CAPABILITIES.stage.temperature, 0);
});

test("ACCEPTANCE: directing a pasted script writes a rule a shot, says so in the conversation, and a second press has nothing left", async () => {
  const { db, raw } = fresh();
  const id = await createFilmFromScript(db, "u1", { title: "Sputnik", script: SCRIPT });
  const plan = (await getFilmPlan(db, id))!;
  const before = stageShots((await filmNow(db, id, plan)).film);
  /* A budget that allows spending is not enough: nobody here can make a picture. */
  await setBudget(db, id, "little");
  const told: string[] = [];
  const ask = async (system: string, user: string) => {
    told.push(user);
    assert.match(system, /depict: not available/, "a film with no maker and no budget is offered no depiction");
    const shows: Show[] = ["find", "words", "draw", "depict", "draw", "draw", "draw"];
    return { response: { shots: before.map((s, i) => ({ shot: s.id, show: shows[i % shows.length], what: `Shown for ${s.id}` })) } };
  };
  const env = { DB: db } as never;
  const says = await runStage(env, "u1", id, 10_000, ask);
  assert.equal(told.length, 1, "one part for a short film");
  for (const s of before) assert.ok(told[0].includes(s.line.slice(0, 20)), "the director reads every line");

  const stands = (await getFilmPlan(db, id))!;
  const now = await filmNow(db, id, stands);
  const blocks = now.film.sections.flatMap((s) => s.blocks);
  assert.equal(blocks[0].picture.kind, "wanted");
  assert.equal(blocks[0].picture.what, "Shown for r1");
  assert.equal(blocks[1].device, "kinetic", "a short line shown as words");
  assert.ok(!blocks.some((b) => b.picture.kind === "gen"), "no depiction where the film may not have one");
  assert.ok(stageShots(now.film).every((s) => !s.ask), "nothing left untouched");
  assert.ok((raw.prepare("SELECT COUNT(*) AS n FROM film_rules WHERE project_id = ?").get(id) as { n: number }).n >= before.length);
  assert.match(says, /^Directed \d+ shots: /);
  const talk = raw.prepare("SELECT text FROM film_talk WHERE project_id = ?").all(id) as Array<{ text: string }>;
  assert.deepEqual(talk.map((t) => t.text), [says]);

  assert.equal(await runStage(env, "u1", id, 20_000, async () => assert.fail("nothing to ask")), "Every shot already has its picture decided, so there was nothing to direct.");
});

test("the button: beside Fill while any shot is untouched, saying so while it works, and gone when nothing's left", async () => {
  const { db } = fresh();
  const id = await createFilmFromScript(db, "u1", { title: "Sputnik", script: SCRIPT });
  const plan = (await getFilmPlan(db, id))!;
  const now = await filmNow(db, id, plan);
  const page = (stage?: { running: boolean; failed: string | null }) => renderFilm({ projectId: id, title: "t", plan, rules: now.rules, stage });
  assert.match(page(), new RegExp(`<form id="direct" method="post" action="/p/${id}/film/direct"[\\s\\S]*?>${DIRECT_PRESS}</button>`));
  assert.ok(page({ running: true, failed: null }).includes(DIRECTING));
  assert.doesNotMatch(page({ running: true, failed: null }), /action="\/p\/[^/]+\/film\/direct"/);
  assert.ok(page({ running: false, failed: "Directing stopped before it finished. Press it again." }).includes("Press it again."));
  assert.equal(stageSays([], 0), "Every shot already has its picture decided, so there was nothing to direct.");
  /* Once every shot is decided, the button goes. */
  await runStage({ DB: db } as never, "u1", id, 30_000, async () => ({ response: { shots: stageShots(now.film).map((s) => ({ shot: s.id, show: "draw", what: "A graphic" })) } }));
  const stands = (await getFilmPlan(db, id))!;
  assert.doesNotMatch(renderFilm({ projectId: id, title: "t", plan: stands, rules: (await filmNow(db, id, stands)).rules }), new RegExp(`action="/p/${id}/film/direct"`));
});
