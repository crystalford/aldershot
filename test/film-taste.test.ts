/**
 * THE TASTE CHECK (decision 124): the same move too often, on a timer or all
 * at once is said, with the shots and what to do; one used where it counts
 * says nothing.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { overSvg, readFor } from "../src/film-over.ts";
import { BUSY, CLOSER_APART_S, CUTIN_APART_S, EVEN, pictureLints, WORN } from "../src/film-picture-lints.ts";
import type { PlayShot } from "../src/film-player.ts";

type Clip = NonNullable<PlayShot["clip"]>;
/** A shot at a time in the film, with something done on it. */
const shot = (startS: number, clip: Partial<Clip> = {}, o: Partial<PlayShot> = {}): PlayShot => ({ section: "s1", sceneTitle: "One", sceneN: 1, shot: Math.round(startS) + 1, shots: 9, startS, dur: 5, look: "clip", what: `at ${startS}`, label: "", faint: false, drawing: null, image: null, made: null, camera: null, find: null, tin: "cut", credit: null, by: null, captions: false, kinetic: false, sound: { mode: "sync", says: "", text: "", take: null }, clip: { src: "a.mp4", durS: 60, fromS: 0, sound: false, ...clip }, ...o }) as PlayShot;
const closer = (t: number) => shot(t, { view: { box: [0, 0, 1, 1], push: 0, closer: [0] } }), cutin = (t: number) => shot(t, { cutin: true }), back = (t: number) => shot(t, { again: true }), hold = (t: number) => shot(t, { linger: true }), freeze = (t: number) => shot(t, { view: { box: [0, 0, 1, 1], push: 0.1, drain: 0.2 } }), plain = (t: number) => shot(t);
const kinds = (...s: PlayShot[]): string[] => pictureLints(s).map((f) => f.kind), of = (kind: string, ...s: PlayShot[]) => pictureLints(s).find((f) => f.kind === kind);

test("each move used where it counts says nothing", () => {
  assert.deepEqual(kinds(closer(0), plain(20), closer(47), cutin(70), hold(101), back(140), freeze(163), hold(230), cutin(260), back(291)), []);
});

test("jumping in, and lines from films: said when they are close together, on the ones that are", () => {
  assert.deepEqual(of("closer", closer(0), closer(CLOSER_APART_S - 1), closer(200))?.items.map((i) => i.startS), [CLOSER_APART_S - 1]);
  assert.equal(of("closer", closer(0), closer(CLOSER_APART_S)), undefined);
  assert.equal(of("cutins", cutin(0), cutin(CUTIN_APART_S - 1))?.items.length, 1);
  assert.equal(of("cutins", cutin(0), cutin(CUTIN_APART_S)), undefined);
  /* What is run back is played closer, and that is part of the one move. */
  assert.equal(of("closer", closer(0), shot(10, { again: true, view: { box: [0, 0, 1, 1], push: 0, closer: [0] } })), undefined);
});

test("somebody held on, or run back, more times than it works", () => {
  const times = [0, 71, 190, 260];
  assert.equal(of("worn", ...times.slice(0, WORN).map(hold)), undefined);
  assert.match(of("worn", ...times.map(hold))!.text, /holds on somebody 4 times/);
  assert.equal(of("worn", ...times.map(back))!.items.length, times.length - WORN);
});

test("effects one after another at even gaps are a timer, whichever they are; at uneven ones they aren't", () => {
  const kindsOf = [closer, hold, freeze, back], even = Array.from({ length: EVEN + 1 }, (_, k) => k * 40);
  assert.match(of("beat", ...even.map((t, k) => (kindsOf[k] === hold ? hold(t - 4) : kindsOf[k](t))))!.text, /one every 40 seconds/);
  assert.equal(of("beat", closer(0), hold(21), freeze(75), back(160)), undefined);
  assert.equal(of("beat", ...even.slice(1).map(freeze)), undefined, "three of them are not yet a timer");
});

test("a freeze that goes on under a second line is one freeze", () => {
  assert.equal(of("busy", ...[0, 5, 10, 14].map(freeze)), undefined);
  assert.equal(of("busy", freeze(0), closer(5), back(10), hold(14))!.items.length, BUSY);
  assert.equal(of("busy", freeze(0), closer(5), back(10), hold(60)), undefined);
});

test("words on the screen for less time than they take to read", () => {
  const text = "He has met four of them in his whole life", say = (secs: number) => shot(0, {}, { notes: [{ at: 1, till: 1 + secs, text, svg: overSvg(text) }] });
  assert.match(of("brief", say(1))!.items[0].note, /for 1\.0 seconds/);
  assert.equal(of("brief", say(readFor(text))), undefined);
});

test("a ring is one of them, and its words have to be up long enough to be read", () => {
  const ring = (t: number, on = 1, text = "Him") => shot(t, {}, { marks: [{ shape: "circle", at: on, till: 5, fps: 15, path: [480, 270, 1], rx: 50, ry: 50, lines: [text], side: [1, 1] }] });
  assert.equal(of("busy", ring(0), closer(6), ring(12)), undefined);
  assert.ok(of("busy", ...Array.from({ length: BUSY }, (_, k) => ring(k * 4)))!.items.length >= BUSY);
  assert.equal(of("brief", ring(0, 1, "He said that in 2016")), undefined);
  assert.equal(of("brief", ring(0, 4.5, "He said that in 2016"))?.items.length, 1);
});
