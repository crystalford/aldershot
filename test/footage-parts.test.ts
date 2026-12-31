/**
 * WHAT IS SAID IN A VIDEO, AND PARTS OF IT PICKED (decision 189). In the
 * person's terms: on a video's page I read what is said in it, tick parts,
 * and get a film of them where each is heard, or save them to a film I have.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { partPieces, partsOf, partsScript } from "../src/footage-parts.ts";
import type { FilmVideo } from "../src/film-footage.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { IN_FILMS, renderUsed } from "../src/ui/pages/footage-films.ts";

const URL = "https://www.youtube.com/watch?v=abcdefghijk", v: FilmVideo = { id: "abcdefghijk", title: "The [big] stream | part 2", who: "His \"own\" channel", up: "2019-03-14", url: URL, picture: null, photo: false, at: 1, films: [{ projectId: "p1", film: "One", used: [{ at: "s1:0", note: "", key: "k", mime: "video/mp4", fromS: 0 }] }] };
const said = [0, 28, 56, 90, 3700].map((from, i) => ({ video: "abcdefghijk", from, to: from + 27, text: `Passage "${i}" [music] here` }));

test("ACCEPTANCE: parts next to each other are one clip, one apart is another, and a time nobody said is nothing", () => {
  assert.deepEqual(partsOf(said, [28, 0, 3700]).map((p) => [p.from, p.to]), [[0, 55], [3700, 3727]]);
  assert.deepEqual(partsOf(said, [0, 56]).map((p) => [p.from, p.to]), [[0, 27], [56, 83]], "one between them wasn't picked");
  assert.deepEqual(partsOf(said, [56, 90]).length, 2, "a long quiet between them");
  assert.deepEqual(partsOf(said, [14, Number.NaN, 5000]), []);
});

test("ACCEPTANCE: a new film from them has a shot for each, heard, with its own times and whose it is", () => {
  const { plan, links } = scriptToFilm({ title: "t", claim: "", script: partsScript(v, URL, partsOf(said, [28, 56, 3700])) });
  const blocks = plan.sections.flatMap((s) => s.blocks);
  assert.equal(plan.sections.length, 1);
  assert.deepEqual(blocks.map((b) => b.sound.mode), ["sync", "sync"]);
  const l = JSON.stringify(links);
  assert.ok(l.includes(URL) && l.includes('"atS":27') && l.includes('"atS":3699') && l.includes("His 'own' channel"), l);
});

test("saved to a film, each is a clip in its material with its words", () => {
  assert.deepEqual(partPieces(v, URL, partsOf(said, [28])).map((p) => [p.kind, p.url, p.from_s, p.to_s, p.note]), [["clip", URL, 27, 56, 'Passage "1" [music] here']]);
});

test("the page: every passage can be ticked and played, and each state says what it is and what to do", () => {
  const films = [{ id: "p1", title: "One" }], page = renderUsed(v, undefined, { words: { state: "read", passages: said }, films });
  assert.equal(page.split('name="part"').length - 1, 5);
  assert.ok(page.includes('data-at="3700"') && page.includes("1:01:40") && page.includes(IN_FILMS.film) && page.includes('<option value="p1"'));
  const st = (state: "not" | "waiting" | "silent" | "failed" | "never") => renderUsed(v, undefined, { words: { state, passages: [] }, films });
  assert.ok(st("not").includes(IN_FILMS.unread) && st("not").includes('value="read"'));
  assert.ok(st("failed").includes('value="read"') && !st("waiting").includes('value="read"') && st("waiting").includes(IN_FILMS.reading) && st("silent").includes(IN_FILMS.silent));
  assert.ok(!st("never").includes(IN_FILMS.said));
});
