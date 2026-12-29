/**
 * A RING OR AN ARROW ON THE PICTURE (decision 127).
 *
 * Acceptance in the person's terms: a ring round somebody's face is round it
 * the whole time they are on, whatever the picture does; one on a place stays
 * on the thing that was there as the picture is pushed in on; it comes up on
 * the word I said; and where there is no face, I'm told, and there is no ring.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import type { FaceTrack } from "../src/face-lock.ts";
import { holdAt } from "../src/face-lock.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { cuesIn } from "../src/film-cues.ts";
import { askFaces, runFilmFaces, type AskFace } from "../src/film-faces.ts";
import { drawnMark, markOf, markSvg, type DrawnMark, type MarkedOn } from "../src/film-mark.ts";
import { changeOver, overAt } from "../src/film-over-change.ts";
import { playerShots, reelView } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { seeSwap } from "../src/film-swap-store.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { MARK_WAITS, overBlock } from "../src/ui/pages/over.ts";
import type { JobMessage } from "../src/queue.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (k: string) => `https://www.youtube.com/watch?v=${k.padEnd(11, "0")}`;
/** A face that walks across: where its eyes are `s` seconds into the file. */
const walks = (s: number): [number, number] => [0.3 + 0.02 * s, 0.35];
async function film(under: string, before = "") {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const script = `# One\n\n${before}He walked in at nine and nobody said a word to him about it.\n[clip: Him | ${v("him")} | 0:05-0:15 | A | free]\n${under}`;
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, key: `${/v=([a-z]+)/.exec(w.find.url)![1]}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: "x", url: w.find.url, licence: "free", note: "" }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.look ? { look: w.find.look } : {}) });
  const sent: JobMessage[] = [], machine = (there = true): AskFace => async (_k, _on, spans) => spans.map((s) => {
    const n = Math.round(s.for * 15), at = Array.from({ length: n }, (_, i) => walks(s.from + i / 15));
    return there ? ({ w: 1920, h: 1080, fps: 15, from: s.from, held: 1, turned: 5, tall: 0.3, sure: "1".repeat(n), cuts: [], x: at.map((p) => p[0]), y: at.map((p) => p[1]) } satisfies FaceTrack) : null;
  });
  const shots = async () => { const f = await now(); return playerShots(f.film, f, f.wide).filter((s) => s.section); };
  return { raw, db, id, now, sent, machine, shots, ask: async () => askFaces(db, async (m) => { sent.push(m); }, "u1", id, await now()), find: (there = true) => runFilmFaces({ DB: db }, "u1", id, machine(there)) };
}
const at = (m: DrawnMark, t: number): [number, number] => { const i = Math.min(m.path.length / 3 - 1, Math.round((t - m.at) * m.fps)); return [m.path[i * 3], m.path[i * 3 + 1]]; };
const near = (a: number, b: number, by: number, why: string) => assert.ok(Math.abs(a - b) <= by, `${why}: ${a} and ${b}`);

test("ACCEPTANCE: a ring round a face is looked for without Face Lock, comes up on its word, and goes where the face goes in a picture that is moving too", async () => {
  const f = await film(`[circle: his face | "Nine o’clock" | on "nobody"]`);
  assert.equal((await f.shots())[0].ring, "waiting");
  assert.equal(await f.ask(), true, "the face is asked for");
  await f.find();
  const s = (await f.shots())[0], m = s.marks![0], view = s.clip!.view!;
  assert.equal(s.ring, undefined);
  assert.equal(s.faces, undefined, "nothing about how it is framed changes");
  assert.ok(m.at > 1 && m.at < s.dur - 1 && m.till === s.dur, `on its word: ${m.at}`);
  assert.ok(view.push > 0, "the picture is pushed in on, or this tests nothing");
  for (const t of [m.at, (m.at + s.dur) / 2, s.dur - 0.3]) {
    /* Where the page's own framing puts the point between the eyes. */
    const [l, top, r, b] = reelView(view.box, 1920 / 1080, 16 / 9, t / s.dur, view.push), [x, y] = walks(s.clip!.fromS + t), tall = 0.3 / (b - top), got = at(m, t);
    near(got[0], ((x - l) / (r - l)) * 960, 4, `across at ${t}`);
    near(got[1], ((y - top) / (b - top) + tall * 0.05) * 540, 4, `down at ${t}`);
  }
  assert.ok(at(m, s.dur - 0.3)[0] - at(m, m.at)[0] > 20, "it moved with him");
});

test("in a face held still the ring is still, and on a stopped one it is where he stopped", async () => {
  const f = await film(`[face lock]\n[circle: the face]\n\nThat was the last time.\n[freeze]\n[arrow: the face | "Him"]`);
  await f.find(); await f.find();
  const [a, b] = await f.shots(), hold = a.clip!.view!.hold!;
  assert.ok(hold, "he is held");
  const s0 = a.clip!.fromS + 1, h = holdAt(hold, s0), want = ((walks(s0)[0] - h[0]) / (h[2] - h[0])) * 960;
  near(at(a.marks![0], 1)[0], want, 3, "on the held face");
  assert.ok(Math.abs(at(a.marks![0], 1)[0] - at(a.marks![0], 4)[0]) < 3, "and it stays there");
  assert.ok(b.clip!.view!.drain, "stopped");
  const m = b.marks![0];
  assert.equal(m.shape, "arrow");
  const [l, , r] = b.clip!.view!.box, x0 = ((walks(b.clip!.fromS)[0] - l) / (r - l)) * 960;
  near(m.path[0], x0, 6, "where he stopped");
  /* Only the push moves it: about the middle, a tenth closer by the end. */
  near(at(m, m.till)[0], 480 + (m.path[0] - 480) * (1 + b.clip!.view!.push), 3, "and it goes nowhere he didn’t");
});

test("a place is the thing that is there: pushed in on, or jumped in on, the ring goes with it", async () => {
  const f = await film(`[circle: 80 20 10 | on "nine" | stays]\n[closer: "word"]`), s = (await f.shots())[0], m = s.marks![0], v = s.clip!.view!;
  assert.equal(await f.ask(), false, "no face to look for");
  const jump = v.closer![0] * s.dur;
  for (const t of [m.at, jump + 0.2, s.dur - 0.1]) {
    const [l, top, r, b] = reelView(v.box, 16 / 9, 16 / 9, t / s.dur, v.push, v.closer);
    near(at(m, t)[0], ((0.8 - l) / (r - l)) * 960, 3, `across at ${t}`);
    near(at(m, t)[1], ((0.2 - top) / (b - top)) * 540, 3, `down at ${t}`);
  }
  /* And larger by as much as the picture is. */
  const wide = (t: number) => { const xs = [...markSvg([m], t, "x").matchAll(/[ML]([\d.]+) /g)].map((k) => Number(k[1])); return Math.max(...xs) - Math.min(...xs); };
  assert.ok(wide(s.dur - 0.1) / wide(jump - 0.1) > 1.12, `${wide(jump - 0.1)} to ${wide(s.dur - 0.1)}`);
  near(wide(m.at + 1), 96, 12, "a tenth of the screen across");
});

test("no face there: no ring, and the shot's page says so", async () => {
  const f = await film("[circle: the face]");
  const page = async () => overBlock("p", "s1:0", overAt(await f.now(), { section: "s1", i: 0 }, undefined, (await f.shots())[0])!);
  assert.ok((await page()).includes(MARK_WAITS.waiting));
  await f.find(false);
  const s = (await f.shots())[0];
  assert.deepEqual([s.marks, s.ring], [undefined, "none"]);
  assert.ok((await page()).includes(MARK_WAITS.none));
});

test("ACCEPTANCE: the file has the same picture the page has, at the same moments", async () => {
  const f = await film(`[arrow: 30 70 | "Here & <there>"]`), s = (await f.shots())[0], plan = filmRenderPlan([s], {}, undefined);
  assert.deepEqual(plan.cuts[0].marks, s.marks);
  const theirs = new Function("__name", `return (${plan.markSvg})`)((x: unknown) => x) as typeof markSvg;
  for (const t of [0, 0.2, 0.5, 3]) assert.equal(theirs(s.marks!, t, plan.markFont!), markSvg(s.marks!, t, plan.markFont!));
  const svg = markSvg(s.marks!, 2, plan.markFont!);
  assert.match(svg, />Here &amp; &lt;there&gt;</);
  assert.equal(markSvg(s.marks!, s.dur + 1, ""), "", "gone with its shot");
  assert.ok(!markSvg.toString().includes("`"), "it goes in the page's script, which is a template");
  const mjs = readFileSync("container/render.mjs", "utf8");
  assert.match(mjs, /markSvg\(marks, f \/ 30, plan\.markFont/);
  assert.equal(filmRenderPlan([{ ...s, marks: undefined }], {}, undefined).markSvg, undefined, "sent only when there is one");
});

