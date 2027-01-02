/**
 * NEVER CUT A QUOTE SHORT WITHOUT TELLING ME (decision 256; the owner's list,
 * 1 Jan 2027). Whatever shortens what somebody in a clip gets to say, a chat
 * changing the script or a clip given a length, the words that went are said.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { connectServer, shortSays } from "../src/connect-tools.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { createFilmFromScript, filmNow, getFilmPlan, listFilms } from "../src/film-store.ts";
import { cutKey } from "../src/clip-words.ts";
import { shotsNow } from "../src/film-player.ts";
import { addFilmClip, lostWords, type FilmClip } from "../src/film-clips.ts";
import { pictureLints } from "../src/film-picture-lints.ts";
import { filmChanges, quoteLost, type WatchFilm } from "../src/film-watch.ts";

const V = "https://www.youtube.com/watch?v=abcdefghijk";
const ALL = "We get out and we look at the top of the car. The top of the car looks beautiful.";
const q = (words: string, at = "1:00-1:08"): string => `"${words}"\n[clip: Him | ${V} | ${at} | A | free | own sound]`;

test("what a quote has lost, in the words as written: nothing when it is said in two pieces, and not a word put right", () => {
  assert.deepEqual(quoteLost(ALL, ["The top of the car looks beautiful."]), ["We get out and we look at the top of the car."]);
  assert.deepEqual(quoteLost(ALL, ["We get out and we look at the top of the car.", "The top of the car looks beautiful"]), []);
  assert.deepEqual(quoteLost("It's the one that everyone waits for, ladies and gentlemen: Phil's Day Off.", ["the one that everyone waits for, ladies & gentlemen: Phil’s day off"]), ["It's", "and"]);
  assert.equal(quoteLost(ALL, ["Something else was said that day."]), null, "a quote taken out is set aside, and said as that");
  assert.equal(quoteLost(ALL, []), null);
});

test("ACCEPTANCE: a chat that shortens a quote is told which, and the words that go, before and after it does it", () => {
  const was = ["# One", "He drives home.", q(ALL), q("Not a single drop.", "2:00-2:03")].join("\n\n");
  const now = ["# One", "He drives home.", q("The top of the car looks beautiful."), q("Not a single drop.", "2:00-2:03")].join("\n\n");
  const says = shortSays(was, now);
  assert.match(says, /^One quote is cut short by this\. Tell them which, and the words that go:\n- “We get out/);
  assert.match(says, /loses “We get out and we look at the top of the car\.”$/);
  assert.equal(shortSays(was, was), "");
  assert.equal(shortSays(was, ["# One", "He goes home.", q("We get out and we look at the top of the car."), q("The top of the car looks beautiful."), q("Not a single drop.")].join("\n\n")), "", "a line of the writer's own is theirs to change, and two pieces are all of it");
  assert.equal(shortSays(now, was), "", "nor is a longer one");
});

test("the page says it too, with the words that went", () => {
  const film = (...t: string[]): WatchFilm => ({ asks: [], mark: "", shots: t.map((x, i) => ({ k: `s1:${i}`, t: x, d: 5 })) }) as WatchFilm;
  const [s] = filmChanges(film("He drives home.", q(ALL)), film("He drives home.", q("The top of the car looks beautiful.")), 12).steps;
  assert.deepEqual([s!.says, s!.tag], ["Cuts what they say short", "Shorter quote"]);
  assert.match(s!.more, /^Left out: “We get out and we look at the top of the car\.”/);
  /* As the page has it: the two functions' own text, and nothing else of this file. */
  const page = readFileSync("src/ui/pages/film-watch.ts", "utf8"), alone = new Function(`const __name = (f) => f; const quoteLost = ${quoteLost.toString()}; return (${filmChanges.toString()})`)() as typeof filmChanges;
  assert.ok(page.includes("const quoteLost = ${quoteLost.toString()}"));
  assert.equal(alone(film(q(ALL)), film(q("The top of the car looks beautiful.")), 12).steps[0]!.says, "Cuts what they say short");
  assert.equal(filmChanges(film("He drives home."), film("He walks home."), 12).steps[0]!.says, "Says it another way");
  assert.ok(!filmChanges(film(q(ALL)), film(q("We get out and we look at the top of the car."), q("The top of the car looks beautiful.")), 12).steps.some((x) => x.says.startsWith("Cuts what")), "in two pieces it is all there");
});

