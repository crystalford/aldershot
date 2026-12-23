/**
 * AN ESSAY FROM ONE SENTENCE (the upgrade list's ninth swing).
 *
 * A subject typed in the room's box goes straight to a film's first draft,
 * which is asked for as the page opens; the person reads it; "Lay it out"
 * with "Then direct it and fill it" makes the film, has every shot decided,
 * and sends the crew out for what each now shows, without another press.
 * These pin each hand-off, and that the fill after directing is the one Fill
 * sends (one function, src/film-crew-send.ts), with no generated picture.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { fillOnceDirected } from "../src/film-crew-send.ts";
import { filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { planFill } from "../src/film-needs.ts";
import { DRAFTING, MAKE_IT, renderFilmNew } from "../src/ui/pages/film-new.ts";
import type { Env } from "../src/env.ts";

test("once directed, the crew goes out as Fill sends it with nothing chosen: drawings and Scout, no generated picture", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, plan, created_at) VALUES ('u1', 'a@b.c', 'free', 1)").run();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const before = planFill((await filmNow(db, id, plan)).film, null, (await filmNow(db, id, plan)).busy);
  assert.ok(before.draw.length + before.moods.length > 0 && before.scout.length > 0, "the sample has shots for both, so this asks something");
  const sent: Array<{ type: string; ids?: string[] }> = [];
  const env = { DB: db, JOBS: { send: async (m: never) => void sent.push(m) } } as unknown as Env;
  const out = await fillOnceDirected(env, { waitUntil: () => {} }, "u1", id);
  assert.ok(out);
  const draw = sent.find((m) => m.type === "film-draw");
  assert.equal(draw?.ids?.length ?? 0, before.draw.length + before.moods.length, "every shot that is Sketch's, and the moments made to be felt");
  assert.equal(sent.some((m) => m.type === "scout"), before.scout.length > 0, "Scout for the real things, when there are any");
  assert.ok(!sent.some((m) => /gen|picture/.test(m.type)), "no picture is generated without a person's own press");
  assert.equal(await fillOnceDirected(env, { waitUntil: () => {} }, "u1", "no-such-film"), null);
});

test("the director's job fills after it only when asked, and a failed fill is the fill's", () => {
  const q = readFileSync("src/queue.ts", "utf8");
  assert.match(q, /\| \{ type: "stage"; jobId: string; userId: string; projectId: string; thenFill\?: boolean \}/);
  const stage = q.slice(q.indexOf('case "stage": {'), q.indexOf('case "film-draw": {'));
  const finished = stage.indexOf("await finishJob(env.DB, msg.jobId);");
  assert.ok(finished >= 0 && finished < stage.indexOf("if (msg.thenFill) {"), "the direction is finished before the fill starts");
  assert.match(stage, /if \(msg\.thenFill\) \{\s*try \{\s*await fillOnceDirected\(env, \{ waitUntil: \(\) => \{\} \}, msg\.userId, msg\.projectId\);/);
});

test("the new-film page asks for the draft at once from the essay door, and offers to direct and fill a draft", () => {
  const drafting = renderFilmNew({ topic: "how NASA used television", drafting: true });
  assert.ok(drafting.includes(DRAFTING));
  assert.match(drafting, /document\.getElementById\("film-draft-form"\)[\s\S]*f\.requestSubmit\(\)/);
  assert.match(drafting, /sessionStorage/, "once per sentence: coming back doesn't ask again");
  assert.doesNotMatch(renderFilmNew({ topic: "x", fromHome: true }), /requestSubmit/, "only from the essay door");

  const drafted = renderFilmNew({ title: "T", script: "words", drafted: "A first draft." });
  assert.match(drafted, /<input type="checkbox" name="make" value="1" checked/);
  assert.ok(drafted.includes(MAKE_IT));
  assert.match(renderFilmNew({}), /<input type="checkbox" name="make" value="1" style/, "your own script: offered, not chosen for you");
});

test("the routes hand on: the essay door to a draft, a draft with make=1 to a director that fills after", () => {
  const idx = readFileSync("src/index.ts", "utf8");
  assert.match(idx, /href: `\/film\/new\?topic=\$\{encodeURIComponent\(brief\.slice\(0, TOPIC_MAX\)\)\}&go=1&told=\$\{toldAsked\(\(b as \{ told\?: unknown \}\)\.told\)\}`/);
  assert.match(idx, /const go = Boolean\(topic\) && c\.req\.query\("go"\) === "1";/);
  assert.match(idx, /if \(text\("make"\) === "1"\) \{\s*const job = await createJob\(c\.env\.DB, \{ user_id: user\.id, type: "stage", ref_id: id \}\);\s*await dispatch\(c\.env, c\.executionCtx, \{ type: "stage", jobId: job\.id, userId: user\.id, projectId: id, thenFill: true \}\);/);
});
