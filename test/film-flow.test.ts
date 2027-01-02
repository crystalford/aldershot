/**
 * THE FLOW OF A FILM (decision 100): breaths, cuts on phrases, sound that
 * stops on a finished word, a title that shares its picture with the line
 * after it, and the music and small sounds made for it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { BREATH, breathAfter, breathe, PHRASE_LEAST_S, phraseStarts, spaceAsk, spaces, SPACE_MOST_S } from "../src/film-pace.ts";
import { endsAt, parseQuiet, QUIET_STEP_S, quietIn, startsAt } from "../src/clip-quiet.ts";
import { HUSH_S, joinSays, soundCarries, WAKE_S, withJoins } from "../src/film-joins.ts";
import { TITLE_MIX_S, withTitles } from "../src/film-title.ts";
import { COMING_BACK_S, filmSounds, UNDER_FULL, UNDER_LINE, UNDER_MOST_S, UNDER_RATE, UNDER_VOICE, underscoreOf } from "../src/film-underscore.ts";
import { scoreEngine } from "../src/scene-score.ts";
import { CLIP_PUSH, playerShots, shotsNow, type PlayShot } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { addSpace, createFilmFromScript, filmNow, getFilmPlan, getFilmRules } from "../src/film-store.ts";
import { addFilmClip, filmClips, setClipSound, setQuiet, toListen } from "../src/film-clips.ts";
import { answer } from "../src/film-talk.ts";
import { WIDE_DEFAULT, WIDE_TEXT, wideAsk } from "../src/film-wide.ts";
import { fmt } from "../src/rules.ts";
import { playerScript } from "../src/ui/pages/film-player.ts";
import { quietScript } from "../src/ui/pages/film-quiet.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const T0 = Date.now();
const SCRIPT = `# Opening

"Tips are what I use on my day off."
[clip: Asking | https://www.youtube.com/watch?v=aaaaaaaaaa1 | 1:18-1:32 | A | fair dealing, to check | own sound]

[title: THE DAY OFF / Part one | 4 seconds]

Desperation has become part of his identity.
[clip: A card held up | https://www.youtube.com/watch?v=aaaaaaaaaa2 | 0:36-0:40 | B | fair dealing, to check | crop 25 6 97 78]

There may have been a time when he needed it, but he has never stopped speaking as that man,

and he never will.

# The car wash

Another line entirely, spoken over nothing.`;

async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script });
  return { raw, db, id, now: async () => filmNow(db, id, (await getFilmPlan(db, id))!) };
}

const block = (mode: string, text: string, status = "todo") => ({ dur: 5, sound: { mode, text, status }, picture: { kind: "found", what: "x", status: "have" }, startS: 0, endS: 5 }) as never;

test("how long the picture stays follows what is on either side of it", () => {
  const line = block("vo", "He asks for money."), on = block("vo", "He asks for money,"), his = block("sync", "Tips are what I use."), card = block("breathe", "");
  assert.equal(breathAfter(line, line), BREATH.line);
  assert.equal(breathAfter(on, line), BREATH.runOn, "a sentence that goes on is not stopped in the middle");
  assert.equal(breathAfter(line, his), 0.5, "a little more before somebody else talks");
  assert.equal(breathAfter(his, line), BREATH.after);
  assert.equal(breathAfter(his, card), BREATH.afterQuiet);
  assert.equal(breathAfter(his, his), BREATH.afterQuiet);
  assert.equal(breathAfter(line, null), 0.9, "and the section's end");
  assert.equal(breathAfter(on, null), 0.9, "however its last line ends");
  assert.equal(breathAfter(block("vo", "He asks for money.", "rec"), line), 0.1, "a recorded line has room of its own");
  assert.equal(breathAfter(card, line), 0);
  assert.equal(breathAfter(block("words", "He asks for money."), line), 0, "words on the picture are read");
});

test("a film with its breaths in is timed end to end, and every shot keeps the length it was given", async () => {
  const f = await film(), n = await f.now(), shots = n.film.sections.flatMap((s) => s.blocks);
  let at = 0;
  for (const b of shots) {
    assert.ok(Math.abs(b.startS - at) < 0.011, `${b.startS} starts where the one before ended (${at})`);
    assert.ok(Number.isInteger(b.dur), "its own length is what its page shows");
    assert.ok(Math.abs(b.endS - b.startS - b.dur - (b.breath ?? 0)) < 0.011);
    at = b.endS;
  }
  assert.equal(n.film.totalS, at);
  assert.equal(n.film.sections[1].startS, n.film.sections[0].endS);
  assert.equal(n.film.acts.at(-1)!.endS, at);
  assert.ok(shots.filter((b) => b.breath).length >= 4);
  assert.equal(shots.at(-1)!.breath, undefined, "the video ends when it ends");
  const played = shotsNow(n);
  assert.ok(Math.abs(played[0].dur - 14.3) < 1e-6, "on screen for both");
  /* The rule off: one thing after the last. */
  const off = breathe(n.film, { on: false });
  assert.equal(off, n.film);
  const scene = breathe({ ...n.film, sections: n.film.sections.map((s) => ({ ...s, blocks: s.blocks.map(({ breath: _b, ...b }) => b) })) }, { on: true, scenes: new Set([n.film.sections[0].id]) });
  assert.ok(scene.sections[0].blocks.every((b) => !b.breath), "a drawn scene keeps its own clock");
});

