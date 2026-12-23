/**
 * ONE BOX, THREE DOORS (src/door.ts, src/door-run.ts; the upgrade list's
 * eighth swing, as the owner chose it).
 *
 * What you bring decides what is made and the box says which before the
 * press. These pin: the reading itself; the page's copy of it agreeing with
 * the server's on every example; a script going to a film; a video with
 * nothing typed opening, after its read, on its ten best shorts, once; and
 * "Make these" making the shortlist shown, minus what was skipped.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { DOOR_SAYS, DOOR_SCRIPT, doorOf, looksLikeScript, scriptTitle, type Door } from "../src/door.ts";
import { DOOR_SHORTS, markShortsDoor, openShortsDoor, shortsDoorOnce, shortsHref } from "../src/door-run.ts";
import { renderCut, MAKE_ALL, type CutData } from "../src/ui/pages/cut.ts";
import { DOORS, renderLanding } from "../src/ui/pages/landing.ts";

const SCRIPT = ["# The launch", "On the fourth of October a ball of aluminium went up from Baikonur. It beeped.", "# The reply", "Engineers in America were told to catch up, and the papers said so."].join("\n\n");

const EXAMPLES: Array<[string, boolean, Door]> = [
  ["", true, "shorts"],
  ["cut it for tiktok", true, "shorts"],
  ["shorts for reels please", true, "shorts"],
  ["a supercut of every awkward moment", true, "cut"],
  ["tighten it up", true, "cut"],
  [SCRIPT, false, "film"],
  ["x".repeat(700), false, "film"],
  ["One.\n\nTwo is a paragraph that goes on for a while to make the length.\n\nThree is another one that also goes on for a while, and then some more.\n\nFour closes it with enough words to pass the line, and a little more, so that the whole of it is long enough to count as one.", false, "film"],
  ["an essay about how NASA used television", false, "essay"],
  ["a video about my grandmother's farm", false, "essay"],
  ["every time I say the word money", false, "cut"],
  ["", false, "cut"],
];

test("what you bring decides the door", () => {
  for (const [text, video, door] of EXAMPLES) assert.equal(doorOf({ text, video }), door, JSON.stringify([text.slice(0, 40), video]));
  assert.equal(looksLikeScript("# Hi\n\nshort"), false, "a heading over almost nothing isn't a script");
  assert.equal(scriptTitle(SCRIPT), "The launch");
  assert.equal(scriptTitle("Just one long line of words that goes on and on past ten words easily here"), "Just one long line of words that goes on and");
  assert.equal(scriptTitle("   "), "Untitled film");
});

test("the page reads the box exactly as the server does, from the same words", () => {
  const w: Record<string, unknown> = {};
  const body = DOOR_SCRIPT.replace(/^<script>/, "").replace(/<\/script>$/, "");
  new Function("window", body)(w);
  const pageDoor = w.doorOf as (o: { text: string; video: boolean }) => Door;
  for (const [text, video] of EXAMPLES) assert.equal(pageDoor({ text, video }), doorOf({ text, video }), JSON.stringify([text.slice(0, 40), video]));
  assert.deepEqual(w.DOOR_SAYS, DOOR_SAYS);
  assert.equal(DOOR_SAYS.cut, "", "a cut is what the box always made: nothing to say");
  for (const d of ["shorts", "film", "essay"] as const) assert.ok(DOOR_SAYS[d].length > 10);
});

test("a video with nothing typed opens, after its read, on its ten best shorts, once", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO sources (id, user_id, title, transcript_state, created_at) VALUES ('s1', 'u1', 'Stream', 'pending', 1), ('s2', 'u1', 'Other', 'ready', 1)").run();
  let opened = 0;
  const open = async () => ((opened += 1), "p9");
  assert.equal(await openShortsDoor(db, "s2", open), null, "a video that came in any other way opens nothing");
  assert.equal(opened, 0);
  await markShortsDoor(db, "s1");
  assert.equal(await openShortsDoor(db, "s1", open), "p9");
  assert.equal(await openShortsDoor(db, "s1", open), null, "opened once, not on a second read");
  assert.equal(opened, 1);
  assert.equal(await shortsDoorOnce(db, "s1"), null, "not before it is read");
  raw.prepare("UPDATE sources SET transcript_state = 'ready' WHERE id = 's1'").run();
  /* Two pages opened at once: one of them goes to the shorts. */
  const both = await Promise.all([shortsDoorOnce(db, "s1"), shortsDoorOnce(db, "s1")]);
  assert.deepEqual(both.filter(Boolean), [`/p/p9/shorts?count=${DOOR_SHORTS}`]);
  assert.equal(await shortsDoorOnce(db, "s1"), null, "once: the video's page is its own page after that");
  assert.equal(shortsHref("x"), "/p/x/shorts?count=10");
});

