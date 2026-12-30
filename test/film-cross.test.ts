/**
 * TWO WAYS ACROSS A CUT (decision 162): a whip pan, and in through an eye.
 *
 * Acceptance in the person's terms: I ask for it in the script, in a sentence
 * or with a press, and it is what I watched when the file comes out; when it
 * can't be done it is a plain cut and I'm told why; and it works across two
 * sections of a long film as it does inside one.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import type { FaceTrack } from "../src/face-lock.ts";
import { addFilmClip, setClipFaceTrack } from "../src/film-clips.ts";
import { CROSS_S, CROSS_SAYS, CROSS_WHY, crossAt, crossFrames, eyePath, OPEN_LEAST, type CrossKind } from "../src/film-cross.ts";
import { applyEdits, quickEdit } from "../src/film-edit.ts";
import { changeOver, overAt } from "../src/film-over-change.ts";
import { planOf } from "../src/film-parts.ts";
import { playerShots } from "../src/film-player.ts";
import { filmRenderPlan, type FilmCut, type FilmRenderPlan } from "../src/film-render.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import type { WatchFilm } from "../src/film-watch.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { CROSS_PUT, overBlock } from "../src/ui/pages/over.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const yt = (n: number) => `https://www.youtube.com/watch?v=crossing00${n}`, clip = (n: number, more = "") => `[clip: Clip ${n} | ${yt(n)} | 0:05-0:15 | A | free${more}]`;
const THREE = (cue: string, gap = "") => `# One\n\nHe walked in at nine and nobody said a word to him.\n${clip(1)}\n\n${gap}It was winter for a long time after that.\n${clip(2)}\n${cue}`;
async function film(script: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, key: `${w.find.url.slice(-1)}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: "x", url: w.find.url, licence: "x" } } as Parameters<typeof addFilmClip>[1]);
  const shots = async () => { const f = await now(); return playerShots(f.film, f, f.wide).filter((s) => s.section); };
  return { db, id, now, shots, plan: async () => { const f = await now(); return filmRenderPlan(playerShots(f.film, f, f.wide), {}); } };
}
/** A face read for twelve seconds from the clip's fifth second, whose eye is at one place and open. */
const track = (o: Partial<{ x: number; y: number; r: number; open: number; sure: string; eye: boolean }> = {}): FaceTrack => {
  const n = 15 * 14, all = <T>(v: T): T[] => Array<T>(n).fill(v);
  return { w: 1920, h: 1080, fps: 15, from: 4, held: 1, turned: 5, tall: 0.4, sure: o.sure ?? "1".repeat(n), cuts: [], x: all(0.5), y: all(0.4), ...(o.eye === false ? {} : { eye: { x: all(o.x ?? 0.55), y: all(o.y ?? 0.35), r: all(o.r ?? 0.01), open: all(o.open ?? 0.9) } }) } as FaceTrack;
};
async function looked(script: string, t: FaceTrack | null) {
  const f = await film(script), n = await f.now(), c = n.clips.find((x) => x.key === "1.mp4")!;
  await setClipFaceTrack(f.db, f.id, c.id, { from: 4, till: 18, at: 1, track: t, eye: true });
  return f;
}

