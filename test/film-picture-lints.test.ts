/**
 * THE PICTURE, CHECKED BY COUNTING (src/film-picture-lints.ts, decision 81):
 * four checks on a film as the player plays it, each a sentence with its
 * shots; a film with one of them is not Strong; and the film's page says
 * them under where it stands, each shot a press that plays from it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { DRAWN_RUN, HOLD_S, PICTURE_CHECKS, PICTURE_SHOWS, SAME_RUN, TALK_S, UNCUT_S, pictureLints } from "../src/film-picture-lints.ts";
import { MAX_CPS } from "../src/captions.ts";
import { levelOf, movesOf, standing, whyOf, type Counts } from "../src/film-standing.ts";
import { createFilmFromScript, editShot, filmFrom, filmNow, getFilmPlan } from "../src/film-store.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import type { FilmDrawing } from "../src/film-drawings.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/** A list of shots, each given its place and its start from the ones before it. */
function film(...parts: Array<Partial<PlayShot>>): PlayShot[] {
  let t = 0;
  return parts.map((p, i) => {
    const s = { section: "s1", sceneTitle: "One", sceneN: 1, shot: i + 1, shots: parts.length, startS: t, dur: 6, look: "clip", what: `shot ${i + 1}`, label: "", faint: false, drawing: null, image: null, made: null, camera: null, find: null, sound: { mode: "breathe", text: "" }, ...p } as PlayShot;
    t += s.dur;
    return s;
  });
}
const clip = (o: Partial<PlayShot> = {}): Partial<PlayShot> => ({ look: "clip", ...o });
const still = (o: Partial<PlayShot> = {}): Partial<PlayShot> => ({ look: "picture", image: "/x.png", ...o });
const draw = (design: string, o: Partial<PlayShot> = {}, words: Record<string, string> = { text: "Short" }): Partial<PlayShot> => ({ look: "drawing", drawing: { design, words } as never, ...o });
const kinds = (shots: PlayShot[]) => pictureLints(shots).map((f) => f.kind);
const one = (shots: PlayShot[], kind: string) => pictureLints(shots).find((f) => f.kind === kind)!;

test("a film of different things, none of them long, has nothing to say", () => {
  assert.deepEqual(pictureLints(film(clip(), still(), draw("quote"), clip(), draw("chart"), still(), draw("count"))), []);
  assert.deepEqual(pictureLints([]), []);
});

test("one picture for a long time: a still or a drawing past the limit, and only those", () => {
  assert.deepEqual(kinds(film(still({ dur: HOLD_S }))), [], "at the limit is not over it");
  const f = one(film(clip(), still({ dur: HOLD_S + 4, what: "The town from the hill" }), draw("chart", { dur: 31 })), "held");
  assert.equal(f.name, PICTURE_CHECKS.held);
  assert.equal(f.text, `2 shots stay on one picture for more than ${HOLD_S} seconds. Split the line in two so each half gets a picture of its own.`);
  assert.deepEqual(f.items, [{ ref: "s1:1", startS: 6, label: "The town from the hill", note: "24 seconds" }, { ref: "s1:2", startS: 30, label: "shot 3", note: "31 seconds" }]);
  assert.match(one(film(still({ dur: 25 })), "held").text, /^1 shot stays on one picture/);
  /* What moves by itself, what isn't made, what a scene plays over, and words as they are said are not held pictures. */
  assert.deepEqual(kinds(film(clip({ dur: 60 }))), []);
  assert.deepEqual(kinds(film({ look: "you", dur: 60 })), []);
  assert.deepEqual(kinds(film({ look: "ghost", faint: true, dur: 60 })), []);
  assert.deepEqual(kinds(film(draw("quote", { faint: true, dur: 60 }))), []);
  assert.deepEqual(kinds(film(still({ dur: 60, scene: { key: "k", at: 0 } }))), []);
  assert.deepEqual(kinds(film(draw("captions", { dur: 60 }))), []);
  assert.deepEqual(kinds(film(still({ look: "credits", dur: 60 }))), []);
});

