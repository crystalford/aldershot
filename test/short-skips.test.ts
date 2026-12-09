/**
 * KEEP OR SKIP, REMEMBERED (src/short-skips.ts).
 *
 * In the person's terms: skip a line on the Shorts lens, come back tomorrow,
 * and it is still skipped — marked, last in the list, and out of the count
 * of what there is to post. Take the skip back and it is as it was.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { renderCut, type CutData } from "../src/ui/pages/cut.ts";
import { setShortSkip, shortSkips } from "../src/short-skips.ts";
import { fakeD1 } from "./helpers/fake-d1.ts";
import type { Block } from "../src/blocks.ts";

const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  raw.exec("CREATE TABLE v2_projects (id TEXT PRIMARY KEY)");
  /* The table as the app creates it, so the test can't pass on a shape the app doesn't have. */
  const ddl = /CREATE TABLE IF NOT EXISTS short_skips \([\s\S]*?\n\s*\);/.exec(readFileSync("migrations/schema.sql", "utf8"));
  assert.ok(ddl, "the schema has no short_skips table");
  raw.exec(ddl![0]);
  raw.exec("INSERT INTO v2_projects (id) VALUES ('p1'), ('p2')");
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};

test("a skip is kept, per cut, and taking it back keeps the row", async () => {
  const { raw, db } = fresh();
  assert.deepEqual([...(await shortSkips(db, "p1"))], []);
  await setShortSkip(db, "p1", "s:3", true, 100);
  await setShortSkip(db, "p1", "s:7", true, 110);
  await setShortSkip(db, "p2", "s:1", true, 120);
  assert.deepEqual([...(await shortSkips(db, "p1"))].sort(), ["s:3", "s:7"]);
  /* Another cut's skips are its own. */
  assert.deepEqual([...(await shortSkips(db, "p2"))], ["s:1"]);
  /* Skipped twice is skipped once. */
  await setShortSkip(db, "p1", "s:3", true, 130);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM short_skips WHERE project_id='p1'").get() as { n: number }).n, 2);
  /* Taken back: not skipped, and the row is still there with when it changed. */
  await setShortSkip(db, "p1", "s:3", false, 140);
  assert.deepEqual([...(await shortSkips(db, "p1"))], ["s:7"]);
  assert.deepEqual({ ...(raw.prepare("SELECT skipped, at FROM short_skips WHERE project_id='p1' AND block_id='s:3'").get() as object) }, { skipped: 0, at: 140 });
  /* And skipped again. */
  await setShortSkip(db, "p1", "s:3", true, 150);
  assert.deepEqual([...(await shortSkips(db, "p1"))].sort(), ["s:3", "s:7"]);
});

/* Three lines that are each a short: long enough, and the same grade, so the order is the order they're said in. */
const line = (id: string, text: string, startS: number): Block =>
  ({
    id, origin: "footage" as const, start_ms: startS * 1000, end_ms: (startS + 30) * 1000, text,
    words: text.split(" ").map((w, i) => ({ w, s: startS + i * 0.4, e: startS + i * 0.4 + 0.35 })),
    struck: false, score: null, why: null, label: null, mediaKey: null, previewKey: null, voiceKey: null, posterKey: null,
  }) satisfies Block;
const base = {
  projectId: "p1", title: "whether to leave", sourceId: "sA", sourceTitle: "Sunday", sourceKey: null, posterKey: null,
  blocks: [
    line("s:0", "So I'm going. Not because it's better there. Because staying is the only decision I've never actually made.", 0),
    line("s:1", "The kettle was the last thing in the box. I'd packed everything else and couldn't make myself put it in.", 40),
    line("s:2", "Nobody tells you the passport office closes at four. I found out at ten past, standing outside it.", 80),
  ],
  beats: [], cuts: [], view: "shorts", windowSize: 60, keptCount: 3, runtimeMs: 90_000,
  cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } },
  renders: [], job: null, passes: [], rules: [], moments: [], addable: [], blockRule: {}, cutLine: "1:30 · 3 blocks", projects: [],
} as unknown as CutData;
const shorts = (d: Partial<CutData> = {}) => renderCut({ ...base, ...d });
const rowIds = (html: string) => [...html.matchAll(/data-short-row="([^"]+)"/g)].map((m) => m[1]);
const focus = (html: string) => html.slice(html.indexOf('class="short-focus"')).slice(0, 12000);
const stats = (html: string) => /(\d+ shorts? · [\d:]+ to post[^<]*)</.exec(html)![1];

