/**
 * A RECORDING OF A SCREEN GOES IN TO WHERE THINGS HAPPEN (decision 217):
 * what is measured of it, what is kept of that, where the picture goes, that
 * the page and the encoder draw the same, and that it can be switched off.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-expect-error — plain JavaScript, run in the container
import { movesOf } from "../container/moves.mjs";
// @ts-expect-error — plain JavaScript, run in the container
import { holdFilter, readHold } from "../container/hold.mjs";
import { framesOf, readMoves, readStays, staysIn, zoomHold, type ScreenMoves } from "../src/screen-zoom.ts";
import { holdAt } from "../src/face-lock.ts";
import { recordedScript } from "../src/recorded-film.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { cuesIn, lookSays } from "../src/film-cues.ts";
import { lookOf } from "../src/film-plan.ts";
import { playsFrom } from "../src/film-own-footage.ts";

const M = (moves: ScreenMoves["moves"], secs = 40): ScreenMoves => ({ w: 1600, h: 900, secs, moves });
/** Something going on in one place: a small part of it changing every fifth of a second. */
const busy = (from: number, to: number, x: number, y: number): ScreenMoves["moves"] => Array.from({ length: Math.round((to - from) * 5) }, (_, k) => { const a = x + (k % 6) * 0.01; return [from + k / 5, a, y, a + 0.02, y + 0.03]; });

test("what changed is found five times a second; a clock that never stops is left out, and a new page is all of it", () => {
  const w = 16, h = 9, fps = 5, frames: Uint8Array[] = [];
  for (let n = 0; n < 200; n++) {
    const f = new Uint8Array(w * h).fill(n >= 150 ? 200 : 20);
    f[15] = Math.floor(n / 5) % 2 ? 90 : 20; /* a clock, top right, once a second */
    if (n >= 50 && n < 75) f[4 * w + 3 + (n % 3)] = 120; /* typing */
    frames.push(f);
  }
  const m: ScreenMoves["moves"] = movesOf(frames, { w, h, fps });
  assert.ok(m.length > 20 && m.every(([s, l, t, r]) => (s === 30 ? l === 0 && t === 0 && r === 1 : l >= 3 / w - 0.001 && r <= 6 / w + 0.001)), JSON.stringify(m));
  assert.ok(m.some(([s]) => s === 30), "the new page is said");
  assert.ok(m.filter(([s]) => s !== 30).every(([s]) => s >= 10 && s <= 15));
});

test("a place is somewhere things stay for a second, or something that opened and was left open; a mouse on its way isn't one", () => {
  const [one] = staysIn(M(busy(5, 9, 0.1, 0.2))).stays;
  assert.ok(one[0] === 5 && one[1] > 8.5 && one[2] >= 0.1 && one[4] < 0.2);
  /* On its way for a second and a half. */
  const across: ScreenMoves["moves"] = Array.from({ length: 8 }, (_, k) => [5 + k / 5, 0.1 + k * 0.055, 0.5, 0.11 + k * 0.055, 0.53]);
  assert.deepEqual(staysIn(M(across)).stays, []);
  assert.equal(staysIn(M([[5, 0.6, 0.6, 0.8, 0.9]])).stays.length, 1, "a menu opened and read");
  assert.deepEqual(staysIn(M([[5, 0.6, 0.6, 0.61, 0.62]])).stays, [], "a flicker the size of a mouse");
  /* A new page ends what was going on in the old one. */
  assert.equal(staysIn(M([...busy(5, 7, 0.1, 0.2), [7.2, 0, 0, 1, 1], ...busy(7.4, 9.4, 0.1, 0.2)])).stays.length, 2);
});

test("it goes in before it happens, stays two seconds at the least, goes straight to the next place, and comes out after", () => {
  const f = framesOf(staysIn(M([...busy(5, 9, 0.1, 0.2), ...busy(10.5, 14, 0.7, 0.7), ...busy(30, 33, 0.1, 0.2)]))).frames;
  assert.deepEqual(f.map((x) => x.to.z), [0.5, 0.5, 1, 0.5, 1]);
  assert.ok(f[0].at === 4.5 && f[1].at === 10 && f[2].at > 15 && f[2].at < 16);
  for (const x of f) assert.ok(x.to.x - x.to.z / 2 >= -1e-9 && x.to.x + x.to.z / 2 <= 1 + 1e-9 && x.to.y - x.to.z / 2 >= -1e-9, "never past the edge");
  for (let k = 1; k < f.length; k++) assert.ok(f[k].at - f[k - 1].at >= 2);
  /* Two places a second apart: the first keeps its two seconds. */
  const quick = framesOf(staysIn(M([...busy(5, 6.4, 0.1, 0.2), ...busy(6.6, 9, 0.7, 0.7)]))).frames;
  assert.ok(quick.length === 2 && quick[1].at - quick[0].at >= 2, JSON.stringify(quick));
});

test("the same recording goes in at the same moment whichever part of it a clip plays; one where nothing happens is shown whole", () => {
  const s = staysIn(M(busy(5, 9, 0.1, 0.2))), a = zoomHold(s, 0, 20)!, b = zoomHold(s, 6, 4)!;
  for (const at of [6, 7.5, 9]) holdAt(a, at).forEach((n, k) => assert.ok(Math.abs(n - holdAt(b, at)[k]) < 0.002));
  assert.equal(zoomHold(s, 20, 5), null);
  /* A tall screen fills the frame from its top. */
  const tall = zoomHold({ ...s, w: 1600, h: 1200 }, 0, 20)!;
  assert.ok(Math.abs(tall.h - 0.75) < 0.001 && tall.w === 1 && holdAt(tall, 0)[1] === 0);
  const [l, t, r, bt] = holdAt(tall, 7);
  assert.ok(Math.abs(((r - l) * 1600) / ((bt - t) * 1200) - 16 / 9) < 0.01, "never stretched");
});

