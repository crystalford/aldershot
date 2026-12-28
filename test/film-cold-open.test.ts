/**
 * THE COLD OPEN (decision 125).
 *
 * Acceptance in the person's terms: the first thing in my film is the words I
 * chose, from somebody who says them later, with nothing before them and no
 * music; then the title; then the film as it was, numbered from one.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { COLD_OPEN, heardIn, withColdOpen } from "../src/film-cold-open.ts";
import { musicLevel } from "../src/film-music.ts";
import { changeOver, overAt } from "../src/film-over-change.ts";
import { pictureLints } from "../src/film-picture-lints.ts";
import { playerShots } from "../src/film-player.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { seeSwap } from "../src/film-swap-store.ts";
import { filmScript } from "../src/film-write.ts";
import { housePlan } from "../src/house.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = "https://www.youtube.com/watch?v=vote0000000", SAID = "I got fifty dollars off and everybody in there knew my name.";
const BODY = `# The shop\n\nHe drove there in the rain because somebody had told him it was open late on a Sunday.\n[clip: A car | ${V.replace("vote", "cars")} | 0:01-0:06 | B | free]\n\n"${SAID}"\n[clip: Him in the car | ${V} | 0:10-0:16 | A | free | own sound | hold 2]\n\n# After\n\nNobody knew his name at all, and he never went back to find out why that was.`;
async function film(script: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Fifty dollars", script });
  return { db, id, now: async () => filmNow(db, id, (await getFilmPlan(db, id))!) };
}

test("ACCEPTANCE: the film starts on those words with nothing before them, then its title, then the film", async () => {
  const f = await film(`[cold open: "everybody in there knew my name"]\n\n${BODY}`), n = await f.now(), shots = playerShots(n.film, n, n.wide), [one, title, three] = n.film.sections.flatMap((s) => s.blocks);
  assert.deepEqual(n.film.sections.map((s) => s.title), [COLD_OPEN, "The shop", "After"]);
  assert.deepEqual([one.sound.mode, one.sound.under ?? one.sound.text], ["sync", "everybody in there knew my name"]);
  assert.deepEqual([title.picture.kind, title.picture.what, three.sound.text.slice(0, 8)], ["card", "Fifty dollars", "He drove"]);
  assert.deepEqual([musicLevel(shots[0]), shots[0].startS, shots[1].music], [0, 0, "up"]);
  const link = n.finds.find((x) => x.ref.section === n.film.sections[0].id)!;
  assert.deepEqual([link.url, link.startS, link.look?.linger], [V, 10, undefined], "the same clip, without what is done to it later");
  /* The parts of the film are numbered as if it weren't there, and nothing is written over it. */
  const marks = housePlan(shots, { music: false, font: "x" }).chapters;
  assert.ok(marks.every((m) => m.start > shots[1].startS) && marks[0].svg.includes(">01<") && marks[0].svg.includes("The shop"), marks.map((m) => m.svg).join());
  /* The same moment twice is what a cold open is, and only there. */
  const seen = [0, 3, 3, 3].map((k, i) => ({ ...shots[k], shot: i + 1, sceneTitle: i ? "The shop" : COLD_OPEN, look: "clip" as const, clip: { src: "a.mp4", durS: 60, fromS: i * 9, sound: true }, find: { url: V, source: "A", atS: i < 2 ? 10 : i * 20 } }));
  assert.ok(!pictureLints(seen).some((x) => x.kind === "again"));
  assert.ok(pictureLints(seen.map((s) => ({ ...s, sceneTitle: "The shop" }))).some((x) => x.kind === "again"));
  /* And the script it writes back is the film as it is. */
  const text = filmScript(n);
  assert.ok(text.startsWith(`# ${COLD_OPEN}\n\n"everybody in there knew my name"`) && !text.includes("[cold open"), text);
  assert.equal((await seeSwap(f.db, f.id, text, "Fifty dollars"))!.changes, false);
});

test("words nobody in the film says, no words, and two of them say what is wrong", () => {
  const no = (s: string): string => { try { scriptToFilm({ title: "T", script: s }); return ""; } catch (e) { return (e as Error).message; } };
  assert.match(no(`[cold open: "the car was red"]\n\n${BODY}`), /isn’t said by anybody in this script/);
  assert.match(no(`[cold open: "He drove there in the rain"]\n\n${BODY}`), /isn’t said by anybody/, "the narrator isn't somebody heard");
  assert.match(no(`[cold open]\n\n${BODY}`), /needs the words it opens on/);
  assert.match(no(`[cold open: "fifty dollars off"]\n[cold open: "my name"]\n\n${BODY}`), /opens once/);
});

test("a script with acts has it in its first act, one with no headings keeps its title, and one that asks for none is left alone", () => {
  const acts = scriptToFilm({ title: "T", script: `[cold open: "my name"]\n\n# One\n\n## Shop\n\n"${SAID}"\n[clip: Him | ${V} | 0:10-0:16 | A | free | own sound]\n\n# Two\n\n## After\n\nIt was over.` }).plan;
  assert.deepEqual([acts.acts, acts.sections.map((s) => [s.title, s.act])], [["One", "Two"], [[COLD_OPEN, 0], ["Shop", 0], ["After", 1]]]);
  const bare = scriptToFilm({ title: "T", script: `[cold open: "my name"]\n\n"${SAID}"\n[clip: Him | ${V} | 0:10-0:16 | A | free | own sound]` }).plan;
  assert.deepEqual(bare.sections.map((s) => s.title), [COLD_OPEN, "T"]);
  assert.deepEqual(withColdOpen(BODY, "T"), { script: BODY });
  assert.deepEqual(heardIn(BODY).map((h) => h.words), [SAID]);
});

test("the button opens the film on what is heard on that shot, once", async () => {
  const f = await film(BODY), n = await f.now(), at = { section: n.film.sections[0].id, i: 1 }, press = async (on: string, ref = at) => changeOver(f.db, { id: f.id, title: "Fifty dollars" }, (await getFilmPlan(f.db, f.id))!, ref, { does: "cold", text: "", on, k: 0 });
  assert.equal(await press("the car was red"), "words");
  assert.equal(await press(""), null);
  const after = await f.now(), first = after.film.sections[0];
  assert.deepEqual([first.title, first.blocks[0].sound.under ?? first.blocks[0].sound.text], [COLD_OPEN, SAID]);
  assert.equal(overAt(after, { section: first.id, i: 0 })?.opens, true);
});
