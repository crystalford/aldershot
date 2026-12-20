/**
 * THE ESCAPE HATCH, as a file.
 *
 * Phase 1's last acceptance item is "the OTIO opens in Resolve with the cuts
 * intact", and nothing in a sandbox can open Resolve. What CAN be pinned is
 * everything that would stop it opening: the schema names, the ordering, the
 * arithmetic, and the two things a timeline carries that a render does not —
 * a gap where a voiceover has no picture, and a receipt on every clip.
 *
 * scripts/check-otio.cjs reads the same file back with the real
 * OpenTimelineIO library, which is the closest a machine without an NLE can
 * get to the acceptance. This file is what runs every time.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { RATE, buildOtio, clipName, duckEffect, otioJson, type MediaInfo } from "../src/otio.ts";
import type { Edl, EdlCut } from "../src/edl.ts";
import { exportPanel } from "../src/ui/pages/export.ts";

const cut = (over: Partial<EdlCut> = {}): EdlCut => ({
  /* Every cut names the block it came from; see EdlCut.blockId. */
  blockId: "s:1",
  sourceKey: "u1/a.mp4",
  previewKey: "u1/a.edit.mp4",
  start_ms: 1_000,
  end_ms: 3_000,
  text: "the honest version is I don't like who I am here",
  ...over,
});

const edl = (cuts: EdlCut[]): Edl => ({
  cuts,
  durationMs: cuts.reduce((n, c) => n + (c.end_ms - c.start_ms), 0),
});

const media = new Map<string, MediaInfo>([
  ["u1/a.mp4", { name: "tuesday.mp4", durationMs: 40_000 }],
]);

const opts = { name: "Whether to leave", media, timing: "forced" as const };

/* Narrow views into the JSON, so a test reads like the file does. */
const tracks = (o: unknown) => (o as { tracks: { children: Array<Record<string, unknown>> } }).tracks.children;
const items = (t: Record<string, unknown>) => t.children as Array<Record<string, unknown>>;
const span = (it: Record<string, unknown>) => {
  const r = it.source_range as { start_time: { value: number }; duration: { value: number } };
  return [r.start_time.value, r.duration.value];
};

test("a cut becomes a clip, in order, at the times it was cut at", () => {
  const o = buildOtio(edl([cut(), cut({ start_ms: 10_000, end_ms: 12_500 })]), opts);
  const v = items(tracks(o)[0]);
  assert.equal(v.length, 2);
  assert.deepEqual(span(v[0]), [1_000, 2_000]);
  assert.deepEqual(span(v[1]), [10_000, 2_500]);
  assert.equal(v[0].OTIO_SCHEMA, "Clip.1");
});

test("the time base is milliseconds, which is what this product knows", () => {
  /*
   * A rate of 25 would be inventing a number: nothing in this product has
   * ever measured a source's frame rate. 1000 says what is true, and the NLE
   * rounds to its own frame on import.
   */
  assert.equal(RATE, 1000);
  const o = buildOtio(edl([cut()]), opts);
  const r = items(tracks(o)[0])[0].source_range as { start_time: { rate: number } };
  assert.equal(r.start_time.rate, 1000);
});

test("every clip carries the receipt: its source, its words, and what the times are worth", () => {
  /*
   * Invariant 4 at the edge of the product. A cut opened in somebody else's
   * editor and finished there still knows what it is made of — and `timing`
   * is the honest half: a recogniser timing exported as if it were frame
   * accurate is the lie this metadata exists to prevent.
   */
  const o = buildOtio(edl([cut()]), opts);
  const meta = (items(tracks(o)[0])[0].metadata as { aldershot: Record<string, unknown> }).aldershot;
  assert.equal(meta.sourceKey, "u1/a.mp4");
  assert.equal(meta.timing, "forced");
  assert.match(String(meta.quote), /honest version/);

  const soft = buildOtio(edl([cut()]), { ...opts, timing: "recogniser" });
  const softMeta = (items(tracks(soft)[0])[0].metadata as { aldershot: Record<string, unknown> }).aldershot;
  assert.equal(softMeta.timing, "recogniser", "the file says what it is, not what we wish it were");
});

test("a clip points at a filename, never at our storage", () => {
  /*
   * Every link this product could write is presigned and expires, so an
   * .otio carrying one opens today and relinks to nothing next week — a
   * failure that arrives after the person has moved on.
   */
  const o = buildOtio(edl([cut()]), opts);
  const ref = items(tracks(o)[0])[0].media_reference as Record<string, unknown>;
  assert.equal(ref.target_url, "tuesday.mp4");
  assert.doesNotMatch(String(ref.target_url), /http|\?|X-Amz|Signature/i);
  const avail = ref.available_range as { duration: { value: number } };
  assert.equal(avail.duration.value, 40_000, "how long the whole source is, so a trim can be undone");
});