test("clips under a line come in where its phrases start, and are not all one length", () => {
  const line = "Groceries are a crisis, a day of rest is a crisis, and as he sees it, paying for them is a moral obligation that belongs to the people watching.";
  const at = phraseStarts(line, 12, 3)!, letters = (upTo: string) => (upTo.length / line.length) * 12;
  assert.equal(at.length, 3);
  assert.equal(at[0], 0);
  assert.ok(Math.abs(at[1] - letters("Groceries are a crisis, a day of rest is a crisis, ")) < 0.15, `${at[1]}`);
  assert.ok(new Set([at[1] - at[0], at[2] - at[1], 12 - at[2]].map((x) => x.toFixed(1))).size > 1);
  for (const n of [2, 3, 4, 5]) { const s = [...phraseStarts(line, 12, n)!, 12]; for (let i = 1; i < s.length; i++) assert.ok(s[i] - s[i - 1] >= PHRASE_LEAST_S - 0.011, "long enough to see"); }
  assert.equal(phraseStarts(line, 4, 3), null, "no room: left as it was");
  assert.equal(phraseStarts("Two words", 20, 3), null);
  assert.equal(phraseStarts(line, 12, 1), null);
});

test("the gaps in a clip are what is quiet for that clip, and a sound that never lets up has none", () => {
  const talk = Array.from({ length: 500 }, (_, i) => (i % 50 < 38 ? -20 + (i % 5) : -52)), q = quietIn(talk);
  assert.equal(q.length, 10);
  assert.ok(Math.abs(q[0][0] - 38 * QUIET_STEP_S) < 0.011 && Math.abs(q[0][1] - 50 * QUIET_STEP_S) < 0.011);
  assert.ok(quietIn(talk.map((d) => d + 15)).length === 10, "however loud the file is");
  assert.deepEqual(quietIn(Array.from({ length: 500 }, (_, i) => -20 + (i % 7))), [], "a crowd, or music");
  assert.deepEqual(quietIn(Array.from({ length: 500 }, (_, i) => (i % 50 === 0 ? -60 : -20))), [], "a blink is not a gap");
  assert.deepEqual(quietIn([]), []);
  assert.deepEqual(parseQuiet("[[1,2],[3,4.5]]"), [[1, 2], [3, 4.5]]);
  for (const bad of ["[[2,1]]", "[[1,2],[1.5,3]]", "{}", "x", "[[1]]", "[[1,\"2\"]]", "[[1,99999]]", JSON.stringify(Array.from({ length: 500 }, (_, i) => [i, i + 0.5]))]) assert.equal(parseQuiet(bad), null, bad);
});

