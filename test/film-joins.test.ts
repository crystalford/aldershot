/**
 * THE JOINS (src/film-joins.ts): sound and motion carried across a cut, by
 * rule — a clip's own sound in before its picture and on after it, and a
 * still drifting the way the last one did — the same in the player, the
 * render and on the shot's page, and gone when the film's rule is off.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CARRY_LEAST_S, joinSays, LEAD_S, soundCarries, TAIL_S, TAIL_UNDER_VOICE_S, withJoins } from "../src/film-joins.ts";
import { playerShots, type PlayShot } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { applyShotRules, type SectionRule } from "../src/film-plan.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { WIDE_DEFAULT, WIDE_TEXT, wideAsk } from "../src/film-wide.ts";
import type { FilmDrawing } from "../src/film-drawings.ts";
import type { FilmClip } from "../src/film-clips.ts";
import { JOINS_FROM, renderShot } from "../src/ui/pages/film-shot.ts";

const here = dirname(fileURLToPath(import.meta.url));
const src = (f: string) => readFileSync(join(here, "..", f), "utf8");

const shot = (o: Partial<PlayShot> & { startS: number; dur: number }): PlayShot =>
  ({ section: "s", sceneTitle: "S", sceneN: 1, shot: 1, shots: 1, look: "drawing", what: "", label: "", faint: false, drawing: null, image: null, made: null, camera: null, find: null, tin: "cut", credit: null, by: null, captions: false, kinetic: false, sound: { mode: "breathe", says: "", text: "", take: null }, ...o }) as PlayShot;
/* A sound that never lets up: measured, with no gap in it. Somebody talking is test/film-flow.test.ts. */
const clip = (fromS: number, durS: number | null, sound = true) => ({ src: "/media/c.mp4", fromS, durS, sound, quiet: [] });

test("a clip's own sound leads its picture by a second and a half, and runs on after it as it fades", () => {
  const [a, b, c] = withJoins([shot({ startS: 0, dur: 6 }), shot({ startS: 6, dur: 5, look: "clip", clip: clip(10, 60), sound: { mode: "sync", says: "", text: "", take: null } }), shot({ startS: 11, dur: 6 })]);
  assert.equal(a.lead, undefined);
  assert.deepEqual([b.lead, b.tail], [LEAD_S, TAIL_S], "nothing said over the shot after: the longer tail");
  assert.equal(c.tail, undefined);
  assert.deepEqual(soundCarries([a, b, c]), [
    { shot: 1, src: "/media/c.mp4", from: 8.5, at: 4.5, dur: 1.5, fade: "in" },
    { shot: 1, src: "/media/c.mp4", from: 15, at: 11, dur: 0.8, fade: "out" },
  ], "read from the file just outside the shot, laid just outside it in the film");
});

test("each join is only as long as there is sound for it and room for it", () => {
  const sync = { mode: "sync" as const, says: "", text: "", take: null };
  const voice = { mode: "vo" as const, says: "", text: "", take: "/media/t.webm" };
  const at = (k: PlayShot[]) => withJoins(k)[1];
  assert.equal(at([shot({ startS: 0, dur: 6 }), shot({ startS: 6, dur: 5, look: "clip", clip: clip(0.6, 60), sound: sync })]).lead, 0.6, "no more than the file has before where it comes in");
  assert.equal(at([shot({ startS: 0, dur: 6 }), shot({ startS: 6, dur: 5, look: "clip", clip: clip(0, 60), sound: sync })]).lead, undefined, "from its very start: none");
  assert.equal(at([shot({ startS: 0, dur: 6 }), shot({ startS: 6, dur: 5, look: "clip", clip: clip(0.1, 60), sound: sync })]).lead, undefined, `under ${CARRY_LEAST_S} s: none`);
  assert.equal(at([shot({ startS: 0, dur: 2 }), shot({ startS: 2, dur: 5, look: "clip", clip: clip(10, 60), sound: sync })]).lead, 1, "no more than half the shot it rises under");
  assert.equal(at([shot({ startS: 0, dur: 6 }), shot({ startS: 6, dur: 5, look: "clip", clip: clip(10, 60), sound: sync }), shot({ startS: 11, dur: 6, sound: voice })]).tail, TAIL_UNDER_VOICE_S, "under a voice: short");
  assert.equal(at([shot({ startS: 0, dur: 6 }), shot({ startS: 6, dur: 5, look: "clip", clip: clip(10, 15.3), sound: sync }), shot({ startS: 11, dur: 6 })]).tail, 0.3, "no more than the file has after it");
  assert.equal(at([shot({ startS: 0, dur: 6 }), shot({ startS: 6, dur: 5, look: "clip", clip: clip(10, null), sound: sync }), shot({ startS: 11, dur: 6 })]).tail, undefined, "a file of unknown length: none");
  assert.equal(at([shot({ startS: 0, dur: 6 }), shot({ startS: 6, dur: 5, look: "clip", clip: clip(10, 60, false), sound: sync }), shot({ startS: 11, dur: 6 })]).tail, undefined, "a clip not heard in its own sound: none");
  const two = withJoins([shot({ startS: 0, dur: 5, look: "clip", clip: clip(10, 60), sound: sync }), shot({ startS: 5, dur: 5, look: "clip", clip: clip(10, 60), sound: sync })]);
  assert.deepEqual([two[0].tail, two[1].lead], [undefined, undefined], "two clips' own sounds over each other is not a join");
  assert.equal(withJoins([shot({ startS: 0, dur: 5, look: "clip", clip: clip(10, 60), sound: sync }), shot({ startS: 5, dur: 5, look: "credits" })])[0].tail, undefined, "nothing crosses into the credits");
});

