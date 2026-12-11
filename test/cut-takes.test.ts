/**
 * WHAT A CUT TAKES, IN SENTENCES.
 *
 * In the person's terms: a cut with clips from outside in it says, on its
 * Footage tab, how much of it is footage in hand, how many files are still
 * to bring and from how many places, which can no longer be had, what the
 * cut runs without them, and how you have done with missions before.
 * Counted; no model; nothing said for a cut of your own footage alone.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { RECORD_LAST, RECORD_NEEDS, takesFor, whatItTakes, type TakesMission } from "../src/cut-takes.ts";
import { outsideFootage } from "../src/ui/pages/cut.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const NOW = 1_000_000;
const m = (state: string, from = "Channel A", expiresAt: number | null = null): TakesMission => ({ state, from, expiresAt });
const says = (missions: TakesMission[], record = { done: 0, of: 0 }, ownClips = 7, ownSecs = 130) => whatItTakes({ ownClips, ownSecs, missions, record }, NOW).map((x) => x.says);

test("a cut of your own footage alone takes nothing, and nothing is said", () => {
  assert.deepEqual(says([]), []);
  assert.deepEqual(says([m("dropped")]), []);
  assert.deepEqual(says([], { done: 4, of: 11 }), []);
});

test("what plays now, what needs you, and what it runs if it stops here", () => {
  assert.deepEqual(says([m("scouted", "Channel A"), m("scouted", "channel a "), m("scouted", "Channel B")]), [
    "7 of 10 clips are footage you have: 2:10 you can cut today.",
    "3 missions: 3 files to bring, from 2 places.",
    "If it stops here: without them, this cut runs 2:10.",
  ]);
  assert.deepEqual(says([m("scouted")], undefined, 1, 9), ["1 of 2 clips is footage you have: 0:09 you can cut today.", "1 mission: 1 file to bring, from 1 place.", "If it stops here: without it, this cut runs 0:09."]);
  /* A source nobody named isn't counted as a place. */
  assert.equal(says([m("scouted", "")])[1], "1 mission: 1 file to bring.");
});

test("a file brought counts as footage you have; one past its expiry can only be linked; a dropped one is not counted at all", () => {
  assert.deepEqual(says([m("matched"), m("scouted", "B", NOW - 1), m("scouted", "C", NOW + 1), m("dropped")]), [
    "8 of 10 clips are footage you have: 2:10 you can cut today.",
    "1 mission: 1 file to bring, from 1 place.",
    "1 clip can only be linked: its source has stopped offering the file.",
    "If it stops here: without them, this cut runs 2:10.",
  ]);
  assert.equal(says([m("scouted", "B", NOW), m("scouted", "C", NOW - 5)])[1], "2 clips can only be linked: their sources have stopped offering the file.");
  /* Everything brought: nothing to bring, nothing to stop for. */
  assert.deepEqual(says([m("matched"), m("matched")]), ["9 of 9 clips are footage you have: 2:10 you can cut today."]);
  /* Brought before it expired, it is in hand whatever the date says now. */
  assert.deepEqual(says([m("matched", "B", NOW - 100)]), ["8 of 8 clips are footage you have: 2:10 you can cut today."]);
});

test("your record is said once there are five missions to speak of, and not before", () => {
  assert.equal(RECORD_NEEDS, 5);
  assert.equal(RECORD_LAST, 11);
  assert.ok(!says([m("scouted")], { done: 2, of: 4 }).some((s) => s.startsWith("You have finished")));
  assert.equal(says([m("scouted")], { done: 2, of: 5 }).at(-1), "You have finished 2 of your last 5 missions.");
  assert.equal(says([m("scouted")], { done: 4, of: 11 }).at(-1), "You have finished 4 of your last 11 missions.");
});

