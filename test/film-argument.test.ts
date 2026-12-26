/**
 * THE FILM LAID AGAINST ITS CLAIMS.
 *
 * In the person's terms: the Argument tab says which scenes say things and
 * stand on nothing, and which claims rest on somebody's word or on nothing
 * at all, each row a link to the shot where that is put right. Counted from
 * the film and its receipts; nothing is read or judged.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { argumentChecks, ARG_LINE_MAX, shortLine } from "../src/film-argument.ts";
import type { Claim } from "../src/film-claims.ts";
import type { ComputedFilm, Receipt } from "../src/film-plan.ts";
import { argumentLens } from "../src/ui/pages/film-lenses.ts";

const block = (mode: string, text: string, startS = 0) => ({ startS, sound: { mode, text } });
const scene = (id: string, n: number, title: string, startS: number, blocks: unknown[]) => ({ id, n, title, startS, blocks });
const film = {
  sections: [
    scene("s1", 1, "Cold open", 0, [block("breathe", "No voice."), block("vo", "It was made of numbers.", 20)]),
    scene("s2", 2, "The thesis", 60, [block("vo", "Keep both readings.", 60)]),
    scene("s3", 3, "A title card", 90, [block("breathe", "Music"), block("silence", "")]),
    scene("s4", 4, "Kepler", 120, [block("card", "x"), block("vo", "Published in 1634.", 130), block("sync", "He wrote the dream.", 140)]),
    scene("s5", 5, "Verne", 180, [block("vo", "A teenager read Verne.", 180)]),
  ],
} as unknown as ComputedFilm;
const receipt = (standing?: Receipt["standing"]): Receipt => ({ url: "https://example.org/a", says: "the words", ...(standing ? { standing } : {}) }) as Receipt;
const claim = (section: string, i: number, line: string, r: Receipt | null, startS = 0): Claim => ({ ref: { section, i }, startS, line, scene: section, receipt: r });

test("with no claims there is nothing to lay the film against", () => {
  assert.deepEqual(argumentChecks(film, []), []);
});

test("a scene with something said and no claim is listed, at the shot where its first spoken line can be marked; a scene with nothing said is not asked", () => {
  const [bare] = argumentChecks(film, [claim("s1", 1, "It was made of numbers.", receipt("confirmed")), claim("s4", 1, "Published in 1634.", receipt("confirmed"))]);
  assert.equal(bare.kind, "bare");
  assert.deepEqual(bare.items, [
    { label: "2 · The thesis", ref: { section: "s2", i: 0 }, startS: 60 },
    { label: "5 · Verne", ref: { section: "s5", i: 0 }, startS: 180 },
  ]);
  /* s3 has no spoken line: it cannot carry a claim. */
  assert.ok(!bare.items.some((it) => it.ref.section === "s3"));
  assert.equal(bare.state, "stop");
  assert.equal(bare.text, "Say what each one proves, or let it go.");
});

test("one bare scene is worth a look and no more: it is usually the thesis", () => {
  const all = [claim("s1", 1, "a", receipt("confirmed")), claim("s4", 1, "b", receipt("confirmed")), claim("s5", 0, "c", receipt("confirmed"))];
  const [bare] = argumentChecks(film, all);
  assert.equal(bare.state, "look");
  assert.deepEqual(bare.items.map((it) => it.label), ["2 · The thesis"]);
  assert.equal(bare.text, "One scene makes no claim. If it is your thesis, it stands on the others and that is fine.");
  const [none] = argumentChecks(film, [...all, claim("s2", 0, "d", receipt())]);
  assert.equal(none.state, "ok");
  assert.deepEqual(none.items, []);
  assert.equal(none.text, "None. Every scene with something said in it makes a claim.");
});

test("a scene's first spoken line is the one with words, not a picture-only shot before it", () => {
  const [bare] = argumentChecks(film, [claim("s1", 1, "a", receipt())]);
  assert.deepEqual(bare.items.find((it) => it.ref.section === "s4")?.ref, { section: "s4", i: 1 });
  /* Someone else's words are spoken too: a scene that is only a clip of them talking is asked for its claim. */
  const theirs = { sections: [...film.sections, scene("s6", 6, "In his words", 240, [block("sync", "Never been through the real course.", 240)])] } as unknown as ComputedFilm;
  assert.deepEqual(argumentChecks(theirs, [claim("s1", 1, "a", receipt())])[0].items.at(-1), { label: "6 · In his words", ref: { section: "s6", i: 0 }, startS: 240 });
});