test("a shot's page says what crosses its cuts, in sentences", () => {
  assert.deepEqual(joinSays(shot({ startS: 0, dur: 5, lead: 1.5, tail: 0.4, carried: "left" })), [
    "Its own sound comes in 1.5 seconds early, under the shot before.",
    "Its own sound runs on 0.4 seconds into the next shot as it fades.",
    "It drifts left, the way the shot before it was moving.",
  ]);
  assert.deepEqual(joinSays(shot({ startS: 0, dur: 5, lead: 1 })), ["Its own sound comes in 1 second early, under the shot before."]);
  assert.deepEqual(joinSays(shot({ startS: 0, dur: 5 })), []);
});

/* Two generated shots side by side in the sample film's third section, each with its picture made. */
const P = (i: number): FilmDrawing => ({ id: `p${i}`, ref: { section: "s3", i }, state: "done", drawing: null, picture: { key: `u/u1/films/p/pictures/${i}.jpg`, mime: "image/jpeg", maker: "cloudflare", model: "m" }, why: null, at: 5000 + i });
const gen = (i: number, at: number): SectionRule => ({ id: `g${i}`, on: true, kind: "shot", section: "s3", block: i, at, picture: { kind: "gen", what: `A lighthouse, ${i}` } });
const cam = (i: number, move: "left" | "right" | "in"): SectionRule => ({ id: `c${i}`, on: true, kind: "shot", section: "s3", block: i, at: 2000 + i, camera: { move } });
const stills = (rules: SectionRule[], joins = true) => {
  const f = filmFrom(applyShotRules(sampleFilmPlan(), rules), { rules, drawings: [P(0), P(1)] });
  const all = playerShots(f, { drawings: [P(0), P(1)] }, { ...WIDE_DEFAULT, joins });
  return [all.find((s) => s.section === "s3" && s.shot === 1)!, all.find((s) => s.section === "s3" && s.shot === 2)!];
};

test("a still nobody gave a camera keeps drifting the way the shot before it was; one with its own keeps its own", () => {
  const [a, b] = stills([gen(0, 1000), gen(1, 1001), cam(0, "left")]);
  assert.equal(a.camera?.move, "left");
  assert.deepEqual([b.camera?.move, b.carried], ["left", "left"]);
  const [, own] = stills([gen(0, 1000), gen(1, 1001), cam(0, "left"), cam(1, "right")]);
  assert.deepEqual([own.camera?.move, own.carried], ["right", undefined], "the person's choice wins");
  const [, pushed] = stills([gen(0, 1000), gen(1, 1001), cam(0, "in")]);
  assert.deepEqual([pushed.camera?.move, pushed.carried], ["in", undefined], "a push in is carried by the default already");
  const [, off] = stills([gen(0, 1000), gen(1, 1001), cam(0, "left")], false);
  assert.deepEqual([off.camera?.move, off.carried], ["in", undefined], "the rule off: every cut clean");
});

/* The sample film's second section opens on your archive, heard in its own sound. */
const ARCHIVE: FilmClip = { id: "k", ref: { section: "s2", i: 0 }, key: "u/u1/films/p/clips/a.mp4", mime: "video/mp4", durMs: 60_000, at: 1, fromMs: 5_000, sourceId: null, note: null, ownSound: true, quiet: [] } as FilmClip;
const film = (joins: boolean) => {
  const f = filmFrom(sampleFilmPlan(), { clips: [ARCHIVE] });
  return playerShots(f, { clips: [ARCHIVE] }, { ...WIDE_DEFAULT, joins });
};

