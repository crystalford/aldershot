/**
 * SIDE BY SIDE (decision 119).
 *
 * Acceptance in the person's terms: [side by side] under two clips shows them
 * at the same time for the whole of my line, each filling its own part of the
 * screen; a year in the corner is in the corner of the one it is on; with
 * [face lock] the eyes are level; and the script says so and nothing else of
 * the film changes.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { holdAt } from "../src/face-lock.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { cuesIn } from "../src/film-cues.ts";
import { facesToFind } from "../src/film-faces.ts";
import { MONTAGE_LOOK, montageMarks, tilesFor } from "../src/film-montage.ts";
import { CREDITS_MOST, playerShots } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { createFilmFromScript, filmNow, getFilmPlan, setClipsBeside } from "../src/film-store.ts";
import { seeSwap } from "../src/film-swap-store.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { shotThumb } from "../src/ui/pages/film-board.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`;
const LINE = "He looks at the camera the same way he did ten years ago.";
const TWO = `[clip: Him then | ${v("then")} | 0:10-0:20 | Ann | free | corner 2016]\n[then: Him now | ${v("now")} | 0:30-0:40 | Bob | free | corner 2026]`;
const SCRIPT = `# Then and now\n\n${LINE}\n${TWO}\n[side by side]\n\nAnd then he left.\n[clip: The door | ${v("door")} | 0:05-0:10 | Cy | free]`;

async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Then", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), first = await now();
  const wanted = wantedOf(first.film, first.finds, first.clips);
  for (const w of wanted) await addFilmClip(db, { projectId: id, ref: w.ref, key: `${new URL(w.find.url).searchParams.get("v")}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: 2000, stock: { credit: w.find.channel ?? "", url: w.find.url, licence: "free", note: "" }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.look ? { look: w.find.look } : {}) });
  return { raw, db, id, now, wanted, shots: async () => { const x = await now(); return playerShots(x.film, x, x.wide).filter((s) => s.section); } };
}

test("ACCEPTANCE: both are on for the whole of the line, each in its half, and the next line is as it was", async () => {
  const f = await film(), [one, two] = await f.shots();
  assert.equal(one.montage?.together, true);
  assert.deepEqual(one.montage!.cuts.map((c) => c.place), tilesFor(2));
  assert.deepEqual(one.montage!.cuts.map((c) => c.view?.place), tilesFor(2));
  assert.deepEqual(one.montage!.cuts.map((c) => c.corner), ["2016", "2026"]);
  assert.ok(two.clip && !two.montage);
  /* Each is asked for as long as the line, not a share of it. */
  const long = (await f.now()).film.sections[0].blocks[0].dur;
  assert.deepEqual(f.wanted.slice(0, 2).map((w) => w.shotS), [long, long]);
  const apart = await film(SCRIPT.replace("[side by side]\n", ""));
  assert.deepEqual(apart.wanted.slice(0, 2).map((w) => w.shotS), [long / 2, long / 2]);
  assert.ok((await apart.shots())[0].montage && !(await apart.shots())[0].montage!.together);
});

test("a short line's clips are on long enough to move, which its share of the line wouldn't be", async () => {
  const push = async (script: string) => (await (await film(script)).shots())[0].montage!.cuts[0].view?.push ?? 0, short = SCRIPT.replace(LINE, "He looks the same.");
  assert.ok((await push(short)) > 0 && (await push(short.replace("[side by side]\n", ""))) === 0);
});

test("the places fill the screen with a thin line between, and none is over another", () => {
  for (let n = 2; n <= 8; n++) {
    const t = tilesFor(n), area = t.reduce((a, [l, u, r, d]) => a + (r - l) * (d - u), 0);
    assert.equal(t.length, n);
    assert.ok(area > 0.97 && area < 1, `${n} cover ${area}`);
    for (const [i, a] of t.entries()) for (const b of t.slice(i + 1)) assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `${n}: one is over another`);
    assert.ok(t.every(([l, u, r, d]) => l >= 0 && u >= 0 && r <= 1 && d <= 1 && r > l && d > u));
  }
  assert.deepEqual([2, 3, 4, 5, 8].map((n) => new Set(tilesFor(n).map((x) => x[1])).size), [1, 1, 2, 2, 2], "up to three in a row, and two rows after that");
});

test("what is laid over them: each year in its own corner, one line of whose they are, and no black over anybody", async () => {
  const [one] = await (await film()).shots(), svg = montageMarks({ dur: one.dur, ...one.montage!, ...MONTAGE_LOOK }, 1);
  const x = (year: string) => Number(new RegExp(`x="([\\d.]+)"[^>]*fill="${MONTAGE_LOOK.ink}">${year}<`).exec(svg)![1]);
  assert.ok(x("2016") < 480 && x("2016") > 380 && x("2026") > 900, svg);
  assert.equal((svg.match(/Credit: Ann, Bob/g) ?? []).length, 1);
  assert.ok(!svg.includes('fill="#000"') && !svg.includes("evenodd"));
  /* It is the same at every moment, so nothing is drawn again. */
  assert.equal(montageMarks({ dur: one.dur, ...one.montage!, ...MONTAGE_LOOK }, 0.1), svg);
  /* Too many names to read are at the end instead. */
  const long = "A very long name for somebody who owns a channel", many = await film(SCRIPT.replace("| Ann |", `| ${long} |`).replace("| Bob |", `| ${long} two |`)), all = playerShots(...(await (async () => { const n = await many.now(); return [n.film, n, n.wide] as const; })()));
  assert.ok(long.length * 2 > CREDITS_MOST && all[0].montage!.credits === undefined && all.at(-1)!.roll?.some((r) => r.includes(`${long} two`)));
});