test("a sound ends on a finished word: in the gap it was cut in, at the next one, or back at the last", () => {
  const q: Array<[number, number]> = [[4, 4.4], [10, 10.5], [12, 12.3]];
  assert.deepEqual(endsAt(q, 10.2), { at: 10.2, by: 10.49 }, "cut in a gap: there");
  assert.deepEqual(endsAt(q, 10.48), { at: 10.25, by: 10.49 }, "with time to go before the next word");
  assert.deepEqual(endsAt(q, 9.7), { at: 10.02, by: 10.49 }, "a word still being said is let finish");
  assert.deepEqual(endsAt(q, 10.6), { at: 10.25, by: 10.49 }, "one that had only started isn't heard at all");
  assert.deepEqual(endsAt([[4, 4.12]], 4.1), { at: 4.02, by: 4.11 }, "a short gap: as its word ends, and gone within it");
  assert.equal(endsAt(q, 7), null, "no gap near: left");
  assert.equal(startsAt(q, 10.2), 10.2);
  assert.equal(startsAt(q, 10.8), 10.42, "cut into a word: from where the word starts");
  assert.equal(startsAt(q, 9.9), 10.05, "the tail of the one before isn't heard");
  assert.equal(startsAt(q, 0), 0);
  assert.equal(startsAt(q, 7), null);
});

const shot = (o: Partial<PlayShot> & { startS: number; dur: number }): PlayShot =>
  ({ section: "s", sceneTitle: "S", sceneN: 1, shot: 1, shots: 1, look: "drawing", what: "", label: "", faint: false, drawing: null, image: null, made: null, camera: null, find: null, tin: "cut", credit: null, by: null, captions: false, kinetic: false, sound: { mode: "breathe", says: "", text: "", take: null }, ...o }) as PlayShot;
const talk = (o: Partial<PlayShot>, clip: object): PlayShot => shot({ startS: 6, dur: 5.7, breath: 0.7, look: "clip", clip: { src: "/media/c.mp4", fromS: 10, durS: 60, sound: true, ...clip }, sound: { mode: "sync", says: "", text: "x", take: null }, ...o });
const VO = { mode: "vo" as const, says: "", text: "y", take: null };

test("somebody talking is heard from the first word to the last, and nothing either side of it", () => {
  const at = (clip: object, before = shot({ startS: 0, dur: 6, sound: VO }), after = shot({ startS: 11.7, dur: 6, sound: VO })) => withJoins([before, talk({}, clip), after]);
  /* Cut at 15 in the file: his word runs to 15.3, and he starts again at 15.6. */
  let all = at({ quiet: [[9.2, 9.95], [15.3, 15.6]] }), s = all[1];
  assert.equal(s.clip!.quiet, undefined, "the gaps are read and not sent on");
  assert.ok(Math.abs(s.heard!.to - 5.32) < 0.011, `${s.heard!.to}`);
  assert.equal(s.heard!.go, HUSH_S);
  assert.equal(s.tail, undefined, "nothing of him over the next line");
  assert.ok(s.lead! < 0.2, "only the start of the word it was cut into");
  assert.ok(joinSays(s).some((x) => x.startsWith("Its sound stops as the last word ends")));
  /* A gap shorter than the fade: gone before he starts again. */
  s = at({ quiet: [[14.95, 15.08]] })[1];
  assert.ok(s.heard!.go! < 0.11 && s.heard!.to + s.heard!.go! <= 5.08, JSON.stringify(s.heard));
  /* Not measured yet: faded at both ends, and nothing lent. */
  s = at({})[1];
  assert.deepEqual([s.lead, s.tail, s.heard], [undefined, undefined, { from: 0, to: 5, come: WAKE_S, go: HUSH_S }]);
  assert.deepEqual(soundCarries(at({})), []);
  /* No breath after it, and a word that runs past the cut: heard over the next shot until it is finished. */
  all = withJoins([shot({ startS: 0, dur: 6 }), talk({ dur: 5, breath: undefined }, { quiet: [[15.4, 15.8]] }), shot({ startS: 11, dur: 6 })]);
  assert.ok(all[1].tail! > 0.4 && all[1].tail! < 0.7);
  assert.equal(all[1].heard!.go, undefined, "so its shot doesn't fade it");
  /* Before another clip in its own words, it is over by the cut. */
  all = withJoins([shot({ startS: 0, dur: 6 }), talk({ dur: 5, breath: undefined }, { quiet: [[15.4, 15.8]] }), talk({ startS: 11 }, {})]);
  assert.equal(all[1].tail, undefined);
  assert.ok(all[1].heard!.go! >= 0.059 && all[1].heard!.to + all[1].heard!.go! <= 5.0001, "faded out inside its own shot, never cut off");
});

