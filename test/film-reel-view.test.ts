/**
 * AN OLD FILM FILLS THE FRAME AND DRIFTS (src/film-player.ts, reelView):
 * which part of the file a shot shows, and that the page and the encoder
 * are both told.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { addFilmClip, filmClips, readBox } from "../src/film-clips.ts";
import { createFilmFromScript, editShot, filmNow, getFilmPlan } from "../src/film-store.ts";
import { REEL_PUSH, reelView, shotsNow } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { stockEdit } from "../src/stock-nasa.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", ...p), "utf8");
const near = (a: number[], b: number[]) => assert.ok(a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-9), `${a} is not ${b}`);
const WIDE = 16 / 9;

/* Where the picture was measured to be, [0.11, 0, 0.885, 1], less the bright line down the side of a scan. */
const IN = [0.1294, 0.025, 0.8656, 0.975];

test("a square-ish picture with black down its sides: the piece shown is inside the picture, the frame's shape, and a little above the middle", () => {
  const box = [0.125, 0, 0.875, 1];
  const r = reelView(box, WIDE, WIDE, 0, REEL_PUSH);
  near(r, [0.125, 0.1, 0.875, 0.85]);
  /* In real pixels it is as wide as the frame is. */
  assert.ok(Math.abs(((r[2] - r[0]) * WIDE) / (r[3] - r[1]) - WIDE) < 1e-9);
  /* A file that is the old film's own shape, with no bars in it. */
  near(reelView([0, 0, 1, 1], 4 / 3, WIDE, 0, 0), [0, 0.1, 1, 0.85]);
  /* A picture wider than the frame loses its sides, evenly. */
  near(reelView([0, 0.2, 1, 0.8], WIDE, WIDE, 0, 0), [0.2, 0.2, 0.8, 0.8]);
});

test("it closes in on its own centre, evenly, to the push by the end, and no further", () => {
  const box = [0.125, 0, 0.875, 1], at = (u: number) => reelView(box, WIDE, WIDE, u, 0.06);
  const a = at(0), b = at(1), mid = (r: number[]) => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
  near(mid(a), mid(b));
  assert.ok(Math.abs((a[2] - a[0]) / (b[2] - b[0]) - 1.06) < 1e-9 && Math.abs((a[3] - a[1]) / (b[3] - b[1]) - 1.06) < 1e-9);
  assert.ok(Math.abs((a[2] - a[0]) / (at(0.5)[2] - at(0.5)[0]) - 1.03) < 1e-9);
  near(at(7), b);
  near(at(-1), a);
  near(reelView(box, WIDE, WIDE, 1, 0), a);
  assert.ok(b[0] >= box[0] && b[1] >= box[1] && b[2] <= box[2] && b[3] <= box[3]);
});

test("a box that isn't one is the whole frame", () => {
  assert.deepEqual([readBox("[0.1,0,0.9,1]"), readBox(null), readBox("[0.9,0,0.1,1]"), readBox("[0,0,2,1]"), readBox("nonsense")], [[0.1, 0, 0.9, 1], [0, 0, 1, 1], [0, 0, 1, 1], [0, 0, 1, 1], [0, 0, 1, 1]]);
});

test("a shot of an old film says where its picture is, to the page and to the encoder; a clip of the person's own says nothing, and is fitted as it was", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "The Dust Bowl", script: "The grass held the soil.\n\nThen the wind came.\n\nThe cattle died." });
  const plan = (await getFilmPlan(db, id))!, s = plan.sections[0].id;
  for (const i of [0, 1, 2]) await editShot(db, id, plan, { section: s, i }, stockEdit({ id: "A", title: "The plains", year: null, credit: "", thumb: "", page: "" }), 1000 + i);
  raw.prepare("INSERT INTO film_reels (id, user_id, project_id, item_id, title, credit, from_url, licence, box, asked_at, created_at) VALUES ('r1', 'u1', ?, 'plow', 'T', 'C', 'u', 'L', '[0.11,0,0.885,1]', 1, 1)").run(id);
  await addFilmClip(db, { projectId: id, ref: { section: s, i: 0 }, key: "reel.mp4", mime: "video/mp4", durMs: 9000, startMs: 3000, reelId: "r1" }, 2000);
  await addFilmClip(db, { projectId: id, ref: { section: s, i: 1 }, key: "mine.mp4", mime: "video/mp4", durMs: 9000 }, 2001);
  await addFilmClip(db, { projectId: id, ref: { section: s, i: 2 }, key: "reel.mp4", mime: "video/mp4", durMs: 5000, startMs: 1000, reelId: "r1" }, 2002);
  await addFilmClip(db, { projectId: id, ref: { section: s, i: 2 }, key: "reel.mp4", mime: "video/mp4", durMs: 9000, startMs: 6000, reelId: "r1" }, 2003);
  await editShot(db, id, (await filmNow(db, id, (await getFilmPlan(db, id))!)).film as never, { section: s, i: 2 }, { device: "montage" }, 3000);
  const clips = await filmClips(db, id);
  assert.deepEqual(clips.map((c) => c.box), [IN, undefined, IN, IN]);
  const shots = shotsNow(await filmNow(db, id, (await getFilmPlan(db, id))!));
  assert.deepEqual([shots[0].clip?.view, shots[1].clip?.view, shots[2].montage?.cuts.map((c) => c.view)], [{ box: IN, push: REEL_PUSH }, undefined, [{ box: IN, push: 0 }, { box: IN, push: 0 }]]);
  const out = filmRenderPlan(shots);
  assert.deepEqual([out.cuts[0].clip?.view, out.cuts[1].clip?.view, out.cuts[2].montageClips?.pieces.map((p) => p?.view?.push)], [{ box: IN, push: REEL_PUSH }, undefined, [0, 0]]);
  /* The encoder is sent the function itself, and only when a shot needs it. */
  const sent = new Function("return (" + out.reelView + ")")() as typeof reelView;
  near(sent([0.125, 0, 0.875, 1], WIDE, WIDE, 0, 0), [0.125, 0.1, 0.875, 0.85]);
  assert.equal(filmRenderPlan(shots.slice(1, 2)).reelView, undefined);
});

test("the encoder crops to that piece and pushes in after the last frame is held; the page stretches that piece over the stage, and again when the file's shape arrives", () => {
  const r = src("container", "render.mjs");
  assert.ok(r.includes('const filled = viewFor(cut.url, cut.clip.view, cut.clip.from, holdS);') && r.includes('(filled || vf) + ",fps=30,tpad=stop_mode=clone:stop_duration=" + holdS.toFixed(3) + (filled ? driftFor(cut.clip.view, holdS, cut.url, cut.clip.from) : "")'));
  assert.ok(r.includes("${viewFor(p.url, p.view, p.from, lens[k]) || fillFor(p.url)},fps=30"));
  assert.ok(r.includes("sense=source:eval=frame:interpolation=cubic"));
  const page = src("src", "ui", "pages", "film-player.ts");
  assert.ok(page.includes("frameClip(clipEl, sh.clip.view, lt / Math.max(0.1, sh.dur));") && page.includes("frameClip(clipEl, cut.view, cut.view ? (lt - starts[on]) /") && page.includes('v.addEventListener("loadedmetadata"'));
});
