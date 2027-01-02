/**
 * THE ROOM PULLS AWAY BEHIND THEM (src/film-cutout.ts, decision 267). In the
 * person's terms: he stays exactly as big as he was and the room falls back
 * behind him; and where he moves about so much that I'd see him twice, it
 * doesn't do it, and says why.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { cuesIn } from "../src/film-cues.ts";
import { GRID_COLS, GRID_ROWS, goneBack, PICKED, TWICE_MOST } from "../src/film-cutout.ts";
import { readCutout, type MakeCutout } from "../src/film-cutouts.ts";
import { applyEdits, quickEdit } from "../src/film-edit.ts";
import { runFilmFaces } from "../src/film-faces.ts";
import { changeOver } from "../src/film-over-change.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { watchFilm } from "../src/film-watch.ts";
import { filmScript } from "../src/film-write.ts";
import { CUT_WAITS } from "../src/ui/pages/over.ts";

const V = "https://www.youtube.com/watch?v=stretch0001", GRID = "9".repeat(GRID_COLS * GRID_ROWS);
async function film(under = "[stretch: the room]") {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script: `# One\n\nHe walked in at nine and nobody said a word to him about it.\n[clip: Him | ${V} | 0:05-0:15 | A | free]\n${under}`.trim() }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  await addFilmClip(db, { projectId: id, ref: { section: "s1", i: 0 }, key: "him.mp4", mime: "video/mp4", durMs: 60_000, startMs: 5000, stock: { credit: "A", url: V, licence: "free" } } as unknown as Parameters<typeof addFilmClip>[1]);
  let made = 0;
  const machine = (more: object): MakeCutout => async (_u, p) => ({ key: `u/u1/films/${p}/cutouts/${++made}.mp4`, w: 960, h: 540, grid: GRID, ...more });
  const none = async () => { throw new Error("nothing else is asked for"); };
  return { raw, db, id, now, count: () => made, shot: async () => shotsNow(await now()).find((s) => s.clip)!, run: (more: object) => runFilmFaces({ DB: db } as never, "u1", id, none as never, Date.now, undefined, none as never, machine(more)) };
}

test("ACCEPTANCE: it waits for the cut-out, then the room goes for the rest of the shot along the line that hides the most, on the page and in the file", async () => {
  const f = await film();
  assert.equal((await f.shot()).cutWhy, "waiting");
  await f.run({ mid: 0.45, twice: 0.001 });
  const s = await f.shot();
  assert.deepEqual([s.cutWhy, s.cutout!.them!.as, s.cutout!.them!.at, s.cutout!.them!.x], [undefined, "stretch", 0, 0.45]);
  assert.ok(Math.abs(s.cutout!.them!.comes! - (s.dur - 0.2)) < 0.02);
  const cut = filmRenderPlan([s], {}).cuts[0]!.cutout!.them!;
  assert.deepEqual([cut.as, cut.x, cut.comes, cut.close], ["stretch", 0.45, s.cutout!.them!.comes, PICKED.stretch.close], "its own length, and not how long the others take to come");
});

test("somebody who would be seen twice is left as they are, and the shot says why", async () => {
  const f = await film();
  await f.run({ mid: 0.5, twice: TWICE_MOST * 2 });
  const s = await f.shot();
  assert.deepEqual([s.cutout, s.cutWhy], [undefined, "twice"]);
  assert.match(CUT_WAITS.twice, /you’d see them twice/);
});

test("one cut out before this was known is made again for it, and not for anything else", async () => {
  const f = await film("[lift: them]");
  await f.run({});
  assert.equal((await f.shot()).cutout!.them!.as, "lift");
  const g = await film();
  await g.run({});
  assert.equal((await g.shot()).cutWhy, "waiting");
  await g.run({ mid: 0.5, twice: 0 });
  assert.equal((await g.shot()).cutout!.them!.as, "stretch");
});

test("in the script, in words, on the shot's page, and off again", async () => {
  assert.deepEqual(cuesIn(`He left.\n[clip: Him | ${V} | 0:05-0:15 | A | free]\n[stretch: the room | on "left"]`).parts[0]!.over?.them, { as: "stretch", on: "left" });
  assert.match(cuesIn("He left.\n[stretch: a lot]").problems.join(), /is for the room behind somebody/);
  const f = await film(""), before = filmScript(await f.now()), w = watchFilm(await f.now()), done = applyEdits(w, [{ shot: 1, do: "stretch" }], "One");
  for (const t of ["stretch the room", "pull the room away", "pull away the background behind him", "make the room fall away", "pull back the room when he says \"nobody\""]) assert.equal(quickEdit(t, w, 1)?.do, "stretch", t);
  assert.match(done.script, /\[stretch: the room\]/);
  const plan = async () => (await getFilmPlan(f.db, f.id))!, ref = { section: "s1", i: 0 };
  await changeOver(f.db, { id: f.id, title: "One" }, await plan(), ref, { does: "stretch", text: "", on: "nobody", k: 0 });
  assert.match(filmScript(await f.now()), /\[stretch: the room \| on "nobody"\]/);
  await changeOver(f.db, { id: f.id, title: "One" }, await plan(), ref, { does: "them-off", text: "", on: "", k: 0 });
  assert.equal(filmScript(await f.now()), before);
});

test("it starts and stops softly; what the machine says of it is read and not trusted; and the two that bring them closer agree by how much", () => {
  assert.deepEqual([goneBack(-1, 4), goneBack(2, 4), goneBack(9, 4)], [0, 0.5, 1]);
  const said = (more: object): string => JSON.stringify({ w: 960, h: 540, there: 0.3, grid: GRID, ...more });
  assert.deepEqual([readCutout(said({ mid: 0.4, twice: 0.01 }))!.twice, readCutout(said({ mid: 0.4, twice: 9 }))!.twice, readCutout(said({}))!.twice], [0.01, undefined, undefined]);
  assert.equal(Number(/^CLOSE = ([\d.]+)/m.exec(readFileSync("container/cutout.py", "utf8"))![1]), PICKED.stretch.close);
});

test("how much of somebody is seen twice: nearly none of one who faces the camera, and a lot of one who leans out of his chair", { skip: !cv() }, () => {
  const out = JSON.parse(execFileSync("python3", ["-c", `
import sys, json
sys.path.insert(0, "container")
import numpy as np, cutout
def body(head):
    m = np.zeros((90, 160), bool); m[50:, 50:110] = True; m[18:50, head:head + 22] = True
    return m
print(json.dumps([cutout.pulled([body(69)] * 6), cutout.pulled([body(120)] * 6), cutout.pulled([body(69)] * 5 + [body(120)]), cutout.pulled([])]))`], { encoding: "utf8" })) as Array<[number, number]>;
  assert.ok(out[0]![1] < TWICE_MOST && Math.abs(out[0]![0] - 0.5) < 0.06, JSON.stringify(out));
  assert.ok(out[1]![1] > TWICE_MOST * 4 && out[2]![1] > TWICE_MOST * 4, "and it is the worst of it that counts: " + JSON.stringify(out));
});
function cv(): boolean { try { execFileSync("python3", ["-c", "import cv2, onnxruntime"], { stdio: "ignore" }); return true; } catch { return false; } }
