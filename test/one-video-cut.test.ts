/*
 * A CUT OF ONE VIDEO WITH RULES IS ITS MOMENTS IN THE ENGINE'S ORDER
 * (decision 53). Without rules it is still its transcript, struck by hand.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { blocksForProject, scopeOf } from "../src/projects.ts";
import { recomputeFromRules, settleOneVideo } from "../src/assemble.ts";
import { saveRules } from "../src/rule-store.ts";
import type { Rule } from "../src/rules.ts";
import type { Env } from "../src/env.ts";

const open = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  raw.exec("CREATE TABLE IF NOT EXISTS takes (id TEXT PRIMARY KEY, beat_id TEXT NOT NULL, r2_key TEXT NOT NULL, created_at INTEGER NOT NULL)");
  const db = fakeD1(raw) as unknown as D1Database;
  const env = { DB: db } as unknown as Env;
  for (const [id, title] of [["v", "The kitchen"], ["o", "Another video"]]) {
    raw.prepare("INSERT INTO sources (id, user_id, title, r2_key, proxy_r2_key, transcript_state, created_at) VALUES (?, 'u1', ?, ?, ?, 'ready', 1)").run(id, title, `k/${id}.mp4`, `k/${id}.edit.mp4`);
  }
  const lines = ["Hello, and welcome back.", "The kettle went in the wrong box.", "Then I taped up the boxes.", "So, the kettle again.", "Bye for now."];
  lines.forEach((text, i) => raw.prepare("INSERT INTO segments (id, source_id, idx, start_ms, end_ms, text, words) VALUES (?, 'v', ?, ?, ?, ?, NULL)").run(`g${i}`, i, i * 10_000, i * 10_000 + 9_000, text));
  const moment = (id: string, source: string, at: number, quote: string) =>
    raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, kept, origin, created_at, deleted_at) VALUES (?, 'u1', ?, ?, ?, ?, 1, 'read', ?, NULL)").run(id, source, at, at + 9_000, quote, at);
  moment("m1", "v", 10_000, lines[1]);
  moment("m2", "v", 20_000, lines[2]);
  moment("m3", "v", 30_000, lines[3]);
  moment("o1", "o", 0, "The kettle, in the other video.");
  raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, source_id, created_at) VALUES ('p', 'u1', 'The kitchen', 'cut', 'v', 1)").run();
  const project = () => raw.prepare("SELECT * FROM v2_projects WHERE id = 'p'").get() as never;
  const blocks = async () => (await blocksForProject(db, project(), "u1")).blocks.map((b) => [b.id.slice(0, 2), b.text, b.struck]);
  return { raw, db, env, project, blocks };
};

const KEEP: Rule = { id: "r-keep", kind: "keep", on: true, words: ["kettle", "boxes"], text: "Keep the kettle and the boxes." };
const TIME: Rule = { id: "r-order", kind: "order", order: "time", on: true, text: "Run it as it happened." };

test("without rules it is its transcript; with them it is the moments they keep, from this video only, and the transcript isn't drawn", async () => {
  const w = open();
  assert.deepEqual((await w.blocks()).map((b) => b[0]), ["s:", "s:", "s:", "s:", "s:"], "its transcript, line by line");
  assert.equal(await settleOneVideo(w.env, w.project(), "u1"), false, "no rules, nothing to make");

  await saveRules(w.db, "p", [KEEP, TIME]);
  assert.equal(await settleOneVideo(w.env, w.project(), "u1"), true, "made once from its rules");
  assert.deepEqual(await w.blocks(), [
    ["b:", "The kettle went in the wrong box.", false],
    ["b:", "Then I taped up the boxes.", false],
    ["b:", "So, the kettle again.", false],
  ], "the moments, in the engine's order; the other video's kettle is not in it");
  assert.equal(await settleOneVideo(w.env, w.project(), "u1"), false, "and only once");
});

test("a rule switched on changes what you see; a cut saved when its rules ran over the whole library is made again from its own video", async () => {
  const w = open();
  await saveRules(w.db, "p", [KEEP, TIME]);
  await settleOneVideo(w.env, w.project(), "u1");
  const drop: Rule = { id: "r-drop", kind: "drop", on: true, words: ["boxes"], text: "Take out the boxes." };
  await recomputeFromRules(w.env, { userId: "u1", projectId: "p", rules: [KEEP, TIME, drop], scope: scopeOf(w.project()) });
  assert.deepEqual((await w.blocks()).map((b) => b[1]), ["The kettle went in the wrong box.", "So, the kettle again."]);

  /* As the rules used to run on a cut of one video: over everything. */
  await recomputeFromRules(w.env, { userId: "u1", projectId: "p", rules: [KEEP, TIME], scope: null });
  assert.ok((await w.blocks()).some((b) => b[1] === "The kettle, in the other video."), "the old way pulled in another video");
  assert.equal(await settleOneVideo(w.env, w.project(), "u1"), true);
  assert.ok(!(await w.blocks()).some((b) => b[1] === "The kettle, in the other video."), "made again from its own video");
});

