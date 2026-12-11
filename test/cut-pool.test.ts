/**
 * THE MOMENTS A CUT IS MADE FROM.
 *
 * In the person's terms: a cut of videos you attached is made from those
 * videos, however long ago they were read and however much you have read
 * since. Pressing anything on it (an order, a moment, the closer) re-makes
 * it from the same footage.
 *
 * What was wrong: every re-make read "the library's newest sixty moments,
 * then the ones from the attached videos". Read sixty moments of other
 * footage after a video, and a cut of that video could be made once and
 * never re-made: "there is no footage left to cut from".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { CANDIDATE_POOL, cutPool, previewFromRules, SCOPED_POOL } from "../src/assemble.ts";
import { CONTEXT_BACK_MS, startsOf } from "../src/context.ts";
import type { Env } from "../src/env.ts";
import { listMomentsOf, momentsByIds } from "../src/library.ts";
import { pulledClips } from "../src/projects.ts";
import type { Rule } from "../src/rules.ts";
import { D1_MAX_BINDS, fakeD1, schema } from "./helpers/fake-d1.ts";

function library() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const source = (id: string, user = "u1") => raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, transcript_state, created_at) VALUES (?, ?, ?, 'upload', ?, 'ready', 1)").run(id, user, id, `${id}.mp4`);
  const moment = (id: string, src: string, at: number, user = "u1", quote = `I am working out what ${id} means.`) =>
    raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, frame_r2_key, kept, origin, created_at) VALUES (?, ?, ?, ?, ?, ?, 'f', 1, 'scan', ?)").run(id, user, src, at * 1000, at * 1000 + 8000, quote, at);
  return { raw, source, moment, db: fakeD1(raw) as unknown as D1Database, env: { DB: fakeD1(raw) } as unknown as Env };
}

test("a cut of an attached video sees that video, however much has been read since", async () => {
  const { source, moment, db, env } = library();
  source("old");
  for (let i = 0; i < 5; i++) moment(`old${i}`, "old", 10 + i);
  source("new");
  for (let i = 0; i < 70; i++) moment(`new${i}`, "new", 1000 + i);
  const got = await cutPool(db, "u1", ["old"]);
  assert.deepEqual(got.map((m) => m.id), ["old4", "old3", "old2", "old1", "old0"], "all of it, newest first");
  /* And so a press that re-makes the cut has footage to make it from. */
  const rules: Rule[] = [{ id: "r-keep-core", kind: "keep", tag: "core", on: true }, { id: "r-order", kind: "order", order: "time", on: true }];
  const out = await previewFromRules(env, { userId: "u1", rules, scope: ["old"] });
  assert.ok(out, "there is footage to cut from");
  assert.ok(out!.moments.every((m) => m.source_id === "old"));
  assert.ok(out!.kept > 0);
});

test("attached footage is all of the attached videos, and nobody else's; the whole library is its newest sixty", async () => {
  const { source, moment, db } = library();
  for (const s of ["a", "b", "c"]) source(s);
  source("theirs", "u2");
  for (let i = 0; i < 80; i++) moment(`a${i}`, "a", i);
  for (let i = 0; i < 80; i++) moment(`b${i}`, "b", 100 + i);
  moment("c0", "c", 500);
  moment("t0", "theirs", 600, "u2");
  const scoped = await cutPool(db, "u1", ["a", "b"]);
  assert.equal(scoped.length, 160);
  assert.ok(scoped.every((m) => m.source_id === "a" || m.source_id === "b"));
  assert.deepEqual(scoped.slice(0, 2).map((m) => m.id), ["b79", "b78"]);
  assert.deepEqual(await cutPool(db, "u1", ["theirs"]), [], "someone else's video is not footage of yours");
  const whole = await cutPool(db, "u1", null);
  assert.equal(CANDIDATE_POOL, 60);
  assert.equal(whole.length, 60);
  assert.equal(whole[0]!.id, "c0");
  assert.equal((await cutPool(db, "u1", [])).length, 60, "an empty list is no list");
  /* A ceiling, so a cut of a great many videos doesn't hand the engine thousands. */
  assert.equal(SCOPED_POOL, 400);
  assert.equal((await listMomentsOf(db, "u1", ["a", "b"], 100)).length, 100);
  assert.equal((await listMomentsOf(db, "u1", ["a", "b"], 100))[99]!.id, "a60");
  /* A video named twice is read once. */
  assert.equal((await listMomentsOf(db, "u1", ["c", "c"], 10)).length, 1);
});

