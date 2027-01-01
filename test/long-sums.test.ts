/**
 * NOTHING SENT TO FFMPEG IS TOO DEEP FOR IT TO READ (container/sum.mjs). "The
 * pendulum" wouldn't be made, every time: two faces held still, a hundred and
 * fifty turns of the head each, and the machine's ffmpeg gives up at a hundred
 * deep and calls it "Cannot allocate memory". The ffmpeg the tests run on may
 * not mind, so how deep each one is is counted here.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
// @ts-expect-error the container is plain JavaScript
import { cropX } from "../container/follow.mjs";
// @ts-expect-error the container is plain JavaScript
import { holdFilter } from "../container/hold.mjs";
// @ts-expect-error the container is plain JavaScript
import { houseSound, musicCurve } from "../container/mix.mjs";
// @ts-expect-error the container is plain JavaScript
import { choose, DEEPEST, depthOf, sum } from "../container/sum.mjs";
// @ts-expect-error the container is plain JavaScript
import { tallGraph } from "../container/tall.mjs";
// @ts-expect-error the container is plain JavaScript
import { enhanceArgs } from "../container/voice.mjs";
import { volumeExpr } from "../src/ducking.ts";

const inQuotes = (g: string): string[] => [...g.matchAll(/'([^']*)'/g)].map((m) => m[1]).filter((x) => /[(*]/.test(x));
const fine = (what: string, all: string[]) => { assert.ok(all.length, `${what}: nothing found to count`); for (const e of all) assert.ok(depthOf(e) < DEEPEST / 2, `${what} is ${depthOf(e)} deep`); };
const at = (e: string, v: Record<string, number>): number => new Function(...Object.keys(v), "max", "min", "gte", "lt", "iff", "clip", `return ${e.replace(/\bif\(/g, "iff(")}`)(...Object.values(v), Math.max, Math.min, (a: number, b: number) => +(a >= b), (a: number, b: number) => +(a < b), (c: number, a: number, b: number) => (c ? a : b), (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)));

test("how deep is counted as ffmpeg counts it, and a sum and a choice come to what they did", () => {
  assert.deepEqual([depthOf("1"), depthOf("1+2"), depthOf("1+2+3+4"), depthOf("(1+2)+(3+4)"), depthOf("max(0,on-1)"), depthOf("-0.5*max(0,on-1.20)")], [1, 2, 4, 3, 3, 4]);
  const n = Array.from({ length: 153 }, (_, i) => String(i));
  assert.ok(depthOf(n.join("+")) > DEEPEST && depthOf(sum(n)) < 10);
  assert.equal(at(sum(n), {}), (152 * 153) / 2);
  assert.equal(sum([]), "0");
  const runs = Array.from({ length: 153 }, (_, i) => ({ till: String(i + 1), is: String(i * 10) }));
  for (const t of [0, 0.5, 1, 77.2, 151.9, 152, 400]) assert.equal(at(choose(runs), { t }), Math.min(152, Math.floor(t)) * 10);
});

test("ACCEPTANCE: a face held for ten seconds and more, music that changes all the time, a speaker followed, words all through: none is too deep", () => {
  const turns = (n: number) => Array.from({ length: n * 2 }, (_, i) => 0.3 + 0.08 * Math.sin(i * 1.7)), hold = (n: number, z?: number[]) => holdFilter({ w: z ? 0.5 : 0.2, h: z ? 0.5 : 0.4, fps: 15, from: 0, at: turns(n), ...(z ? { z } : {}) }, { w: 1280, h: 720 }, { w: 956, h: 1080, start: 0, secs: n / 15 })!.then;
  for (const n of [153, 900]) fine("a held face", inQuotes(hold(n)));
  fine("a zoom", inQuotes(hold(300, Array.from({ length: 300 }, (_, i) => 0.8 + 0.1 * Math.sin(i)))));
  fine("the music", [musicCurve({ spans: Array.from({ length: 600 }, (_, k) => ({ start: k, end: k + 1, level: k % 2 ? 0.2 : 1 })), ramp: 0.5, end: 600, out: 2 })]);
  const xs = Array.from({ length: 400 }, (_, i) => 0.5 + 0.2 * Math.sin(i));
  fine("a speaker followed", [cropX(xs, 0.25)]);
  fine("a stretch stood up", inQuotes(tallGraph(1080, 1920, Array.from({ length: 120 }, (_, i) => ({ from: i, till: i + 1, xs: xs.slice(0, 4), square: false })), 0.25)));
  const spans = Array.from({ length: 200 }, (_, i) => [i * 2, i * 2 + 1]);
  fine("old recordings", inQuotes(enhanceArgs("anull", spans).join(" ")));
  fine("silences under the bed", inQuotes(houseSound({ bed: { level: 0.05, end: 500, silent: spans }, whooshes: [] }, 1).graph.join(";")));
  fine("a bed that ducks", [volumeExpr(spans.map(([a, b]) => ({ startS: a, endS: b })) as never)]);
});

test("a line with a bend at every reading still goes through each of them", () => {
  const n = 120, a = Array.from({ length: n * 2 }, (_, i) => 0.3 + 0.08 * Math.sin(i * 1.7)), x = /x0='([^']*)'/.exec(holdFilter({ w: 0.5, h: 0.5, fps: 30, from: 0, at: a }, { w: 1000, h: 1000 }, { w: 500, h: 500, start: 0, secs: n / 30 })!.then)![1], least = Math.min(...a.filter((_, i) => i % 2 === 0)), cx = Math.floor((least * 1000) / 2) * 2;
  for (let f = 0; f < n; f++) assert.ok(Math.abs(at(x, { on: f + 1 }) - (a[f * 2] * 1000 - cx)) < 0.6, `frame ${f}`);
});

test("no long sum is written any other way", () => {
  for (const f of readdirSync("container").filter((x) => x.endsWith(".mjs") && x !== "sum.mjs")) for (const [k, l] of readFileSync(`container/${f}`, "utf8").split("\n").entries()) if (/join\("\+"\)/.test(l)) assert.match(l, /slice\(0, 6\)|steps\.map/, `${f}:${k + 1} adds its terms one after another: use sum()`);
});