test("drawings in a row: more than three with nothing between them", () => {
  const d = (k: number) => Array.from({ length: k }, (_, i) => draw(["quote", "chart"][i % 2]!));
  assert.deepEqual(kinds(film(...d(DRAWN_RUN))), [], "three in a row is allowed");
  const f = one(film(clip(), ...d(4)), "drawn");
  assert.equal(f.text, "4 drawings play one after another. Put a clip, a photograph or yourself between them.");
  assert.deepEqual(f.items, [{ ref: "s1:1", startS: 6, label: "shot 2", note: "the first of 4" }]);
  /* Anything else between them ends the run: a clip, a ghost, a shot a scene plays over. */
  assert.deepEqual(kinds(film(...d(2), clip(), ...d(2))), []);
  assert.deepEqual(kinds(film(...d(2), draw("quote", { faint: true }), ...d(2))), []);
  assert.deepEqual(kinds(film(...d(2), draw("quote", { scene: { key: "k", at: 0 } }), ...d(2))), []);
  assert.deepEqual(kinds(film(...d(2), draw("captions"), ...d(2))), []);
  assert.match(one(film(...d(4), clip(), ...d(6)), "drawn").text, /^In 2 places, up to 6 drawings play one after another\./);
});

test("the same design again: three drawings running that are one design, whatever plays between them", () => {
  assert.equal(SAME_RUN, 3);
  assert.deepEqual(kinds(film(draw("quote"), clip(), draw("quote"))), [], "twice is allowed");
  assert.deepEqual(kinds(film(draw("quote"), draw("chart"), draw("quote"), clip(), draw("chart"))), [], "another design between them ends it");
  const f = one(film(draw("quote"), clip(), draw("quote"), still(), draw("quote")), "design");
  assert.equal(f.text, "3 drawings running are the same design, Quote. Give one of them a different design.");
  assert.deepEqual(f.items, [{ ref: "s1:0", startS: 0, label: "shot 1", note: "the first of 3, Quote" }]);
  const two = one(film(draw("quote"), clip(), draw("quote"), clip(), draw("quote"), clip(), draw("chart"), clip(), draw("chart"), clip(), draw("chart"), clip(), draw("chart")), "design");
  assert.equal(two.text, "In 2 places, up to 4 drawings running are the same design. Give one of them a different design.");
  assert.deepEqual(two.items.map((i) => i.note), ["the first of 3, Quote", "the first of 4, Bar chart"]);
  /* A text card has one design and nobody can change it: it doesn't count, and it doesn't end a run of the others. */
  const carded = film(draw("quote"), draw("quote"), draw("quote"), clip(), draw("quote"));
  assert.deepEqual(pictureLints(carded, new Set(["s1:0", "s1:1", "s1:2"])).map((f) => f.kind), []);
  assert.deepEqual(pictureLints(carded, new Set(["s1:1"])).map((f) => [f.kind, f.items[0]!.note]), [["design", "the first of 3, Quote"]]);
  /* A ghost drawn as its words is not a drawing yet, and doesn't count toward three. */
  assert.deepEqual(kinds(film(draw("quote"), clip(), draw("quote", { faint: true }), clip(), draw("quote"))), []);
});

test("too much to read: more characters a second than a caption is allowed", () => {
  const words = (k: number) => ({ text: "a".repeat(k - 4), who: "Bob" });
  assert.deepEqual(kinds(film(draw("quote", { dur: 5 }, words(5 * MAX_CPS)))), [], "at a caption's speed it can be read");
  const f = one(film(clip(), draw("quote", { dur: 5 }, words(5 * MAX_CPS + 1))), "read");
  assert.equal(f.text, "1 drawing has more words than can be read in the time it is on screen. Cut the words, or give the shot longer.");
  assert.deepEqual(f.items, [{ ref: "s1:1", startS: 6, label: "shot 2", note: "86 characters in 5 seconds" }]);
  assert.match(one(film(draw("quote", { dur: 2 }, words(60)), clip(), draw("chart", { dur: 2 }, words(60))), "read").text, /^2 drawings have more words than can be read in the time they are on screen\./);
  assert.deepEqual(kinds(film(draw("captions", { dur: 1 }, words(200)))), [], "words as they are said keep the voice's pace");
});

test("a finding names its first few shots and counts them all; a long label is cut", () => {
  const f = one(film(...Array.from({ length: 7 }, () => still({ dur: 30, what: "A very long description of what is in this picture, far past what a small press can hold" }))), "held");
  assert.match(f.text, /^7 shots stay/);
  assert.equal(f.items.length, PICTURE_SHOWS);
  assert.ok(f.items[0]!.label.length <= 44 && f.items[0]!.label.endsWith("…"));
  assert.equal(one(film(still({ dur: 30, what: "", sceneN: 2 })), "held").items[0]!.label, "Scene 2, shot 1");
});

