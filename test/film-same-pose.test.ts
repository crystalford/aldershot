/**
 * MATCH CUTS (decision 258), in the person's terms: two of my clips where
 * somebody is in the same pose are found; I see the two moments and play the
 * cut; I press once and one ends and the other begins on it, framed on the
 * same spot, from the files I have; and I can put it back.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { addFilmClip } from "../src/film-clips.ts";
import { apart, askPoses, cutOnMatch, framedOn, MATCH, matches, poseIn, posesIn, posesKept, POSE_FPS, runPoses, stretchOf, toPose, usedClips, type AskPose, type Pose } from "../src/film-same-pose.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { putBack, scriptsBefore } from "../src/film-swap-store.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { renderMatches } from "../src/ui/pages/film-same-pose.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

/** Somebody facing the camera, their shoulders a fifth of the frame wide round (x, y), with each wrist so many shoulder widths along and down. */
function person(l: [number, number], r: [number, number], o: { x?: number; y?: number; size?: number; sure?: number } = {}): number[] {
  const { x = 0.5, y = 0.5, size = 0.25, sure = 90 } = o, j = (dx: number, dy: number): number[] => [Math.round((x + (dx * size * 9) / 16) * 10000), Math.round((y + dy * size) * 10000), sure], half = (w: [number, number], s: number): [number, number] => [(w[0] + s) / 2, w[1] / 2 + 0.2];
  return [j(0, -0.6), j(0.1, -0.7), j(-0.1, -0.7), j(0.2, -0.65), j(-0.2, -0.65), j(0.5, 0), j(-0.5, 0), j(...half(l, 0.5)), j(...half(r, -0.5)), j(...l), j(...r), j(0.35, 1.6), j(-0.35, 1.6)].flat();
}
const WIDE = person([1.6, -0.4], [-1.6, -0.4]), UP = person([0.6, -0.9], [-0.5, 1.4]), DOWN = person([0.5, 1.4], [-0.5, 1.4]);

test("a pose is somebody clear with a hand doing something: hands down, nobody, too far off and not sure are none", () => {
  assert.ok(poseIn(WIDE, 1) && poseIn(UP, 1));
  assert.equal(poseIn(DOWN, 1), null, "everybody sits like that");
  assert.equal(poseIn(person([1.6, -0.4], [-1.6, -0.4], { size: 0.1 }), 1), null);
  assert.equal(poseIn(person([1.6, -0.4], [-1.6, -0.4], { sure: 25 }), 1), null);
  assert.equal(poseIn(null, 1), null);
  /* The same pose by somebody bigger, somewhere else in the frame, is the same pose. */
  assert.ok(apart(poseIn(WIDE, 0)!, poseIn(person([1.6, -0.4], [-1.6, -0.4], { x: 0.3, y: 0.4, size: 0.35 }), 0)!) < 0.02);
  assert.ok(apart(poseIn(WIDE, 0)!, poseIn(UP, 0)!) > MATCH * 2);
});

test("seen in one picture and not the ones beside it, it is a blur; and not across a cut in the clip", () => {
  assert.deepEqual(posesIn([DOWN, WIDE, DOWN, DOWN], [], 10).length, 0);
  assert.deepEqual(posesIn([DOWN, WIDE, WIDE, DOWN], [], 10).map((p) => p.t), [10.2, 10.4]);
  assert.deepEqual(posesIn([WIDE, WIDE, WIDE, WIDE], [2], 0).map((p) => p.t), [0, 0.6], "not the picture either side of where it changes");
});

test("the second is framed for the person to stand where the first does, and never wider than it was", () => {
  const a = poseIn(person([1.6, -0.4], [-1.6, -0.4], { x: 0.5, y: 0.5, size: 0.3 }), 0)!, b = poseIn(person([1.6, -0.4], [-1.6, -0.4], { x: 0.4, y: 0.45, size: 0.24 }), 0)!, f = framedOn(a, null, b, null)!;
  assert.ok(Math.abs(f.crop![2] - f.crop![0] - 0.8) < 0.011 && f.off < 0.02, JSON.stringify(f));
  assert.ok(Math.abs((0.4 - f.crop![0]) / 0.8 - 0.5) < 0.02, "across");
  assert.equal(framedOn(b, null, a, null)!.crop, null, "a little nearer is left as it is");
  assert.equal(framedOn(poseIn(person([1.6, -0.4], [-1.6, -0.4], { size: 0.2 }), 0)!, null, poseIn(person([1.6, -0.4], [-1.6, -0.4], { size: 0.4 }), 0)!, null), null, "twice as near can’t be made to sit there");
  const edge = framedOn(a, null, poseIn(person([1.6, -0.4], [-1.6, -0.4], { x: 0.25, size: 0.2 }), 0)!, [0.1, 0.1, 0.9, 0.9])!;
  assert.ok(edge.crop![0] >= 0.1 && edge.off > 0.05, "nearer the edge than it can be framed: inside the crop, and not as good a match");
  const inside = framedOn(a, null, b, [0.1, 0.1, 0.9, 0.9])!.crop ?? [0.1, 0.1, 0.9, 0.9];
  assert.ok(inside[0] >= 0.1 && inside[1] >= 0.1 && inside[2] <= 0.9 && inside[3] <= 0.9, "what was cropped out stays out");
});

