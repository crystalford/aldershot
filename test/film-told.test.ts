/**
 * HOW A FILM IS TOLD (decision 61): words on screen, the person's voice, or
 * the person on camera. Two film-wide rules, read into the plan as it stands.
 * The stored plan is never changed by them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { applyShotRules, computeFilm, parseFilmPlan, parseSectionRule, toldPlan, type FilmPlan } from "../src/film-plan.ts";
import { getWide, isToldWay, setTold, TOLD_FIRST, TOLD_TEXT, TOLD_WAYS, toldChoice, toldOf, toldRules, WIDE_DEFAULT, WIDE_TEXT, wideAsk } from "../src/film-wide.ts";
import { createFilmFromScript, filmFrom, getFilmPlan, getPlannedFilm } from "../src/film-store.ts";
import { sectionNeed } from "../src/film-needs.ts";
import { shotsNow } from "../src/film-player.ts";
import { renderFilmNew } from "../src/ui/pages/film-new.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const plan: FilmPlan = parseFilmPlan({
  claim: "The plains blew away because the grass was plowed under.",
  targetS: 60,
  acts: ["One"],
  sections: [
    {
      id: "s1", act: 0, title: "The grass", question: { kind: "raises", text: "What held the soil?" },
      blocks: [
        { dur: 4, picture: { kind: "you", what: "You, to camera", status: "wanted" }, sound: { mode: "vo", text: "The grass held the soil.", status: "draft" } },
        { dur: 5, picture: { kind: "archive", what: "A plow cutting sod", status: "have" }, sound: { mode: "vo", text: "Then came the plow.", status: "draft" } },
        { dur: 6, picture: { kind: "wanted", what: "A farmer speaking", status: "wanted" }, sound: { mode: "sync", text: "We thought it would rain.", status: "wanted" } },
        { dur: 3, picture: { kind: "sketch", what: "Dust over a road", status: "have" }, sound: { mode: "breathe", text: "Room for the dust", status: "" } },
      ],
    },
  ],
});
const blocks = (p: FilmPlan) => p.sections[0].blocks;
const fresh = () => {
  const d = new DatabaseSync(":memory:");
  schema(d);
  return fakeD1(d) as unknown as D1Database;
};

test("told in the person's voice and on camera, the plan is the plan", () => {
  assert.equal(toldPlan(plan, { voice: true, camera: true }), plan, "the same object: nothing to work out");
});

test("with the camera off, a shot of the person is a shot Scout looks for, about its line", () => {
  const before = JSON.stringify(plan);
  const b = blocks(toldPlan(plan, { voice: true, camera: false }));
  assert.deepEqual(b[0].picture, { kind: "wanted", what: "The grass held the soil.", status: "wanted" });
  assert.equal(b[0].sound.mode, "vo", "the line is still said");
  assert.deepEqual(b.slice(1), blocks(plan).slice(1), "no other shot changes");
  assert.equal(JSON.stringify(plan), before, "and the stored plan is as it was");
});

test("with the voice off, a line the person would say is words on the picture", () => {
  const b = blocks(toldPlan(plan, { voice: false, camera: true }));
  assert.deepEqual(b[0].sound, { mode: "words", text: "The grass held the soil.", status: "" });
  assert.deepEqual(b[1].sound, { mode: "words", text: "Then came the plow.", status: "" });
  assert.equal(b[0].picture.kind, "you", "the camera rule is its own rule");
  assert.deepEqual(b[2], blocks(plan)[2], "someone else's words are theirs");
  assert.deepEqual(b[3], blocks(plan)[3], "and music is music");
});

test("words on screen leaves nothing to record and nothing to film", () => {
  const told = toldPlan(plan, toldRules("words"));
  const film = computeFilm(told, []);
  const all = film.sections.flatMap((s) => s.blocks);
  assert.equal(all.filter((x) => x.sound.mode === "vo").length, 0);
  assert.equal(all.filter((x) => x.picture.kind === "you").length, 0);
  assert.notEqual(sectionNeed(film.sections[0]).kind, "record");
  /* The same film in the person's voice does ask to be recorded, once its pictures are in. */
  const voiced = computeFilm({ ...plan, sections: [{ ...plan.sections[0], blocks: [blocks(plan)[1]] }] }, []);
  assert.equal(sectionNeed(voiced.sections[0]).kind, "record");
});

