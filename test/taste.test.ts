/**
 * WHAT YOU KEEP AND WHAT YOU PUT BACK (src/taste.ts, decision 270). In the
 * person's terms: I keep taking the jumps in back out. After a few times I'm
 * asked whether to leave them out; I say yes, and whoever cuts for me next is
 * told. Nobody decides it for me.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { answerSet, inSet, openSet } from "../src/film-set.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { watchFilm } from "../src/film-watch.ts";
import { OVER_CUES } from "../src/film-cues.ts";
import { answerNoticed, offers, ownBrief, ownRules } from "../src/own-style.ts";
import { leanings, movesAdded, movesIn, MOVES, oneUndone } from "../src/taste.ts";
import { offerRows, OWN_ASK_MOVE } from "../src/ui/pages/own-style.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = "https://www.youtube.com/watch?v=tastevideo1", CLIP = `[clip: Him | ${V} | 0:05-0:15 | A | free]`, LINE = "He walked in at nine and nobody said a word.";
const script = (...cues: string[]): string => `# One\n\n${LINE}\n${CLIP}\n${cues.join("\n")}`.trim() + "\n\nThen he left.";
async function world() {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, film = (title: string, who = "me") => createFilmFromScript(db, who, { title, claim: "", script: script() }), as = async (id: string) => watchFilm(await filmNow(db, id, (await getFilmPlan(db, id))!));
  let at = 0;
  const tick = (): number => (at = Math.max(at + 1, Date.now()));
  /* Claude puts something in, and it is answered. */
  const round = async (id: string, how: "keep" | "back", ...cues: string[]) => {
    await inSet(db, id, () => swapIn(db, id, script(...cues), "Claude", tick(), true), tick());
    const set = (await openSet(db, id))!;
    assert.equal(await answerSet(db, { id, title: "x" }, set.id, (await as(id)).mark!, how, tick(), "me"), "done");
    if (how === "keep") await swapIn(db, id, script(), "Me", tick(), true);
  };
  return { raw, db, film, as, round, n: () => (raw.prepare("SELECT move, kept FROM taste ORDER BY at, id").all() as Array<{ move: string; kept: number }>).map((r) => `${r.move} ${r.kept ? "kept" : "back"}`) };
}
const JUMP = '[closer: "nobody"]', FREEZE = "[freeze]";

test("ACCEPTANCE: put back four times across two videos, I'm asked with the count; nothing is a rule until I say yes, and then whoever cuts for me is told", async () => {
  const w = await world(), a = await w.film("Dust"), b = await w.film("Rain");
  for (const id of [a, a, b]) await w.round(id, "back", JUMP);
  assert.deepEqual(w.n(), ["closer back", "closer back", "closer back"]);
  assert.deepEqual(await offers(w.db, "me"), [], "three times isn't enough to ask");
  await w.round(b, "back", JUMP);
  const o = (await offers(w.db, "me"))[0]!;
  assert.deepEqual([o.key, o.value, o.says, o.why, o.seen], ["move:closer", "no", "Leave out jumping in closer, unless I ask for it.", "You’ve put it back all 4 times Claude put it in.", ["Dust", "Rain"]]);
  assert.ok(offerRows([o]).includes(OWN_ASK_MOVE));
  assert.equal(await ownBrief(w.db, "me"), "");
  assert.ok(await answerNoticed(w.db, "me", "move:closer", "no", true));
  assert.match(await ownBrief(w.db, "me"), /- Leave out jumping in closer, unless I ask for it\./);
  assert.deepEqual([(await offers(w.db, "me")).length, (await ownRules(w.db, "me")).length], [0, 1], "asked once");
  await w.film("New");
  assert.equal(w.raw.prepare("SELECT COUNT(*) AS n FROM film_wide_rules WHERE rule LIKE 'move:%'").get()!.n, 0, "it is something to read, not a setting of a video");
});

test("kept nearly every time is asked the other way; half and half isn't asked at all; one video isn't enough; and no means no until I've done it again", async () => {
  const w = await world(), a = await w.film("Dust"), b = await w.film("Rain");
  for (const id of [a, a, a, a]) await w.round(id, "keep", FREEZE);
  assert.deepEqual(await leanings(w.db, "me"), [], "all in one video");
  await w.round(b, "keep", FREEZE);
  assert.deepEqual((await offers(w.db, "me")).map((o) => [o.key, o.value]), [["move:freeze", "yes"]]);
  const now = Date.now() + 1000;
  assert.ok(await answerNoticed(w.db, "me", "move:freeze", "yes", false, now));
  assert.deepEqual(await offers(w.db, "me"), []);
  for (let i = 0; i < 4; i++) w.raw.prepare("INSERT INTO taste (id, user_id, project_id, move, kept, at) VALUES (?, 'me', ?, 'freeze', 1, ?)").run(`n${i}`, i % 2 ? a : b, now + 1 + i);
  assert.equal((await offers(w.db, "me")).length, 1);
  for (const [i, id] of [a, a, b, b].entries()) await w.round(id, i % 2 ? "keep" : "back", JUMP);
  assert.ok(!(await leanings(w.db, "me")).some((l) => l.move === "closer"));
  assert.deepEqual(await leanings(w.db, "somebody else"), []);
});

test("a big set put back says nothing of any one move in it; kept, it says it of each, once however many shots", async () => {
  const w = await world(), a = await w.film("Dust"), kinds = 4;
  const before = await w.as(a);
  await swapIn(w.db, a, script(JUMP, FREEZE, "[on screen: Nine]", "[circle: 62 40]"), "C", Date.now() + 1, true);
  assert.equal(movesAdded(before, await w.as(a)).length, kinds);
  await swapIn(w.db, a, script(), "C", Date.now() + 2, true);
  await w.round(a, "back", JUMP, FREEZE, "[on screen: Nine]", "[circle: 62 40]");
  assert.deepEqual(w.n(), []);
  await w.round(a, "keep", "[on screen: Nine]", "[on screen: Ten]");
  assert.deepEqual(w.n(), ["on screen kept"]);
});

test("one thing undone says it of that move, and done again takes it back", async () => {
  const w = await world(), a = await w.film("Dust"), plain = await w.as(a);
  await swapIn(w.db, a, script(JUMP, FREEZE), "C", Date.now() + 1, true);
  const both = await w.as(a);
  await swapIn(w.db, a, script(FREEZE), "C", Date.now() + 2, true);
  const one = await w.as(a);
  await oneUndone(w.db, "me", a, both, one);
  assert.deepEqual(w.n(), ["closer back"]);
  await oneUndone(w.db, "me", a, one, both);
  assert.deepEqual(w.n(), []);
  assert.deepEqual(movesAdded(plain, plain), []);
});

test("how a clip plays counts wherever it is written, what a picture is of never does, and every move laid over a picture has a name", () => {
  const f = (t: string) => movesIn({ shots: [{ k: "a", t, d: 1 }] });
  assert.deepEqual([...f(`[clip: x | ${V} | 0:05-0:15 | A | free | freeze | hold 1.5]\n[hold 2]\n[color arrives: here]`)], [["freeze", 1], ["hold", 2], ["colour arrives", 1]]);
  assert.deepEqual([...f(`The freeze came.\n[photo: freeze | a.jpg]\n[on screen: closer]`)], [["on screen", 1]]);
  const plain = new Set(["note", "voice", "color arrives"]);
  for (const c of OVER_CUES) if (!plain.has(c)) assert.ok(Object.hasOwn(MOVES, c), c);
});
