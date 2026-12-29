/**
 * THE BEST FACE (decision 161).
 *
 * Acceptance in the person's terms: a clip told to be a second somewhere in a
 * video starts, instead, where they face you with their eyes open; the next
 * best is one press away for any one clip; the script says so and changes
 * nothing when it is put back; and a clip that is heard starts on its words.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { bestMoments, readSaid, wrongWith, type FaceSaid } from "../src/face-best.ts";
import type { FaceTrack } from "../src/face-lock.ts";
import { swapSays } from "../src/connect-tools.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { cuesIn } from "../src/film-cues.ts";
import { facesToFind, runFilmFaces, type AskFace } from "../src/film-faces.ts";
import { playerShots } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan, setClipBest } from "../src/film-store.ts";
import { seeSwap } from "../src/film-swap-store.ts";
import { gripOf } from "../src/film-edge.ts";
import { filmScript, partsOf } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { bestSays, BEST_NEXT, renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

/** Fifteen readings a second of somebody facing you, except where told. */
const said = (n: number, but: (i: number) => Partial<Record<keyof FaceSaid, number | null>> = () => ({})): FaceSaid => {
  const plain = { yaw: 2, lids: 0.3, pitch: 3, look: 0.01, mouth: 0.02, sharp: 6, off: 0.005 }, keys = Object.keys(plain) as Array<keyof FaceSaid>;
  return Object.fromEntries(keys.map((k) => [k, Array.from({ length: n }, (_, i) => { const o = but(i); return k in o ? o[k]! : plain[k]; })])) as unknown as FaceSaid;
};
const at = (s: FaceSaid, len: number, from = 0) => bestMoments({ fps: 15, from, said: s }, len);

test("a blink, a turned head, a head bent down, a look away, an open mouth, a blur and a hand across it are each worse than somebody looking at you", () => {
  const w = wrongWith(said(8, (i) => [{}, { lids: 0.05 }, { yaw: 35 }, { pitch: 35 }, { look: 0.2 }, { mouth: 0.15 }, { sharp: 2 }, { off: 0.08 }][i])) as number[];
  assert.ok(w.slice(1).every((x) => x > w[0] + 0.3), JSON.stringify(w));
  assert.equal(Math.max(...w), w[1], "and a blink is the worst of them");
  assert.deepEqual(wrongWith(said(2, (i) => (i ? { yaw: null, lids: null } : {})))[1], null);
});

test("eyes are judged against that person's own at their widest, and not against a number", () => {
  const narrow = at(said(90, (i) => ({ lids: i >= 40 && i < 50 ? 0.12 : 0.06 })), 0.2);
  assert.ok(narrow[0].s >= 40 / 15 && narrow[0].s < 50 / 15, JSON.stringify(narrow));
  assert.equal(narrow[0].open, 1);
  assert.deepEqual(wrongWith(said(5, () => ({ lids: 0.12 }))), wrongWith(said(5)), "somebody with narrow eyes has nothing wrong with them");
});

test("ACCEPTANCE: a stretch with a blink in the middle of it loses to a duller one without, and the choices are different moments", () => {
  const s = said(300, (i) => (i < 60 ? { lids: i % 20 >= 18 ? 0.03 : 0.3 } : { yaw: 14, lids: 0.3 })), long = at(s, 2);
  assert.ok(long[0].s * 15 >= 59.9, `past the last blink: ${JSON.stringify(long)}`);
  const short = at(s, 0.13);
  assert.ok(short[0].s < 4 && Math.round(short[0].s * 15) % 20 < 17);
  assert.equal(short.length, 5);
  for (const [k, a] of short.entries()) for (const b of short.slice(k + 1)) assert.ok(Math.abs(a.s - b.s) >= 0.59);
  assert.deepEqual(at(said(30, () => ({ yaw: null })), 0.2), [], "nobody seen, nothing chosen");
  assert.ok(at(said(30, (i) => ({ yaw: i === 5 ? null : 20 - i / 2 })), 0.2, 8)[0].s >= 8, "in seconds of the file");
  const opening = at(said(45, (i) => ({ lids: i < 20 ? 0.12 : 0.3, yaw: i < 20 ? 2 : i < 24 ? 2 : 22 })), 0.8);
  assert.ok(opening[0].s * 15 >= 19.9, `not with their eyes still opening: ${JSON.stringify(opening)}`);
  const cut = bestMoments({ fps: 15, from: 0, said: said(90, (i) => ({ yaw: i < 45 ? 14 : 2 })), cuts: [3.4] }, 1);
  assert.ok(cut.length && cut.every((m) => m.s + 1 < 3.4 || m.s >= 3.4), `none runs over a cut: ${JSON.stringify(cut)}`);
  assert.equal(readSaid({ ...said(3), lids: [1, 2] }, 3), null);
  assert.equal(readSaid({ ...said(3), lids: [1, 2, "x"] }, 3), null);
});

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`;
const SCRIPT = `# Ten years