test("resting on attribution: claims with nothing, and claims the person said rest on someone's word; confirmed, secondary and Scout's are not", () => {
  const claims = [
    claim("s1", 1, "It was made of numbers.", null, 20),
    claim("s4", 1, "Published in 1634.", receipt("attributed"), 130),
    claim("s4", 2, "He wrote the dream.", receipt("secondary"), 140),
    claim("s5", 0, "A teenager read Verne.", receipt("confirmed"), 180),
    claim("s2", 0, "Keep both readings.", receipt(), 60),
  ];
  const weak = argumentChecks(film, claims)[1];
  assert.equal(weak.kind, "weak");
  assert.equal(weak.name, "Claims that need a better source");
  assert.deepEqual(weak.items, [
    { label: "It was made of numbers.", ref: { section: "s1", i: 1 }, startS: 20, note: "Nothing yet" },
    { label: "Published in 1634.", ref: { section: "s4", i: 1 }, startS: 130, note: "Someone’s word" },
  ]);
  assert.equal(weak.state, "look");
  assert.equal(weak.text, "1 has nothing behind it: send Scout, or give a source. 1 rests on what someone said: find the thing itself if it exists.");
});

test("the sentence counts each kind, and says only the kinds there are", () => {
  const two = argumentChecks(film, [claim("s1", 1, "a", null), claim("s4", 1, "b", null), claim("s5", 0, "c", receipt("confirmed"))])[1];
  assert.equal(two.text, "2 have nothing behind them: send Scout, or give a source.");
  const said = argumentChecks(film, [claim("s1", 1, "a", receipt("attributed")), claim("s4", 1, "b", receipt("attributed"))])[1];
  assert.equal(said.text, "2 rest on what someone said: find the thing itself if it exists.");
  const ok = argumentChecks(film, [claim("s1", 1, "a", receipt("confirmed")), claim("s4", 1, "b", receipt("secondary"))])[1];
  assert.equal(ok.state, "ok");
  assert.equal(ok.text, "Nothing. Every claim has a source that is more than someone’s word.");
  assert.deepEqual(ok.items, []);
});

test("a long line is cut at a word, with the mark that says it was", () => {
  const long = "In March 1965 America watched Ranger 9 fall into a crater, live: five thousand eight hundred pictures in eighteen minutes, each one closer.";
  const got = shortLine(long);
  assert.ok(got.length <= ARG_LINE_MAX + 1, String(got.length));
  assert.equal(got, "In March 1965 America watched Ranger 9 fall into a crater, live: five thousand eight…");
  assert.equal(shortLine("  Short  and   spaced. "), "Short and spaced.");
  assert.equal(shortLine("x".repeat(200)), "x".repeat(ARG_LINE_MAX) + "…");
});

test("on the page: each check with its dot, its count and its rows, every row a link to the shot's claim", () => {
  const claims = [claim("s1", 1, "It was made of numbers.", null, 20), claim("s4", 1, "Published in 1634.", receipt("confirmed"), 130)];
  const html = argumentLens("p1", claims, new Map(), argumentChecks(film, claims));
  assert.match(html, /data-check="bare" data-state="stop"[\s\S]*Parts that make no claim<\/span><span data-content[^>]*>2<\/span>/);
  assert.match(html, /href="\/p\/p1\/film\/shot\?at=s2%3A0#claim"[^>]*>2 · The thesis<\/a>/);
  assert.match(html, /data-check="weak" data-state="look"[\s\S]*Claims that need a better source<\/span><span data-content[^>]*>1<\/span>/);
  assert.match(html, /href="\/p\/p1\/film\/shot\?at=s1%3A1#claim"[^>]*>It was made of numbers\.<\/a><span data-content data-note[^>]*>Nothing yet<\/span>/);
  /* A scene's row has nothing to tell apart, and says nothing more. */
  assert.match(html, />2 · The thesis<\/a><\/div>/);
  /* The checks come before the claims they are about. */
  assert.ok(html.indexOf('class="arg-checks"') < html.indexOf("“It was made of numbers.”"));
  /* A check with nothing to do has its sentence and no count. */
  const fine = [claim("s1", 1, "a", receipt("confirmed")), claim("s2", 0, "b", receipt("confirmed")), claim("s4", 1, "c", receipt("confirmed")), claim("s5", 0, "d", receipt("confirmed"))];
  const quiet = argumentLens("p1", fine, new Map(), argumentChecks(film, fine));
  assert.match(quiet, /data-check="bare" data-state="ok"[\s\S]*Parts that make no claim<\/span><\/div>/);
  /* And a film with no claims shows none of it. */
  assert.doesNotMatch(argumentLens("p1", [], new Map(), argumentChecks(film, [])), /arg-checks/);
});

test("the film page computes the checks from the film and claims it is showing", () => {
  const src = readFileSync(join(import.meta.dirname, "..", "src", "ui", "pages", "film.ts"), "utf8");
  assert.ok(src.includes("argumentLens(d.projectId, claims, d.searches, argumentChecks(film, claims), { all: d.doubts ?? [], why: d.doubtWhy ?? null })"));
});