test("the player draws a line nobody says as its words, without captions under them", () => {
  const film = filmFrom(toldPlan(plan, toldRules("words")), {});
  const shots = shotsNow({ film, rules: [], wide: { ...WIDE_DEFAULT, voice: false, camera: false, captions: true } });
  const first = shots.find((s) => s.sound.text === "Then came the plow.")!;
  assert.equal(first.sound.mode, "words");
  assert.deepEqual([first.bare, first.drawing!.words.text], [true, "Then came the plow."], "with no picture, the words are the picture");
  assert.equal(first.captions, false);
  assert.equal(first.sound.says, "Text on screen");
  const spoken = shotsNow({ film: filmFrom(plan, {}), rules: [], wide: WIDE_DEFAULT }).find((s) => s.sound.text === "Then came the plow.")!;
  assert.equal(spoken.kinetic, false, "a line that is said is not drawn unless a shot rule says");
});

test("a shot changed by hand keeps the person's choice against the way the film is told", () => {
  const rule = parseSectionRule({ kind: "shot", section: "s1", block: 0, picture: { kind: "you", what: "Me, at the fence" }, text: "Shot 1: me, at the fence" }, "r1", true, 1);
  const b = blocks(applyShotRules(toldPlan(plan, { voice: true, camera: false }), [rule]));
  assert.equal(b[0].picture.kind, "you");
  assert.equal(b[0].picture.what, "Me, at the fence");
});

test("the three ways are the two rules, and back", () => {
  assert.deepEqual([...TOLD_WAYS], ["words", "voice", "camera"]);
  assert.deepEqual(toldRules("words"), { voice: false, camera: false });
  assert.deepEqual(toldRules("voice"), { voice: true, camera: false });
  assert.deepEqual(toldRules("camera"), { voice: true, camera: true });
  for (const w of TOLD_WAYS) assert.equal(toldOf(toldRules(w)), w);
  assert.equal(toldOf({ voice: false, camera: true }), "words", "what plays with no voice is words");
  assert.equal(TOLD_FIRST, "voice");
  assert.ok(isToldWay("camera") && !isToldWay("podcast") && !isToldWay(undefined));
  assert.equal(WIDE_DEFAULT.voice && WIDE_DEFAULT.camera, true, "a film made before the choice plays as it did");
});

test("a film made from a script is told the way that was chosen, and only that film", async () => {
  const db = fresh();
  const script = "# The grass\n\nThe grass held the soil. Then came the plow.\n\n# The dust\n\nThen the rain stopped. The wind took the soil.";
  const a = await createFilmFromScript(db, "u1", { title: "The Dust Bowl", claim: "", script });
  const b = await createFilmFromScript(db, "u1", { title: "Another", claim: "", script });
  await setTold(db, a, "words");
  assert.deepEqual(toldRules("words"), { voice: (await getWide(db, a)).voice, camera: (await getWide(db, a)).camera });
  assert.equal(toldOf(await getWide(db, b)), "camera", "a film nobody chose for stands on the defaults");
  const stands = (await getFilmPlan(db, a))!.sections.flatMap((s) => s.blocks);
  const stored = (await getPlannedFilm(db, a))!.sections.flatMap((s) => s.blocks);
  assert.ok(stored.some((x) => x.sound.mode === "vo"), "the stored plan still has lines to say");
  assert.equal(stands.filter((x) => x.sound.mode === "vo").length, 0);
  assert.equal(stands.filter((x) => x.sound.mode === "words").length, stored.filter((x) => x.sound.mode === "vo").length);
  /* Switch it back and the film is what it was. */
  await setTold(db, a, "camera");
  assert.deepEqual((await getFilmPlan(db, a))!.sections, (await getPlannedFilm(db, a))!.sections);
});