test("a source we have no name for falls back to its key rather than to nothing", () => {
  const o = buildOtio(edl([cut({ sourceKey: "u1/unknown.mp4" })]), opts);
  const ref = items(tracks(o)[0])[0].media_reference as Record<string, unknown>;
  assert.equal(ref.target_url, "u1/unknown.mp4");
  assert.equal(ref.available_range, null, "and claims no duration it does not know");
});

/* ── Sound ──────────────────────────────────────────────────────────────── */

test("a cut with no picture is a gap on the picture track", () => {
  /*
   * The renderer already treats this as a special case — a .webm of somebody
   * talking has no video stream to filter. A timeline has a place for it: a
   * hole in the picture and the recording underneath, which is what it is.
   */
  const o = buildOtio(edl([cut({ audioOnly: true, voiceKey: "u1/v.webm" })]), opts);
  const [v, a] = tracks(o);
  assert.equal(items(v)[0].OTIO_SCHEMA, "Gap.1");
  assert.equal(items(a)[0].OTIO_SCHEMA, "Clip.1");
  assert.equal(a.kind, "Audio");
});

test("a voiceover is held at its moment by the gap in front of it", () => {
  /*
   * THE GAPS ARE LOAD-BEARING. A track that simply listed the voice clips
   * would stack them at the head of the timeline — the failure that looks
   * fine until you press play.
   */
  const o = buildOtio(
    edl([
      cut({ start_ms: 0, end_ms: 4_000 }),
      cut({ start_ms: 0, end_ms: 2_000, voiceKey: "u1/v.webm" }),
    ]),
    opts,
  );
  const a = items(tracks(o)[1]);
  assert.equal(a.length, 2);
  assert.equal(a[0].OTIO_SCHEMA, "Gap.1");
  assert.deepEqual(span(a[0]), [0, 4_000], "four seconds of picture before the voice starts");
  assert.equal(a[1].OTIO_SCHEMA, "Clip.1");
});

test("a cut with no voice anywhere gets no audio track to delete", () => {
  const o = buildOtio(edl([cut(), cut()]), opts);
  /* The picture and its captions; no audio track. */
  assert.deepEqual((tracks(o) as Array<{ name: string; kind: string }>).map((t) => [t.name, t.kind]), [["V1", "Video"], ["Captions", "Video"]]);
});

/* ── The shape of the file ──────────────────────────────────────────────── */

test("the timeline is named after the project and says what it leaves out", () => {
  const o = buildOtio(edl([cut()]), opts) as Record<string, unknown>;
  assert.equal(o.name, "Whether to leave");
  assert.equal(o.OTIO_SCHEMA, "Timeline.1");
  const meta = (o.metadata as { aldershot: Record<string, unknown> }).aldershot;
  /* Somebody who opens this and wonders where the captions or the loudness went should find the answer here. */
  assert.match(String(meta.note), /Captions are on their own track, switched off/);
  assert.match(String(meta.note), /The loudness pass and matched levels are rendered rather than described/);
  assert.equal(meta.durationMs, 2_000);
});

test("a clip is named after what is said in it", () => {
  /* Forty consecutive slots reading "u1/a.mp4" tell an editor nothing. */
  assert.equal(clipName("short line"), "short line");
  assert.equal(clipName("one two three four", 9), "one two…");
  assert.equal(clipName("   spaced   out  "), "spaced out");
  assert.equal(clipName(""), "clip", "a clip with no words still needs a name");
});

test("the file is JSON, and ends in a newline like a file should", () => {
  const text = otioJson(edl([cut()]), opts);
  assert.ok(text.endsWith("\n"));
  assert.deepEqual(JSON.parse(text), buildOtio(edl([cut()]), opts));
});

test("an empty cut makes an empty timeline rather than throwing", () => {
  /* The route refuses this case before it gets here — but a builder that
     threw would turn a 422 into a 500 the day something else called it. */
  const o = buildOtio(edl([]), opts);
  assert.equal(items(tracks(o)[0]).length, 0);
});

test("what the export panel promises is what the file carries", () => {
  /*
   * THE SENTENCE AND THE FILE HAVE TO AGREE.
   *
   * The panel's line was a disclaimer — captions and sound work stay here —
   * and said nothing about what arrives. The useful half is that every clip
   * carries a receipt: the quote it contains, the source it came from, and
   * whether the word timings are forced-aligned or the recogniser's own.
   * src/otio.ts has written that since the day the export existed and no
   * surface mentioned it, which matters because three competitors assessed
   * this autumn hand over a project file and none of them puts provenance
   * in one.
   *
   * Pinned from both ends: the claim is read out of the panel and the three
   * fields are read out of the file. Dropping either side goes red, which is
   * the point — a promise about a file is worth exactly as much as the file.
   */
  const panel = exportPanel("p1", "free");
  for (const claim of ["named by what is said in it", "its quote, its source and where its timings came from"]) {
    assert.ok(panel.includes(claim), `the panel stopped claiming: ${claim}`);
  }

  const o = buildOtio(edl([cut()]), opts);
  const first = items(tracks(o)[0])[0] as {
    name: string;
    metadata: { aldershot: { quote: string; sourceKey: string; timing: string } };
  };
  assert.ok(first.name, "a clip with no name breaks the first claim");
  const receipt = first.metadata.aldershot;
  assert.ok(receipt.quote, "no quote on the clip");
  assert.ok(receipt.sourceKey, "no source on the clip");
  assert.ok(receipt.timing, "no timing provenance on the clip");

  /* And the limit is still stated, because it is still true of what is left: the loudness pass is rendered rather than
     described. Captions, the duck and cards are in the file since 20 Dec, and the panel says so. */
  for (const limit of ["Captions come on a track of their own", "the loudness pass is rendered rather than described"]) {
    assert.ok(panel.includes(limit), `the panel stopped admitting: ${limit}`);
  }
});