const V = (k: string): string => `https://www.youtube.com/watch?v=${k.padEnd(11, "0")}`;
const line = (words: string, k: string, at: string, more = ""): string => `${words}\n[clip: ${k} | ${V(k)} | ${at} | A | free${more}]`;
async function film(script: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "me", { title: "T", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  /* Each file starts twenty seconds before the part the script asks for, and is a minute long. */
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, key: `u/me/${/v=([a-z]+)/.exec(w.find.url)![1]}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: 20_000, stock: { credit: "A", url: w.find.url, licence: "free", note: "" }, ...(w.cut === undefined ? {} : { cut: w.cut }) });
  return { raw, db, id, now, script: async () => filmScript(await now()), wanted: async () => { const m = await now(); return wantedOf(m.film, m.finds, m.clips); } };
}
/** Hands down all through, but for a second where they are as said, at a moment of the file. */
const machine = (when: Record<string, { at: number; as: number[] }>, asked: string[] = []): AskPose => async (key, _on, span) => {
  asked.push(key);
  const w = when[/me\/([a-z]+)/.exec(key)![1]!];
  return { cuts: [], wide: true, poses: Array.from({ length: Math.round(span.for * POSE_FPS) }, (_, i) => { const t = span.from + i / POSE_FPS; return w && Math.abs(t - w.at) <= 0.4 ? w.as : DOWN; }) };
};
const MIDDLE = "He has said the same thing in the same chair for a very long time now.";

test("ACCEPTANCE: two clips one after the other meet on the pose they share, from the files that are here, and it can be put back", async () => {
  const w = await film(`# One\n\n${line(MIDDLE, "then", "1:00-1:06")}\n\n${line(MIDDLE, "now", "2:00-2:06", " | best face")}\n\nNobody asked him to.`), asked: string[] = [], before = await w.script();
  assert.equal((await matches(usedClips(await w.now()), new Map())).length, 0, "nobody has looked yet");
  assert.deepEqual(await runPoses({ DB: w.db }, "me", w.id, machine({ then: { at: 24, as: WIDE }, now: { at: 22, as: person([1.6, -0.4], [-1.6, -0.4], { x: 0.45, size: 0.22 }) } }, asked)), { done: 2, left: 0 });
  assert.equal(asked.length, 2);
  const used = usedClips(await w.now()), ms = matches(used, await posesKept(w.db, "me", used)), [m] = ms;
  assert.equal(ms.length, 1);
  assert.ok(m!.near && Math.abs(m!.ta - 24) <= 0.4 && Math.abs(m!.tb - 22) <= 0.4);
  assert.ok(await cutOnMatch(w.db, w.id, "T", m!));
  const shots = usedClips(await w.now());
  assert.ok(Math.abs(shots[0]!.from + shots[0]!.long - m!.ta) < 0.06, "the first ends on it");
  assert.ok(Math.abs(shots[1]!.from - m!.tb) < 0.06, "and the second begins on it");
  assert.ok(shots[1]!.crop, "framed on them");
  assert.doesNotMatch(await w.script(), /best face/, "which would have started it somewhere else");
  assert.deepEqual(await w.wanted(), [], "nothing is asked for again");
  assert.match(await w.script(), /\[clip: now \| \S+ \| 2:0[12]\.?\d*-2:0\d\.?\d* \| A \| free \| crop \d+ \d+ \d+ \d+\]/);
  assert.ok(await putBack(w.db, w.id, (await scriptsBefore(w.db, w.id))[0]!.id));
  assert.equal(await w.script(), before);
});

test("ACCEPTANCE: two that are apart are brought together halfway through the first one's line, and the second stays where it was as well", async () => {
  const w = await film(`# One\n\n${line(MIDDLE, "then", "1:00-1:06")}\n\n${line(MIDDLE, "street", "0:30-0:36")}\n\n${line(MIDDLE, "now", "2:00-2:06")}`);
  await runPoses({ DB: w.db }, "me", w.id, machine({ then: { at: 24, as: UP }, now: { at: 22, as: UP } }));
  const used = usedClips(await w.now()), ms = matches(used, await posesKept(w.db, "me", used));
  assert.deepEqual(ms.map((m) => [m.near, m.a.clip.key, m.b.clip.key]), [[false, "u/me/then.mp4", "u/me/now.mp4"]]);
  assert.ok(await cutOnMatch(w.db, w.id, "T", ms[0]!));
  const after = usedClips(await w.now());
  assert.deepEqual(after.map((u) => [u.ref.i, u.k, u.of, u.clip.key]), [[0, 0, 2, "u/me/then.mp4"], [0, 1, 2, "u/me/now.mp4"], [1, 0, 1, "u/me/street.mp4"], [2, 0, 1, "u/me/now.mp4"]]);
  assert.ok(Math.abs(after[1]!.from - ms[0]!.tb) < 0.06);
  assert.deepEqual(await w.wanted(), []);
});