const base = { projectId: "p1", title: "t", sourceId: "s1", sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 1000, keptCount: 0, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, beats: [], job: null, addable: [], blockRule: {}, cutLine: "", rules: [], moments: [], passes: [], view: "shorts" } as unknown as CutData;
const line = (i: number, text: string, ms = 20_000) => ({ id: `s:${i}`, origin: "footage", start_ms: i * 60_000, end_ms: i * 60_000 + ms, struck: false, text, words: [], score: null, why: null });

test("Make these makes the shortlist shown, less what was skipped", () => {
  const blocks = [
    line(0, "I moved house in one day and the kettle was in the last box I opened."),
    line(1, "Nobody tells you the stairs are the hardest part of a move, but they are."),
    line(2, "The van was too small, so we made three trips and argued about all of them."),
  ];
  const html = renderCut({ ...base, blocks, shortCount: 10, shortSkips: ["s:1"] } as unknown as CutData);
  const m = /class="shorts-make-all" data-project="p1" data-blocks="([^"]*)"/.exec(html);
  assert.ok(m, "the button is there");
  assert.deepEqual(m![1].split(","), ["s:0", "s:2"]);
  assert.ok(html.includes(MAKE_ALL(2)));
  assert.equal(MAKE_ALL(1), "Make this short");
  assert.doesNotMatch(renderCut({ ...base, blocks: [], shortCount: 10 } as unknown as CutData), /shorts-make-all/, "nothing to make, no button");
});

test("the routes take each door from the box and check it again", () => {
  const idx = readFileSync("src/index.ts", "utf8");
  assert.match(idx, /if \(b\.door === "shorts" && doorOf\(\{ text: b\.brief \?\? "", video: true \}\) === "shorts"\) await markShortsDoor\(c\.env\.DB, src\.id\);/);
  assert.match(idx, /\(b as \{ door\?: string \}\)\.door === "film" && doorOf\(\{ text: b\.brief \?\? "", video: false \}\) === "film"/);
  assert.match(idx, /const toShorts = await shortsDoorOnce\(c\.env\.DB, src\.id\);\s*if \(toShorts\) return c\.redirect\(toShorts, 302\);/);
  assert.match(readFileSync("src/ingest.ts", "utf8"), /await openShortsDoor\(env\.DB, src\.id, async \(\) => \{/);
  const client = readFileSync("src/ui/client.ts", "utf8");
  assert.match(client, /const door = picked \? "" : doorNow\(\);[\s\S]{0,420}?if \(door === "film" \|\| door === "essay"\) \{/);
  /* And a question never reaches a route that makes something: it is asked where it was typed. */
  assert.match(client, /if \(door === "ask" && window\.askFootage\) \{\s*await window\.askFootage\(brief\.value\.trim\(\), composer\.querySelector\('button\[type="submit"\]'\)\);\s*return;\s*\}/);
  assert.ok(client.indexOf('if (door === "ask" && window.askFootage)') < client.indexOf('if (door === "film" || door === "essay") {'));
  assert.match(client, /door: doorNow\(\) === "shorts" \? "shorts" : null,/);
  assert.match(client, /body: JSON\.stringify\(\{ sourceId: "", brief: brief\.value, door: door, told: \(composer\.querySelector\('input\[name="told"\]:checked'\) \|\| \{\}\)\.value \|\| "" \}\),/);
});

test("the landing page says the same three doors, before anyone signs in", () => {
  const html = renderLanding({ sentTo: null, devLink: null, error: null, google: false } as never);
  const at = DOORS.map(([bring, back]) => [html.indexOf(`>${bring}<`), html.indexOf(`>${back}<`)]);
  for (const [a, b] of at) assert.ok(a > 0 && b > a, String(at));
  /* They were a small table inside the hero, over the box. The owner, 22 Dec, of the page: "so much text and small text and then fine print"; they are the first thing under the hero now, at the size the page is read at (decision 60). */
  assert.ok(html.indexOf(">A long video<") > html.indexOf('id="start"') && html.indexOf(">A long video<") < html.indexOf('id="rough"'), "the doors are the first thing under the hero");
  assert.deepEqual(DOORS.map(([b]) => b), ["A long video", "A script", "A subject"], "in the order the room's box reads them: shorts, film, essay");
});
