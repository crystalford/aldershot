/**
 * A SCENE'S OWN MUSIC (src/scene-score.ts).
 *
 * In the person's terms: a section told as one scene has music written from
 * what is on screen. It is low while somebody is heard, silent where the
 * plan is, gives way to a track of your own, ends where it began, and is the
 * same in the page and in the file.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { APART_S, CHORD_LEAST_S, filmScores, LOOP_TAIL_S, SCORE_FULL, SCORE_NONE, SCORE_UNDER, scoreEngine, scoreOf, type Score, type ScoreSound } from "../src/scene-score.ts";
import type { Layer, TimedScene } from "../src/scene.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { filmFrom } from "../src/film-store.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { housePlan } from "../src/house.ts";
import { OPENING_PICTURE_AT, OPENING_SAMPLE, OPENING_SCENE } from "../src/sample-scene2.ts";
import { playerScript, renderNow } from "../src/ui/pages/film-player.ts";
import { wideAsk } from "../src/film-wide.ts";

const opening = (): PlayShot[] => shotsNow({ film: filmFrom(OPENING_SAMPLE.plan(), {}), rules: [], scenes: [{ id: "x", section: "s1", scene: OPENING_SCENE, pictures: OPENING_PICTURE_AT, at: 1 }] } as never);
const scene = (layers: Layer[], o: Partial<TimedScene> = {}): TimedScene => ({ lines: [], views: [{ from: 0, view: { layers } }], fast: [], dur: 40, ...o });
const all = [{ at: 0, dur: 40, heard: false, silent: false }];
const sounds = (s: TimedScene): Array<[number, ScoreSound]> => scoreOf(s, all).events.map((e) => [e.at, e.sound]);
const RATE = 8000;
const loud = (x: Float32Array, a: number, b: number): number => { let n = 0; for (let i = Math.floor(a * RATE); i < b * RATE; i++) n += x[i] * x[i]; return Math.sqrt(n / ((b - a) * RATE)); };

test("every sound is something on screen: a window opening, closing or filling the frame, a thing arriving, rings, numbers", () => {
  const win = (w: Array<[number, number]>): Layer => ({ kind: "window", x: 960, y: 480, w, h: 700, round: 0 });
  assert.deepEqual(sounds(scene([win([[2, 14], [3, 220], [4, 1280], [20, 1330], [22, 10]])])), [[3, "open"], [20, "close"]]);
  assert.deepEqual(sounds(scene([win([[5, 820], [6, 2000]])])), [[5, "flood"]]);
  assert.deepEqual(sounds(scene([win([[5, 820], [6, 1200]])])), [], "one that only grows is not an event");
  const body = (far: Layer extends never ? never : Array<[number, number]>): Layer => ({ kind: "body", img: "moon", x: 960, y: 480, w: 500, far });
  assert.deepEqual(sounds(scene([body([[8, 80], [10, 1]])])), [[10, "arrive"]]);
  assert.deepEqual(sounds(scene([body([[8, 1], [10, 80]])])), [], "leaving isn't arriving");
  assert.deepEqual(sounds(scene([{ kind: "rings", x: 960, y: 480, at: [3, 3.1, 4] }])), [[3, "glass"], [4, "glass"]], "two at once are one");
  assert.deepEqual(sounds(scene([{ kind: "swarm", of: "numbers", start: 12, out: 20 }])), [[12, "numbers"]]);
  assert.deepEqual(sounds(scene([{ kind: "stars" }])), [], "and nothing sounds because nothing happens");
  assert.ok(scoreOf(scene([win([[5, 820], [6, 2000]])]), all).events.every((e) => e.why.length > 5));
  /* The big ones stand apart, and a cue outside its view isn't on screen. */
  assert.deepEqual(sounds(scene([body([[8, 80], [10, 1]]), body([[8, 80], [10 + APART_S - 1, 1]])])), [[10, "arrive"]]);
  assert.deepEqual(sounds(scene([body([[8, 80], [10, 1]])], { views: [{ from: 0, view: { layers: [] } }, { from: 20, view: { layers: [body([[8, 80], [10, 1]])] } }] })), [[20, "turn"]]);
});