He said it when he started, and he said it again when it was nearly over and nobody was listening.
[clip: Him at a desk | ${v("early")} | 0:10-0:11 | A | free]
[then: Him on a stage | ${v("middle")} | 0:10-0:11 | B | free]
[best face]
[face lock]

By then it was a different man saying it.
[clip: Him at a window | ${v("late")} | 0:10-0:11 | C | free]`;
/** Where in each file the eyes are open, in readings; everywhere else they are shut. */
const OPEN: Record<string, Array<[number, number]>> = { early: [[60, 200], [225, 300]], middle: [[0, 90]], late: [[0, 300]] };
async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Ten years", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n0 = await now();
  for (const w of wantedOf(n0.film, n0.finds, n0.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, key: `${/v=([a-z]+)/.exec(w.find.url)![1]}.mp4`, mime: "video/mp4", durMs: 20_000, startMs: 3000, stock: { credit: "x", url: w.find.url, licence: "y", note: "z" }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.look ? { look: w.find.look } : {}) });
  const asked: Array<{ key: string; from: number; for: number; best?: true }> = [];
  const machine = (none = false): AskFace => async (key, _on, spans) => spans.map((s) => {
    asked.push({ key, ...s });
    const n = Math.round(s.for * 15), open = OPEN[key.replace(".mp4", "")], first = Math.round(s.from * 15);
    return none ? null : { w: 1280, h: 720, fps: 15, from: s.from, held: 1, turned: 5, tall: 0.4, sure: "1".repeat(n), cuts: [], x: Array.from({ length: n }, () => 0.5), y: Array.from({ length: n }, () => 0.4), ...(s.best ? { said: said(n, (i) => ({ lids: open.some(([a, b]) => i + first >= a && i + first < b) ? 0.3 : 0.04, yaw: i + first > 220 ? 9 : 2 })) } : {}) } satisfies FaceTrack & { said?: FaceSaid };
  });
  const shots = async () => { const n = await now(); return playerShots(n.film, n, n.wide).filter((s) => s.section); };
  return { db, id, now, asked, machine, shots, run: (m = machine()) => runFilmFaces({ DB: db }, "u1", id, m), plan: async () => (await getFilmPlan(db, id))! };
}
const lids = (key: string, s: number) => OPEN[key].some(([a, b]) => s * 15 >= a - 0.01 && s * 15 < b);

test("ACCEPTANCE: each clip starts where their eyes are open, the whole of its file having been looked through; Face Lock holds them there; a clip not asked for is where it was told", async () => {
  const f = await film(), before = (await f.shots())[0];
  assert.deepEqual(before.best!.map((b) => b.of), [null, null], "being looked for");
  assert.deepEqual(before.montage!.cuts.map((c) => c.from), [3, 3], "and it plays from where it was told to until then");
  assert.deepEqual(await f.run(), { done: 2, left: 0 });
  assert.deepEqual(f.asked.map((a) => [a.key, a.from, a.for, a.best]), [["early.mp4", 0, 20, true], ["middle.mp4", 0, 20, true]]);
  const [a, b] = await f.shots(), from = a.montage!.cuts.map((c) => c.from!);
  assert.ok(lids("early", from[0]) && lids("middle", from[1]), JSON.stringify(from));
  assert.ok(!lids("early", 3), "which it wasn't where the script said");
  assert.deepEqual(a.faces, ["on", "on"]);
  assert.ok(a.best!.every((x) => x.of! > 0));
  assert.equal(b.clip!.fromS, 3);
  assert.equal(b.best, undefined);
  const n = await f.now();
  assert.equal(facesToFind(n.film, n.clips, n.finds).length, 0, "and it isn't looked for again");
  const pull = (part: string) => gripOf({ part, play: a, files: n.clips.filter((c) => c.cut !== undefined).map((c) => ({ src: "x", from: c.fromMs / 1000, durS: 20 })), dur: a.dur, heard: null, sayAt: null } as never), part = partsOf(n)[0].text;
  assert.ok(pull(part.replaceAll(" | best face", ""))?.slides?.length && !pull(part)?.slides, "its clips aren't slid by hand, since they would go straight back");
});

test("the next best of one clip, on its page and in the script; taken off, all are where they were told to be, and the clips are the same clips", async () => {
  const f = await film();
  await f.run();
  const starts = async () => (await f.shots())[0].montage!.cuts.map((c) => c.from!), first = await starts();
  assert.equal(await setClipBest(f.db, f.id, await f.plan(), { section: (await f.now()).film.sections[0].id, i: 0 }, true, Date.now(), { cut: 1, n: 2 }), true);
  assert.match(filmScript(await f.now()), /\[then:[^\]]*\| face lock \| best face 2\]/);
  assert.deepEqual(await f.run(), { done: 1, left: 0 });
  const next = await starts();
  assert.equal(next[0], first[0]);
  assert.ok(Math.abs(next[1] - first[1]) >= 0.59 && lids("middle", next[1]), JSON.stringify([first, next]));
  const n = await f.now(), text = filmScript(n), keys = n.clips.map((c) => c.id);
  assert.equal((await seeSwap(f.db, f.id, text, "Ten years"))!.changes, false, "the script it writes changes nothing");
  assert.equal((await seeSwap(f.db, f.id, text.replaceAll(/ \| best face(?: 2)?/g, ""), "Ten years"))!.changes, true);
  const swapped = (await seeSwap(f.db, f.id, text.replaceAll(/ \| best face(?: 2)?/g, ""), "Ten years"))!;
  assert.match(swapSays(swapped), /0 new clips are linked[\s\S]*its clips start where they were told to again/);
  const s0 = (await f.shots())[0], html = renderShot({ projectId: f.id, film: n.film, section: n.film.sections[0], i: 0, drawings: [], edited: false, oldTake: false, clip: n.clips.find((c) => c.cut === 1), clips: n.clips, stills: n.clips.filter((c) => c.cut !== undefined), shots: [s0] } as never);
  assert.equal(html.split(BEST_NEXT).length - 1, 2);
  assert.ok(html.includes('name="next" value="1:3"') && html.includes('name="next" value="0:2"') && html.includes(`#t=${next[1].toFixed(3)}`), "each clip on the frame it starts on, with a press for its next");
  assert.equal(await setClipBest(f.db, f.id, await f.plan(), { section: n.film.sections[0].id, i: 0 }, false), true);
  assert.deepEqual(await starts(), [3, 3]);
  assert.deepEqual((await f.now()).clips.map((c) => c.id), keys);
});

