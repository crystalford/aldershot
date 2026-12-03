/**
 * WHAT IS LEFT TO RECORD (src/ui/pages/cut.ts, recordBand) — the canvas's band
 * under the cut's line: "2 spaces to camera left … About 2 minutes, sitting
 * down", and a red Record. Held here: when it shows, what it counts, which
 * line its button goes to, and that the button goes there rather than
 * starting the microphone.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { recordBand, renderCut, type CutData } from "../src/ui/pages/cut.ts";

const beat = (id: string, rec: boolean, extra: Record<string, unknown> = {}) => ({ id, kind: "vo", media_r2_key: rec ? `k/${id}` : null, clip_id: null, text: `Line ${id}`, ...extra });
const blk = (id: string) => ({ id, origin: id.startsWith("b:") ? "voice" : "footage", start_ms: 0, end_ms: 4000, struck: false, text: `line ${id}`, words: [], score: null, why: null });
/* The beats table's order is not the cut's: the cut puts b:c before b:a. */
const BLOCKS = [blk("s:0"), blk("b:c"), blk("s:1"), blk("b:a"), blk("b:r")];
const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 0, keptCount: 0, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, job: null, moments: [], addable: [], blockRule: {}, cutLine: "", passes: [], rules: [], blocks: BLOCKS } as unknown as CutData;
const at = (beats: unknown[]) => ({ ...base, beats } as unknown as CutData);

test("nothing to say, no band: none to record, all recorded, or the only one struck", () => {
  assert.equal(recordBand(at([])), "");
  assert.equal(recordBand(at([beat("a", true), beat("r", true)])), "");
  assert.equal(recordBand(at([beat("a", false, { struck: 1 }), beat("r", true)])), "");
  /* A beat that isn't said to camera isn't a space to camera. */
  assert.equal(recordBand(at([{ ...beat("a", false), kind: "clip" }])), "");
});

test("it counts what is left, and the time it takes sitting down", () => {
  const one = recordBand(at([beat("a", false), beat("r", true)]));
  assert.ok(one.includes("1 space to camera left. About 1 minute, sitting down."));
  assert.match(one, />Record it</);
  const three = recordBand(at([beat("a", false), beat("c", false), beat("r", false, { kind: "react" })]));
  assert.ok(three.includes("3 spaces to camera left. About 2 minutes, sitting down."), "forty seconds a space, as the canvas reckons");
  assert.match(three, />Record the 3</);
});

test("the button goes to the first one in the cut, and does not start the microphone", () => {
  const html = recordBand(at([beat("a", false), beat("c", false)]));
  assert.match(html, /class="rec-next" data-block="b:c" data-index="1"/, "b:c comes first in the cut, whatever the beats table says");
  assert.doesNotMatch(html, /blk-record/, "the line's own Record starts recording; this one only takes you there");
  /* A beat with no block on this cut: the band still counts it, with nowhere to send you. */
  const lost = recordBand(at([beat("zz", false)]));
  assert.ok(lost.includes("1 space to camera left"));
  assert.doesNotMatch(lost, /rec-next/);
  /* The client: to the line, then onto its Record. */
  const client = readFileSync("src/ui/client.ts", "utf8");
  const h = client.slice(client.indexOf('closest(".rec-next")'), client.indexOf('closest(".rec-next")') + 500);
  assert.match(h, /window\.goToBlock\(id/);
  assert.match(h, /querySelector\("\.blk-record"\)[\s\S]*?\.focus\(/);
  assert.doesNotMatch(h, /record\(/, "never record() from here");
});

test("on the Cut lens the band says it; the Words lens keeps the line's note", () => {
  const d = at([beat("a", false), beat("r", true)]);
  const cut = renderCut({ ...d, view: "blocks" });
  assert.equal(cut.split('class="rec-band"').length - 1, 1);
  assert.doesNotMatch(cut, /1 of 2 recorded — next:/, "said once, in the band");
  const words = renderCut({ ...d, view: "script" });
  assert.ok(!words.includes('class="rec-band"'));
  assert.match(words, /1 of 2 recorded — next:/);
});
