/**
 * A GHOST IN ITS PLACE IN THE CUT (src/ghost-place.ts, src/ui/pages/cut.ts
 * ghostsAt and ghostRows, the cut page and its slices in src/index.ts).
 *
 * The canvas runs a clip from outside with its thread's moments. Here the
 * thread is worked out from what is said, each time the cut is read, and a
 * ghost nothing places stays after the cut. Held: which thread, where in
 * it, the reason it gives, every way it declines to place, that the place is
 * a reading of the cut and nothing stored, and that the page, a slice and
 * the page's script all draw the same thing.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { placeGhosts } from "../src/ghost-place.ts";
import type { PoolMoment } from "../src/cut-threads.ts";
import { ghostRows, ghostsAt, renderBlockSlice, renderCut, type CutData } from "../src/ui/pages/cut.ts";

type B = { id: string; origin: string; start_ms: number; end_ms: number; struck: boolean; text: string };
const line = (i: number, text: string, extra: Partial<B> = {}): B => ({ id: `s:${i}`, origin: "footage", start_ms: i * 4000, end_ms: i * 4000 + 4000, struck: false, text, ...extra });
const moment = (id: string, thread: string | null): PoolMoment => ({ id, source_id: "src", start_ms: 0, end_ms: 1, thread_name: thread });

/* A cut by thread: what it costs (two lines), a space to camera, what I'd miss (two lines). */
const CUT: B[] = [
  line(0, "The rent went up again and that is most of what I earn"),
  line(1, "A flat here costs twice what the same flat costs there"),
  { id: "b:voice", origin: "voice", start_ms: 0, end_ms: 12000, struck: false, text: "What it costs adds up to this" },
  line(3, "I would miss the walk along the canal on a Sunday"),
  line(4, "And the people at the market who know my order"),
];
const OF = new Map<string, PoolMoment>([
  ["s:0", moment("m0", "what it costs")],
  ["s:1", moment("m1", "what it costs")],
  ["s:3", moment("m3", "what I'd miss")],
  ["s:4", moment("m4", "what I'd miss")],
]);
const RENT = { ledgerId: "led-rent", quote: "Nobody tells you the rent is the cheap part. The flat is what costs you." };

test("a find sits after the last line of the thread that says what it says, before the space to camera that closes it", () => {
  const at = placeGhosts(CUT, OF, [RENT], "strand");
  assert.deepEqual(at["led-rent"], { after: 1, thread: "what it costs", says: ["rent", "flat", "costs"] });
  /* Opening on one moment is still a cut by thread. */
  assert.equal(placeGhosts(CUT, OF, [RENT], "open")["led-rent"].after, 1);
});

test("the reason is words both say, in the find's order, three at most, and never one only the thread says", () => {
  const long = { ledgerId: "g", quote: "The market, the canal, a Sunday walk, the people: all of it." };
  const p = placeGhosts(CUT, OF, [long], "strand").g;
  assert.equal(p.thread, "what I'd miss");
  assert.deepEqual(p.says, ["market", "canal", "sunday"]);
  assert.equal(p.after, 4);
});

test("it declines rather than guesses: nothing shared, two threads level, or a cut that isn't by thread", () => {
  assert.deepEqual(placeGhosts(CUT, OF, [{ ledgerId: "g", quote: "Turpentine and varnish." }], "strand"), {});
  /* One word, said once by each thread, in lines of the same length. */
  const level: B[] = [line(0, "the kettle was missing again"), line(1, "the kettle was boiling again")];
  const of = new Map([["s:0", moment("a", "first")], ["s:1", moment("b", "second")]]);
  assert.deepEqual(placeGhosts(level, of, [{ ledgerId: "g", quote: "A kettle." }], "strand"), {});
  /* In recorded order the canvas groups by video, and a find's video is its own, at the end. */
  assert.deepEqual(placeGhosts(CUT, OF, [RENT], "time"), {});
  assert.deepEqual(placeGhosts(CUT, OF, [], "strand"), {});
  /* No line of the cut carries a thread: nowhere to put it. */
  assert.deepEqual(placeGhosts(CUT, new Map(), [RENT], "strand"), {});
});