test("ACCEPTANCE: a whip pan is asked for in the script; the shot before runs off and this one comes in, neither longer or shorter for it, and the script says it again", async () => {
  const f = await film(THREE("[whip pan]")), plain = await film(THREE("")), [a, b] = await f.shots();
  assert.deepEqual([a.leave, b.enter, b.cross, b.crossWhy], [{ as: "whip", s: CROSS_S.whip.out }, { as: "whip", s: CROSS_S.whip.in }, "whip", undefined]);
  assert.deepEqual((await f.shots()).map((s) => s.dur), (await plain.shots()).map((s) => s.dur));
  const cuts = (await f.plan()).cuts.filter((c) => c.clipKey);
  assert.ok(cuts[0].cross!.frames.length >= 6 && cuts[1].cross!.frames.length >= 12 && !cuts[0].cross!.next);
  assert.ok((await plain.plan()).cuts.every((c) => !c.cross));
  assert.match(filmScript(await f.now()), /\n\[whip pan\]/);
  /* Both written over the same cut: the picture is already moving, so no light goes over it. */
  const both = (await (await film(THREE("[light sweep]\n[whip pan]"))).shots())[1];
  assert.deepEqual([both.cross, both.sweep], ["whip", undefined]);
  assert.equal((await (await film(THREE("[light sweep]"))).shots())[1].sweep, true);
});
test("ACCEPTANCE: three words in brackets are read as one cue, and the next shot is inside the eye of the one before", async () => {
  const f = await looked(THREE("[through the eye]"), track()), [a, b] = await f.shots();
  assert.equal(b.crossWhy, undefined);
  assert.equal(a.leave!.as, "eye");
  assert.deepEqual([a.leave!.next!.src, a.leave!.eye!.length % 3, b.enter], ["/media/2.mp4", 0, undefined], "all of it is in the shot before, so the next starts on its first frame");
  assert.ok((await f.plan()).cuts.find((c) => c.clipKey === "1.mp4")!.cross!.next);
  assert.match(filmScript(await f.now()), /\n\[through the eye\]/);
});
test("where there is no eye to go into it is a plain cut, and says which of the reasons it is", async () => {
  const why = async (t: FaceTrack | null, cue = "[through the eye]") => (await (await looked(THREE(cue), t)).shots())[1].crossWhy;
  assert.equal((await (await film(THREE("[through the eye]"))).shots())[1].crossWhy, "waiting");
  assert.deepEqual([await why(null), await why(track({ eye: false })), await why(track({ open: OPEN_LEAST - 0.1 })), await why(track({ x: 0.995 }))], ["noeye", "noeye", "noeye", "noeye"]);
  assert.equal(await why(track({ r: 0.001 })), "small");
  /* Read for its first second and then lost: the eye is only where it last was. */
  assert.equal(await why(track({ sure: "1".repeat(15) + "0".repeat(15 * 13) })), "noeye");
  const first = await film(`# One\n\nHe walked in at nine and nobody said a word.\n${clip(1)}\n[whip pan]`);
  assert.equal((await first.shots())[0].crossWhy, "first");
  const words = await film(THREE("[through the eye]").replace(`${clip(1)}\n`, ""));
  assert.equal((await words.shots())[1].crossWhy, "apart");
  for (const [k, says] of Object.entries(CROSS_WHY)) assert.match(says, /^[A-Z].*\.$/, k);
});
test("the sum starts from the picture as it is and ends past it, and the shot after ends exactly where it belongs", () => {
  const eye = Array.from({ length: 27 }, () => [0.55, 0.35, 0.01]).flat(), near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.02, `${a} ${b}`);
  for (const [as, leaving, u] of [["whip", true, 0], ["whip", false, 1], ["eye", true, 0]] as Array<[CrossKind, boolean, number]>) { const f = crossAt(as, leaving, u, eye); near(f.ax, 1); near(f.ay, 1); near(f.bx, 0); near(f.by, 0); near(f.lit, 1); assert.ok(f.blur < 0.002, `${as} ${f.blur}`); }
  /* Neither ever shows what is beyond the picture. */
  for (let k = 0; k <= 40; k++) for (const [as, l] of [["whip", true], ["whip", false], ["eye", true]] as Array<[CrossKind, boolean]>) { const f = crossAt(as, l, k / 40, eye); if (as === "whip") assert.ok(f.bx <= 0.001 && f.ax + f.bx >= 0.999, `${as} ${l} ${k}: ${f.bx} ${f.ax + f.bx}`); }
  const end = crossAt("eye", true, 1, eye), r = end.ax * end.hole![2], cx = end.ax * end.hole![0] + end.bx, cy = end.ay * end.hole![1] + end.by;
  assert.ok(r * 0.76 > Math.hypot(0.5, (0.5 * 9) / 16), "the hole is wider than the frame, corner to corner");
  near(cx, 0.5); near(cy, 0.5); near(end.behind![0], 1);
});
test("every frame of the way is there, and the last is held over a part that comes out a frame long", () => {
  const f = crossFrames(3, { as: "whip", s: 0.2 }, undefined);
  assert.deepEqual([f[0].n, f.at(-1)!.n], [85, 92]);
  assert.deepEqual(f.map((x) => x.n), Array.from({ length: f.length }, (_, k) => 85 + k));
  const { n: _a, ...last } = f.at(-1)!, { n: _b, ...before } = f.at(-3)!;
  assert.deepEqual(last, before);
  assert.deepEqual(crossFrames(3, undefined, { as: "whip", s: 0.43 }).map((x) => x.n), Array.from({ length: 13 }, (_, k) => k));
  assert.deepEqual(crossFrames(3, undefined, undefined), []);
});
test("an eye is followed as the picture shows it: cropped in, it is somewhere else and larger", () => {
  const whole = eyePath(track(), 6, 0.5, 1, () => [0, 0, 1, 1]) as number[], half = eyePath(track(), 6, 0.5, 1, () => [0.25, 0.1, 0.75, 0.6]) as number[];
  assert.deepEqual(whole.slice(0, 3), [0.55, 0.35, 0.01]);
  assert.deepEqual(half.slice(0, 3).map((x) => Math.round(x * 1000) / 1000), [0.6, 0.5, 0.02]);
  assert.equal(eyePath(track(), 30, 0.5, 1, () => [0, 0, 1, 1]), "waiting", "a part of the clip nobody has looked at yet");
});