test("the opening's music: chords turn as lines start and are held, home at both ends; the picture turning is what is heard, the touchdown on its word; it is worked out from the scene each time", () => {
  const shots = opening(), { at, score } = filmScores(shots).s1, st = shots[0].stage!.scene;
  assert.equal(at, 0);
  assert.equal(score.dur, st.dur);
  assert.deepEqual(score.chords.at(-1)!.notes, score.chords[0].notes, "it ends where it began, so it goes round");
  const mid = score.chords.slice(1, -1);
  assert.ok(mid.length >= 5);
  for (const [i, c] of mid.entries()) {
    assert.ok(st.lines.some((l) => Math.abs(l.words[0].t - 0.6 - c.at) < 0.02), `the chord at ${c.at} is a line starting`);
    assert.ok(c.at + 0.6 - score.chords[i].at >= CHORD_LEAST_S - 0.01);
  }
  const word = (n: number, w: string): number => st.lines[n - 1].words.find((x) => x.s.toLowerCase().startsWith(w))!.t;
  /* It has no window opening and nothing flying up any more (the owner: slower, more deliberate), so what is heard is one picture becoming the next. */
  const turn = (sc: Score, at: number): number | undefined => sc.events.find((e) => e.sound === "turn" && Math.abs(e.at - at) < 0.3)?.at, touch = word(8, "touchdown") - 1;
  assert.ok(turn(score, touch), "the floor comes up on the touchdown");
  assert.deepEqual(score.events.filter((e) => e.sound !== "turn"), []);
  assert.ok(score.events.length >= 6);
  const later = shotsNow({ film: filmFrom((() => { const p = OPENING_SAMPLE.plan(); p.sections[0].blocks[1].dur = 14; return p; })(), {}), rules: [], scenes: [{ id: "x", section: "s1", scene: OPENING_SCENE, pictures: OPENING_PICTURE_AT, at: 1 }] } as never);
  assert.ok(turn(filmScores(later).s1.score, touch - 14), "a shorter clip brings it along");
});

test("it is low under a recording and under a clip that is heard, full where a line isn't recorded yet, and silent in a silence", () => {
  const shots = opening();
  const levels = (over: Record<number, object>): Score["levels"] => filmScores(shots.map((s, i) => (over[i] ? { ...s, ...over[i] } : s)) as PlayShot[]).s1.score.levels;
  assert.deepEqual(levels({}), [[0, SCORE_FULL]]);
  assert.deepEqual(levels({ 1: { clip: { src: "x", durS: 28, fromS: 0, sound: true } } }), [[0, SCORE_FULL], [11, SCORE_UNDER], [39, SCORE_FULL]]);
  assert.deepEqual(levels({ 1: { clip: { src: "x", durS: 28, fromS: 0, sound: false } } }), [[0, SCORE_FULL]], "a clip nobody hears");
  assert.deepEqual(levels({ 3: { sound: { ...shots[3].sound, take: "/media/t.webm" } } }), [[0, SCORE_FULL], [42, SCORE_UNDER], [48, SCORE_FULL]]);
  assert.deepEqual(levels({ 0: { sound: { ...shots[0].sound, mode: "silence" } } }), [[0, SCORE_NONE], [11, SCORE_FULL]]);
});