test("a word every thread says doesn't decide, and a word inside another word isn't that word", () => {
  const cut: B[] = [line(0, "the house needed money and the rent was late"), line(1, "the house had a garden")];
  const of = new Map([["s:0", moment("a", "money")], ["s:1", moment("b", "the garden")]]);
  assert.equal(placeGhosts(cut, of, [{ ledgerId: "g", quote: "A house with a garden." }], "strand").g.thread, "the garden");
  /* "different" and "parent" don't say "rent". */
  const trap: B[] = [line(0, "a different parent every week"), line(1, "the rent was late")];
  const of2 = new Map([["s:0", moment("a", "family")], ["s:1", moment("b", "money")]]);
  assert.equal(placeGhosts(trap, of2, [{ ledgerId: "g", quote: "The rent." }], "strand").g.thread, "money");
});

test("what is struck isn't in the cut: it gives no words and isn't a thread's last line", () => {
  const struck = CUT.map((b) => (b.id === "s:1" ? { ...b, struck: true } : b));
  const p = placeGhosts(struck, OF, [RENT], "strand")["led-rent"];
  assert.equal(p.after, 0, "after the last line still in");
  /* "costs" is still said — by the thread's own name. The struck line's "flat" is not. */
  assert.deepEqual(p.says, ["rent", "costs"]);
  /* A thread whose every line is struck is not in the cut at all. */
  const gone = CUT.map((b) => (b.id === "s:0" || b.id === "s:1" ? { ...b, struck: true } : b));
  assert.deepEqual(placeGhosts(gone, OF, [RENT], "strand"), {});
});

test("the place is a reading of the cut: reshape the cut and the ghost moves with its thread", () => {
  const turned = [CUT[3], CUT[4], CUT[0], CUT[1], CUT[2]];
  assert.equal(placeGhosts(turned, OF, [RENT], "strand")["led-rent"].after, 3);
  /* And nothing here writes: no database is passed, and a ghost is no beat. */
  const src = readFileSync("src/ghost-place.ts", "utf8");
  assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\//g, ""), /D1Database|prepare\(|putBeats/);
});

/* ── The page ───────────────────────────────────────────────────────────── */

const blk = (i: number, text: string) => ({ id: `s:${i}`, origin: "footage", start_ms: i * 4000, end_ms: i * 4000 + 4000, struck: false, text, words: [], score: null, why: null });
const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 8000, keptCount: 2, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, job: null, moments: [], addable: [], blockRule: {}, cutLine: "0:12 · 3 blocks", passes: [], rules: [], blocks: [blk(0, "first line"), blk(1, "second line"), blk(2, "third line")], beats: [] } as unknown as CutData;
const G = { ledgerId: "led-1", quote: "Nobody tells you <the rent>.", inS: 2642, url: "https://example.com/v?t=2642s" };
const PLACED = { ...G, place: { after: 1, thread: "what it <costs>", says: ["rent", "flat"] } };

test("on the Cut lens a placed ghost is a row of the cut, after its line and before the next seam, saying why it is there", () => {
  const html = renderCut({ ...base, view: "blocks", ghosts: [PLACED] });
  const second = html.indexOf("second line"), ghost = html.indexOf('class="ghost" id="g-led-1"'), third = html.indexOf("third line");
  assert.ok(second > 0 && second < ghost && ghost < third, "between the second line and the third");
  const seamAfter = html.indexOf('class="seam"', ghost);
  assert.ok(seamAfter > ghost && seamAfter < third, "the seam for inserting at 2 is still between them");
  assert.match(html, /data-thread="what it &lt;costs&gt;"/);
  assert.match(html, /It’s with “What it &lt;costs&gt;” because both say “rent” and “flat”\./);
  assert.match(html.slice(ghost), /action="\/p\/p1\/footage\/finds\/led-1\/out\?back=cut"[^>]*><button type="submit"[^>]*>Take it out</);
  assert.doesNotMatch(html, /id="ghosts"/, "nothing is left to stand after the cut");
  /* Arrived at by its link, it clears the bars that stay at the top (173px on a phone). */
  const margin = Number((html.slice(ghost).match(/scroll-margin-top:(\d+)px/) ?? [])[1]);
  assert.ok(margin >= 173, `scroll-margin-top is ${margin}`);
  /* Still said in the notes: placed or not, it can't go out. */
  assert.match(html, /1 clip from outside isn’t cleared/);
});