test("the encoder is given the same framing, and refuses one that isn't one", () => {
  const hold = zoomHold(staysIn(M(busy(5, 9, 0.1, 0.2))), 0, 20)!, f = holdFilter(hold, { w: 1600, h: 900 }, { w: 1920, h: 1080, start: 0, secs: 20 })!;
  assert.match(f.first, /^scale=1920:1080/);
  /* The corners read from the picture, a frame at a time, against what the page draws. */
  const line = (name: string): string => new RegExp(`${name}='([^']+)'`).exec(f.then)![1];
  const at = (name: string, on: number): number => Number(new Function("on", "max", `return ${line(name)}`)(on, Math.max));
  for (const s of [0, 5, 7, 12, 19]) {
    const [l, t, r, b] = holdAt(hold, s), on = s * 30 + 1;
    assert.ok(Math.abs(at("x0", on) - l * 1920) < 1 && Math.abs(at("y0", on) - t * 1080) < 1 && Math.abs(at("x1", on) - r * 1920) < 1.5 && Math.abs(at("y2", on) - b * 1080) < 1.5, `${s}: ${at("x0", on)} ${l * 1920} ${at("x1", on)} ${r * 1920}`);
  }
  assert.equal(readHold({ ...hold, z: hold.z!.slice(1) }), null);
  assert.equal(readHold({ ...hold, z: hold.z!.map(() => 0) }), null);
  assert.ok(readHold(hold));
});

test("what the machine sends is checked, and what is kept reads back", () => {
  assert.equal(readMoves({ w: 1600, h: 900, secs: 5, moves: [[1, 0.5, 0, 0.4, 1]] }), null);
  assert.equal(readMoves("x"), null);
  const s = staysIn(readMoves(JSON.parse(JSON.stringify(M(busy(5, 9, 0.1, 0.2)))))!);
  assert.deepEqual(readStays(JSON.stringify(s)), s);
  assert.equal(readStays('{"w":1}'), undefined);
});

test("“whole screen” on a clip switches it off, and is written back as it was", () => {
  const c = cuesIn("This is where.\n[clip: The form | https://aldershot.io/sources/01ABC | 0:12-0:19 | me | free | whole screen]");
  assert.deepEqual(c.problems, []);
  assert.ok(JSON.stringify(c.parts).includes('"look":{"whole":true}'), JSON.stringify(c.parts));
  assert.deepEqual(lookSays({ whole: true }), ["whole screen"]);
  assert.deepEqual(lookOf({ whole: true }), { whole: true });
  assert.equal(lookOf({ whole: 1 }), null);
  const player = readFileSync(join(import.meta.dirname, "..", "src", "film-player.ts"), "utf8");
  assert.match(player, /if \(!p\.c\.screen \|\| p\.c\.look\?\.whole/);
});

test("a recording is laid out by what was said: nothing of a screen is left out, and a long pause of you is", () => {
  const heard = [{ from: 3.2, to: 6, text: "So this is the page." }, { from: 6.3, to: 9.8, text: 'You "type" it [here].' }, { from: 16, to: 19, text: "Then press it." }];
  const url = "https://aldershot.io/sources/01ABC", r = { title: "My screen, 31 Dec", url, secs: 24, heard };
  const times = (s: string): Array<[number, number]> => [...s.matchAll(/\| (\d+):([\d.]+)-(\d+):([\d.]+) \|/g)].map((m) => [Number(m[1]) * 60 + Number(m[2]), Number(m[3]) * 60 + Number(m[4])]);
  const screen = recordedScript({ ...r, kind: "screen" }), t = times(screen);
  assert.equal(t[0][0], 0); assert.equal(t.at(-1)![1], 24);
  for (let k = 1; k < t.length; k++) assert.equal(t[k][0], t[k - 1][1], "each goes on from the last");
  assert.equal((screen.match(/\[quiet: /g) ?? []).length, 3);
  assert.match(screen, /"So this is the page\. You 'type' it here \."/);
  const me = times(recordedScript({ ...r, kind: "camera" }));
  assert.deepEqual(me, [[3, 10.15], [15.8, 19.35]]);
  for (const kind of ["screen", "camera"] as const) assert.ok(scriptToFilm({ title: "x", claim: "", script: recordedScript({ ...r, kind }) }).plan.acts.length);
  /* Nobody spoke: it is all there all the same. */
  assert.deepEqual(times(recordedScript({ ...r, kind: "screen", secs: 130, heard: [] })), [[0, 120], [120, 130]]);
  assert.deepEqual(times(recordedScript({ ...r, kind: "camera", heard: [] })), [[0, 24]]);
});

test("a browser's own file plays from its copy and never from itself", () => {
  assert.equal(playsFrom({ r2_key: "a.webm", proxy_r2_key: null, connection_id: null, recorded: "screen" }), null);
  assert.equal(playsFrom({ r2_key: "a.webm", proxy_r2_key: "a.edit.mp4", connection_id: null, recorded: "screen" }), "a.edit.mp4");
  assert.equal(playsFrom({ r2_key: "a.mp4", proxy_r2_key: null, connection_id: null }), "a.mp4");
});