test("drawn on, then whole, with its words after it, and all of it on the picture wherever the thing is", () => {
  const o: MarkedOn = { dur: 6, box: [0, 0, 1, 1], push: 0, closer: [], from: 0, rate: 1 };
  for (const shape of ["circle", "arrow"] as const) for (const place of [[4, 6], [96, 5], [50, 50], [5, 95], [95, 95], [50, 50, 80]]) {
    const m = drawnMark({ shape, at: place, text: "A few words that take two lines" }, 1, o)!, line = (t: number) => /<path d="([^"]*)"/.exec(markSvg([m], t, "x"))![1];
    assert.equal(markSvg([m], 0.9, "x"), "");
    assert.ok(line(1.1) !== line(1.3) && line(1.3) !== line(2) && line(2) === line(3), "drawn on, and then done");
    assert.ok(!/<text/.test(markSvg([m], 1.1, "x")) && /<text/.test(markSvg([m], 2, "x")), "its words after it");
    const [, x, y, w, h] = /<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="(\d+)"/.exec(markSvg([m], 3, "x"))!.map(Number);
    assert.ok(x >= 20 && y >= 20 && x + w <= 940 && y + h <= 476, `${shape} at ${place}: ${x} ${y} ${w} ${h}`);
  }
  assert.equal(drawnMark({ shape: "circle", at: [50, 50] }, 0, o)!.path.length, 3, "one that stays put is one place");
});