test("read from the cut's missions, with where each is from and when it expires; the record is the person's last eleven, any cut of theirs, none of anyone else's", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  for (const [id, user] of [["p1", "u1"], ["p2", "u1"], ["p9", "u2"]]) raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, brief, created_at, updated_at) VALUES (?, ?, 't', 'essay', '', 1, 1)").run(id, user);
  raw.prepare("INSERT INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, fetched_at) VALUES ('s1','r','youtube','e1','u','A film','Channel A',0), ('s2','r','youtube','e2','u','Only a title',NULL,0)").run();
  const led = (id: string, src: string) => raw.prepare("INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, crowd_signals_n, is_compilation_only, created_at) VALUES (?, 'r', 'b', 'outside', ?, 'q', 'q', '[]', 1, 2, 'verified', 0, 0, 1)").run(id, src);
  let k = 0;
  const mission = (project: string, ledger: string, state: string, expires: number | null = null) => raw.prepare("INSERT INTO scout_missions (id, project_id, ledger_id, in_s, out_s, quote, url_at_in, state, created_at, expires_at) VALUES (?, ?, ?, 1, 2, 'q', NULL, ?, ?, ?)").run(`m${++k}`, project, ledger, state, k, expires);
  led("l1", "s1"); led("l2", "s2");
  mission("p1", "l1", "scouted", 500);
  mission("p1", "l2", "matched");
  const db = fakeD1(raw) as unknown as D1Database;
  const got = await takesFor(db, "u1", "p1");
  assert.deepEqual(got.missions, [{ state: "scouted", from: "Channel A", expiresAt: 500 }, { state: "matched", from: "Only a title", expiresAt: null }]);
  assert.deepEqual(got.record, { done: 1, of: 2 });
  /* More of theirs on another cut, some dropped, and someone else's finished ones. */
  for (let i = 0; i < 12; i++) { led(`x${i}`, "s1"); mission("p2", `x${i}`, i % 3 === 0 ? "matched" : i === 1 ? "dropped" : "scouted"); }
  for (let i = 0; i < 6; i++) { led(`y${i}`, "s1"); mission("p9", `y${i}`, "matched"); }
  const later = await takesFor(db, "u1", "p1");
  assert.equal(later.record.of, 11);
  /* The newest eleven of theirs that weren't dropped: x11..x2 (ten, x1 dropped is skipped) and then x0. */
  assert.equal(later.record.done, 4);
  assert.equal(later.missions.length, 2);
  assert.deepEqual((await takesFor(db, "u2", "p9")).record, { done: 6, of: 6 });
});

test("on the Footage tab: under the heading, above the finds, the first sentence the loud one; absent when there is nothing to say", () => {
  const html = outsideFootage({ projectId: "p1", finds: [], needs: ["7 of 9 clips are footage you have: 2:10 you can cut today.", "2 missions: 2 files to bring, from 2 places."] });
  assert.match(html, /From outside your footage[\s\S]*<div class="cut-takes"[^>]*><div data-content[^>]*>7 of 9 clips are footage you have: 2:10 you can cut today\.<\/div><div data-content[^>]*>2 missions: 2 files to bring, from 2 places\.<\/div><\/div>/);
  assert.ok(html.indexOf('class="cut-takes"') < html.indexOf("Nothing yet."));
  /* And the same with finds listed under it. */
  const withFinds = outsideFootage({ projectId: "p1", finds: [{ id: "f1", quote: "Nobody tells you.", where: "A show", inS: 3, url: null, state: "ghost" }], needs: ["1 mission: 1 file to bring."] });
  assert.ok(withFinds.includes('class="cut-takes"') && withFinds.indexOf('class="cut-takes"') < withFinds.indexOf("Nobody tells you."));
  assert.doesNotMatch(outsideFootage({ projectId: "p1", finds: [], needs: [] }), /cut-takes/);
  assert.doesNotMatch(outsideFootage({ projectId: "p1", finds: [] }), /cut-takes/);
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  assert.ok(index.includes("return whatItTakes({ ownClips: own.length, ownSecs: own.reduce((a: number, b: Block) => a + Math.max(0, b.end_ms - b.start_ms), 0) / 1000, ...t }, Date.now()).map((x) => x.says);"));
  assert.ok(index.includes("const own = blocks.filter((b: Block) => !b.struck);"));
});