/* ── Captions, the duck and cards, described (20 Dec) ───────────────────── */

test("the captions are a track of their own, off, one clip per cue at its time, carrying its words", () => {
  const o = buildOtio(edl([cut({ text: "First line here" }), cut({ text: "Second one" })]), opts);
  const caps = (tracks(o) as Array<{ name: string; enabled: boolean; children: Array<Record<string, any>> }>).find((t) => t.name === "Captions")!;
  assert.equal(caps.enabled, false, "off until an editor turns it on");
  const clips = caps.children.filter((c) => c.OTIO_SCHEMA === "Clip.1");
  assert.deepEqual(clips.map((c) => c.metadata.aldershot.caption), ["First line here", "Second one"]);
  assert.deepEqual(clips.map((c) => c.media_reference.OTIO_SCHEMA), ["GeneratorReference.1", "GeneratorReference.1"]);
  assert.equal(clips[0].media_reference.parameters.text, "First line here");
  /* Laid end to end, the track is as long as the cut: each cue at its time. */
  const total = caps.children.reduce((a, c) => a + c.source_range.duration.value, 0);
  assert.ok(total > 0 && total <= 4_000, String(total));
  assert.equal(caps.children[0].OTIO_SCHEMA, "Clip.1");
  /* A stretch with nothing said is a gap, so the next cue still lands at its time. */
  const gapped = (tracks(buildOtio(edl([cut({ text: "One" }), cut({ text: "" }), cut({ text: "Two" })]), opts)) as Array<{ name: string; children: Array<Record<string, any>> }>).find((t) => t.name === "Captions")!.children;
  const startOf = (k: number) => gapped.slice(0, k).reduce((a, c) => a + c.source_range.duration.value, 0);
  const two = gapped.findIndex((c) => c.metadata?.aldershot?.caption === "Two");
  assert.equal(gapped[two - 1].OTIO_SCHEMA, "Gap.1");
  assert.equal(startOf(two), 4_000);
  /* Nothing said, no captions track. */
  assert.ok(!(tracks(buildOtio(edl([cut({ text: "" })]), opts)) as Array<{ name: string }>).some((t) => t.name === "Captions"));
});

test("under a voice the clip carries its duck as a curve, down around the words and back up between them", () => {
  const o = buildOtio(edl([cut({ voiceKey: "u1/vo.webm", voiceWords: [{ s: 0.4, e: 0.9 }] })]), opts);
  const v1 = (tracks(o) as Array<{ children: Array<Record<string, any>> }>)[0];
  const fx = v1.children[0].effects;
  assert.equal(fx.length, 1);
  assert.equal(fx[0].effect_name, "AudioVolume");
  const k = fx[0].metadata.aldershot.keyframes as Array<{ tS: number; db: number }>;
  assert.deepEqual(k[0], { tS: 0, db: 0 }, "full level before");
  assert.ok(k.some((p) => p.tS === 0.4 && p.db === -12) && k.some((p) => p.tS === 0.9 && p.db === -12), JSON.stringify(k));
  assert.deepEqual(k.at(-1), { tS: 2, db: 0 }, "and back up");
  /* No voice, no duck; a voice with no word times says how the render ducks instead. */
  assert.equal(duckEffect({ start_ms: 0, end_ms: 1000 }), null);
  const blind = duckEffect({ voiceKey: "v", start_ms: 0, end_ms: 1000 })!;
  assert.deepEqual(blind.metadata.aldershot.keyframes, []);
  assert.match(String(blind.metadata.aldershot.note), /listening to it/);
});

test("a card is a generated clip carrying its words, not a link to a file that doesn't exist", () => {
  const o = buildOtio(edl([cut({ sourceKey: "", card: "Eleven days later", label: "Card", start_ms: 500, end_ms: 2000 })]), opts);
  const c = (tracks(o) as Array<{ children: Array<Record<string, any>> }>)[0].children[0];
  assert.equal(c.name, "Eleven days later");
  assert.equal(c.media_reference.OTIO_SCHEMA, "GeneratorReference.1");
  assert.equal(c.media_reference.parameters.text, "Eleven days later");
  assert.equal(c.media_reference.metadata.aldershot.label, "Card");
  assert.deepEqual([c.source_range.start_time.value, c.source_range.duration.value], [0, 1500]);
});
