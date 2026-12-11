/**
 * THE SCRIPT, CHECKED BY COUNTING.
 *
 * In the person's terms: the Script tab says when a line uses a run of
 * words a far-off earlier scene already used, and when sentences close
 * together start the same way, naming each line. It says nothing when
 * there is nothing to say.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeFilm } from "../src/film-plan.ts";
import { ECHO_SCENES_APART, ECHO_WORDS, LINT_SHOWS, OPENING_WITHIN, OPENING_WORDS, scriptLints, sharedRun } from "../src/film-lints.ts";
import { scriptToPlan } from "../src/film-script.ts";
import { scriptLens } from "../src/ui/pages/film-lenses.ts";

const film = (script: string) => computeFilm(scriptToPlan({ title: "t", script }));
const scenes = (...each: string[][]) => each.map((lines, k) => `# Scene ${k + 1}\n\n${lines.join("\n\n")}`).join("\n\n");
const of = (kind: string, script: string) => scriptLints(film(script)).find((c) => c.kind === kind);
const w = (s: string) => s.split(" ");

test("a shared run is four words or more, the longest there is, and carries something", () => {
  assert.equal(ECHO_WORDS, 4);
  assert.deepEqual(sharedRun(w("we found the kettle in a box"), w("then we found the kettle at last")), w("we found the kettle"));
  assert.equal(sharedRun(w("we found the kettle"), w("we found the van")), null);
  /* Four small words are not a run a person would hear; two words that carry something make it one. */
  assert.equal(sharedRun(w("it was one of the days"), w("it was one of the vans")), null);
  assert.equal(sharedRun(w("and it was the kettle"), w("so it was the kettle")), null);
  assert.deepEqual(sharedRun(w("the kettle boxes of the"), w("the kettle boxes of the")), w("the kettle boxes of the"));
  /* The longest, when two are shared. */
  assert.deepEqual(sharedRun(w("label every box first x label every box first and twice"), w("label every box first and twice")), w("label every box first and twice"));
});

test("said twice: a run that comes back two scenes on or further, named with the scene it was in; the next scene is near enough to be meant", () => {
  assert.equal(ECHO_SCENES_APART, 2);
  const far = scenes(["We found the kettle in a box marked books."], ["The van was late."], ["Eleven days on, we found the kettle in a cupboard."]);
  const ck = of("echo", far)!;
  assert.equal(ck.name, "Said twice");
  assert.equal(ck.state, "look");
  assert.equal(ck.text, "1 line uses words an earlier scene already used. Keep the one you mean, and reword the other.");
  assert.deepEqual(ck.items.map((i) => [i.label, i.note]), [["“we found the kettle in a”", "also in scene 1"]]);
  const f = film(far);
  assert.deepEqual(ck.items[0]!.ref, { section: f.sections[2]!.id, i: 0 });
  assert.equal(ck.items[0]!.startS, f.sections[2]!.blocks[0]!.startS);
  /* Next scene, or the same scene: said nothing. */
  assert.equal(of("echo", scenes(["We found the kettle in a box marked books."], ["Eleven days on, we found the kettle in a cupboard."])), undefined);
  assert.equal(of("echo", scenes(["We found the kettle in a box marked books.", "Eleven days on, we found the kettle in a cupboard."])), undefined);
  /* Capitals and punctuation don't hide a run; a later line is listed once, against the earliest scene. */
  const thrice = scenes(["We found the kettle."], ["Late."], ["WE FOUND, the kettle!"], ["Late again."], ["And we found the kettle."]);
  assert.deepEqual(of("echo", thrice)!.items.map((i) => i.note), ["also in scene 1", "also in scene 1"]);
  assert.equal(of("echo", thrice)!.text, "2 lines use words an earlier scene already used. Keep the one you mean, and reword the other.");
});