test("ACCEPTANCE: across two parts of a long film, the start of the next shot goes along to be seen in the eye, and isn't in the part", () => {
  const cut = (k: number, o: Partial<FilmCut> = {}): FilmCut => ({ svg: `<svg id="${k}"/>`, start_s: 0, end_s: 10, clipKey: `${k}.mp4`, clip: { over: "", from: 3, sound: true }, ...o }) as unknown as FilmCut;
  const p = { cuts: [cut(0), cut(1, { cross: { frames: [], next: true } }), cut(2, { voiceKey: "v", cross: { frames: [] } }), cut(3)], format: "mp4_1080", aspect: "16:9", durationS: 40 } as unknown as FilmRenderPlan;
  const a = planOf(p, 0, 2), b = planOf(p, 2, 4), whole = planOf(p, 0, 4), middle = planOf(p, 0, 1), whipped = planOf(p, 0, 3);
  assert.equal(a.durationS, 20);
  assert.deepEqual([a.cuts.length, a.cuts[2].peek, a.cuts[2].end_s, a.cuts[2].clip!.sound, a.cuts[2].voiceKey, a.cuts[2].cross, a.cuts[2].clipKey], [3, true, 0.5, false, undefined, undefined, "2.mp4"]);
  assert.ok([b, whole, middle, whipped].every((x) => x.cuts.every((c) => !c.peek)), "only where it is needed");
  assert.equal(p.cuts[2].end_s, 10, "and the film's own is as it was");
  const enc = readFileSync("container/render.mjs", "utf8"), at = enc.indexOf("cuts[cuts.length - 1].peek) { cuts.pop(); parts.pop(); }");
  assert.ok(at > enc.indexOf("moving across the cuts") && at < enc.indexOf('job.stage = "joining it up"'), "let go after it has been seen and before anything is joined");
  assert.match(enc, /s\.eye === true && !points \? \{ eye: true \}/, "and the machine that reads faces is told an eye is wanted");
});

test("the shot's page puts one on, says how it is, and takes it off; light over the same cut goes, and comes back in its place", async () => {
  const f = await film(THREE("[light sweep]")), plan = async () => (await getFilmPlan(f.db, f.id))!, ref = { section: (await f.shots())[1].section, i: 1 }, press = async (does: string) => changeOver(f.db, { id: f.id, title: "One" }, await plan(), ref, { does, text: "", on: "", k: 0 });
  const page = async () => { const n = await f.now(); return overBlock("p1", `${ref.section}:1`, overAt(n, ref, undefined, (await f.shots())[1])!); };
  assert.ok((await page()).includes(CROSS_PUT.whip) && (await page()).includes(CROSS_PUT.eye));
  await press("whip");
  assert.ok((await page()).includes(CROSS_SAYS.whip));
  assert.match(filmScript(await f.now()), /\[whip pan\]/); assert.ok(!/light sweep/.test(filmScript(await f.now())));
  await press("eye");
  assert.ok((await page()).includes(CROSS_WHY.waiting) && !/whip pan/.test(filmScript(await f.now())));
  await press("sweep");
  assert.ok(/light sweep/.test(filmScript(await f.now())) && !/through the eye/.test(filmScript(await f.now())));
  await press("whip"); await press("cross-off");
  assert.ok(!/whip pan|light sweep/.test(filmScript(await f.now())));
  assert.ok(!overBlock("p1", "s1:0", overAt(await f.now(), { ...ref, i: 0 }, undefined, (await f.shots())[0])!).includes(CROSS_PUT.whip), "nothing comes before the first shot");
});
test("said in the box under the film: one way across a cut, on the shot that was meant", () => {
  const w = (...t: string[]): WatchFilm => ({ asks: [], shots: t.map((x, i) => ({ k: `s1:${i}`, t: x, d: 4 })) }), f = w(`He walked in.\n${clip(1)}`, `It was winter.\n${clip(2)}\n[light sweep]`, `It was spring.\n${clip(3)}`);
  const does = (say: string, on: number) => { const e = quickEdit(say, f, on); return e && [e.do, e.shot]; };
  assert.deepEqual([does("whip pan to this", 2), does("whip pan", 2), does("go through his eye", 1), does("come in through her eyes", 2)], [["whip_pan", 2], ["whip_pan", 2], ["through_eye", 2], ["through_eye", 2]]);
  const done = applyEdits(f, [{ shot: 2, do: "whip_pan" } as never]);
  assert.match(done.script, /\[whip pan\]/); assert.ok(!/light sweep/.test(done.script));
  assert.deepEqual(applyEdits(f, [{ shot: 1, do: "whip_pan" } as never]).cant.map((c) => c.why), ["can’t be on the first shot"]);
});