test("with Face Lock the eyes are at one height and one size, each in the middle of its own part", async () => {
  const f = await film(SCRIPT.replace("[side by side]", "[side by side]\n[face lock]")), n = await f.now();
  assert.equal(facesToFind(n.film, n.clips, n.finds).length, 2);
  const track = (x: number, y: number, tall: number) => JSON.stringify({ from: 0, till: 40, at: 1, track: { w: 1920, h: 1080, fps: 15, from: 0, held: 1, turned: 0, tall, sure: "1".repeat(600), cuts: [], x: Array(600).fill(x), y: Array(600).fill(y) } });
  f.raw.prepare("UPDATE film_clips SET face = ? WHERE cut = 0").run(track(0.4, 0.4, 0.3));
  f.raw.prepare("UPDATE film_clips SET face = ? WHERE cut = 1").run(track(0.6, 0.5, 0.2));
  const [one] = await f.shots(), at = one.montage!.cuts.map((c, k) => { const [l, t, r, b] = holdAt(c.view!.hold!, 3), [x, y, tall] = [[0.4, 0.4, 0.3], [0.6, 0.5, 0.2]][k]; return { x: (x - l) / (r - l), y: (y - t) / (b - t), tall: tall / (b - t), shape: ((r - l) * 1920) / ((b - t) * 1080) }; });
  assert.deepEqual(one.faces, ["on", "on"]);
  assert.ok(Math.abs(at[0].y - at[1].y) < 0.003 && Math.abs(at[0].tall - at[1].tall) < 0.003 && Math.abs(at[0].x - at[1].x) < 0.003, JSON.stringify(at));
  const [l, , r] = tilesFor(2)[0], wide = (r - l) * (16 / 9);
  assert.ok(at.every((a) => Math.abs(a.shape - wide) < 0.01), `nobody is stretched: ${JSON.stringify(at)} in ${wide}`);
});

test("a file shorter than the line it is under has its face held for as long as there is of it, and isn't waited on for ever", async () => {
  for (const beside of ["[side by side]\n[face lock]", "[face lock]"]) {
    const f = await film(SCRIPT.replace("[side by side]", beside).replace(LINE, `${LINE} And he goes on looking at it for a good deal longer than anybody needs to.`));
    f.raw.prepare("UPDATE film_clips SET dur_ms = 4000 WHERE cut IS NOT NULL").run();
    const n = await f.now(), asked = facesToFind(n.film, n.clips, n.finds);
    assert.ok(asked.length === 2 && asked.every((a) => a.till === 4));
    f.raw.prepare("UPDATE film_clips SET face = ? WHERE cut IS NOT NULL").run(JSON.stringify({ from: asked[0].from, till: 4, at: 1, track: { w: 1920, h: 1080, fps: 15, from: asked[0].from, held: 1, turned: 0, tall: 0.3, sure: "1".repeat(38), cuts: [], x: Array(38).fill(0.5), y: Array(38).fill(0.4) } }));
    assert.deepEqual((await f.shots())[0].faces, ["on", "on"], beside);
  }
});

test("the encoder is told to have them all on, each in its place, and the board shows them so", async () => {
  const f = await film(), n = await f.now(), shots = playerShots(n.film, n, n.wide), cut = filmRenderPlan(shots, {}).cuts[0];
  assert.equal(cut.montageClips?.together, true);
  assert.deepEqual(cut.montageClips!.pieces.map((p) => p?.view?.place), tilesFor(2));
  assert.equal((shotThumb(shots[0]).match(/data-thumb/g) ?? []).length, 2);
});

test("what can't go side by side says so", () => {
  const said = (s: string) => cuesIn(s).problems.join(" ");
  assert.match(said(`${LINE}\n[clip: A | ${v("a")} | 0:01-0:03]\n[side by side]`), /needs two clips above it/);
  assert.match(said("[side by side]"), /needs two clips/);
  assert.match(said(`${LINE}\n[clip: A | ${v("a")} | 0:01-0:03 | cover 0 0 50 50]\n[then: B | ${v("b")} | 0:01-0:03]\n[side by side]`), /covered in part/);
  assert.match(said(`${LINE}\n[clip: A | ${v("a")} | 0:01-0:03 | side by side | cover 0 0 50 50]`), /covered in part/);
  assert.equal(said(`${LINE}\n${TWO}\n[side by side]\n[face lock]`), "");
});

test("the script the film writes says so, putting it on or taking it off is the only change, and its files stay", async () => {
  const f = await film(), text = filmScript(await f.now());
  assert.equal((text.match(/\| side by side/g) ?? []).length, 2, text);
  assert.equal((await seeSwap(f.db, f.id, text, "Then"))!.changes, false);
  const off = (await seeSwap(f.db, f.id, text.replace(/ \| side by side/g, ""), "Then"))!, line = off.sections[0].lines[0];
  assert.deepEqual([off.changes, line.beside, line.link, off.sections[0].lines[1].beside], [true, false, undefined, undefined]);
});

test("the button puts them together and takes them apart, and does nothing where there is one clip", async () => {
  const f = await film(), plan = (await getFilmPlan(f.db, f.id))!, at = (i: number) => ({ section: plan.sections[0].id, i });
  assert.equal(await setClipsBeside(f.db, f.id, plan, at(0), false, Date.now() + 50), true);
  assert.ok(!(await f.shots())[0].montage!.together);
  assert.ok(!filmScript(await f.now()).includes("side by side"));
  assert.equal(await setClipsBeside(f.db, f.id, plan, at(0), true, Date.now() + 100), true);
  assert.equal((await f.shots())[0].montage!.together, true);
  assert.equal(await setClipsBeside(f.db, f.id, plan, at(1), true, Date.now() + 150), false);
});
