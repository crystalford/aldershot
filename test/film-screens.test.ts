/**
 * A ROOM OF OLD SCREENS (src/film-screens.ts, decision 272). In the person's
 * terms: I put the clips on old televisions in the dark, each one comes on in
 * its turn, and then the camera goes into the second.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { addFilmClip } from "../src/film-clips.ts";
import { applyEdits, quickEdit } from "../src/film-edit.ts";
import { markSvg } from "../src/film-mark.ts";
import { playerShots } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { roomMark, screensFor } from "../src/film-screens.ts";
import { createFilmFromScript, filmNow, getFilmPlan, setClipsBeside } from "../src/film-store.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { watchFilm } from "../src/film-watch.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (n: number) => `https://www.youtube.com/watch?v=oldscreen0${n}`, SCRIPT = (cue: string) => `# One\n\nThey all said the same thing in the same week.\n[clip: A | ${v(1)} | 0:05-0:15 | A | free]\n[then: B | ${v(2)} | 0:05-0:15 | B | free]\n[then: C | ${v(3)} | 0:05-0:15 | C | free]\n${cue}\n\nAnd this is the one that started it.\n[clip: D | ${v(4)} | 0:05-0:15 | D | free]\n[through the frame: 2]`;
async function film(script: string) {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, key: `${w.find.url.slice(-1)}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, ...(w.cut !== undefined ? { cut: w.cut } : {}), stock: { credit: "x", url: w.find.url, licence: "x" } } as Parameters<typeof addFilmClip>[1]);
  return { db, id, now, shots: async () => { const f = await now(); return playerShots(f.film, f, f.wide).filter((s) => s.section); } };
}

test("ACCEPTANCE: each clip is on the glass of its own set, the room is drawn round them on the page and in the file, and the camera goes into the second", async () => {
  const f = await film(SCRIPT("[old screens]")), [a, b] = await f.shots();
  assert.deepEqual(a!.montage!.cuts.map((c) => c.view!.place), screensFor(3));
  assert.deepEqual([a!.montage!.together, a!.marks!.map((m) => m.shape), a!.marks![0]!.path], [true, ["room"], screensFor(3).flat()]);
  assert.deepEqual([b!.crossWhy, a!.leave!.box], [undefined, screensFor(3)[1]]);
  const f2 = await f.now(), cut = filmRenderPlan(playerShots(f2.film, f2, f2.wide), {}).cuts[0]!;
  assert.equal(cut.marks![0]!.shape, "room");
  assert.match(filmScript(await f.now()), /old screens/);
  await swapIn(f.db, f.id, filmScript(await f.now()), "One", Date.now() + 50, true);
  assert.ok((await f.shots())[0]!.room, "said again, it is the same");
});

test("on and off from the shot's page, and it takes the place of plain side by side", async () => {
  const f = await film(SCRIPT("[side by side]")), plan = async () => (await getFilmPlan(f.db, f.id))!, at = { section: "s1", i: 0 }, room = async () => Boolean((await f.shots())[0]!.room);
  assert.equal(await room(), false);
  assert.ok(await setClipsBeside(f.db, f.id, await plan(), at, true, Date.now() + 10, "old"));
  assert.equal(await room(), true);
  assert.match(filmScript(await f.now()), /old screens/);
  assert.ok(await setClipsBeside(f.db, f.id, await plan(), at, true, Date.now() + 20));
  assert.deepEqual([await room(), (await f.shots())[0]!.montage?.together], [false, true]);
  const w = watchFilm(await f.now());
  assert.equal(quickEdit("put them on old televisions", w, 1)?.do, "old_screens");
  const done = applyEdits(w, [{ shot: 1, do: "old_screens" }], "One").script;
  assert.ok(/old screens/.test(done) && !/side by side/.test(done), done);
});

test("the sets are apart, on the screen, as wide as they were tall, and their feet are level", () => {
  for (let n = 2; n <= 8; n++) {
    const all = screensFor(n);
    assert.equal(all.length, n);
    for (const [l, u, r, d] of all) { assert.ok(l > 0.01 && u > 0.02 && r + (r - l) * 0.26 < 0.99 && d < 0.95, `${n}: ${[l, u, r, d]}`); assert.ok(Math.abs(((r - l) * 16) / 9 / (d - u) - 4 / 3) < 0.01); }
    all.forEach((a, i) => all.forEach((b, j) => { if (i < j) assert.ok(a[2] + (a[2] - a[0]) * 0.255 <= b[0] - (b[2] - b[0]) * 0.055 || a[3] < b[1], `${n}: ${i} is over ${j}`); }));
  }
});

test("they come on one after another, and once they are on it is one picture that doesn't change", () => {
  const m = roomMark(screensFor(3), 9), at = (t: number) => markSvg([m], t, "Inter"), dark = (t: number): string[] => [...at(t).matchAll(/fill="#06070A" fill-opacity="([\d.]+)"/g)].map((x) => x[1]!);
  assert.deepEqual(dark(0), ["0.99", "0.99", "0.99"], "and never solid: the encoder drops a picture with no transparency in it when the next one has some");
  const mid = dark(0.3).map(Number);
  assert.ok(mid[0]! < mid[1]! && mid[1]! < mid[2]!, mid.join());
  assert.deepEqual(dark(1), ["0.00", "0.00", "0.00"]);
  assert.equal(at(1), at(5));
  assert.equal((at(5).match(/evenodd/g) ?? []).length >= 5, true);
});