test("the instrument: the same samples every time, on its own source alone, no click, no clipping; it drops for a voice, stops for a silence, and each thing seen is heard", () => {
  const base: Score = { dur: 24, chords: [{ at: 0, notes: [38, 45, 53, 60, 64], open: 0.5 }], events: [], levels: [[0, 1]] };
  /* As the page and the render machine have it: the source, and nothing around it. */
  const engine = new Function("__name", `return (${scoreEngine.toString()})()`)((f: unknown) => f) as ReturnType<typeof scoreEngine>;
  const [l, r] = engine.make(base, RATE), again = scoreEngine().make(base, RATE);
  assert.equal(l.length, 24 * RATE);
  assert.deepEqual([l.slice(9000, 9040), r.slice(9000, 9040)], [again[0].slice(9000, 9040), again[1].slice(9000, 9040)]);
  let peak = 0, jump = 0;
  for (let i = 1; i < l.length; i++) { peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); jump = Math.max(jump, Math.abs(l[i] - l[i - 1])); }
  assert.ok(peak > 0.02 && peak < 0.45, String(peak));
  assert.ok(jump < 0.06, String(jump));
  assert.ok(Math.abs(l[0]) < 1e-4 && Math.abs(l.at(-1)!) < 1e-3, "it begins and ends at nothing");
  assert.ok(l.every(Number.isFinite));
  const at = (levels: Score["levels"], a: number, b: number): number => loud(engine.make({ ...base, levels }, RATE)[0], a, b) / loud(l, a, b);
  assert.ok(Math.abs(at([[0, 1], [8, SCORE_UNDER], [16, 1]], 10, 15) - SCORE_UNDER) < 0.03);
  assert.ok(at([[0, 1], [8, SCORE_UNDER], [16, 1]], 21, 23) > 0.9, "and comes back");
  assert.ok(at([[0, 1], [8, SCORE_NONE]], 12, 23) < 0.001);
  for (const sound of ["open", "close", "flood", "arrive", "glass", "numbers", "turn"] as ScoreSound[]) {
    const out = engine.make({ ...base, events: [{ at: 10, sound, dur: 2, gain: 1, pan: 0, why: "x" }] }, RATE)[0];
    let far = 0;
    for (let i = 9 * RATE; i < 13 * RATE; i++) far = Math.max(far, Math.abs(out[i] - l[i]));
    assert.ok(far > 0.0008, `${sound} is heard: ${far}`);
    for (let i = 0; i < 8 * RATE; i += 97) assert.equal(out[i], l[i], `${sound} is not heard before it happens`);
  }
});

test("nothing in it can clash: above the bass only five notes that never sit a semitone apart, in a chord or across into the next, whatever the picture adds", () => {
  const lines = Array.from({ length: 12 }, (_, i) => ({ text: "x", words: [{ t: 5 + i * 9, s: "x" }], end: 12 + i * 9 }));
  const { chords } = scoreOf(scene([], { lines, dur: 130 }), [{ at: 0, dur: 130, heard: false, silent: false }]);
  assert.ok(chords.length >= 9, "every chord there is, and round again");
  for (const [i, c] of chords.entries()) {
    for (const m of c.notes.slice(1)) assert.ok([2, 5, 7, 9, 0].includes(m % 12), `${m}`);
    const near = [...c.notes, ...(chords[i + 1]?.notes ?? [])];
    for (const a of near) for (const b of near) assert.ok(![1, 13].includes(Math.abs(a - b)), `${a} against ${b}`);
  }
});

test("a film that is one scene goes round: the join is as smooth and as loud as either side of it; a scene in a longer film begins and ends", () => {
  const shots = opening(), { score } = filmScores(shots).s1;
  assert.equal(score.loop, true);
  const more = { ...shots[0], section: "s2", startS: 142, scene: undefined, stage: undefined } as PlayShot;
  assert.equal(filmScores([...shots, more]).s1.score.loop, undefined);
  assert.ok(scoreEngine.toString().includes(`Math.min(${LOOP_TAIL_S},`) || scoreEngine.toString().includes(`Math.min(${LOOP_TAIL_S} `));
  const x = scoreEngine().make(score, RATE)[0], once = scoreEngine().make({ ...score, loop: undefined }, RATE)[0];
  assert.equal(x.length, once.length, "no longer than the picture");
  const twice = new Float32Array(x.length * 2);
  twice.set(x); twice.set(x, x.length);
  const at = x.length / RATE, db = (a: number, b: number): number => 20 * Math.log10(loud(twice, a, a + 1) / loud(twice, b, b + 1));
  for (let t = at - 3; t < at + 3; t += 0.5) assert.ok(Math.abs(db(t, t + 0.5)) < 3, `${(t - at).toFixed(1)}: ${db(t, t + 0.5)} dB`);
  assert.ok(Math.abs(twice[x.length] - twice[x.length - 1]) < 0.01);
  assert.ok(loud(once, 0, 0.3) < 0.2 * loud(x, 0, 0.3), "where one that doesn't go round starts from nothing");
});

