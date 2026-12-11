/**
 * WHAT A ROUTE IS SENT IS NOT ALWAYS WHAT IT WROTE DOWN.
 *
 * In the person's terms: paste a sentence with a very long word in it (an
 * id, a hash) as what the video is about, and a cut is still made. A page
 * that has gone stale can't break the cut it is looking at.
 *
 * Found by sending every write route of a cut an empty body, a wrong-typed
 * one and a missing thing (11 Dec 2026): eight answered 500.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { assembleFromLibrary, findMaterial } from "../src/assemble.ts";
import type { Env } from "../src/env.ts";
import { cleanTitle } from "../src/library-ops.ts";
import { LIKE_MAX_BYTES, likeable, searchAny, searchExact } from "../src/library.ts";
import { D1_MAX_LIKE, fakeD1, schema } from "./helpers/fake-d1.ts";

function library() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  raw.exec("CREATE TABLE IF NOT EXISTS rules (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, key TEXT NOT NULL, idx INTEGER NOT NULL, kind TEXT NOT NULL, on_ INTEGER NOT NULL, text TEXT, tag TEXT, clip_ids TEXT, ord TEXT, secs REAL, params TEXT, hand INTEGER, wins INTEGER, created_at INTEGER)");
  raw.exec("CREATE TABLE IF NOT EXISTS takes (id TEXT PRIMARY KEY, beat_id TEXT NOT NULL, r2_key TEXT NOT NULL, created_at INTEGER NOT NULL)");
  raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, transcript_state, created_at) VALUES ('k', 'u1', 'k', 'upload', 'k.mp4', 'ready', 1)").run();
  ["I think the kettle was in the box, because I was working out where it went.", "I think the stairs were the problem, because I was working it out."].forEach((q, i) =>
    raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, frame_r2_key, kept, origin, created_at) VALUES (?, 'u1', 'k', ?, ?, ?, 'f', 1, 'scan', ?)").run(`m${i}`, i * 10000, i * 10000 + 8000, q, i),
  );
  return { db: fakeD1(raw) as unknown as D1Database, env: { DB: fakeD1(raw) } as unknown as Env };
}
const LONG = "a".repeat(60);

test("a word too long for D1 to look for is not looked for, and the rest of the sentence still is", async () => {
  assert.equal(LIKE_MAX_BYTES, 48);
  assert.equal(D1_MAX_LIKE, 50, "the pattern is the word and a % either side");
  assert.equal(likeable("a".repeat(48)), true);
  assert.equal(likeable("a".repeat(49)), false);
  assert.equal(likeable("é".repeat(24)), true, "counted in bytes: twenty-four of these are forty-eight");
  assert.equal(likeable("é".repeat(25)), false);
  const { db, env } = library();
  /* The fake refuses what D1 refuses. */
  await assert.rejects(async () => db.prepare("SELECT 1 FROM v2_clips c WHERE c.quote LIKE ?").bind(`%${LONG}%`).all(), /LIKE or GLOB pattern too complex/);
  assert.deepEqual((await searchAny(db, "u1", [LONG, "kettle"])).map((m) => m.id), ["m0"]);
  assert.deepEqual(await searchAny(db, "u1", [LONG]), []);
  assert.deepEqual((await searchExact(db, "u1", `kettle ${LONG}`)).map((m) => m.id), ["m0"]);
  assert.equal((await findMaterial(env, "u1", `the kettle ${LONG}`)).how, "words");
  /* And a first sentence with one in it makes a cut. */
  const made = await assembleFromLibrary(env, { userId: "u1", brief: `the kettle ${LONG}` });
  assert.ok("projectId" in made, JSON.stringify(made));
  const only = await assembleFromLibrary(env, { userId: "u1", brief: "x".repeat(20000) });
  assert.ok("projectId" in only, "a sentence that is nothing but one enormous word falls back to what is most recent");
});

test("a name that isn't words is no name", () => {
  assert.equal(cleanTitle("  A   name "), "A name");
  assert.equal(cleanTitle(5 as unknown as string), "");
  assert.equal(cleanTitle(undefined as unknown as string), "");
});

test("no route trims a field it has not checked is a string; a clip pulled into a cut is one of this person's that is still there", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  assert.doesNotMatch(index, /\(b\.[a-zA-Z]+ \|\| ""\)\.trim\(\)/);
  assert.ok(index.includes('const said = (v: unknown): string => (typeof v === "string" ? v.trim() : "");'));
  assert.ok((index.match(/said\(b\.[a-zA-Z]+\)/g) ?? []).length >= 15);
  const insert = index.slice(index.indexOf('app.post("/api/projects/:id/blocks/insert"'));
  assert.ok(insert.indexOf('if (kind === "clip" && !(await momentsByIds(c.env.DB, user.id, [said(b.clipId)])).length) return c.json({ error: "That moment isn’t in your library any more." }, 422);') > 0);
  assert.ok(insert.indexOf("momentsByIds(c.env.DB, user.id, [said(b.clipId)])") < insert.indexOf("insertBeat("), "asked before anything is written");
});

test("an error nobody caught is answered in our words, never the machine's; a redirect or a sign-in is not an error", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const at = index.indexOf("app.onError((err, c) => {");
  assert.ok(at > 0 && at < index.indexOf("app.get("), "set before any route");
  const fn = index.slice(at, index.indexOf("\n});", at));
  assert.ok(fn.indexOf("if (err instanceof HTTPException) return err.getResponse();") > 0 && fn.indexOf("if (err instanceof HTTPException) return err.getResponse();") < fn.indexOf("console.error("), "what requireUser throws goes out as it did, and isn't logged as a fault");
  assert.ok(fn.includes('if (path.startsWith("/api/") || (c.req.header("accept") ?? "").includes("application/json")) return c.json({ error: WENT_WRONG }, 500);'));
  assert.ok(fn.includes("c.html("));
  /* What was thrown is logged with its route, and is in neither answer. */
  assert.match(fn, /console\.error\(`\[error\] \$\{c\.req\.method\} \$\{path\}: /);
  const answers = fn.slice(fn.indexOf("if (path.startsWith"));
  assert.doesNotMatch(answers, /err\.message|err\.stack|String\(err\)/);
  assert.ok(index.includes('const WENT_WRONG = "That didn’t work, and the fault is ours, not yours. Try it again; if it keeps happening, tell us what you pressed.";'));
});
