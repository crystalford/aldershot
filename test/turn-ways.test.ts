/**
 * THE WAYS OF CUTTING IT, PLAYED (src/turn-ways.ts, decision 245), in the
 * person's terms: I'm asked which version of a scene I like, I watch each of
 * them where I am, and the one I press is the one I watched.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { connectServer } from "../src/connect-tools.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { filmScript } from "../src/film-write.ts";
import { getProject } from "../src/projects.ts";
import { answerTurn, questionsNow } from "../src/turn-store.ts";
import { sameEnds, waysOf, WAY_MOST_S } from "../src/turn-ways.ts";
import { renderTurn } from "../src/ui/pages/turn.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const U = "https://archive.org/details/plow", clip = (n: string, a: string) => `[clip: ${n} | ${U} | ${a} | Prelinger | public domain]`;
const L = ["It rained that spring.", "The grass held the soil.", "Then the ploughs came.", "The sky went black.", "Some of them went west.", "Nobody came back."];
const SCRIPT = `# Before\n\n${L[0]}\n\n# The storm\n\n${L[1]}\n${clip("Grass", "0:30-0:36")}\n\n${L[2]}\n${clip("Ploughs", "0:40-0:46")}\n\n${L[3]}\n${clip("Sky", "1:10-1:16")}\n\n# After\n\n${L[4]}\n\n${L[5]}`;
async function world(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, s = connectServer(db, "u1", "g1", "https://aldershot.io");
  await s.call("start_film", { title: "The plough", script });
  const id = (raw.prepare("SELECT project_id AS id FROM film_plans").get() as { id: string }).id, project = (await getProject(db, id, "u1"))!, now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  /* A clip that is here and a line that is recorded, on the shots the versions move. */
  const sec = (await now()).film.sections.at(1)?.id ?? "none";
  raw.prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, from_url) VALUES ('c1', ?, ?, 2, 'u/u1/sky.mp4', 'video/mp4', 6000, 0, ?, 70000, 0, ?)").run(id, sec, Date.now() + 5, U);
  raw.prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at, mime) VALUES ('t1', ?, ?, 2, 'u/u1/line.webm', 4200, ?, 'audio/webm')").run(id, sec, Date.now() + 5);
  const ask = async (options: unknown[]) => s.call("ask_person", { film_id: id, question: "Which way should the storm go?", options }) as Promise<{ isError?: boolean; content: Array<{ text: string }> }>;
  const q = async () => (await questionsNow(db, id, await now(), [], new Set()))[0];
  return { raw, db, id, project, now, ask, q, script: async () => filmScript(await now()) };
}
const part = (i: number, c: string, a: string) => `${L[i]}\n${clip(c, a)}`;
/* The sky first, and the grass left out. */
const SKY = { label: "Open on the black sky", recommended: true, changes: [{ shot: 2, starts: "The grass", text: part(3, "Sky", "1:10-1:16") }, { shot: 4, starts: "The sky", text: "" }] };
const SHORT = { label: "Without the grass", says: "One shot fewer.", changes: [{ shot: 2, starts: "The grass", text: "" }] };
const STAY = { label: "Leave it", leave: true };
const words = (w: { shots: Array<{ sound: { text: string } }> }) => w.shots.map((x) => x.sound.text);