test("a title comes up over the next line's picture, which stays; the clip before it dissolves away", () => {
  const his = talk({ startS: 0, dur: 6, shot: 1 }, {}), title = shot({ startS: 6, dur: 4, shot: 2, what: "THE DAY OFF / Part one" });
  const line = shot({ startS: 10, dur: 3.4, shot: 3, look: "clip", by: "Credit: B", clip: { src: "/media/b.mp4", fromS: 3, durS: 10, sound: false, view: { box: [0.2, 0, 1, 0.8], push: CLIP_PUSH } }, sound: VO });
  const cards = new Set(["s:1"]), [a, t, l] = withTitles([his, title, line], cards, true);
  assert.equal(a, his);
  assert.equal(t.clip!.src, "/media/b.mp4");
  assert.ok(t.title!.includes("THE DAY OFF"));
  assert.ok(Math.abs(t.clip!.fromS + t.dur - l.clip!.fromS) < 1e-9, "the line carries on from where the title left it");
  assert.ok(l.clip!.fromS + l.dur <= 10, "and there is enough of it");
  assert.deepEqual([t.clip!.view, t.clip!.sound, t.by], [{ box: [0.2, 0, 1, 0.8], push: 0 }, false, "Credit: B"], "still under the title, so nothing jumps as it starts to move");
  assert.deepEqual(t.mix, { src: "/media/c.mp4", from: 16, dur: TITLE_MIX_S });
  /* Too short a file: the title goes over the clip before it, as it did. */
  const [, short, own] = withTitles([his, title, { ...line, clip: { ...line.clip!, durS: 6 } }], cards, true);
  assert.deepEqual([short.clip!.src, short.mix, own.clip!.fromS], ["/media/c.mp4", undefined, 3]);
  /* A clip that is heard is never moved. */
  const [, , heard] = withTitles([shot({ startS: 0, dur: 6 }), title, talk({ startS: 10, shot: 3 }, { fromS: 1 })], cards, true);
  assert.equal(heard.clip!.fromS, 1);
  /* Several clips under the line: the first of them. */
  const many = shot({ startS: 10, dur: 9, shot: 3, montage: { cuts: [{ image: "/media/m1.mp4", credit: null, video: true, from: 3, durS: 12 }, { image: "/media/m2.mp4", credit: null, video: true, from: 3, durS: 12 }], edges: [0, 4] }, sound: VO });
  const [, over, cut] = withTitles([his, title, many], cards, true);
  assert.equal(over.clip!.src, "/media/m1.mp4");
  assert.deepEqual([cut.montage!.cuts[0].from, cut.montage!.cuts[1].from], [over.clip!.fromS + 4, 3]);
  /* The rule off. */
  assert.equal(withTitles([his, title, line], cards)[1].clip!.src, "/media/c.mp4");
});