const c = (o: Partial<Counts>): Counts => ({ shots: 12, pictured: 12, waiting: 0, lines: 6, recorded: 6, own: 4, library: 0, ...o });

test("a film with something wrong in how it looks is not Strong, and says why", () => {
  assert.equal(levelOf(c({})), "Strong");
  assert.equal(levelOf(c({ findings: 1 })), "Watchable");
  assert.equal(whyOf(c({ findings: 1 })), "Every shot has a picture and every line is recorded. 1 thing about how it looks is worth a look first.");
  assert.equal(whyOf(c({ findings: 2, lines: 0, recorded: 0 })), "Every shot has a picture. 2 things about how it looks are worth a look first.");
  /* What holds it back first is still said first. */
  assert.equal(whyOf(c({ findings: 2, pictured: 11 })), "1 shot still has no picture.");
  assert.equal(whyOf(c({ findings: 2, own: 2 })), "Only 2 of its 12 shots are real footage. The rest are drawn.");
  /* No move promises Strong while a finding stands. */
  assert.deepEqual(movesOf(c({ findings: 1, own: 2 })).map((m) => m.worth), ["Real footage is what makes a video Strong."]);
  assert.deepEqual(movesOf(c({ own: 2 })).map((m) => m.worth), ["That takes it from Watchable to Strong."]);
});

test("the film's page says what was found under where it stands, each shot a press that plays from it", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "The Dust Bowl", script: "The grass held the soil.\n\nThen the wind came.\n\nThe cattle died.\n\nSo they went west." });
  let plan = (await getFilmPlan(db, id))!;
  const refs = plan.sections.flatMap((s) => s.blocks.map((_, i) => ({ section: s.id, i }))).slice(0, 3);
  for (const ref of refs) { await editShot(db, id, plan, ref, { kind: "sketch", what: "A quote" }); plan = (await getFilmPlan(db, id))!; }
  const stored = await filmNow(db, id, plan);
  const drawings: FilmDrawing[] = refs.map((ref, k) => ({ id: `d${k}`, ref, state: "done", drawing: { design: "quote", words: { text: "The wind came", who: "A farmer" } }, why: null, at: Date.now() + 60_000 }));
  /* The film as the page works it out: a shot whose drawing is done is drawn. */
  const now = { ...stored, film: filmFrom(plan, { rules: stored.rules, drawings }) };
  const shots = shotsNow({ ...now, drawings });
  const st = standing(now.film, shots);
  assert.deepEqual(st.findings.map((f) => f.kind), ["design"]);
  assert.equal(st.counts.findings, 1);
  const html = renderFilm({ projectId: id, title: "The Dust Bowl", plan, rules: now.rules, drawings } as never);
  const card = /<section id="stands"[\s\S]*?<\/section>/.exec(html)![0];
  const block = /<div id="picture-checks"[\s\S]*$/.exec(card)![0];
  assert.ok(block.includes("How it looks") && block.includes(`data-finding="design"`) && block.includes(PICTURE_CHECKS.design));
  assert.ok(block.includes("3 drawings running are the same design, Quote."));
  const first = st.findings[0]!.items[0]!;
  assert.ok(block.includes(`href="/p/${id}/film?play=${first.startS}#now" data-play-from="${first.startS}"`), "the shot is a press that plays from it");
  assert.ok(!/\d\s?%/.test(block.replace(/style="[^"]*"/g, "")), "and never a percentage");
  /* The same three as text cards: one design is all a card has, so there is nothing to say. */
  for (const ref of refs) { await editShot(db, id, plan, ref, { kind: "card", what: "Title: The wind" }); plan = (await getFilmPlan(db, id))!; }
  const asCards = await filmNow(db, id, plan);
  /* Kept: until someone keeps a card it is a ghost, and a ghost is not counted. */
  for (const ref of refs) asCards.film.sections.find((x) => x.id === ref.section)!.blocks[ref.i]!.picture.status = "approved";
  const cardShots = shotsNow(asCards);
  assert.deepEqual(cardShots.slice(0, 3).map((x) => [x.look, x.faint, x.drawing?.design]), [["drawing", false, "quote"], ["drawing", false, "quote"], ["drawing", false, "quote"]]);
  assert.deepEqual(standing(asCards.film, cardShots).findings, []);
  assert.equal(standing(asCards.film, cardShots).counts.findings, 0);
  /* A film with nothing found has no such block. */
  assert.ok(!renderFilm({ projectId: id, title: "The Dust Bowl", plan, rules: now.rules } as never).includes('id="picture-checks"'));
});