test("starts the same: two sentences opening on the same three words within ten lines, in one line or across lines", () => {
  assert.equal(OPENING_WORDS, 3);
  assert.equal(OPENING_WITHIN, 10);
  const ck = of("opening", scenes(["It took eleven days to find the kettle.", "The van was late.", "It took eleven boxes to fill the van. Nobody counted."]))!;
  assert.equal(ck.name, "Starts the same");
  assert.equal(ck.text, "1 sentence starts the way one just before did. Fine when it is a pattern you mean.");
  assert.deepEqual(ck.items.map((i) => [i.label, i.note]), [["It took eleven boxes to fill the van.", "“it took eleven” again"]]);
  /* Two sentences of one line. */
  assert.equal(of("opening", scenes(["Nobody tells you the rent. Nobody tells you the rest."]))!.items.length, 1);
  /* Two words the same is not three; a two-word sentence has no opening. */
  assert.equal(of("opening", scenes(["It took eleven days.", "It took twelve boxes."])), undefined);
  assert.equal(of("opening", scenes(["Not yet.", "Not yet."])), undefined);
  /* Ten lines on is within; eleven is not. A line is listed once however many of its sentences repeat. */
  const gap = (k: number) => scenes(["One two three go.", ...Array.from({ length: k - 1 }, (_, i) => `Filler line number${i} here.`), "One two three stop."]);
  assert.equal(of("opening", gap(10))!.items.length >= 1, true);
  assert.ok(of("opening", gap(10))!.items.some((i) => i.label === "One two three stop."));
  assert.ok(!(of("opening", gap(11))?.items ?? []).some((i) => i.label === "One two three stop."));
  assert.equal(of("opening", scenes(["A b c one. D e f one.", "A b c two. D e f two."]))!.items.length, 1);
});

test("nothing found says nothing; only spoken lines are read; a long list shows twelve and says how many", () => {
  assert.deepEqual(scriptLints(film(scenes(["The kettle was in a box marked books."], ["The van was late."]))), []);
  const f = film(scenes(["We found the kettle in a box."], ["Late."], ["Again we found the kettle in a box."]));
  assert.equal(scriptLints(f).length, 1);
  f.sections[2]!.blocks[0]!.sound = { ...f.sections[2]!.blocks[0]!.sound, mode: "music" as never };
  assert.deepEqual(scriptLints(f), []);
  assert.equal(LINT_SHOWS, 12);
  const many = scenes(["We found the kettle in a box."], ["Late."], Array.from({ length: 14 }, (_, i) => `Day ${i}x and we found the kettle in a box.`));
  const ck = of("echo", many)!;
  assert.equal(ck.items.length, 12);
  assert.equal(ck.text, "14 lines use words an earlier scene already used. Keep the one you mean, and reword the other. The first 12 of 14 are here.");
});

test("on the Script tab: each check with its lines, each line opening its shot and playing from the script; absent when there is none", () => {
  const f = film(scenes(["We found the kettle in a box marked books."], ["The van was late."], ["Eleven days on, we found the kettle in a cupboard."]));
  const html = scriptLens("p1", f, undefined, scriptLints(f));
  const sec = f.sections[2]!.id;
  assert.match(html, /<div data-check="echo" data-state="look"[\s\S]*Said twice[\s\S]*1 line uses words an earlier scene already used\./);
  const row = html.slice(html.indexOf('data-check="echo"')).split("</div></div>")[0]!;
  assert.ok(html.includes(`href="/p/p1/film/shot?at=${encodeURIComponent(`${sec}:0`)}" style=`), "the line opens its shot, not the claim form");
  assert.match(html, /data-check="echo"[\s\S]*href="\/p\/p1\/film\?lens=script&amp;play=\d+#now"[\s\S]*“we found the kettle in a”[\s\S]*also in scene 1/);
  assert.ok(row.length > 0);
  assert.ok(html.indexOf('data-check="echo"') < html.indexOf("Scene 1"), "above the script");
  assert.doesNotMatch(scriptLens("p1", f), /arg-checks/);
  assert.doesNotMatch(scriptLens("p1", f, undefined, []), /arg-checks/);
});
