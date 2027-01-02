/**
 * THE THUMBNAIL AND THE TITLE (src/film-thumb.ts, decision 265). In the
 * person's terms: the frames where something is going on in his face are
 * first and say why, every one is a frame of my video, and I'm told when a
 * title is cut off or only says the picture again.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { PlayShot } from "../src/film-player.ts";
import { framesOf, titleNotes, titlesFrom } from "../src/film-thumb.ts";
import type { Find, Word } from "../src/seen.ts";
import { renderThumb } from "../src/ui/pages/film-thumb.ts";

const clip = (key: string, more: object = {}, text = ""): PlayShot => ({ look: "clip", dur: 6, what: "", image: null, made: null, sound: { mode: "vo", text }, clip: { src: `/media/${key}#t=3`, durS: 20, fromS: 3 }, ...more }) as never;
const find = (key: string, atS: number, word: Word = "strong"): Find => ({ key, atS, word, near: 0.02 });

test("ACCEPTANCE: what was found in a face or a hand is first, one of each kind before a second; then the middle of each clip; and only files of this video", () => {
  const got = framesOf([clip("a.mp4"), clip("b.mp4")], [{ why: "Laughing", finds: [find("a.mp4", 5), find("a.mp4", 14), find("z.mp4", 2)] }, { why: "Angry", finds: [find("b.mp4", 9), find("b.mp4", 4, "long")] }]);
  assert.deepEqual(got.map((f) => [f.src, f.at, f.why]), [["/media/a.mp4", 5, "Laughing"], ["/media/b.mp4", 9, "Angry"], ["/media/a.mp4", 14, "Laughing"], ["/media/b.mp4", 6, "Shot 2"]], "the middle of the first clip is where he was found laughing");
});
test("a photo of somebody's is offered and a picture that was generated isn't", () => {
  const photo = { look: "picture", clip: null, image: "/media/p.jpg" };
  assert.deepEqual(framesOf([clip("a.mp4", photo), clip("b.mp4", { ...photo, image: "/media/g.png", made: { maker: "x", model: "y" } })], []).map((f) => f.src), ["/media/p.jpg"]);
});
test("lines that could be a title are mine, short, whole, and the ones with a question or a number first", () => {
  const got = titlesFrom([clip("a", {}, "He drives home to eat. Was he ever late for 30 years of work? And then he left. The whole of this one goes on for so long that nobody would ever read it as a title anywhere."), clip("b", {}, "Nobody checked the clock.")]);
  assert.deepEqual(got, ["Was he ever late for 30 years of work?", "Nobody checked the clock"]);
});
test("a title is counted: cut off on a phone, too long to post, the picture said twice, and too much on it", () => {
  assert.deepEqual(titleNotes("He was late", "NEVER LATE?"), []);
  assert.match(titleNotes("He was always late, and nobody who worked with him ever said a word of it", "")[0]!, /^On a phone it is cut off after about 60 characters: “He was always late, and nobody who worked with him ever…”$/);
  assert.match(titleNotes("x".repeat(101), "")[0]!, /^YouTube takes 100 characters, and this is 101\.$/);
  assert.match(titleNotes("He was always late", "Always LATE!")[0]!, /in the title too/);
  assert.match(titleNotes("Work", "he was never on time once")[0]!, /a lot to read/);
});
test("nothing typed in it runs, and a video with nothing to show says so", () => {
  const html = renderThumb({ projectId: "p", title: "\"><script>x", frames: framesOf([clip("a.mp4")], []), titles: ["<b>x"], unseen: true, going: false });
  assert.ok(!html.includes("<script>x") && !html.includes("<b>x") && html.includes("Look for faces and hands"));
  assert.match(renderThumb({ projectId: "p", title: "T", frames: [], titles: [], unseen: false, going: false }), /no clip or photo in this video yet/);
});
