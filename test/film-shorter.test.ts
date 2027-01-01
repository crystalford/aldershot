/**
 * A SHORTER ONE OF THE SAME VIDEO (decision 229), in the person's terms: I
 * pick a length; the start, the end and the lines that matter stay; lines that
 * need each other stay together; each one left out says why; what I made for a
 * line comes with it; and the video I have isn't touched.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { AGAIN_SAYS, FAR_SAYS, lengthsFor, ROOM_SAYS, scriptWith, shorter, thoughts } from "../src/film-shorter.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { watchFilm } from "../src/film-watch.ts";
import { duplicateProject } from "../src/library-ops.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const clip = (v: string, at = "0:10-0:16") => `[clip: A speech | https://www.youtube.com/watch?v=${v} | ${at} | own sound]`;
const SCRIPT = `# The grass

The Dust Bowl began when the grass was plowed under in 1910.

It had held the soil for ten thousand years.

[quiet: 3]

My cat was asleep on the radio that week.

# The plow

A farmer called Henry Lake told the radio what the plow did.

"We took the grass off and the soil went with it."
${clip("aaaaaaaaaaa")}

Plowed grass does not hold soil in a dust storm.

The grass had held the soil for ten thousand years.

# The wind

The soil blew as far as Washington in 1935.
[whip pan]

Rain came back to the plains in the autumn of 1939.`;

async function film(script = SCRIPT, about = { title: "The Dust Bowl", claim: "The plow took the grass and the soil blew away" }) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "me", { ...about, script });
  const at = async (p = id) => watchFilm(await filmNow(db, p, (await getFilmPlan(db, p))!));
  return { db, id, at, all: thoughts(await at()), about: `${about.title} ${about.claim}` };
}
const first = (t: { said: Array<{ text: string }> }) => t.said[0]?.text.slice(0, 22) ?? "";

test("lines that need each other are one thought: what opens on “it”, an answer and who set it up, and a shot with nobody talking", async () => {
  const { all } = await film();
  assert.deepEqual(all.map((t) => [first(t), t.at.length]), [["The Dust Bowl began wh", 3], ["My cat was asleep on t", 1], ["A farmer called Henry ", 2], ["Plowed grass does not ", 1], ["The grass had held the", 1], ["The soil blew as far a", 1], ["Rain came back to the ", 1]]);
  assert.deepEqual(all[2].said.map((s) => s.theirs), [false, true]);
  assert.deepEqual(all.map((t) => t.must), [true, false, false, false, false, false, true]);
});

test("ACCEPTANCE: a length is kept to, the start and end stay, what matters stays, and each one out says why", async () => {
  const { all, about } = await film(), total = all.reduce((n, t) => n + t.secs, 0), out = (secs: number) => shorter(all, about, secs);
  const two = out(total * 0.75);
  assert.ok(two.keep[0] && two.keep[6] && two.keep[2], "the start, the end and the man who was there");
  assert.equal(two.keep[1], false); assert.equal(two.why[1], FAR_SAYS);
  assert.equal(two.keep[4], false); assert.equal(two.why[4], AGAIN_SAYS);
  assert.ok(two.secs <= total * 0.75 * 1.08 + 1);
  /* Room for all but a little: what is said again goes, and what is off the subject before what is on it. */
  assert.deepEqual(out(total * 2).keep.map((k, i) => (k ? -1 : i)).filter((i) => i >= 0), [4]);
  const secs = (is: number[]) => is.reduce((n, i) => n + all[i].secs, 0), one = shorter(all, about, secs([0, 2, 3, 5, 6]) / 1.08 + 0.1);
  assert.deepEqual([one.keep[3], one.keep[1]], [true, false]);
  const small = out(5);
  assert.deepEqual(small.keep.map((k, i) => (k ? i : -1)).filter((i) => i >= 0), [0, 6], "never less than the start and the end");
  assert.ok(small.why.includes(ROOM_SAYS));
  assert.deepEqual(two.why.map(Boolean), two.keep.map((k) => !k));
});

test("a shot asked to be kept is never chosen to go", async () => {
  const { all, about } = await film(SCRIPT.replace("that week.", "that week.\n[keep this]"));
  assert.equal(all[1].must, true);
  assert.equal(shorter(all, about, 5).keep[1], true);
});

test("the lengths offered are each clearly shorter, and none for a video that is already short", () => {
  assert.deepEqual(lengthsFor(20), []);
  assert.deepEqual(lengthsFor(100).map((l) => l.secs), [67, 50]);
  assert.deepEqual(lengthsFor(130).map((l) => l.secs), [87, 65], "a minute is hardly shorter than 1:05");
  assert.deepEqual(lengthsFor(900).map((l) => l.secs), [600, 450, 180, 60]);
});

test("made, it is its own video with what was on each line that stays; a heading goes to the first line left under it; a move off a shot that is gone goes; the first is as it was", async () => {
  const f = await film(), was = await f.at(), farmer = f.all[2].at[1];
  await f.db.prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at) VALUES ('t1', ?, ?, ?, 'takes/a.webm', 3000, 50)").bind(f.id, f.all[5].at[0].split(":")[0], Number(f.all[5].at[0].split(":")[1])).run();
  const keep = new Set([0, 2, 5, 6].flatMap((i) => f.all[i].at)), script = scriptWith(was, keep);
  assert.ok(!script.includes("whip pan") && !script.includes("My cat") && /# The wind\s+The soil blew/.test(script) && /# The plow\s+A farmer/.test(script), script);
  const copy = (await duplicateProject(f.db, f.id, "me", { title: "Shorter" }))!;
  assert.ok(await swapIn(f.db, copy.id, script, "Shorter", Date.now(), true));
  const made = await f.at(copy.id);
  assert.deepEqual(made.shots.length, keep.size);
  assert.equal(made.shots.find((s) => s.t.includes("Washington"))?.r, 1, "its recording came with it");
  assert.ok(made.shots.some((s) => s.t.includes("aaaaaaaaaaa")), "and the clip with its line");
  const now = await f.at();
  assert.equal(now.shots.length, was.shots.length);
  assert.ok(now.shots.some((s) => s.k === farmer) && now.shots.some((s) => s.t.includes("whip pan")));
  /* With the shot before it still there, the move stays. */
  assert.ok(scriptWith(was, new Set(was.shots.slice(1).map((s) => s.k))).includes("whip pan"));
  assert.match(scriptWith(was, new Set(was.shots.slice(1).map((s) => s.k))), /^# The grass\s+It had held/);
});