test("the film's music: up into a title, low under a line, gone while somebody in it talks", () => {
  const his = talk({ startS: 0, dur: 14, shot: 1 }, {}), title = shot({ startS: 14, dur: 4, shot: 2, title: "<svg/>" }), line = shot({ startS: 18, dur: 6, shot: 3, sound: VO }), read = shot({ startS: 24, dur: 9, shot: 4, sound: { ...VO, take: "/media/t" } }), hush = shot({ startS: 33, dur: 3, shot: 5, sound: { mode: "silence", says: "", text: "", take: null } }), end = shot({ startS: 36, dur: 12, shot: 6, sound: VO });
  const s = underscoreOf([his, title, line, read, hush, end], { music: true, touches: true, first: true })!;
  assert.deepEqual(s.levels, [[0, 0], [Math.round((14 - COMING_BACK_S) * 100) / 100, UNDER_FULL], [18, UNDER_LINE], [24, UNDER_VOICE], [33, 0], [36, UNDER_LINE]]);
  assert.equal(s.dur, 48);
  assert.deepEqual(s.events.map((e) => [e.sound, e.at]), [["open", 12.65], ["hit", 14.15]], "each for the title; nothing for the video's first moment");
  assert.ok(s.chords.length >= 3 && s.chords.every((c, i) => !i || c.at - s.chords[i - 1].at >= 7));
  assert.ok(s.events.every((e) => e.why));
  /* Switched apart. */
  assert.deepEqual(underscoreOf([title, line], { music: true, touches: false, first: false })!.events, []);
  const only = underscoreOf([title, line], { music: false, touches: true, first: false })!;
  assert.deepEqual([only.chords, only.levels, only.events[0].sound], [[], [[0, 1]], "hit"]);
  assert.equal(underscoreOf([line], { music: false, touches: true, first: true }), null, "nothing to hear: nothing made");
  /* By section, a track taking the music's place and not the sounds'. */
  const two = [his, title, line, { ...line, section: "t", startS: 24 }];
  assert.deepEqual(Object.entries(filmSounds(two, { score: true, track: false, touches: true })).map(([k, v]) => [k, v.at]), [["s", 0], ["t", 24]]);
  const track = filmSounds(two, { score: true, track: true, touches: true });
  assert.ok(Object.values(track).every((v) => !v.score.chords.length) && track.t.score.events[0].sound === "turn");
  assert.deepEqual(filmSounds(two, { score: false, track: false, touches: false }), {});
  /* A long section is made in stretches, end to end. */
  const long = Array.from({ length: 30 }, (_, i) => shot({ startS: i * 30, dur: 30, shot: i + 1, sound: VO })), parts = Object.values(filmSounds(long, { score: true, track: false, touches: false }));
  assert.ok(parts.length === 3 && parts.every((p) => p.score.dur <= UNDER_MOST_S));
  parts.forEach((p, i) => i && assert.equal(p.at, parts[i - 1].at + parts[i - 1].score.dur));
});

test("what the instrument plays: silent while he talks, up in the title, the hit on it, and never too loud", () => {
  const his = talk({ startS: 0, dur: 8, shot: 1 }, {}), title = shot({ startS: 8, dur: 4, shot: 2, title: "<svg/>" }), line = shot({ startS: 12, dur: 6, shot: 3, sound: VO });
  const play = (touches: boolean) => scoreEngine().make({ ...underscoreOf([his, title, line], { music: true, touches, first: true })!, rate: undefined } as never, 8000);
  const rms = (x: Float32Array, a: number, b: number) => { let s = 0; for (let i = a * 8000; i < b * 8000; i++) s += x[i] * x[i]; return Math.sqrt(s / ((b - a) * 8000)); };
  const [l] = play(true), [soft] = play(false);
  assert.ok(rms(l, 1, 6) < 0.0005, "nothing under him");
  assert.ok(rms(l, 9, 11.5) > 0.03, `under the title: ${rms(l, 9, 11.5)}`);
  assert.ok(rms(l, 14, 17) < rms(l, 9, 11.5) * 0.75, "down under the line");
  assert.ok(rms(l, 8, 9) > rms(soft, 8, 9) * 1.5, "the hit is heard");
  assert.ok(l.every((v) => Number.isFinite(v) && Math.abs(v) < 0.95), "and never clips");
  const [bare] = scoreEngine().make({ dur: 6, chords: [], events: [{ at: 1, sound: "hit", dur: 3, gain: 1, pan: 0, why: "x" }], levels: [[0, 1]] }, 8000);
  assert.ok(rms(bare, 1, 2) > 0.02 && rms(bare, 0, 0.9) < 1e-6, "the sounds alone, for a video with a track of its own");
});