test("a card among drawings is left out by where it is in the film: the three after it are the ones named", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "The Dust Bowl", script: "The grass held the soil.\n\nThen the wind came.\n\nThe cattle died.\n\nSo they went west." });
  let plan = (await getFilmPlan(db, id))!;
  const refs = plan.sections.flatMap((s) => s.blocks.map((_, i) => ({ section: s.id, i }))).slice(0, 4);
  assert.equal(refs.length, 4);
  for (const [k, ref] of refs.entries()) { await editShot(db, id, plan, ref, k === 0 ? { kind: "card", what: "Title: The wind" } : { kind: "sketch", what: "A quote" }); plan = (await getFilmPlan(db, id))!; }
  const stored = await filmNow(db, id, plan);
  const drawings: FilmDrawing[] = refs.slice(1).map((ref, k) => ({ id: `d${k}`, ref, state: "done", drawing: { design: "quote", words: { text: "The wind came", who: "A farmer" } }, why: null, at: Date.now() + 60_000 }));
  const made = filmFrom(plan, { rules: stored.rules, drawings });
  made.sections.find((x) => x.id === refs[0]!.section)!.blocks[0]!.picture.status = "approved";
  const shots = shotsNow({ ...stored, film: made, drawings });
  assert.deepEqual(shots.slice(0, 4).map((x) => [x.faint, x.drawing?.design]), [[false, "quote"], [false, "quote"], [false, "quote"], [false, "quote"]], "four quotes on screen, the first of them a card");
  const found = standing(made, shots).findings.find((f) => f.kind === "design")!;
  assert.deepEqual(found.items, [{ ref: `${refs[1]!.section}:1`, startS: shots[1]!.startS, label: "A quote", note: "the first of 3, Quote" }]);
});

/* THE PACE (decision 111): a film that goes back and forth between somebody and the narrator. */
const them = (o: Partial<PlayShot> = {}): Partial<PlayShot> => clip({ clip: { src: "/media/them.mp4", fromS: 0, durS: 60, sound: true }, sound: { mode: "sync" } as never, ...o });
const over = (o: Partial<PlayShot> = {}): Partial<PlayShot> => clip({ clip: { src: "/media/q.mp4", fromS: 0, durS: 60, sound: false }, sound: { mode: "vo", take: null, text: "What I say." } as never, ...o });

test("the narrator talks for a long time before anybody else is heard: said with where it starts, and only in a film where people are heard", () => {
  const talk = [over(), over(), over(), over(), over(), over(), over()];
  const f = one(film(them(), ...talk, them(), them()), "talk");
  assert.match(f.text, new RegExp(`^In one place you talk for more than ${TALK_S} seconds`));
  assert.deepEqual(f.items.map((i) => [i.ref, i.note]), [["s1:1", "42 seconds from here"]]);
  assert.deepEqual(kinds(film(them(), ...talk, them())), [], "two people heard is not that kind of video");
  assert.deepEqual(kinds(film(them(), over(), over(), over(), them(), over(), over(), over(), over(), them())), []);
});

test("one clip under a long line, but not one that is stopped, which is held for as long as the line", () => {
  assert.deepEqual(one(film(them(), them(), them(), over({ dur: UNCUT_S + 2 })), "uncut").items.map((i) => i.note), [`${UNCUT_S + 2} seconds`]);
  const held = { src: "/media/q.mp4", fromS: 0, durS: 60, sound: false, view: { box: [0, 0, 1, 1], push: 0.1, drain: 0.1 } } as never;
  assert.deepEqual(kinds(film(them(), them(), them(), over({ dur: UNCUT_S * 3, clip: held }))), []);
  assert.deepEqual(kinds(film(them({ dur: 24 }), them(), them())), [], "somebody talking is on for as long as they talk");
});