test("a cut of one video is cut from that video, unless more is attached or it is narrowed", () => {
  assert.deepEqual(scopeOf({ source_id: "v" }), ["v"]);
  assert.deepEqual(scopeOf({ source_id: "v", scope: JSON.stringify(["v", "o"]) }), ["v", "o"]);
  assert.deepEqual(scopeOf({ source_id: "v", scope: JSON.stringify(["v", "o"]), only_source_id: "o" }), ["o"]);
  assert.equal(scopeOf({ source_id: null }), null, "a cut from the library is the whole library");
});

test("the page reads a cut of one video whose rules make it as its moments: the opening counts them and names the order, the proposal may come from it, and the page opening makes it once", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync("src/ui/pages/cut.ts", "utf8");
  assert.match(page, /ownSource: d\.byRules \? null : d\.sourceId,/);
  const index = readFileSync("src/index.ts", "utf8");
  const stage = index.slice(index.indexOf('app.get("/p/:id/:stagePath"'));
  const settle = stage.indexOf("await settleOneVideo(c.env, project, user.id);"), load = stage.indexOf("const [segments, beats, clips, job, passes] = await Promise.all([");
  assert.ok(settle > 0 && settle < load, "made from its rules before the cut is read");
  assert.match(stage, /const byRules = !!project\.source_id && \(await madeByRules\(c\.env\.DB, project\.id\)\);/);
  assert.match(stage, /pickProposal\(list, byRules \? null : \(project\.source_id \?\? null\)\)/);
  assert.match(stage, /\n        byRules,\n/);
});

test("a sentence to a cut of one video whose rules make it becomes a rule, as on a library cut; and \"half as long\" is a length rule at half of what the rules make now", async () => {
  const { readFileSync } = await import("node:fs");
  const { HALF_AS_LONG } = await import("../src/rule-parse.ts");
  for (const s of ["Make it half as long", "cut this down to about half as long, keeping what matters", "halve it", "half the length please"]) assert.ok(HALF_AS_LONG.test(s), s);
  for (const s of ["the other half of the video", "half time talk", "keep it under two minutes"]) assert.ok(!HALF_AS_LONG.test(s), s);
  const index = readFileSync("src/index.ts", "utf8");
  const route = index.slice(index.indexOf('app.post("/api/projects/:id/passes"'));
  assert.match(route, /if \(!project\.source_id \|\| \(await madeByRules\(c\.env\.DB, project\.id\)\)\) \{/, "its transcript isn't drawn, so a pass over its lines would change nothing you could see");
  assert.match(route, /const halved = HALF_AS_LONG\.test\(instruction\) && !own\.rules\.some\(\(r\) => r\.kind === "cap"\)/);
  assert.match(route, /if \(!now \|\| now\.secs < LENGTH_LEAST_S \* 2\) return \[\];\n\s*const secs = Math\.round\(now\.secs \/ 2\);/);
  assert.match(route, /const read = \[\.\.\.own\.rules, \.\.\.halved, /);
});