test("with no face to be found it starts where it was told to, and its page says so", async () => {
  const f = await film();
  await f.run(f.machine(true));
  const s = (await f.shots())[0];
  assert.deepEqual([s.montage!.cuts.map((c) => c.from), s.best!.map((b) => b.of)], [[3, 3], [0, 0]]);
  assert.equal(bestSays(s.best!), "No face was found, so they start where the script says.");
  assert.equal(bestSays([{ ...s.best![0], of: 3 }]), "It starts where they face you with their eyes open.");
  assert.match(bestSays([{ ...s.best![0], of: 3 }, s.best![1]]), /^They start where they face you with their eyes open\. No face was found in 1 of them, so it starts/);
  assert.match(bestSays([{ ...s.best![0], of: null }]), /being looked for/);
  const n = await f.now();
  assert.equal(facesToFind(n.film, n.clips, n.finds).length, 0, "nor is it looked for for ever");
});

test("what a script can't ask for is said: on a clip that is heard or stopped, on nothing, or a best there isn't", () => {
  const one = (cue: string) => { try { return cuesIn(`Words here.\n${cue}`) as { problems?: string[] }; } catch (e) { return { problems: [String(e)] }; } };
  const c = `[clip: Him | ${v("a")} | 0:01-0:03 | A | free`;
  assert.match(JSON.stringify(one(`${c} | own sound | best face]`)), /is heard, and that starts on their words/);
  assert.match(JSON.stringify(one(`${c} | freeze | best face]`)), /is stopped/);
  assert.match(JSON.stringify(one(`${c} | best face 9]`)), /There are 5 to choose from/);
  assert.match(JSON.stringify(one(`${c} | own sound]\n[best face]`)), /It is for a clip nobody is heard in/);
  assert.match(JSON.stringify(one("[best face]")), /has no clip above it/);
});