test("ACCEPTANCE: each version is the one you get: the same shots, clips, recordings and lengths as after it is pressed, and looking at them changes nothing", async () => {
  const w = await world(), was = await w.script(), rows = () => JSON.stringify(["film_rules", "film_clips", "film_takes", "film_scripts", "film_plans"].map((t) => w.raw.prepare(`SELECT * FROM ${t}`).all()));
  assert.ok(!(await w.ask([SKY, SHORT, STAY])).isError);
  const q = await w.q(), had = rows(), ways = (await waysOf(w.db, w.project, await w.now(), q.options))!;
  assert.equal(rows(), had);
  assert.equal(await w.script(), was);
  assert.deepEqual(words(ways.now), [L[0], L[1], L[2], L[3], L[4]], "from the shot before to the shot after");
  assert.deepEqual(ways.options.map((o) => o && words(o)), [[L[0], L[3], L[2], L[4]], [L[0], L[2], L[3], L[4]], null]);
  for (const o of [ways.now, ways.options[0]!]) {
    assert.equal(o.shots[0].startS, 0);
    const sky = o.shots.find((s) => s.sound.text === L[3])!;
    assert.match(sky.clip!.src, /sky\.mp4/, "the clip came with its line");
    assert.match(JSON.stringify(sky), /line\.webm/, "and so did the recording");
  }
  assert.ok((await answerTurn(w.db, w.project, q, { pick: 0 }))!.did);
  const real = shotsNow(await w.now()).filter((s) => words({ shots: [s] })[0] !== L[5] && s.look !== "credits"), plain = (x: unknown) => JSON.stringify(x, (k, v) => (["section", "startS", "id", "ref"].includes(k) ? undefined : v)).replace(/s\d+:\d+/g, "s");
  assert.equal(plain(ways.options[0]!.shots), plain(real));
});

test("what no version touches isn't played, and a stretch too long to sit through three times is asked in words", async () => {
  assert.deepEqual(sameEnds(["a", "b", "c", "d"], [["a", "x", "c", "d"], ["a", "b", "c", "y", "d"]]), [1, 1]);
  assert.deepEqual(sameEnds(["a", "a"], [["a"]]), [1, 0], "nothing is counted from both ends");
  assert.deepEqual(sameEnds(["a", "b"], [["a", "b"]]), [2, 0]);
  const w = await world(`# One\n\n${Array.from({ length: 40 }, (_, i) => `This is line number ${i} and it goes on for a good while before it stops.`).join("\n\n")}`);
  const now = await w.now(), at = (n: number, text: string) => ({ shot: n, starts: `This is line number ${n - 1}`, text });
  await w.ask([{ label: "Both ends", recommended: true, changes: [at(1, "Short."), at(40, "Short too.")] }, STAY]);
  const q = await w.q();
  assert.ok(now.film.totalS > WAY_MOST_S);
  assert.equal(await waysOf(w.db, w.project, now, q.options), null);
  assert.equal(await waysOf(w.db, w.project, now, [{ label: "a", best: true }, { label: "b", leave: true }]), null);
  const late = (await waysOf(w.db, w.project, now, [{ label: "a", changes: [{ find: "This is line number 3 and it goes on for a good while before it stops.", text: "Short." }] }]))!;
  assert.deepEqual([late.now, late.options[0]!].map((x) => [x.shots.length, x.shots[0].startS]), [[3, 0], [3, 0]], "it starts where the stretch does");
});

test("the page plays each of them with its own button; one that would do nothing here is a button under them; a clip still to come is said", async () => {
  const w = await world(), now = await w.now();
  await w.ask([{ ...SHORT, recommended: true, changes: [{ shot: 2, starts: "The grass", text: `${L[1]}\n[clip: Hail | https://archive.org/details/hail | 0:10-0:16 | Prelinger | public domain]` }] }, { label: "Something <i>else</i>" }, STAY]);
  const q = await w.q(), of = (await waysOf(w.db, w.project, now, q.options))!, base = { projectId: w.id, title: "T", film: now.film, shots: new Map(), set: null, waiting: 0, questions: [q], on: "decide" as const, working: "" };
  const html = renderTurn({ ...base, ways: { of, look: {} } });
  assert.equal(html.match(/class="film-now"/g)!.length, 2);
  assert.deepEqual([...html.matchAll(/<button type="submit" (?:form="yt-pick" data-|class="yt-)(\w+)"? name="pick" value="(\w+)"/g)].map((m) => `${m[1]} ${m[2]}`), ["use 2", "use 0", "opt 1", "main decide"]);
  let open = 0;
  for (const [t] of html.matchAll(/<form\b|<\/form>/g)) assert.ok((open += t === "<form" ? 1 : -1) <= 1, "a form in a form is no form");
  assert.match(html, /1 clip isn’t in yet/);
  assert.ok(!html.includes("<i>else"));
  const plain = renderTurn(base);
  assert.ok(!plain.includes('class="film-now"') && plain.includes('name="pick" value="0"'));
});