test("said in the conversation", () => {
  assert.deepEqual(wideAsk("tell it with words on screen"), { rule: "voice", on: false });
  assert.deepEqual(wideAsk("no voiceover"), { rule: "voice", on: false });
  assert.deepEqual(wideAsk("I'll narrate it myself"), { rule: "voice", on: true });
  assert.deepEqual(wideAsk("I won't be on camera"), { rule: "camera", on: false });
  assert.deepEqual(wideAsk("keep me off camera"), { rule: "camera", on: false });
  assert.deepEqual(wideAsk("put me on camera"), { rule: "camera", on: true });
  assert.equal(wideAsk("am I on camera?"), null, "a question is not an ask");
});

test("the choice is on the script form, with the first way chosen, and each way is named once", () => {
  const html = renderFilmNew({});
  for (const w of TOLD_WAYS) assert.equal(html.split(`>${TOLD_TEXT[w].name}</label>`).length - 1, 1, w);
  assert.match(html, /<input type="radio" name="told" value="voice" checked/);
  assert.doesNotMatch(html, /value="camera" checked/);
  assert.match(renderFilmNew({ told: "words" }), /<input type="radio" name="told" value="words" checked/);
  assert.match(renderFilmNew({ told: "words" }), /<input type="hidden" name="told" value="words">/, "and a draft asked for carries it");
  assert.equal((toldChoice("camera").match(/ checked/g) ?? []).length, 1);
  assert.ok(WIDE_TEXT.voice.line.includes("words on the picture") && WIDE_TEXT.camera.line.includes("Scout looks for"));
});