test("in a film: the script's clips and title, measured, played and sent to the encoder", async () => {
  const f = await film(), sec = (await f.now()).film.sections[0].id;
  const put = (i: number, n: number, durMs: number, startMs: number) => addFilmClip(f.db, { projectId: f.id, ref: { section: sec, i }, key: `u/u1/films/f/clips/${n}.mp4`, mime: "video/mp4", durMs, startMs, stock: { credit: "A", url: `https://www.youtube.com/watch?v=aaaaaaaaaa${n}`, licence: "x", note: "" }, ...(n === 2 ? { crop: [0.25, 0.06, 0.97, 0.78] as [number, number, number, number] } : {}) }, T0 + n);
  const his = await put(0, 1, 20_000, 3000);
  await put(2, 2, 10_000, 3000);
  let n = await f.now();
  assert.deepEqual(toListen(n.film, n.clips), [], "one nobody hears isn't listened to");
  await setClipSound(f.db, f.id, { section: sec, i: 0 }, true);
  n = await f.now();
  assert.deepEqual(toListen(n.film, n.clips).map((c) => c.id), [his], "only the one that is heard");
  assert.equal(await setQuiet(f.db, f.id, his, [[2.7, 3.1], [17.2, 17.5]]), true);
  assert.equal(await setQuiet(f.db, f.id, his, []), false, "once");
  assert.equal(await setQuiet(f.db, "another", his, []), false);
  assert.deepEqual((await filmClips(f.db, f.id))[0].quiet, [[2.7, 3.1], [17.2, 17.5]]);
  n = await f.now();
  assert.deepEqual(toListen(n.film, n.clips), []);
  const shots = shotsNow(n), [a, t, l] = shots;
  assert.ok(Math.abs(a.heard!.to - 14.25) < 0.011 || a.heard!.to < 14.3, `${JSON.stringify(a.heard)}`);
  assert.ok(t.title && t.clip!.src === l.clip!.src && Math.abs(t.clip!.fromS + t.dur - l.clip!.fromS) < 1e-6);
  assert.equal(l.clip!.view!.push, CLIP_PUSH, "and it moves in slowly");
  assert.equal(a.clip!.view, undefined, "one that is heard holds still");
  const plan = filmRenderPlan(shots, {}, { music: false }, true, false, { score: true, track: false, touches: true });
  assert.deepEqual(plan.cuts[0].clip!.heard, a.heard);
  assert.deepEqual(plan.cuts[1].mix, { key: "u/u1/films/f/clips/1.mp4", from: t.mix!.from, dur: t.mix!.dur });
  assert.equal(plan.scores!.length, 2);
  assert.ok(plan.scores!.every((s) => s.score.rate === UNDER_RATE));
  assert.deepEqual([plan.house!.bed, plan.house!.whooshes], [null, []], "the video's own sounds take the place of the house's");
  assert.ok(plan.reelView);
  /* Clips cut together go out with nothing written over them but whose they are. */
  const cuts = { ...l, look: "picture" as const, clip: null, label: "A label", what: "What it shows", montage: { cuts: [{ image: "/media/a.mp4", credit: "Credit: B", video: true as const, from: 0 }] } };
  const sent = JSON.stringify(filmRenderPlan([cuts as never]).cuts[0]);
  assert.ok(!sent.includes(">What it shows<") && !sent.includes(">A label<") && !sent.includes("Linked, not downloaded") && sent.includes("Credit: B"));
  /* Every rule off: the film as it was. */
  const plain = playerShots(n.film, { clips: n.clips, finds: n.finds }, { ...WIDE_DEFAULT, joins: false, touches: false });
  assert.deepEqual([plain[0].heard, plain[1].mix, plain[2].clip!.view!.push, plain[2].clip!.fromS], [undefined, undefined, 0, 3]);
});

test("space asked for in one place: a second at a time, and taken back the same way", async () => {
  const f = await film(), n = await f.now(), car = n.film.sections[1];
  for (const [t, by] of [["more space before the car wash", 1], ["Leave a longer pause before The Car Wash", 1], ["add a pause before the car wash", 1], ["a bit less air before the car wash", -1], ["more room after the opening", 1]] as const)
    assert.deepEqual(spaceAsk(t, n.film, null), { section: car.id, title: car.title, by }, t);
  for (const t of ["more space before the opening", "more space before the wedding", "is there more space before the car wash?", "the car wash needs a joke", "more space after the car wash"]) assert.equal(spaceAsk(t, n.film, null), null, t);
  assert.equal(spaceAsk("more space before this section", n.film, car.id)!.section, car.id);
  const a = answer(n.film, 60, "more space before the car wash", null, new Set(), 1);
  assert.deepEqual([a.space, a.rule], [{ section: car.id, by: 1 }, undefined]);
  assert.equal(await addSpace(f.db, f.id, car.id, 1), 1);
  assert.equal(await addSpace(f.db, f.id, car.id, 1), 2);
  let m = await f.now();
  assert.ok(Math.abs(m.film.sections[1].startS - car.startS - 2) < 0.011);
  assert.equal(await addSpace(f.db, f.id, car.id, -1), 1);
  assert.equal(await addSpace(f.db, f.id, car.id, -1), 0);
  m = await f.now();
  assert.equal(m.film.totalS, n.film.totalS, "back as it was");
  assert.ok((await getFilmRules(f.db, f.id, 1)).filter((r) => r.kind === "space").length === 3, "and nothing deleted");
  assert.equal(spaces([{ id: "x", on: true, kind: "space", section: "s", secs: 99 }]).get("s"), SPACE_MOST_S);
  assert.deepEqual(answer(n.film, 60, "less space before the car wash", null, new Set(), 1).space, { section: car.id, by: -1 });
  for (let i = 0; i < 9; i++) await addSpace(f.db, f.id, car.id, 1);
  assert.equal(spaces(await getFilmRules(f.db, f.id, 1)).get(car.id), SPACE_MOST_S);
});