test("the script says it and reads it back, and what is wrong with one is said", async () => {
  const f = await film(`[circle: the face | "Nine o’clock" | on "nine"]\n[arrow: 62 40 | "The date"]\n[circle: 20 30 12]`), said = filmScript(await f.now());
  assert.match(said, /\[circle: the face \| "Nine o’clock" \| on "nine"\]\n\[arrow: 62 40 \| "The date"\]\n\[circle: 20 30 12\]/);
  assert.equal((await seeSwap(f.db, f.id, said, "One"))!.changes, false);
  const sees = (await seeSwap(f.db, f.id, said.replace(/\n\[circle: the face[^\]]*\]\n\[arrow[^\]]*\]/, ""), "One"))!;
  assert.equal(sees.changes, true);
  const wrong = (t: string) => cuesIn(`He walked in.\n[clip: Him | ${v("him")} | 0:05-0:15 | A | free]\n${t}`).problems.join();
  assert.match(wrong("[circle: over there]"), /needs to say where/);
  assert.match(wrong("[arrow: 120 40]"), /is off the picture/);
  assert.match(wrong(`[arrow: 20 40 | "${"x".repeat(80)}"]`), /more beside it than can be read/);
  assert.match(wrong("[arrow: 1 1]\n".repeat(4)), /more than 3 rings, arrows and labels/);
  assert.throws(() => scriptToFilm({ title: "T", script: `He walked in.\n[clip: Him | ${v("him")} | 0:05-0:15 | A | free]\n[circle: the face | on "never"]` }), /“never” isn’t in the words above/);
  for (const bad of [null, {}, { shape: "square", at: "face" }, { shape: "circle", at: [1] }, { shape: "circle", at: [1, 2, 99] }, { shape: "circle", at: "face", more: 1 }, { shape: "arrow", at: [1, "2"] }]) assert.equal(markOf(bad), null, JSON.stringify(bad));
});