test("one that nothing places stays after the cut, beside one that is placed; the Words lens draws neither", () => {
  const html = renderCut({ ...base, view: "blocks", ghosts: [PLACED, { ...G, ledgerId: "led-2" }] });
  assert.ok(html.indexOf('id="g-led-1"') < html.indexOf("third line"));
  const under = html.indexOf('id="ghosts"');
  assert.ok(under > html.indexOf("third line") && html.indexOf('id="g-led-2"') > under);
  assert.equal(html.split('id="g-led-1"').length, 2, "drawn once");
  assert.doesNotMatch(html.slice(under), /It’s with/, "no reason on a ghost with no place");
  assert.equal(ghostRows({ projectId: "p1", ghosts: [PLACED] }), "");
  const words = renderCut({ ...base, view: "script", ghosts: [PLACED] });
  assert.doesNotMatch(words, /class="ghost"/);
  assert.equal(ghostsAt("p1", [PLACED], 1, "script"), "");
});

test("the reason reads as a sentence for one, two and three words", () => {
  const says = (xs: string[]) => ghostsAt("p1", [{ ...G, place: { after: 0, thread: "t", says: xs } }], 0);
  assert.match(says(["rent"]), /because both say “rent”\./);
  assert.match(says(["rent", "flat"]), /because both say “rent” and “flat”\./);
  assert.match(says(["rent", "flat", "costs"]), /because both say “rent”, “flat” and “costs”\./);
});

test("a slice of a long cut draws the ghost where the page would, and only in the slice that holds its line", () => {
  const blocks = (base as unknown as { blocks: unknown[] }).blocks;
  const has = renderBlockSlice("p1", blocks as never, [], 1, 3, "blocks", {}, [PLACED]);
  assert.ok(has.indexOf("second line") < has.indexOf('id="g-led-1"') && has.indexOf('id="g-led-1"') < has.indexOf("third line"));
  assert.doesNotMatch(renderBlockSlice("p1", blocks as never, [], 2, 3, "blocks", {}, [PLACED]), /class="ghost"/);
  assert.doesNotMatch(renderBlockSlice("p1", blocks as never, [], 1, 3, "script", {}, [PLACED]), /class="ghost"/);
});

test("the wiring: one reading of the cut for headings and ghosts, on the page and in a slice; the script steps over a ghost", () => {
  const index = readFileSync("src/index.ts", "utf8");
  const fn = index.slice(index.indexOf("async function cutThreadHeads("), index.indexOf('app.get("/api/projects/:id/blocks"'));
  assert.match(fn, /const momentOf = momentsOfBlocks\(blocks, pool, beatClip, project\.source_id\);\s*const place = placeGhosts\(blocks, momentOf, ghosts, ord\);/);
  assert.match(fn, /heads: threadHeads\(blocks, momentOf, ord\),/);
  assert.match(fn, /ghosts: ghosts\.map\(\(g\) => \(place\[g\.ledgerId\] \? \{ \.\.\.g, place: place\[g\.ledgerId\] \} : g\)\)/);
  assert.match(fn, /if \(ord !== "strand" && ord !== "open"\) return \{ heads: \{\}, ghosts \};/, "a cut not by thread keeps its ghosts, unplaced");
  assert.match(index, /const byThread = view === "blocks" \? await cutThreadHeads\(c\.env\.DB, project, user\.id, blocks, openNow\) : \{ heads: \{\}, ghosts: openNow \};/);
  const slice = index.slice(index.indexOf('app.get("/api/projects/:id/blocks"'), index.indexOf('app.get("/api/projects/:id/find"'));
  assert.match(slice, /await cutThreadHeads\(\s*c\.env\.DB, project, user\.id, blocks,\s*\(await openGhosts\(c\.env\.DB, project\.id\)\)/);
  assert.match(slice, /byThread\.heads, byThread\.ghosts\),/);
  /* Put it in from the cut comes back to the ghost; Take it out has nothing to come back to. */
  assert.match(index, /`\/p\/\$\{project\.id\}\/cut\$\{move === "in" \? `#g-\$\{encodeURIComponent\(id\)\}` : ""\}`/);
  const client = readFileSync("src/ui/client.ts", "utf8");
  assert.match(client, /while \(sm && !sm\.classList\.contains\("seam"\) && !sm\.classList\.contains\("blk"\)\) sm = sm\[step\];\s*if \(sm && sm\.classList\.contains\("seam"\)\) sm\.setAttribute\("data-here", "1"\);/);
});