test("it is an underscore: what the picture does lifts it a little and never strikes", () => {
  const { score } = filmScores(opening()).s1, make = (s: Score): Float32Array => scoreEngine().make(s, RATE)[0];
  const whole = make(score), bed = make({ ...score, events: [] }), db = (a: number): number => 20 * Math.log10(loud(whole, a, a + 2) / loud(bed, a, a + 2));
  const turns = score.events.map((e) => e.at);
  assert.ok(turns.length > 3);
  assert.ok(Math.max(...turns.map(db)) > 0.1 && turns.every((at) => Math.abs(db(at)) < 7), turns.map(db).join(" "));
  /* Nothing jumps: from one tenth of a second to the next it never gets more than twice as loud, once it is going. */
  for (let t = 4; t < score.dur - 2; t += 0.1) assert.ok(loud(whole, t + 0.1, t + 0.2) < 2.2 * loud(whole, t, t + 0.1) + 0.004, `at ${t.toFixed(1)}`);
});

test("the page and the file both get it by the film's rule: never beside a track, nothing for a film with no scene, and the house's low bed stops for it", () => {
  const shots = opening(), pics = Object.fromEntries(Object.values(OPENING_PICTURE_AT).map((p) => [p, "data:image/webp;base64,AAAA"]));
  const plan = filmRenderPlan(shots, pics, { music: false }, true);
  assert.deepEqual([plan.scores, plan.scoreEngine], [Object.values(filmScores(shots)), scoreEngine.toString()]);
  assert.deepEqual(plan.house!.bed!.silent, shots.map((s) => [s.startS, s.startS + s.dur]));
  assert.deepEqual([filmRenderPlan(shots, pics, { music: false }).scores, housePlan(shots, { music: false, font: "x" }).bed!.silent], [undefined, []]);
  assert.equal(filmRenderPlan(shots.map((s) => ({ ...s, stage: undefined, scene: undefined })), pics, undefined, true).scores, undefined);
  const data = (o: object): Record<string, unknown> => JSON.parse(/class="film-play" id="film-play">([\s\S]*?)<\/script>/.exec(renderNow("p", shots, 142, o))![1]);
  assert.deepEqual(data({ score: true }).scores, JSON.parse(JSON.stringify(filmScores(shots))));
  assert.equal(data({}).scores, undefined);
  const film = readFileSync(new URL("../src/ui/pages/film.ts", import.meta.url).pathname, "utf8"), js = playerScript();
  assert.ok(film.includes("score: wide.score && !d.music, touches: wide.touches }"));
  assert.ok(js.includes(JSON.stringify(scoreEngine.toString()).replace(/</g, "\\u003c")));
  const enc = readFileSync(new URL("../container/mix.mjs", import.meta.url).pathname, "utf8"), main = readFileSync(new URL("../container/render.mjs", import.meta.url).pathname, "utf8");
  assert.ok(enc.includes("instrument.make(s.score, hz)") && main.indexOf("await laySounds({") > main.lastIndexOf("...enhanceArgs(ENHANCE_FILTERS,") && main.indexOf("await laySounds({") < main.indexOf("await closeOut({ id, job, outPath, said, ends, starts, t0"), "after the voices are brought to level, before loudness is measured");
  assert.ok(enc.includes('throw new Error("a scene\'s music has no place in the film")'));
  assert.deepEqual([wideAsk("turn the score off"), wideAsk("put the soundtrack back"), wideAsk("no soundtrack please"), wideAsk("is the score on?")], [{ rule: "score", on: false }, { rule: "score", on: true }, { rule: "score", on: false }, null]);
});
