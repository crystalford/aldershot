/**
 * A GHOST IN THE CUT (src/scout-external.ts ghostRefusal and openGhosts,
 * src/ui/pages/cut.ts ghostRows and cutNotes, the render route).
 *
 * A find put in a cut is a mission row with no file. Before this, nothing in
 * the Cut lens showed it, the cut said "ready to render", and the render
 * would have gone out without it and without a word. Invariant 7 calls that a
 * P1. Held here: the ghost is drawn under the cut (or in its thread, where
 * the cut gives it one — test/ghost-place.test.ts), the cut's notes say it in
 * the canvas's words, the render is refused with the same sentence, and a
 * file in hand or a find taken out is no ghost.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fakeD1 } from "./helpers/fake-d1.ts";
import { ghostRefusal, openGhosts } from "../src/scout-external.ts";
import { ghostRows, renderCut, type CutData } from "../src/ui/pages/cut.ts";

test("the canvas's sentence, and nothing when there is no ghost", () => {
  assert.equal(ghostRefusal([]), null);
  assert.equal(
    ghostRefusal([{ quote: "Nobody tells you the rent is the cheap part, and nobody tells you why." }]),
    "1 clip from outside isn’t cleared — “Nobody tells you the rent is the cheap part, and…”. It can’t go out as it is.",
  );
  assert.equal(ghostRefusal([{ quote: "Short." }, { quote: "Other." }]), "2 clips from outside aren’t cleared — “Short.”. It can’t go out as it is.");
});

test("a ghost is a mission in this cut with no file: not one in hand, not one taken out, not another cut's", async () => {
  const d = new DatabaseSync(":memory:");
  d.exec(`CREATE TABLE scout_missions (id TEXT PRIMARY KEY, project_id TEXT, ledger_id TEXT, in_s REAL, out_s REAL, quote TEXT, url_at_in TEXT, state TEXT, created_at INTEGER);
    INSERT INTO scout_missions VALUES ('1','p','a',1,2,'open one',NULL,'scouted',1), ('2','p','b',1,2,'failed grab',NULL,'failed',2),
      ('3','p','c',1,2,'in hand',NULL,'matched',3), ('4','p','d',1,2,'taken out',NULL,'dropped',4), ('5','q','e',1,2,'elsewhere',NULL,'scouted',5);`);
  assert.deepEqual((await openGhosts(fakeD1(d) as unknown as D1Database, "p")).map((g) => g.ledgerId), ["a", "b"]);
});

const blk = { id: "s:0", origin: "footage", start_ms: 0, end_ms: 4000, struck: false, text: "a line", words: [], score: null, why: null };
const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 4000, keptCount: 1, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, job: null, moments: [], addable: [], blockRule: {}, cutLine: "0:04 · 1 block", passes: [], rules: [], blocks: [blk], beats: [{ id: "v", kind: "vo", media_r2_key: "k/v", text: "mine" }] } as unknown as CutData;
const G = { ledgerId: "led-1", quote: "Nobody tells you <the rent>.", inS: 2642, url: "https://example.com/v?t=2642s" };

test("under the cut: each ghost, the link at its moment, and the way out — back to the cut", () => {
  assert.equal(ghostRows({ projectId: "p1", ghosts: [] }), "");
  const html = ghostRows({ projectId: "p1", ghosts: [G, { ...G, ledgerId: "nolink", url: null }] });
  assert.match(html, /^<div id="ghosts"/);
  assert.match(html, /id="g-led-1"[^>]*box-shadow:inset 0 0 0 1\.5px rgba\(227,162,155,0\.8\)/);
  assert.match(html, />A ghost</);
  assert.match(html, /“Nobody tells you &lt;the rent&gt;\.”/);
  assert.match(html, /It sits in the video, visibly, and can’t go out until it’s settled\./);
  assert.match(html, /<a href="https:\/\/example\.com\/v\?t=2642s" target="_blank" rel="noopener noreferrer"[^>]*>Open at 44:02<\/a>/);
  assert.match(html, /action="\/p\/p1\/footage\/finds\/led-1\/out\?back=cut"[^>]*><button type="submit"[^>]*>Take it out</);
  assert.equal(html.slice(html.indexOf('id="g-nolink"')).includes("Open at"), false);
});

test("on the Cut lens: drawn after the blocks, said in the notes, and the cut no longer says it is ready", () => {
  const without = renderCut({ ...base, view: "blocks" });
  assert.match(without, /All 1 recorded — ready to render/);
  assert.doesNotMatch(without, /id="ghosts"/);
  const html = renderCut({ ...base, view: "blocks", ghosts: [G] });
  assert.ok(html.indexOf('id="ghosts"') > html.indexOf('id="blocks"'), "under the cut");
  assert.match(html, /1 clip from outside isn’t cleared — “Nobody tells you &lt;the rent&gt;\.”\. It can’t go out as it is\./);
  assert.doesNotMatch(html, /ready to render/);
  assert.match(html, /All 1 recorded</);
  /* The Words lens says it in the notes and draws no rows. */
  const words = renderCut({ ...base, view: "script", ghosts: [G] });
  assert.match(words, /1 clip from outside isn’t cleared/);
  assert.doesNotMatch(words, /id="ghosts"/);
});

test("every way out is refused with the same sentence, before anything is made; the page is given its ghosts", () => {
  const index = readFileSync("src/index.ts", "utf8");
  const stop = index.slice(index.indexOf("async function ghostStop("), index.indexOf('app.post("/api/renders"'));
  assert.match(stop, /const says = ghostRefusal\(await openGhosts\(c\.env\.DB, projectId\)\);\s*return says \? c\.json\(\{ error: says \}, 409\) : null;/);
  /* The render: before a render row exists. */
  const r = index.slice(index.indexOf('app.post("/api/renders"'), index.indexOf('app.post("/api/renders/:id/stop"'));
  const refuse = r.indexOf("const ghost = await ghostStop(c, project.id);\n  if (ghost) return ghost;");
  assert.ok(refuse > 0 && refuse < r.indexOf("createRender("), "the render, before a render row exists");
  /* The timelines for another editor: before the cut is built into one. */
  const otio = index.slice(index.indexOf('app.get("/api/projects/:id/timeline.otio"'));
  assert.ok(otio.indexOf("if (ghost) return ghost;") > 0 && otio.indexOf("if (ghost) return ghost;") < otio.indexOf("edlForProject("), "the .otio");
  const xml = index.slice(index.indexOf("async function xmemlInputs("));
  assert.ok(xml.indexOf("if (ghost) return { error: ghost } as const;") > 0 && xml.indexOf("if (ghost) return { error: ghost } as const;") < xml.indexOf("edlForProject("), "the XML and the markers EDL, which share their inputs");
  assert.match(index, /const openNow =\s*view === "blocks" \|\| view === "script"\s*\? \(await openGhosts\(c\.env\.DB, project\.id\)\)/);
  assert.match(index, /ghosts: byThread\.ghosts,/);
});