test("a moment of a video that is in the film already", () => {
  const at = (url: string, atS: number) => ({ find: { url, source: "", atS } as never });
  const f = one(film(them(at("a", 10)), them(at("b", 10)), them(at("a", 40)), over(at("a", 13))), "again");
  assert.deepEqual(f.items.map((i) => [i.ref, i.note]), [["s1:3", "the same as scene 1, shot 1"]]);
  assert.deepEqual(kinds(film(them(at("a", 10)), them(at("a", 15.5)), them(at("a", 30)))), [], "straight on from it is not the same moment");
});

test("ACCEPTANCE: in a film of 250 clips, two that use the same seconds of the same video are both named, whichever way its link is written and whether they are alone or under a line with others", () => {
  const find = (id: string, atS: number, how = 0) => ({ find: { url: how ? `https://youtu.be/${id}?t=9` : `https://www.youtube.com/watch?v=${id}`, source: "", atS } as never }), id = (k: number) => `v${String(k).padStart(10, "0")}`;
  const cut = (v: string, atS: number, more = {}) => ({ image: `/media/${v}.mp4`, credit: null, video: true, from: 0, told: { url: `https://www.youtube.com/watch?v=${v}`, atS }, ...more });
  const under = (dur: number, ...cuts: object[]) => over({ look: "picture", dur, montage: { cuts } } as never);
  const shots = Array.from({ length: 250 }, (_, i) => them({ dur: 6, ...find(id(i % 60), Math.floor(i / 60) * 20) }));
  assert.deepEqual(pictureLints(film(...shots)).filter((f) => f.kind === "again"), [], "four stretches of one video, none of them the same");
  shots[200] = them({ dur: 6, ...find(id(3), 3, 1) });
  shots[220] = under(9, cut(id(5), 200), cut(id(7), 22), cut(id(5), 200.5));
  shots[230] = under(9, cut(id(8), 300), cut(id(8), 303), cut(id(8), 306));
  shots[240] = under(9, cut(id(9), 0, { view: { drain: 0.1 } }), cut(id(10), 400), { image: "/media/a.jpg", credit: null });
  const f = one(film(...shots), "again");
  assert.deepEqual(f.items.map((i) => [i.ref, i.note]), [["s1:200", "the same as scene 1, shot 4"], ["s1:220", "the same as scene 1, shot 68"], ["s1:220", "the same as another clip under this line"]]);
  assert.match(JSON.stringify(f), /"3 clips use a moment/);
});

test("a clip is named by what is said on it, and a drawing by what it shows", () => {
  const clip = (i: number, text: string) => ({ section: "s1", sceneTitle: "", sceneN: 1, shot: i, shots: 1, startS: 0, dur: 10, look: "clip", what: "From the film", clip: { src: "a.mp4", durS: 60, fromS: 0, sound: false, view: { box: [0, 0, 1, 1], closer: [0.2, 0.4, 0.6, 0.8] } }, sound: { mode: "vo", says: "", text, take: null } } as never);
  const items = pictureLints([clip(1, "They were too sad, or too late.")]).flatMap((f) => f.items);
  assert.ok(items.length && items.every((x) => x.label === "“They were too sad, or too late.”"), JSON.stringify(items));
});

/* A FILM MADE ONLY OF CLIPS (decision 185). */
const upped = (...ups: Array<string | null>) => new Map(ups.map((up, i) => [`video${String(i).padStart(6, "0")}`, { title: "t", channel: "c", page: null, up, secs: 100 } as never]));
const theirClip = (i: number, o: Partial<PlayShot> = {}): Partial<PlayShot> => clip({ find: { url: `https://www.youtube.com/watch?v=video${String(i).padStart(6, "0")}` } as never, sound: { mode: "sync", text: "What he said." } as never, credit: "A channel, 2013", ...o });
const lint = (shots: PlayShot[], ups: ReturnType<typeof upped>) => pictureLints(shots, new Set(), ups).map((f) => f.kind);

test("ACCEPTANCE: a film of somebody else talking is never told that you talk too long", () => {
  const long = film(...Array.from({ length: 12 }, (_, i) => theirClip(i, { dur: 40 })));
  assert.deepEqual(kinds(long).filter((k) => ["talk", "uncut", "closer", "cutins"].includes(k)), []);
  /* Clips that aren't in yet, with one shot of nobody talking between them. */
  const some = film(...Array.from({ length: 6 }, (_, i) => theirClip(i)), still({ dur: 15 }), still({ dur: 15 }), still({ dur: 15 }), still({ dur: 15 }), still({ dur: 15 }), ...Array.from({ length: 6 }, (_, i) => theirClip(i + 6)));
  assert.ok(!kinds(some).includes("talk"));
  /* The same film with a line of the person's own in it is one they narrate. */
  const mine = [...some]; mine[6] = { ...mine[6]!, sound: { mode: "vo", text: "Here is what I think." } as never };
  assert.ok(kinds(mine).includes("talk"), "and then the check is made");
});

test("ACCEPTANCE: one clip out of order in a film told by date is named, with both dates", () => {
  const seven = film(...Array.from({ length: 7 }, (_, i) => theirClip(i))), ups = upped("2013-01-05", "2013-06-01", "2015-02-02", "2014-03-14", "2016-01-01", "2017-01-01", "2018-01-01");
  const f = pictureLints(seven, new Set(), ups).find((x) => x.kind === "order")!;
  assert.match(f.text, /^The video goes by date, and 1 clip is earlier than the one before\./);
  assert.deepEqual(f.items.map((x) => [x.ref, x.note]), [["s1:3", "14 Mar 2014, after 2 Feb 2015"]]);
  assert.ok(!lint(seven, upped("2013-01-05", "2013-06-01", "2015-02-02", "2015-03-14", "2016-01-01", "2017-01-01", "2018-01-01")).includes("order"), "in order");
  assert.ok(!lint(seven, upped("2013-01-05", "2018-06-01", "2014-02-02", "2017-03-14", "2015-01-01", "2016-01-01", "2013-01-01")).includes("order"), "back and forth is on purpose");
  assert.ok(!pictureLints(seven).some((x) => x.kind === "order"), "and with no dates known there is nothing to say");
  assert.ok(!lint(film(...Array.from({ length: 5 }, (_, i) => theirClip(i))), upped("2013-01-05", "2013-06-01", "2015-02-02", "2014-03-14", "2016-01-01")).includes("order"), "too few to be an order");
});

test("ACCEPTANCE: a clip with no year on the screen is named when the rest have one", () => {
  const f = (gone: number[]) => film(...Array.from({ length: 8 }, (_, i) => theirClip(i, gone.includes(i) ? { credit: "A channel" } : {}))), ups = upped("2013-01-05", "2013-06-01");
  const one = pictureLints(f([1]), new Set(), ups).find((x) => x.kind === "undated")!;
  assert.match(one.text, /^1 clip has no year on the screen, and the rest do\./);
  assert.deepEqual(one.items.map((x) => [x.ref, x.note]), [["s1:1", "put up 1 Jun 2013"]]);
  assert.ok(!lint(f([]), ups).includes("undated"));
  assert.ok(!lint(f([0, 1, 2, 3, 4]), ups).includes("undated"), "a video that doesn't say years isn't missing one");
});

test("the same shot coming back three times in a little while is said, though no second of it is used twice", () => {
  const at = (url: string, atS: number, o = {}) => over({ dur: 4, find: { url, source: "", atS } as never, ...o });
  const f = one(film(at("a", 125), at("b", 10), at("a", 96), at("c", 10), at("a", 160)), "back");
  assert.deepEqual(f.items.map((i) => [i.ref, i.was, i.note]), [["s1:2", "s1:0", "the same shot is on 3 times in 20 seconds"]]);
  assert.match(f.text, /^One shot keeps coming back\./);
  assert.ok(!kinds(film(at("a", 125), at("b", 10), at("a", 96), at("c", 10), at("d", 160))).includes("back"), "twice is a cut back to it");
  assert.ok(!kinds(film(at("a", 125), at("b", 10), at("a", 900), at("c", 10), at("a", 1800))).includes("back"), "far apart in one video are different shots");
  assert.ok(!kinds(film(at("a", 125), at("b", 10, { dur: 40 }), at("a", 96), at("c", 10), at("a", 160))).includes("back"), "and far apart in the film, nobody minds");
  assert.ok(!kinds(film(them({ find: { url: "a", source: "", atS: 10 } as never }), at("a", 96), them({ find: { url: "a", source: "", atS: 30 } as never }), at("b", 1))).includes("back"), "somebody heard is a conversation");
});
