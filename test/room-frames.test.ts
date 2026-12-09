/**
 * THE ROOM'S OWN FRAMES (src/ui/pages/room.ts).
 *
 * In the person's terms: a moment in Highlights shows its own second of the
 * video, where every moment of a video used to wear the video's poster or
 * nothing; a video with no poster shows a frame of itself; and nothing is
 * ever read from footage that isn't theirs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FRAME_IN_MS, renderRoom, type RoomData } from "../src/ui/pages/room.ts";

const base: RoomData = {
  tab: "highlights", outsidePref: "ask", askMode: "rec", attached: [], threads: [], mode: "meaning" as const, who: "all" as const, ext: [], q: "",
  meaningUnavailable: false, working: [], finished: [], sources: [], moments: [], projects: [], switch: [], counts: { sources: 1, moments: 2, external: 1 },
};
const mine = (o: Partial<RoomData["moments"][number]> = {}): RoomData["moments"][number] => ({ id: "m1", quote: "We ate toast on the floor", frame_r2_key: "", media_key: "u/u1/src/a-proxy.mp4", source_title: "Tuesday", thread_name: null, provenance: "mine", at_s: 72.4, dur_s: 6, ...o });
const canvases = (html: string) => [...html.matchAll(/<canvas class="short-frame" data-media="([^"]*)" data-at="(\d+)" width="(\d+)" height="(\d+)"/g)].map((m) => ({ media: m[1], at: Number(m[2]), w: Number(m[3]), h: Number(m[4]) }));

test("ACCEPTANCE: a moment of yours is painted from its own second of the file; two moments of one video get two different frames", () => {
  const html = renderRoom({ ...base, moments: [mine(), mine({ id: "m2", at_s: 301, quote: "The kettle was in a box marked books" })] });
  assert.deepEqual(canvases(html), [{ media: "u/u1/src/a-proxy.mp4", at: 72400, w: 320, h: 180 }, { media: "u/u1/src/a-proxy.mp4", at: 301000, w: 320, h: 180 }]);
  /* The words stay under it for when no frame comes: a card is whole without its picture. */
  assert.match(html, />Tuesday<\/span><span data-content[^>]*>at 1:12<\/span><\/span><canvas class="short-frame"/);
});

test("with a poster, the poster is under the frame until the frame comes; without the file, it is the poster alone, as before", () => {
  const html = renderRoom({ ...base, moments: [mine({ frame_r2_key: "u/u1/src/a.jpg" })] });
  assert.match(html, /<img loading="lazy" src="\/media\/u\/u1\/src\/a\.jpg"[^>]*\/><canvas class="short-frame" data-media="u\/u1\/src\/a-proxy\.mp4" data-at="72400"/);
  const old = renderRoom({ ...base, moments: [mine({ frame_r2_key: "u/u1/src/a.jpg", media_key: null })] });
  assert.match(old, /<img loading="lazy" src="\/media\/u\/u1\/src\/a\.jpg"/);
  assert.equal(canvases(old).length, 0);
  /* No time to seek to: no frame is asked for. */
  assert.doesNotMatch(renderRoom({ ...base, moments: [mine({ at_s: undefined })] }), /<canvas/);
});

test("INVARIANT 9: an external moment is never painted from a file, whatever it is handed", () => {
  const ext = mine({ id: "x1", provenance: "external", host: "youtube.com", media_key: "u/u1/src/a-proxy.mp4", frame_r2_key: "" });
  const html = renderRoom({ ...base, who: "all", moments: [ext] });
  assert.equal(canvases(html).length, 0);
  assert.match(html, /youtube\.com/);
  /* And the route never hands it one: only your own moments carry the file. */
  const index = readFileSync("src/index.ts", "utf8");
  const mineCards = index.slice(index.indexOf("const mineCards = moments.map"), index.indexOf("const extCards0 = "));
  const extCards = index.slice(index.indexOf("const extCards0 = "), index.indexOf("const extCards0 = ") + 900);
  assert.match(mineCards, /media_key: m\.source_key,/);
  assert.doesNotMatch(extCards.slice(0, extCards.indexOf("}));")), /media_key/);
});

test("a video's row: its poster when it has one; a frame of itself, a second in, when it hasn't; nothing when there is no file", () => {
  const row = (o: Partial<RoomData["sources"][number]>) => renderRoom({ ...base, tab: "videos", sources: [{ id: "s1", title: "Tuesday", poster_r2_key: null, transcript_state: "ready", duration_s: 600, clips: 3, ...o }] });
  assert.equal(FRAME_IN_MS, 1000);
  assert.deepEqual(canvases(row({ media_key: "u/u1/src/a.mp4" })), [{ media: "u/u1/src/a.mp4", at: 1000, w: 144, h: 81 }]);
  const posted = row({ media_key: "u/u1/src/a.mp4", poster_r2_key: "u/u1/src/a.jpg" });
  assert.equal(canvases(posted).length, 0);
  assert.match(posted, /<img loading="lazy" src="\/media\/u\/u1\/src\/a\.jpg"/);
  assert.equal(canvases(row({})).length, 0);
  assert.equal(canvases(row({ media_key: null })).length, 0);
  /* The frame's box holds the canvas in place. */
  assert.match(row({ media_key: "u/u1/src/a.mp4" }), /aspect-ratio:16\/9;border-radius:4px;overflow:hidden;background:[^;]*;display:block;position:relative">\s*<canvas/);
  /* The route gives the row the editing copy, or the original. */
  assert.match(readFileSync("src/index.ts", "utf8"), /media_key: s\.proxy_r2_key \|\| s\.r2_key \|\| null,/);
});

test("the page paints them: the painter runs on any page with such a canvas, one at a time, only in view", () => {
  const client = readFileSync("src/ui/client.ts", "utf8");
  assert.match(client, /const shortFrames = document\.querySelectorAll\("\.short-frame"\);\s*if \(shortFrames\.length\) paintMoments\(shortFrames, ""\);/);
  /* A key with a quote in it can't break out of the attribute. */
  const html = renderRoom({ ...base, moments: [mine({ media_key: 'u/u1/a".mp4' })] });
  assert.ok(html.includes('data-media="u/u1/a&quot;.mp4"'));
});

test("a file that can't be read holds nothing back: its frames are passed over at once, and the rest are painted", () => {
  const client = readFileSync("src/ui/client.ts", "utf8");
  const painter = client.slice(client.indexOf("function paintMoments(canvases, defaultSrc)"), client.indexOf("/* ── The editor"));
  /* Dead only when no metadata ever came: on the video's error, or after the wait. */
  assert.match(painter, /const none = \(\) => \{ if \(v\.readyState < 1\) d\.dead = true; resolve\(\); \};/);
  assert.match(painter, /v\.addEventListener\("error", none, \{ once: true \}\);\s*setTimeout\(none, 8000\);/);
  assert.match(painter, /v\.addEventListener\("loadedmetadata", \(\) => resolve\(\), \{ once: true \}\);/);
  /* And its rows don't each sit out a four-second seek. */
  assert.match(painter, /await decoder\.ready;\s*if \(decoder\.dead\) continue;\s*const shot = decoder\.video;/);
  assert.ok(!painter.includes("`") && !painter.includes("${"));
});