test("the shot's page puts one where the press was, and takes it off", async () => {
  const f = await film(""), ref = { section: "s1", i: 0 }, press = async (ask: Partial<Parameters<typeof changeOver>[4]>) => changeOver(f.db, { id: f.id, title: "One" }, (await getFilmPlan(f.db, f.id))!, ref, { does: "", text: "", on: "", k: 0, ...ask }), has = async () => (await f.now()).film.sections[0].blocks[0].own?.over?.marks;
  assert.equal(await press({ does: "circle", place: [61.7, 22, 12], text: "This", on: "nine" }), null);
  assert.equal(await press({ does: "arrow", place: [10, 20, 12] }), null);
  assert.equal(await press({ does: "face" }), null);
  assert.deepEqual(await has(), [{ shape: "circle", at: [62, 22, 12], text: "This", on: "nine" }, { shape: "arrow", at: [10, 20] }, { shape: "circle", at: "face" }]);
  assert.equal(await press({ does: "circle", place: [1, 1, 5] }), "many");
  assert.equal(await press({ does: "mark-off", k: 1 }), null);
  assert.equal((await has())!.length, 2);
  assert.equal(await press({ does: "arrow", text: "x".repeat(80) }), "beside");
  const html = overBlock("p", "s1:0", overAt(await f.now(), ref, undefined, (await f.shots())[0])!);
  assert.match(html, /Ring round a place in it saying “This”/);
  assert.match(html, /data-from="5" data-dur="[\d.]+" data-len="[\d.]+" data-box="0 0 1 1"/);
});

test("LIGHT ACROSS A CUT (decision 129): over the end of one shot and the start of the next, brightest at the cut, and nowhere else", async () => {
  const f = await film("[light sweep]", "It was winter for a long time after that.\n\n"), [a, b] = await f.shots(), bright = (m: DrawnMark[] | undefined, t: number) => Number(/fill-opacity="([\d.]+)"/.exec(markSvg(m ?? [], t, "x"))?.[1] ?? 0);
  assert.deepEqual([a.marks!.length, b.marks!.length], [1, 1]);
  assert.equal(bright(a.marks, a.dur - 0.3), 0);
  assert.ok(bright(a.marks, a.dur - 0.15) < bright(a.marks, a.dur - 0.02) && bright(a.marks, a.dur - 0.01) > 0.12 && Math.abs(bright(a.marks, a.dur - 0.001) - bright(b.marks, 0)) < 0.01, "it carries over the cut");
  assert.ok(bright(b.marks, 0.2) < bright(b.marks, 0.02) && bright(b.marks, 0.4) === 0);
  assert.match(filmScript(await f.now()), /\n\[light sweep\]/);
  const ref = { section: "s1", i: 1 }, press = async (does: string) => changeOver(f.db, { id: f.id, title: "One" }, (await getFilmPlan(f.db, f.id))!, ref, { does, text: "", on: "", k: 0 });
  await press("sweep-off");
  assert.ok((await f.shots()).every((s) => !s.marks));
  await press("sweep");
  assert.equal((await f.shots())[1].marks!.length, 1);
  const first = await film("[light sweep]");
  assert.ok(!(await first.shots())[0].marks, "nothing to come across from at the start of a film");
});

test("a ring is round the head and not across half the picture, and an arrow stops beside it", () => {
  const face = { from: 0, till: 6, at: 1, track: { w: 1920, h: 1080, fps: 15, from: 0, held: 1, turned: 0, tall: 0.45, sure: "1".repeat(90), cuts: [], x: Array(90).fill(0.4), y: Array(90).fill(0.42) } }, o: MarkedOn = { dur: 5, box: [0, 0, 1, 1], push: 0, closer: [], from: 0, rate: 1, face };
  const ring = drawnMark({ shape: "circle", at: "face" }, 0, o)!, top = ring.path[1] - ring.ry, tall = 0.45 * 540;
  assert.ok(top > 20 && ring.ry * 2 > tall * 1.2 && ring.ry * 2 < tall * 1.6, `${top}, ${ring.ry * 2} round ${tall}`);
  const arrow = drawnMark({ shape: "arrow", at: "face" }, 0, o)!;
  assert.ok(arrow.rx < tall * 0.5 && arrow.rx > tall * 0.35);
});
