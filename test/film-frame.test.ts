/**
 * ONE FRAME FOR A STRETCH OF THE VIDEO (decision 288).
 *
 * Acceptance in the person's terms: I say the old footage sits in one window,
 * once, and every clip after it does, whatever shape each came in, until the
 * window opens; and then everything fills the screen.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { clipsOfFind } from "../src/film-crew.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { fitPlace, frameOf, frameSaid, OPENS_S, readFrame, WINDOW, WINDOWS } from "../src/film-frame.ts";
import { markSvg } from "../src/film-mark.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { numbered } from "../src/film-see.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { filmScript } from "../src/film-write.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const url = (n: number) => `https://www.youtube.com/watch?v=${`v${n}`.padEnd(11, "0")}`, clip = (n: number, more = "") => `[quiet: Clip ${n} | ${url(n)} | 0:10-0:16 | A | free${more} | 6 seconds]`;
async function film(script: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const s of numbered(n)) {
    const f = n.finds.filter((x) => x.ref.section === s.section && x.ref.i === s.i).at(-1);
if (f) for (const [k, c] of clipsOfFind(f).entries()) await addFilmClip(db, { projectId: id, ref: { section: s.section, i: s.i }, key: `k${s.n}-${k}.mp4`, mime: "video/mp4", durMs: 90_000, startMs: 0, stock: { credit: "A", url: c.url, licence: "free", note: "" }, ...(f.then ? { cut: k } : {}), ...(c.look ? { look: c.look } : {}) });
  }
  const after = await now();
  return { script: filmScript(after), shots: shotsNow(after).filter((s) => s.section) };
}
const view = (s: PlayShot) => s.clip!.view as { place?: number[]; fit?: true; push?: number } | undefined;

test("ACCEPTANCE: said once, it holds for every clip after it, across sections, until the window opens; then they fill the screen", async () => {
  const f = await film(`# Then\n\n${clip(1)}\n\n${clip(2)}\n[frame: window]\n\n${clip(3)}\n\n# Still then\n\n${clip(4)}\n\n# Now\n\n${clip(5)}\n[frame: opens]\n\n${clip(6)}`), [a, b, c, d, e, g] = f.shots;
  assert.deepEqual([a, b, c, d, e, g].map((s) => view(s!)?.place ?? null), [null, WINDOW, WINDOW, WINDOW, null, null]);
  assert.deepEqual([b, c, d].map((s) => view(s!)!.push), [0, 0, 0], "and holds still in it");
  const m = e!.marks![0]!;
  assert.deepEqual([m.shape, m.path, m.rx, m.till], ["window", [...WINDOW, 0], OPENS_S, OPENS_S]);
  assert.ok(f.shots.every((s) => !("frame" in s)), "what was asked for isn't sent to be played");
  assert.match(f.script, /\[frame: window\]/);
  assert.match(f.script, /\[frame: opens\]/);
});

test("straight under a heading it is for what comes next, and it opens on the word it is given, from the window there was", async () => {
  const f = await film(`# Then\n\n[frame: window | square]\n\n${clip(1)}\n\nThen everything about it changed for good.\n[clip: Two | ${url(2)} | 0:10-0:20 | A | free]\n[frame: opens | on "changed"]`);
  assert.deepEqual(view(f.shots[0]!)!.place, WINDOWS.square);
  const m = f.shots[1]!.marks![0]!;
  assert.deepEqual(m.path.slice(0, 4), WINDOWS.square);
  assert.ok(m.path[4]! > 0.5 && m.path[4]! < 3, String(m.path[4]));
});

test("whole shows all of each picture; what was done to a clip isn't undone: it is seen through the window; and a card is never framed", async () => {
  const w = await film(`# A\n\n${clip(1)}\n[frame: whole]`);
  assert.deepEqual([view(w.shots[0]!)!.fit, view(w.shots[0]!)!.place], [true, undefined]);
  const f = await film(`# A\n\n${clip(1, " | on black 60 20 95 80")}\n[frame: window]\n\n[title: 1936 | 3 seconds]`);
  assert.deepEqual([view(f.shots[0]!)!.place, f.shots[0]!.marks![0]!.shape, f.shots[0]!.marks![0]!.rx], [[0.6, 0.2, 0.95, 0.8], "window", 0]);
  assert.equal(f.shots[1]!.marks, undefined);
});

test("a run of cuts is in the window too, every one of them", async () => {
  const f = await film(`# A\n\n[quiet: One | ${url(1)} | 0:10-0:12 | A | free | for 30 frames]\n[then: Two | ${url(2)} | 0:10-0:12 | A | free | for 30 frames]\n[frame: window]`);
  assert.deepEqual(f.shots[0]!.montage!.cuts.map((c) => c.view!.place), [WINDOW, WINDOW]);
});

test("the window is a hole in the black that opens gently and ends past the edges", () => {
  const at = (t: number) => markSvg([{ shape: "window", at: 0, till: 5, fps: 30, path: [0.2, 0.1, 0.8, 0.9, 1], rx: 2, ry: 0, lines: [], side: [1, 1] }], t, "x").match(/M(-?[\d.]+) (-?[\d.]+)V([\d.]+)H([\d.]+)/)!.slice(1).map(Number);
  assert.deepEqual(at(0.5), [192, 54, 486, 768], "it waits for its moment");
  assert.deepEqual(at(2), [96, 27, 513, 864]);
  assert.deepEqual(at(3.2), [0, 0, 540, 960]);
});

test("a picture shown whole is as large as it can be, in the middle", () => {
  const r = (b: number[], f: number) => fitPlace(b, f).map((n) => Math.round(n * 1000) / 1000);
  assert.deepEqual(r([0, 0, 1, 1], 4 / 3), [0.125, 0, 0.875, 1]);
  assert.deepEqual(r([0, 0, 1, 1], 2.35), [0, 0.122, 1, 0.878]);
  assert.deepEqual(r([0.25, 0, 0.75, 1], 32 / 9), [0, 0, 1, 1], "of the part of its file that is the picture");
});

test("each is written and read back the same, and what can't be is said", () => {
  for (const s of ["window", "window | 16:9", "window | square", "window | 20 15 80 85", "whole", "fill", "opens", 'opens | on "now"']) { const f = readFrame(s, 60); assert.ok(!("problem" in f), s); assert.equal(frameSaid(f), `[frame: ${s}]`); assert.deepEqual(frameOf(f, 60), f); }
  for (const s of ["", "round", "window | 1 2 3", "window | 80 10 20 90", "whole | 16:9", "window | 50 50 55 55", "fill | on x | y"]) assert.ok("problem" in readFrame(s, 60), s);
  for (const v of [null, {}, { as: "window", box: [0, 0, 2, 1] }, { as: "fill", box: WINDOW }, { as: "window", on: "x" }, { as: "window", x: 1 }]) assert.equal(frameOf(v, 60), null);
});

test("on a shot's page: pressed, it is in the script and holds; taken off, it is as it was", async () => {
  const { overBlock } = await import("../src/ui/pages/over.ts"), html = (over: object) => overBlock("p", "s:1", { over, clip: true, said: false } as never);
  assert.match(html({}), /value="frame-window"[^]*value="frame-whole"[^]*value="frame-fill"[^]*value="frame-opens"/);
  assert.match(html({ frame: { as: "opens", on: "now" } }), /The window opens here[^]*value="frame-off"/);
});

test("under a heading with words straight after it, in one paragraph or two", async () => {
  for (const gap of ["\n", "\n\n"]) assert.deepEqual(view((await film(`# A\n\n[frame: window]${gap}The grass held the soil for a long time.\n[clip: Grass | ${url(1)} | 0:10-0:20 | A | free]`)).shots[0]!)?.place, WINDOW, JSON.stringify(gap));
});
