/**
 * FACE LOCK ON A FILM (decision 114).
 *
 * Acceptance in the person's terms: [face lock] under two lines in a row puts
 * everybody's eyes on one point across all of their clips; the clips are the
 * same clips, so turning it on or off by the script or by the button brings
 * nothing in again; and a clip with no face in it plays as it was shot.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import type { FaceTrack } from "../src/face-lock.ts";
import { holdAt } from "../src/face-lock.ts";
import { swapSays } from "../src/connect-tools.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { cuesIn } from "../src/film-cues.ts";
import { askFaces, facesToFind, runFilmFaces, type AskFace } from "../src/film-faces.ts";
import { playerShots, type ReelLook } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan, setClipFace } from "../src/film-store.ts";
import { putBack, scriptsBefore, seeSwap, swapIn } from "../src/film-swap-store.ts";
import { filmPulse } from "../src/film-touched.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import type { JobMessage } from "../src/queue.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`;
const SCRIPT = `# Ten years

He said it when he started, and he said it again when it was nearly over and nobody was listening.
[clip: Him at a desk | ${v("early")} | 0:10-0:20 | A | free]
[then: Him on a stage | ${v("middle")} | 0:30-0:40 | B | free]
[face lock]

By then it was a different man saying it.
[clip: Him at a window | ${v("late")} | 0:05-0:15 | C | free]
[face lock]

The street outside was the same.
[clip: The street | ${v("street")} | 0:05-0:15 | D | free]`;

const EYES: Record<string, [number, number]> = { early: [0.35, 0.35], middle: [0.6, 0.42], late: [0.48, 0.3], street: [0.5, 0.5] };
async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Ten years", script });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const bring = async () => { const n = await now(), all = wantedOf(n.film, n.finds, n.clips); for (const w of all) await addFilmClip(db, { projectId: id, ref: w.ref, key: `${/v=([a-z]+)/.exec(w.find.url)![1]}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: "x", url: w.find.url, licence: "free", note: "" }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.look ? { look: w.find.look } : {}) }); return all.length; };
  const came = await bring(), sent: JobMessage[] = [], asked: Array<{ key: string; from: number; for: number }> = [];
  const machine = (none: string[] = []): AskFace => async (key, _on, spans) => spans.map((s) => {
    asked.push({ key, ...s });
    const [x, y] = EYES[key.replace(".mp4", "")], n = Math.round(s.for * 15);
    return none.includes(key) ? null : ({ w: 1280, h: 720, fps: 15, from: s.from, held: 1, turned: 5, tall: 0.4, sure: "1".repeat(n), cuts: [], x: Array.from({ length: n }, (_, i) => x + 0.02 * Math.sin(i / 9)), y: Array.from({ length: n }, () => y) } satisfies FaceTrack);
  });
  const shots = async () => { const n = await now(); return playerShots(n.film, n, n.wide).filter((s) => s.section); };
  return { raw, db, id, now, came, bring, sent, asked, machine, shots, ask: async () => askFaces(db, async (m) => { sent.push(m); }, "u1", id, await now()), run: (m = machine()) => runFilmFaces({ DB: db }, "u1", id, m) };
}
/** Where the eyes are on the screen, for what is on it `s` seconds into its file. */
const onScreen = (look: ReelLook | undefined, key: string, s: number, spanFrom: number): [number, number] => {
  const [l, t, r, b] = holdAt(look!.hold!, s), i = Math.round((s - spanFrom) * 15), [x, y] = EYES[key];
  return [(x + 0.02 * Math.sin(i / 9) - l) / (r - l), (y - t) / (b - t)];
};
const looks = async (f: Awaited<ReturnType<typeof film>>) => { const [a, b, c] = await f.shots(); return [...a.montage!.cuts.map((k) => k.view), b.clip!.view, c.clip!.view]; };

test("ACCEPTANCE: two lines marked in a row put everybody's eyes on one point, and the line after them is left alone", async () => {
  const f = await film();
  assert.equal(f.came, 4);
  assert.deepEqual((await f.shots()).map((s) => s.faces ?? null), [["waiting", "waiting"], ["waiting"], null], "marked, and nothing found yet");
  assert.ok((await looks(f)).every((l) => !l?.hold), "it plays as it was shot until they are");
  assert.equal(await f.ask(), true);
  assert.equal(f.sent[0].type, "film-faces");
  assert.equal(await f.ask(), false, "one job at a time");
  const pulse = await filmPulse(f.db, f.id);
  assert.deepEqual(await f.run(), { done: 3, left: 0 });
  assert.notEqual(await filmPulse(f.db, f.id), pulse, "an open page is told");
  assert.deepEqual(f.asked.map((a) => a.key), ["early.mp4", "middle.mp4", "late.mp4"], "the street isn't looked at");
  const l = await looks(f), at = (k: number, key: string, s: number) => onScreen(l[k], key, s, f.asked[k].from), all = [at(0, "early", 10, ), at(0, "early", 11.5), at(1, "middle", 31), at(2, "late", 5.2), at(2, "late", 6.4)];
  for (const p of all) assert.ok(Math.hypot(p[0] - all[0][0], p[1] - all[0][1]) < 0.006, JSON.stringify(all));
  assert.equal(l[3]?.hold, undefined);
  assert.deepEqual((await f.shots()).map((s) => s.faces ?? null), [["on", "on"], ["on"], null]);
  assert.equal(facesToFind((await f.now()).film, (await f.now()).clips, (await f.now()).finds).length, 0, "and they aren't looked for again");
});