test("in the film: the clip's sound joins come from the rule, and the render is sent them with the clip they're read from", () => {
  const on = film(true);
  const k = on.findIndex((s) => s.section === "s2" && s.shot === 1);
  assert.equal(on[k].look, "clip");
  assert.deepEqual([on[k].lead, on[k].tail], [LEAD_S, TAIL_S], "a held moment after it, with nothing said: the longer tail");
  const plan = filmRenderPlan(on);
  assert.deepEqual(plan.carries, [
    { cut: k, from: 3.5, at: on[k].startS - 1.5, dur: 1.5, fade: "in" },
    { cut: k, from: 5 + on[k].dur, at: on[k].startS + on[k].dur, dur: 0.8, fade: "out" },
  ]);
  assert.ok(plan.cuts[k].clipKey, "the cut it names is the clip's");
  const off = film(false);
  assert.deepEqual([off[k].lead, off[k].tail], [undefined, undefined]);
  assert.equal(filmRenderPlan(off).carries, undefined, "the rule off: nothing is sent");
});

test("the rule: on by default, said in words, switched in the conversation", () => {
  assert.equal(WIDE_DEFAULT.joins, true);
  assert.equal(WIDE_TEXT.joins.name, "Smooth the cuts");
  assert.deepEqual(wideAsk("use J-cuts"), { rule: "joins", on: true });
  assert.deepEqual(wideAsk("carry the sound across the cuts"), { rule: "joins", on: true });
  assert.deepEqual(wideAsk("no l-cuts please"), { rule: "joins", on: false });
  assert.deepEqual(wideAsk("clean cuts"), { rule: "joins", on: false });
  assert.deepEqual(wideAsk("straight cuts"), { rule: "dissolve", on: false }, "straight cuts still means no dissolves");
  assert.equal(wideAsk("are the j-cuts on?"), null, "a question is not an ask");
});

test("the shot's page says its joins and where they come from", () => {
  const f = filmFrom(sampleFilmPlan(), {});
  const page = renderShot({ projectId: "p1", film: f, section: f.sections.find((s) => s.id === "s2")!, i: 0, drawings: [], edited: false, oldTake: false, wide: WIDE_DEFAULT, joins: ["Its own sound comes in 1.5 seconds early, under the shot before."] } as never);
  assert.match(page, /<div data-joins[^>]*><div data-content>Its own sound comes in 1\.5 seconds early, under the shot before\.<\/div>/);
  assert.ok(page.includes(JOINS_FROM));
  assert.doesNotMatch(renderShot({ projectId: "p1", film: f, section: f.sections.find((s) => s.id === "s2")!, i: 0, drawings: [], edited: false, oldTake: false, wide: WIDE_DEFAULT } as never), /data-joins/);
  assert.match(src("src/index.ts"), /joins: \(\(x\) => \(x \? joinSays\(x\) : \[\]\)\)\(shotsNow\(now\)\.find\(\(x\) => x\.section === ref\.section && x\.shot === ref\.i \+ 1\)\),/);
});

test("the player and the encoder carry it the same way: from the clip's own file, faded to meet the shot at the cut", () => {
  const player = src("src/ui/pages/film-player.ts");
  assert.match(player, /if \(next && next\.lead && next\.clip && T >= next\.startS - next\.lead\) \{\s*const left = next\.startS - T;\s*return \{ src: next\.clip\.src, at: next\.clip\.fromS - left, vol: 1 - left \/ next\.lead \};/);
  assert.match(player, /if \(prev && prev\.tail && prev\.clip && T < sh\.startS \+ prev\.tail\) \{\s*const gone = T - sh\.startS;\s*return \{ src: prev\.clip\.src, at: prev\.clip\.fromS \+ prev\.dur \+ gone, vol: \(1 - gone \/ prev\.tail\) \* \(prev\.under \|\| 1\) \};/);
  assert.match(player, /render\(\);\s*carryStep\(\);/, "every tick of the clock");
  assert.match(player, /stopEmbed\(\); stopCarry\(\); \};/, "and it stops with everything else");
  const enc = src("container/render.mjs");
  const a = enc.indexOf('job.stage = "carrying the sound across the cuts"');
  assert.ok(a > 0 && a < enc.indexOf("const outPath = `${dir}/out.mp4`;"), "before the captions, the clean-up and the loudness pass");
  assert.match(enc, /afade=t=\$\{x\.fade\}:st=0:d=\$\{x\.dur\.toFixed\(3\)\}\$\{x\.gain < 1 \? `,volume=\$\{x\.gain\.toFixed\(3\)\}` : ""\}\$\{x\.level \? `,volume=\$\{x\.level\}dB` : ""\},adelay=\$\{ms\}\|\$\{ms\}\[c\$\{k\}\]/);
  assert.match(enc, /carries\.forEach\(\(x\) => args\.push\("-ss", x\.from\.toFixed\(3\), "-t", x\.dur\.toFixed\(3\), "-i", x\.url\)\);/);
  assert.match(enc, /url: at\(\(cuts\[x\.cut\] && cuts\[x\.cut\]\.url\) \|\| plan\.carries\[k\]\.url\)/);
  assert.match(enc, /writeFileSync\(listPath, `file '\$\{joined/);
});