test("nothing skipped: every line in the order it is said, all of them to post", () => {
  const html = shorts();
  assert.deepEqual(rowIds(html), ["s:0", "s:1", "s:2"]);
  assert.equal(stats(html), "3 shorts · 1:30 to post");
  assert.doesNotMatch(html, /SKIPPED/);
  assert.match(focus(html), /data-short-state[^>]*>KEEPING</);
  assert.match(focus(html), /class="short-skip" data-project="p1" data-short="s:0" data-skipped="0"[^>]*>Skip it</);
});

test("ACCEPTANCE: a skipped line is still there, marked, last, and out of what there is to post", () => {
  const html = shorts({ shortSkips: ["s:0"] });
  /* Still in the list, after the ones still to decide. */
  assert.deepEqual(rowIds(html), ["s:1", "s:2", "s:0"]);
  const row = html.slice(html.indexOf('data-short-row="s:0"'), html.indexOf('data-short-row="s:0"') + 700);
  assert.match(row, /opacity:\.5/);
  assert.match(row, />SKIPPED</);
  const other = html.slice(html.indexOf('data-short-row="s:1"'), html.indexOf('data-short-row="s:1"') + 700);
  assert.doesNotMatch(other.slice(0, other.indexOf("data-content")), /SKIPPED|opacity/);
  /* The count and the time are what is left to post. */
  assert.equal(stats(html), "2 shorts · 1:00 to post · 1 skipped");
  /* The card in front of you is the first one still to decide. */
  assert.match(focus(html).slice(0, 200), /data-short="s:1"/);
  assert.match(focus(html), /data-short-state[^>]*>KEEPING</);
});

test("opened on its own link, a skipped line says so and offers to keep it", () => {
  const html = shorts({ shortSkips: ["s:0"], shortId: "s:0" });
  const f = focus(html);
  assert.match(f.slice(0, 200), /data-short="s:0"/);
  assert.match(f, /data-short-state[^>]*>SKIPPED</);
  assert.doesNotMatch(f, /data-short-state[^>]*>KEEPING</);
  assert.match(f, /class="short-skip" data-project="p1" data-short="s:0" data-skipped="1"[^>]*>Keep it</);
});

test("everything skipped: nothing to post, and the list is whole", () => {
  const html = shorts({ shortSkips: ["s:0", "s:1", "s:2", "s:99"] });
  assert.deepEqual(rowIds(html), ["s:0", "s:1", "s:2"]);
  assert.equal(stats(html), "0 shorts · 0:00 to post · 3 skipped");
});

test("the button saves, and puts the card back if it couldn't; the page is fed the cut's own skips", () => {
  const client = readFileSync("src/ui/client.ts", "utf8");
  const h = client.slice(client.indexOf('document.querySelectorAll(".short-skip")'));
  const handler = h.slice(0, h.indexOf("});\n});") + 8);
  assert.match(handler, /fetch\("\/api\/projects\/" \+ btn\.getAttribute\("data-project"\) \+ "\/short-skip"/);
  assert.match(handler, /body: JSON\.stringify\(\{ block: btn\.getAttribute\("data-short"\), skipped: !was \}\)/);
  assert.match(handler, /if \(!res\.ok\) throw/);
  assert.match(handler, /catch \{\s*show\(was\);/);
  const index = readFileSync("src/index.ts", "utf8");
  assert.match(index, /shortSkips: \[\.\.\.\(await shortSkips\(c\.env\.DB, project\.id\)\)\],/);
  const route = index.slice(index.indexOf('app.post("/api/projects/:id/short-skip"'), index.indexOf('app.post("/api/projects/:id/shorts-from-line"'));
  assert.match(route, /getProject\(c\.env\.DB, c\.req\.param\("id"\), user\.id\)/);
  assert.match(route, /typeof b\.skipped !== "boolean"/);
  assert.match(route, /setShortSkip\(c\.env\.DB, project\.id, block, b\.skipped\)/);
});