test("it is in the script the film writes, and that script changes nothing", async () => {
  const f = await film(), n = await f.now(), text = filmScript(n);
  assert.equal(text.match(/face lock/g)?.length, 3, text);
  assert.equal((await seeSwap(f.db, f.id, text, "Ten years"))!.changes, false);
});

test("taken out of the script and put back in, the clips are the same clips", async () => {
  const f = await film();
  await f.run();
  const ids = async () => (await f.now()).clips.map((c) => c.key).sort(), before = await ids(), text = filmScript(await f.now()), without = text.replaceAll(" | face lock", "");
  const seen = (await seeSwap(f.db, f.id, without, "Ten years"))!;
  assert.match(swapSays(seen), /0 new clips are linked/);
  assert.match(swapSays(seen), /Face Lock goes off/);
  await swapIn(f.db, f.id, without, "Ten years");
  assert.ok((await looks(f)).every((l) => !l?.hold));
  assert.deepEqual((await f.shots()).map((s) => s.faces ?? null), [null, null, null]);
  assert.equal(await f.bring(), 0, "nothing to bring in again");
  await swapIn(f.db, f.id, text, "Ten years", Date.now() + 5);
  assert.deepEqual(await ids(), before);
  assert.deepEqual((await f.shots()).map((s) => s.faces ?? null), [["on", "on"], ["on"], null], "and their faces are still known");
  await putBack(f.db, f.id, (await scriptsBefore(f.db, f.id))[0].id, Date.now() + 9);
  assert.deepEqual((await f.shots()).map((s) => s.faces ?? null), [null, null, null], "put back, it is off again");
});

test("the button does what the script does, for every clip under the line", async () => {
  const f = await film(), plan = (await getFilmPlan(f.db, f.id))!, sec = plan.sections[0].id;
  await f.run();
  await setClipFace(f.db, f.id, plan, { section: sec, i: 0 }, false);
  assert.deepEqual((await f.shots()).map((s) => s.faces ?? null), [null, ["on"], null]);
  assert.equal(filmScript(await f.now()).match(/face lock/g)?.length, 1);
  await setClipFace(f.db, f.id, plan, { section: sec, i: 0 }, true);
  await setClipFace(f.db, f.id, plan, { section: sec, i: 2 }, true);
  assert.deepEqual((await f.shots()).map((s) => s.faces ?? null), [["on", "on"], ["on"], ["waiting"]]);
  assert.equal(await f.bring(), 0);
});

test("a clip with no face in it plays as it was shot, and isn't asked about for ever", async () => {
  const f = await film();
  await f.run(f.machine(["middle.mp4"]));
  assert.deepEqual((await f.shots()).map((s) => s.faces ?? null), [["on", "none"], ["on"], null]);
  assert.deepEqual((await looks(f))[1]?.box, [0, 0, 1, 1], "filling the screen, as the ones either side of it do");
  assert.equal(await f.ask(), false);
  const g = await film();
  await assert.rejects(g.run(async () => { throw new Error("the machine isn't running"); }), /isn't running/);
  assert.deepEqual((await g.shots())[0].faces, ["waiting", "waiting"], "nothing kept of a machine that didn't answer");
  assert.deepEqual(await runFilmFaces({ DB: f.db }, "somebody else", f.id, f.machine()), { done: 0, left: 0 });
});

test("a script that asks for it where it can't be says so", () => {
  const p = (t: string) => cuesIn(t).problems.join(" ");
  assert.match(p("Something said. [face lock]"), /no clip above it/);
  assert.match(p(`Said. [clip: Him | ${v("a")} | on black 50 0 100 100 | face lock]`), /one part of the screen/);
  assert.match(p(`Said. [clip: Him | ${v("a")}] [freeze] [face lock]`), /stopped/);
  const c = cuesIn(`Said. [clip: Him | ${v("a")} | 0:01-0:05 | Face Lock]`).parts[0].cues[0];
  assert.deepEqual(c.link?.look, { face: true });
});

test("a clip that isn't marked ends the run: the faces after it have a point of their own", async () => {
  const mid = SCRIPT.replace("By then it was", `The street was there first.\n[clip: The street | ${v("street")} | 0:05-0:15 | D | free]\n\nBy then it was`), f = await film(mid);
  await f.run();
  const s = await f.shots(), near = s[0].montage!.cuts[0].view!, late = s[2].clip!.view!, g = await film();
  await g.run();
  const alone = late.hold!, together = (await looks(g))[2]!.hold!;
  assert.ok(near.hold && alone);
  assert.notDeepEqual(alone, together, "framed for itself, not for the two before the street");
});

test("a line that goes to another section takes its faces with it", async () => {
  const f = await film();
  await f.run();
  await swapIn(f.db, f.id, filmScript(await f.now()).replace("# Ten years", "# A decade").replace("The street outside", "# After\n\nThe street outside"), "Ten years", Date.now() + 5);
  assert.deepEqual((await f.shots()).map((s) => s.faces ?? null), [["on", "on"], ["on"], null]);
  assert.equal(await f.ask(), false);
});
