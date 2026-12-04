/**
 * THE CUT, BY THREAD (src/cut-threads.ts) — the canvas's Cut lens groups its
 * moments under "Thread 1  Why leave  2 moments · 0:00 to 1:27". Held here:
 * which moment each block carries, where the headings go, what they say, and
 * when there are none — because a heading that numbers the same thread twice
 * would agree with the rule rather than with the cut.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { momentsOfBlocks, threadHeads, type BlockLike, type PoolMoment } from "../src/cut-threads.ts";
import { renderBlockSlice, renderCut, type CutData } from "../src/ui/pages/cut.ts";

const mom = (id: string, source_id: string, s: number, e: number, thread_name: string | null): PoolMoment => ({ id, source_id, start_ms: s * 1000, end_ms: e * 1000, thread_name });
const blk = (id: string, s: number, e: number, extra: Partial<BlockLike> = {}): BlockLike => ({ id, origin: "footage", start_ms: s * 1000, end_ms: e * 1000, struck: false, ...extra });

/* The canvas's sample, shaped as an assembled cut: beats from three vlogs, one thread at a time, a space to camera after each. */
const POOL = [mom("1", "A", 0, 40, "why leave"), mom("2", "B", 100, 147, "why leave"), mom("3", "C", 10, 60, "what it costs"), mom("4", "A", 200, 230, "the house")];
const BLOCKS: BlockLike[] = [
  blk("b:x1", 0, 40), blk("b:x2", 100, 147), { id: "b:v1", origin: "voice", start_ms: 0, end_ms: 12000, struck: false },
  blk("b:x3", 10, 60), blk("b:x4", 200, 230, { struck: true }), blk("b:x5", 200, 230),
];
const CLIP = { "b:x1": "1", "b:x2": "2", "b:x3": "3", "b:x4": "4", "b:x5": "4" };

test("a beat carries the moment it names; a line of the cut's own video, the moment its midpoint falls in", () => {
  const m = momentsOfBlocks(BLOCKS, POOL, CLIP, null);
  assert.deepEqual([...m.entries()].map(([b, x]) => [b, x.id]), [["b:x1", "1"], ["b:x2", "2"], ["b:x3", "3"], ["b:x4", "4"], ["b:x5", "4"]]);
  /* Segments of the project's own video: by midpoint, and only its own video's moments. */
  const own = momentsOfBlocks([blk("s:0", 0, 15), blk("s:1", 15, 30), blk("s:2", 30, 45)], [mom("9", "OWN", 18, 26, "t"), mom("8", "OTHER", 0, 10, "u")], {}, "OWN");
  assert.deepEqual([...own.entries()].map(([b, x]) => [b, x.id]), [["s:1", "9"]]);
});

test("the headings: over each thread's first block, numbered, with its moments and where it sits in the cut", () => {
  const heads = threadHeads(BLOCKS, momentsOfBlocks(BLOCKS, POOL, CLIP, null), "strand");
  assert.deepEqual(heads, {
    0: { kicker: "Thread 1", name: "Why leave", meta: "2 moments · 0:00 to 1:39" },
    3: { kicker: "Thread 2", name: "What it costs", meta: "1 moment · 1:39 to 2:29" },
    4: { kicker: "Thread 3", name: "The house", meta: "1 moment · 2:29 to 2:59" },
  });
  /* The space to camera belongs to the thread it follows (it carries its twelve seconds); a struck line counts no time and no moment. */
  const struck = [blk("b:x1", 0, 40), blk("b:x2", 100, 147, { struck: true }), blk("b:x3", 10, 60)];
  assert.deepEqual(threadHeads(struck, momentsOfBlocks(struck, POOL, CLIP, null), "strand")[0], { kicker: "Thread 1", name: "Why leave", meta: "1 moment · 0:00 to 0:40" });
  /* Opens on one moment first: the canvas's "Opens on", and the threads numbered after it. */
  const open = threadHeads(BLOCKS, momentsOfBlocks(BLOCKS, POOL, CLIP, null), "open");
  assert.equal(open[0].kicker, "Opens on");
  assert.equal(open[3].kicker, "Thread 1");
  /* Put back by hand: a moment with no thread. */
  const hand = threadHeads([blk("b:x1", 0, 40), blk("b:h", 0, 5)], momentsOfBlocks([blk("b:x1", 0, 40), blk("b:h", 0, 5)], [...POOL, mom("h", "A", 0, 5, null)], { "b:x1": "1", "b:h": "h" }, null), "strand");
  assert.deepEqual(hand[1], { kicker: "", name: "Put back by hand", meta: "1 moment · 0:40 to 0:45" });
});