test("the rules: on from the start, in plain words, each switched on its own", () => {
  assert.deepEqual([WIDE_DEFAULT.pace, WIDE_DEFAULT.touches, WIDE_DEFAULT.joins, WIDE_DEFAULT.score], [true, true, true, true]);
  assert.deepEqual([WIDE_TEXT.pace.name, WIDE_TEXT.touches.name, WIDE_TEXT.score.name], ["Room to breathe", "Small sounds and slow moves", "Music made for the video"]);
  for (const [t, rule, on] of [["let it breathe", "pace", true], ["no pauses", "pace", false], ["more pauses please", "pace", true], ["no sound effects", "touches", false], ["add sound effects", "touches", true], ["no music", "score", false], ["turn the music off", "score", false], ["smooth the cuts", "joins", true]] as const) assert.deepEqual(wideAsk(t), { rule, on }, t);
  for (const t of ["the music in this clip is great", "find the clip where he hits the wall", "are there sound effects?"]) assert.equal(wideAsk(t), null, t);
});

test("a time is written as it is rounded", () => {
  assert.deepEqual([59.7, 60, 119.5, 0.4, 61.2].map(fmt), ["1:00", "1:00", "2:00", "0:00", "1:01"]);
});

test("the page and the encoder do the same with it", () => {
  const js = playerScript(), enc = readFileSync(new URL("../container/render.mjs", import.meta.url).pathname, "utf8");
  assert.match(js, /if \(over \|\| !sh\.clip\.sound\) \{ const loud = over \? 0 : 1; if \(clipEl\.volume !== loud\) clipEl\.volume = loud; \} else loudly\(clipEl, sh\.clip\.level \|\| 0, heardAt\(sh\.heard, lt\)\);/);
  assert.ok(js.includes("startAir(key); }") && js.includes("letGo(a);"), "a section's music is made near it and let go behind it");
  assert.ok(enc.includes("`afade=t=in:st=${Math.max(0, num(hd.from, 0)).toFixed(3)}:d=${come.toFixed(3)},`") && enc.includes("`afade=t=out:st=${Math.max(0, num(hd.to, holdS)).toFixed(3)}:d=${go.toFixed(3)},`"));
  assert.ok(enc.includes("fade=t=out:st=0:d=${ms}:alpha=1") && enc.includes("c.mix && c.mix.url, ...montageUrls(c)"));
  const mix = readFileSync(new URL("../container/mix.mjs", import.meta.url).pathname, "utf8");
  assert.ok(mix.includes('"-ar", String(f.hz)') && mix.includes('"aresample=48000,"'));
  const page = quietScript("p", [{ id: "k", key: "u/u1/a.mp4" } as never]);
  assert.ok(page.includes(quietIn.toString()) && page.includes('data-project="p"') && page.includes("/quiet"));
  assert.equal(quietScript("p", []), "");
  const index = readFileSync(new URL("../src/index.ts", import.meta.url).pathname, "utf8"), route = index.slice(index.indexOf('app.post("/api/films/:id/clips/:clip/quiet"')).slice(0, 700);
  assert.match(route, /getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\)/);
});