test("a clip given a length that stops before the end of its quote has the words it doesn't play", () => {
  const clip = (more: object, words: object = {}): FilmClip => ({ id: "c", fromMs: 10_000, ownSound: true, look: {}, words: { at: 1, toldMs: 10_000, toldStop: null, mid: false, heard: [10.1, 10.5, 11, 12.2], ...words }, ...more }) as unknown as FilmClip;
  assert.equal(lostWords(clip({ look: { stop: 2 } }), "Not a single drop", 9), "drop");
  assert.equal(lostWords(clip({ look: { stop: 3 } }), "Not a single drop", 1), null, "where it stops is what counts, when that is said");
  assert.equal(lostWords(clip({}), "Not a single drop", 0.8), "single drop");
  assert.equal(lostWords(clip({ fromMs: 10_400 }), "Not a single drop", 9), "not");
  assert.equal(lostWords(clip({ look: { stop: 1 } }, { guess: true }), "Not a single drop", 9), null, "nobody has found them yet");
  assert.equal(lostWords(clip({ look: { stop: 1 } }), "Not a drop", 9), null, "found for other words");
  const shot = { section: "s1", sceneTitle: "", sceneN: 1, shot: 1, shots: 1, startS: 0, dur: 2, look: "clip", what: "", clip: { src: "a", durS: 9, fromS: 0, sound: true, lost: "drop" }, sound: { mode: "sync", text: "Not a single drop" }, find: null } as never;
  const f = pictureLints([shot]).find((x) => x.kind === "short")!;
  assert.match(f.text, /^1 quote is cut short/);
  assert.equal(f.items[0]!.note, "“drop” isn’t heard");
});

test("ACCEPTANCE: both tools say it: the one that only looks, and the one that does it", async () => {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, s = connectServer(db, "u1", "g1", "https://x.test"), said = (r: { content: unknown[] }): string => (r.content[0] as { text: string }).text;
  await s.call("start_film", { title: "Car", script: `# One\n\nHe drives home.\n\n${q(ALL)}` });
  const [film] = await listFilms(db, "u1"), script = `# One\n\nHe drives home.\n\n${q("The top of the car looks beautiful.")}`;
  for (const tool of ["preview_script_change", "change_script"]) assert.match(said(await s.call(tool, { film_id: film!.id, script })), /One quote is cut short by this\. Tell them which.*\n- “We get out.*” loses “We get out and we look at the top of the car\.”/, tool);
  assert.doesNotMatch(said(await s.call("preview_script_change", { film_id: film!.id, script })), /cut short/);
});

test("the player knows the words a shot doesn't play, so the check and the page can say them", async () => {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Car", script: `# One\n\nHe drives home.\n\n${q("Not a single drop")}` });
  await addFilmClip(db, { projectId: id, ref: { section: "s1", i: 1 }, key: "a.mp4", mime: "video/mp4", durMs: 60_000, startMs: 0, ownSound: true, stock: { credit: "A", url: V, licence: "free" } } as unknown as Parameters<typeof addFilmClip>[1]);
  raw.prepare("UPDATE film_clips SET own_sound = 1, look = '{\"stop\":2}', word_cut = ?").run(JSON.stringify({ key: cutKey("Not a single drop", 0, 2), from: 0, stop: 2, at: Date.now(), in: 0, out: null, heard: [0.1, 0.5, 1, 2.6] }));
  assert.equal(shotsNow(await filmNow(db, id, (await getFilmPlan(db, id))!)).find((s) => s.clip?.sound)?.clip?.lost, "drop");
});