test("no headings when they would say something untrue or nothing at all", () => {
  const m = momentsOfBlocks(BLOCKS, POOL, CLIP, null);
  assert.deepEqual(threadHeads(BLOCKS, m, "time"), {}, "in recorded order the canvas groups by video, not by thread");
  assert.deepEqual(threadHeads(BLOCKS, m, "given"), {}, "an order given by hand");
  assert.deepEqual(threadHeads(BLOCKS.slice(0, 2), m, "strand"), {}, "one thread is no grouping");
  /* A thread that comes round again: the cut isn't one thread at a time, so nothing says it is. */
  const back = [blk("b:x1", 0, 40), blk("b:x3", 10, 60), blk("b:x2", 100, 147)];
  assert.deepEqual(threadHeads(back, momentsOfBlocks(back, POOL, CLIP, null), "strand"), {});
});

test("on the page: before the seam above the thread's first block, on the Cut lens only, and the same in a slice further down", () => {
  const heads = threadHeads(BLOCKS, momentsOfBlocks(BLOCKS, POOL, CLIP, null), "strand");
  const blocks = BLOCKS.map((b) => ({ ...b, text: `line ${b.id}`, words: [], score: null, why: null }));
  const slice = renderBlockSlice("p1", blocks as never, [], 2, 6, "blocks", heads);
  /* Blocks 2..5: the heading over block 3 sits after block 2's row and before the seam above block 3. */
  const at3 = slice.indexOf('class="thread-head"');
  assert.ok(at3 > slice.indexOf("line b:v1") && at3 < slice.indexOf("line b:x3"));
  assert.match(slice.slice(at3), /^[^]*?Thread 2[^]*?What it costs[^]*?1 moment · 1:39 to 2:29/);
  /* Nothing but the heading between block 2 and the seam above block 3: the block's neighbours stay its seams. */
  assert.doesNotMatch(slice.slice(slice.indexOf("line b:v1"), at3), /class="seam/, "the heading comes before the seam, not after it");
  assert.match(slice.slice(at3, slice.indexOf("line b:x3")), /class="seam/);
  assert.equal(slice.split('class="thread-head"').length - 1, 2, "Thread 2 and Thread 3; Thread 1 was over block 0, on the page");
  assert.ok(!renderBlockSlice("p1", blocks as never, [], 2, 6, "script", heads).includes("thread-head"), "the Words lens is everything you said, not grouped");
});

test("renderCut draws the first window's headings, and none without them", async () => {
  const { readFileSync } = await import("node:fs");
  /* The page's own route passes them only on the Cut lens; the renderer keeps them to it too. */
  const index = readFileSync("src/index.ts", "utf8");
  assert.match(index, /const byThread = view === "blocks" \? await cutThreadHeads\(/);
  assert.match(index, /threadHeads: byThread\.heads,/);
  const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 0, keptCount: 0, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, beats: [], job: null, moments: [], addable: [], blockRule: {}, cutLine: "", passes: [], rules: [] } as unknown as CutData;
  const blocks = BLOCKS.map((b) => ({ ...b, text: `line ${b.id}`, words: [], score: null, why: null })) as never;
  const heads = threadHeads(BLOCKS, momentsOfBlocks(BLOCKS, POOL, CLIP, null), "strand");
  const html = renderCut({ ...base, blocks, threadHeads: heads });
  assert.equal(html.split('class="thread-head"').length - 1, 3);
  assert.ok(html.indexOf("Why leave") < html.indexOf("line b:x1"), "Thread 1 over the first block");
  assert.ok(!renderCut({ ...base, blocks }).includes('class="thread-head"'));
});