test("nothing is offered where there isn't enough of a clip, where it changes picture on the way, or from the same minute of one video", async () => {
  const s = (b: string) => `# One\n\n${line(MIDDLE, "then", "1:00-1:06")}\n\n${b}`, found = async (script: string, when: Parameters<typeof machine>[0], cuts: number[] = []) => { const w = await film(script), ask = machine(when); await runPoses({ DB: w.db }, "me", w.id, async (k, o, sp) => ({ ...(await ask(k, o, sp)), cuts: k.includes("then") ? cuts : [] })); const used = usedClips(await w.now()); return matches(used, await posesKept(w.db, "me", used)).filter((m) => m.near).length; };
  const two = s(line(MIDDLE, "now", "2:00-2:06"));
  assert.equal(await found(two, { then: { at: 24, as: UP }, now: { at: 22, as: UP } }), 1);
  assert.equal(await found(two, { then: { at: 15, as: UP }, now: { at: 22, as: UP } }), 0, "the first would have to start before what was gone through");
  assert.equal(await found(two, { then: { at: 24, as: UP }, now: { at: 22, as: UP } }, [35]), 0, "a cut in the middle of it");
  assert.equal(await found(two, { then: { at: 24, as: UP }, now: { at: 22, as: WIDE } }), 0);
  assert.equal(await found(s(line(MIDDLE, "then", "1:20-1:26")), { then: { at: 24, as: UP } }), 0);
});

test("looked at only when asked, once a stretch, and never for anybody else", async () => {
  const w = await film(`# One\n\n${line(MIDDLE, "then", "1:00-1:06")}\n\n${line(MIDDLE, "now", "2:00-2:06")}`), sent: unknown[] = [], used = usedClips(await w.now());
  assert.equal(toPose(used, await posesKept(w.db, "me", used)).length, 2);
  assert.ok(stretchOf(used[0]!).from === 14 && stretchOf(used[0]!).for <= 24);
  assert.equal(await askPoses(w.db, async (m) => sent.push(m), "me", w.id), true);
  assert.equal(await askPoses(w.db, async (m) => sent.push(m), "me", w.id), false);
  assert.deepEqual(await runPoses({ DB: w.db }, "her", w.id, machine({})), { done: 0, left: 0 });
  assert.deepEqual(await runPoses({ DB: w.db }, "me", w.id, async (k, o, s) => { if (k.includes("then")) throw new Error("gone"); return machine({})(k, o, s); }), { done: 1, left: 1 });
  await assert.rejects(runPoses({ DB: w.db }, "me", w.id, async () => { throw new Error("gone"); }), /gone/);
  assert.equal((await posesKept(w.db, "her", used)).size, 0);
});

test("the page shows both moments, and has one press for each thing", () => {
  const side = { n: 4, src: "/media/a.mp4", at: 12.3, box: [0.1, 0.1, 0.6, 0.6] as [number, number, number, number] }, base = { projectId: "p", of: 4, left: 0, going: false, failed: false, did: null };
  const html = renderMatches({ ...base, matches: [{ id: "x", near: true, a: side, b: { ...side, n: 5 } }] });
  assert.match(html, /Shot 4 ends here/);
  assert.match(html, /width:200%;height:200%;left:-20%;top:-20%/);
  assert.ok(html.includes("Cut on it") && html.includes("Play the cut"));
  assert.match(renderMatches({ ...base, matches: [] }), /No two of them match closely enough/);
  assert.match(renderMatches({ ...base, left: 4, matches: [] }), /Look for them/);
  assert.match(renderMatches({ ...base, did: { is: "cut", at: 30, back: "b1" }, matches: [] }), /name="back" value="b1"/);
});

test("the machine has the model and the program, and the points it sends are the ones that are read", () => {
  const docker = readFileSync("container/Dockerfile", "utf8"), py = readFileSync("container/pose.py", "utf8");
  assert.ok(docker.includes("COPY pose.py .") && /movenet-thunder\.onnx" \| sha256sum -c -/.test(docker));
  assert.match(py, /SIDE, POINTS, CUT = 256, 13, /);
  const p: Pose = poseIn(WIDE, 0)!;
  assert.equal(p.at.length, 26);
});
