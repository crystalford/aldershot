/**
 * LEVELS MATCHED ACROSS SOURCES (container/levels.mjs; the render plan's
 * `matchLevels`, src/edl.ts): one gain per video, so a cut from several
 * doesn't jump in loudness at the joins.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error — the encoder's own module, plain JavaScript
import { LEAST_DB, levelGains, MOST_DB, partLufs, SILENT_LUFS } from "../container/levels.mjs";
import { buildRenderPlan, footageSources, type Edl } from "../src/edl.ts";

const report = (i: string) => `[Parsed_loudnorm_0 @ 0x1]\n{\n\t"input_i" : "${i}",\n\t"input_tp" : "-3.0",\n\t"input_lra" : "4.0"\n}`;

test("a part's loudness from ffmpeg's report; silence and a missing report are no measurement", () => {
  assert.equal(partLufs(report("-23.40")), -23.4);
  assert.equal(partLufs(report("-inf")), null);
  assert.equal(partLufs(report(String(SILENT_LUFS - 5))), null);
  assert.equal(partLufs("no report here"), null);
  assert.equal(partLufs(""), null);
});

test("one gain per video: its parts measured together, brought to where all of them sit", () => {
  /* A loud kitchen and a quiet car, 10 dB apart, equal time: each meets the other halfway, near enough. */
  const g = levelGains([
    { source: "kitchen", lufs: -16, secs: 10 },
    { source: "kitchen", lufs: -16, secs: 10 },
    { source: "car", lufs: -26, secs: 20 },
  ]);
  assert.equal(g.size, 2);
  assert.ok(g.get("kitchen") < 0 && g.get("car") > 0, JSON.stringify([...g]));
  /* After the gains the two sit at the same level. */
  assert.ok(Math.abs(-16 + g.get("kitchen") - (-26 + g.get("car"))) < 0.2);
  /* Weighted by time: a long quiet video pulls the target toward itself, so it moves less. */
  const long = levelGains([{ source: "a", lufs: -16, secs: 5 }, { source: "b", lufs: -26, secs: 95 }]);
  assert.ok(Math.abs(long.get("b")) < Math.abs(long.get("a")));
});

test("nothing to match with one video, a gain too small to hear is none, and a wild one is held", () => {
  assert.equal(levelGains([{ source: "a", lufs: -20, secs: 5 }, { source: "a", lufs: -30, secs: 5 }]).size, 0, "inside one video nothing moves");
  assert.equal(levelGains([{ source: "a", lufs: -20, secs: 5 }, { source: "b", lufs: null, secs: 5 }]).size, 0, "a silent second video is not a second level");
  const near = levelGains([{ source: "a", lufs: -20, secs: 5 }, { source: "b", lufs: -20.6, secs: 5 }]);
  assert.deepEqual([...near.values()], [0, 0], `under ${LEAST_DB} dB either way is left alone`);
  const wild = levelGains([{ source: "a", lufs: -10, secs: 5 }, { source: "b", lufs: -55, secs: 5 }]);
  assert.ok([...wild.values()].every((v: number) => Math.abs(v) <= MOST_DB));
  assert.equal(wild.get("b"), MOST_DB);
});

test("the render plan asks for it when the cut plays footage from two videos, and not for one", () => {
  const cut = (sourceKey: string, extra: object = {}) => ({ blockId: "b", sourceKey, previewKey: sourceKey, start_ms: 0, end_ms: 1000, text: "", ...extra });
  const edl = (cuts: object[]) => ({ cuts, durationMs: 1000 }) as unknown as Edl;
  assert.equal(footageSources(edl([cut("a"), cut("a")])), 1);
  assert.equal(buildRenderPlan(edl([cut("a"), cut("a")]), "mp4_720", "16:9").matchLevels, undefined);
  assert.equal(buildRenderPlan(edl([cut("a"), cut("b")]), "mp4_720", "16:9").matchLevels, true);
  /* A card and a recorded voice are not a second video. */
  assert.equal(buildRenderPlan(edl([cut("a"), cut("", { card: "Words" }), cut("v.webm", { audioOnly: true })]), "mp4_720", "16:9").matchLevels, undefined);
});

test("the encoder levels only footage, from one place, after the parts and before the join", async () => {
  const { readFileSync } = await import("node:fs");
  const enc = readFileSync("container/render.mjs", "utf8");
  const at = enc.indexOf("if (plan.matchLevels) {");
  assert.ok(at > enc.indexOf("await pool(cuts, LANES, encode,") && at < enc.indexOf('job.stage = "joining it up";'));
  assert.ok(enc.includes('const plain = (c) => c && !c.svg && !c.card && !c.audioOnly && !c.voiceUrl && (c.key || c.url);'));
  assert.ok(enc.includes("const gains = levelGains(measured.filter(Boolean));"));
  assert.ok(enc.includes('"-af", `volume=${gains.get(measured[i].source)}dB`,'));
  assert.ok(readFileSync("container/Dockerfile", "utf8").includes("COPY levels.mjs ."), "the module goes into the image");
});