test("both ways into a film carry the choice: the box and the script form", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const src = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const made = src.slice(src.indexOf('app.post("/film/new"'), src.indexOf('app.post("/film/draft"'));
  assert.ok(made.indexOf("createFilmFromScript(") < made.indexOf("setTold(c.env.DB, id, toldAsked(f.told))"), "the script form's choice, once the film exists");
  assert.ok(made.indexOf("setTold(") < made.indexOf('type: "stage"'), "and before the crew is sent, so they are sent for the film as it is told");
  const begin = src.slice(src.indexOf('app.post("/api/begin"'));
  assert.match(begin, /createFilmFromScript\([^\n]+\n\s+await setTold\(c\.env\.DB, id, toldAsked\(\(b as \{ told\?: unknown \}\)\.told\)\);/, "a script pasted in the box");
  assert.match(begin, /\/film\/new\?topic=\$\{[^}]+\}&go=1&told=\$\{toldAsked\(/, "a subject typed in the box goes to the form with it");
  const client = readFileSync(join(import.meta.dirname, "..", "src", "ui", "client.ts"), "utf8");
  assert.match(client, /toldRow\.hidden = !\(door === "film" \|\| \(door === "essay" && toldRow\.dataset\.subject === "1"\)\)/, "asked only when a film is what the box will make");
  /* With footage a subject becomes a plan, which the choice says nothing about, so it isn't offered. */
  const { composer } = await import("../src/ui/pages/home.ts");
  assert.match(composer([], { room: true, noFootage: true }), /id="toldRow" hidden data-subject="1"/);
  assert.match(composer([], { room: true, noFootage: false }), /id="toldRow" hidden data-subject="0"/);
  assert.match(composer(["a"], { room: true, noFootage: true }), /id="toldRow" hidden data-subject="0"/);
  assert.match(client, /door: door, told: \(composer\.querySelector\('input\[name="told"\]:checked'\)/);
  const home = readFileSync(join(import.meta.dirname, "..", "src", "ui", "pages", "home.ts"), "utf8");
  assert.match(home, /<div id="toldRow" hidden [^\n]*>\$\{toldChoice\(\)\}<\/div>/);
});

test("a line on the picture is still the person's: it can be rewritten on its shot page, and stays words", async () => {
  const { editShot } = await import("../src/film-store.ts");
  const db = fresh();
  const id = await createFilmFromScript(db, "u1", { title: "The Dust Bowl", claim: "", script: "# The grass\n\nThe grass held the soil." });
  await setTold(db, id, "words");
  const was = (await getFilmPlan(db, id))!;
  const ref = { section: was.sections[0].id, i: 0 };
  assert.ok((await editShot(db, id, was, ref, { line: "The grass held the plains together." } as never)) > 0, "a rewrite is written, never dropped without a word");
  const now = (await getFilmPlan(db, id))!.sections[0].blocks[0];
  assert.deepEqual(now.sound, { mode: "words", text: "The grass held the plains together.", status: "" });
});

test("made music, a line on the picture can be put back as it was", () => {
  const told = toldPlan(plan, toldRules("words"));
  const hear = (h: string, id: string) => parseSectionRule({ kind: "shot", section: "s1", block: 1, hear: h, text: "x" }, id, true, 1);
  const music = blocks(applyShotRules(told, [hear("music", "a")]))[1];
  assert.deepEqual([music.sound.mode, music.heard], ["breathe", "music"]);
  assert.deepEqual(blocks(applyShotRules(told, [hear("music", "a"), hear("line", "b")]))[1].sound, blocks(told)[1].sound);
});

test("words on the picture can be a claim: Strict keeps a generated picture off one", async () => {
  const { strictShots } = await import("../src/film-plan.ts");
  const told = toldPlan({ ...plan, sections: [{ ...plan.sections[0], blocks: [{ ...blocks(plan)[1], picture: { kind: "sketch", what: "A plow", status: "have" } }] }] }, toldRules("words"));
  const claim = { id: "c", on: true, kind: "claim", section: "s1", block: 0 } as never;
  assert.equal(strictShots(told, [claim]).get("s1:0"), "claim");
});

test("nothing outside the voice asks for a said line by name", async () => {
  /* The compiler can't see a comparison that quietly leaves "words" out, and four of them did: the director had no line to decide for, a rewrite saved nothing, and a claim shown on the picture had no receipt asked for. The pair is spelled in one place (src/film-plan.ts, hasWords). */
  const { readFileSync, readdirSync } = await import("node:fs");
  const root = new URL("../src/", import.meta.url).pathname;
  const files = [...readdirSync(root), ...readdirSync(`${root}ui/pages`).map((f) => `ui/pages/${f}`)].filter((f) => f.endsWith(".ts") && !["film-joins.ts", "scene-write.ts"].includes(f));
  const pair = /mode [!=]== "vo" (\|\||&&) (\w+\.)*mode [!=]== "sync"(?! \|\| (\w+\.)*mode === "words")/;
  assert.deepEqual(files.filter((f) => pair.test(readFileSync(root + f, "utf8"))), []);
  const director = readFileSync(`${root}film-director.ts`, "utf8");
  assert.match(director, /line: ownLine\(b\) \?/);
  assert.match(director, /&& ownLine\(b\) && Boolean\(b\.sound\.text\.trim\(\)\)/);
});

test("the film's page says there is nothing to record, names the words, and never says undefined", async () => {
  const { renderFilm } = await import("../src/ui/pages/film.ts");
  const html = renderFilm({ projectId: "p1", title: "t", plan: toldPlan(plan, toldRules("words")), rules: [], wide: { ...WIDE_DEFAULT, ...toldRules("words") } } as never);
  assert.ok(!html.includes("data-record") && !html.includes('data-move="record"') && !html.includes('data-kind="line"'), "nothing on the page offers to record, and no line waits for a voice");
  assert.ok(!html.includes("How much is left to record?"), "a question with no answer isn't offered");
  assert.ok(!/>\s*undefined\s*</.test(html));
  assert.ok(/\d+ seconds?, text on screen</.test(html), "a shot whose words are on the picture says so where a line would be");
  const voiced = renderFilm({ projectId: "p1", title: "t", plan, rules: [], wide: WIDE_DEFAULT } as never);
  assert.ok(voiced.includes("data-record") && voiced.includes('data-move="record"') && voiced.includes("How much is left to record?"));
});