test("more than a hundred of anything is asked for in parts: D1 takes a hundred bound values a statement", async () => {
  assert.equal(D1_MAX_BINDS, 100);
  const { raw, source, moment, db } = library();
  const many = Array.from({ length: 205 }, (_, i) => `s${String(i).padStart(3, "0")}`);
  for (const [i, s] of many.entries()) { source(s); moment(`m${String(i).padStart(3, "0")}`, s, i); }
  /* The fake refuses what D1 would. */
  await assert.rejects(async () => db.prepare(`SELECT 1 WHERE 1 IN (${many.map(() => "?").join(",")})`).bind(...many).all(), /too many SQL variables/);
  const of = await listMomentsOf(db, "u1", many, 400);
  assert.equal(of.length, 205);
  assert.deepEqual(of.slice(0, 3).map((m) => m.id), ["m204", "m203", "m202"], "newest first across the parts");
  assert.deepEqual((await listMomentsOf(db, "u1", many, 50)).map((m) => m.id).slice(-1), ["m155"], "and the ceiling is on the whole, not on each part");
  const byId = await momentsByIds(db, "u1", [...many.map((_, i) => `m${String(i).padStart(3, "0")}`), "m000", "nope"]);
  assert.equal(byId.length, 205);
  /* How each of forty moments starts: three values a moment. */
  const words = JSON.stringify("One two. Three four. Five six.".split(" ").map((w, i) => ({ w, s: i * 0.5, e: i * 0.5 + 0.4 })));
  for (const s of many.slice(0, 40)) raw.prepare("INSERT INTO segments (id, source_id, idx, start_ms, end_ms, speaker, text, words) VALUES (?,?,0,0,3000,NULL,'x',?)").run(`seg-${s}`, s, words);
  const starts = await startsOf(db, many.slice(0, 40).map((s, i) => ({ id: `m${i}`, source_id: s, start_ms: 1000 })));
  assert.equal(starts.size, 40);
  assert.deepEqual(starts.get("m39"), { clean: true, lead: "", before: "One two." });
  /* Two moments in one stretch of talk, in different parts: the second is answered as the first would be. */
  const two = await startsOf(db, [...many.slice(0, 30).map((s, i) => ({ id: `x${i}`, source_id: s, start_ms: 1000 })), { id: "again", source_id: many[0]!, start_ms: 2000 }]);
  assert.deepEqual(two.get("again"), { clean: true, lead: "", before: "Three four." });
  assert.ok(CONTEXT_BACK_MS > 0);
});

test("a cut of more than a hundred clips still opens, and every clip has its words", async () => {
  const { raw, source, moment, db } = library();
  source("own");
  source("theirs", "u2");
  const ids: string[] = [];
  for (let i = 0; i < 120; i++) {
    const s = `v${String(i).padStart(3, "0")}`;
    source(s);
    moment(`c${i}`, s, 10);
    ids.push(`c${i}`);
    const words = "said in this clip only".split(" ").map((w, k) => ({ w: `${w}${i}`, s: 10 + k, e: 10.9 + k }));
    raw.prepare("INSERT INTO segments (id, source_id, idx, start_ms, end_ms, speaker, text, words) VALUES (?,?,0,10000,18000,NULL,'x',?)").run(`seg${i}`, s, JSON.stringify(words));
  }
  moment("mine", "own", 5);
  moment("notyours", "theirs", 5, "u2");
  /* Two clips of one video, far apart in the list, inside one stretch of talk. */
  moment("twin", "v000", 12);
  const got = await pulledClips(db, "u1", "own", [...ids, "mine", "notyours", "twin", ""]);
  assert.equal(got.size, 121, "all hundred and twenty, and the twin; not this video's own clip, and not someone else's");
  assert.equal(got.has("mine"), false);
  assert.equal(got.has("notyours"), false);
  for (const id of ["c0", "c33", "c34", "c89", "c90", "c119"]) assert.equal(got.get(id)!.words!.length, 5, `${id} has its words`);
  assert.deepEqual(got.get("c119")!.words!.map((w) => w.w), ["said119", "in119", "this119", "clip119", "only119"]);
  assert.deepEqual(got.get("twin")!.words!.map((w) => w.w), ["this0", "clip0", "only0"], "a stretch two clips share is read once, so its words come once");
  assert.equal(got.get("c5")!.sourceTitle, "v005");
  assert.deepEqual([...(await pulledClips(db, "u1", null, []))], []);
});

test("everything that computes a cut asks the one function; nothing filters the newest sixty by hand any more", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const assemble = readFileSync(join(import.meta.dirname, "..", "src", "assemble.ts"), "utf8");
  assert.doesNotMatch(index, /inScope\(await listMoments\(/);
  assert.doesNotMatch(index, /listMoments\([^)]*CANDIDATE_POOL\)/);
  assert.ok((index.match(/cutPool\(/g) ?? []).length >= 9);
  assert.ok(assemble.includes("const pool = await cutPool(env.DB, opts.userId, opts.scope, namedBy(opts.rules));"));
  /* Every one of them hands over the moments the cut's rules name. */
  assert.equal((index.match(/cutPool\(/g) ?? []).length, (index.match(/cutPool\([^;]*namedBy\(/g) ?? []).length);
  /* A plan's cut finds its moments by id, wherever in the library they are. */
  assert.ok(index.includes("const moments = (await momentsByIds(c.env.DB, user.id, clipIds)).sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1));"));
});
