/**
 * THE RANT BECOMES THE MUSIC (src/film-rant.ts, decision 259). In the person's
 * terms: I put three words under a clip of him shouting, and what he says turns
 * into a beat that carries on under what I say about him, and stops dead. It
 * is the same on the page and in the file, and if it can't be made my video
 * still comes out.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { addFilmClip } from "../src/film-clips.ts";
import { cuesIn } from "../src/film-cues.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { joinPlan, partPlan } from "../src/film-parts.ts";
import { type PlayShot, shotsNow } from "../src/film-player.ts";
import { changeOver, overAt } from "../src/film-over-change.ts";
import { rantsIn, rantsLeft, rantsOf, runRants, withRants } from "../src/film-rant.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { filmScript } from "../src/film-write.ts";
import { getProject } from "../src/projects.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = "https://www.youtube.com/watch?v=abcdefghijk";
const shot = (section: string, startS: number, dur: number, more: Partial<PlayShot> = {}): PlayShot => ({ section, shot: startS, startS, dur, what: "", sound: { mode: "vo", text: "A line." }, clip: null, ...more }) as never;
const rant = (section: string, startS: number, dur: number, heard?: PlayShot["heard"]): PlayShot => shot(section, startS, dur, { sound: { mode: "sync", text: "Words" } as never, clip: { src: "/media/u/u1/him.mp4#t=3", durS: dur, fromS: 3, sound: true, rant: true } as never, ...(heard ? { heard } : {}) });

test("it starts while they are going, runs to the end of the section, and everything else the video plays is out of its way", () => {
  const s = withRants([shot("a", 0, 4, { music: "up" }), rant("b", 4, 9), shot("b", 13, 5), shot("b", 18, 4, { dead: 3 }), shot("c", 22, 5)]);
  const r = s[1]!.rant!;
  assert.deepEqual([r.at, r.dur, r.ask.key, r.ask.from, r.ask.to], [4, 17, "u/u1/him.mp4", 3, 12], "to where the last shot's sound goes, not past it");
  assert.ok(r.ask.starts > 2 && r.ask.starts < r.ask.ends - 2);
  assert.deepEqual(r.ask.talk, [[0, 9], [9, 14], [14, 17]], "low under each of them");
  assert.deepEqual(s.map((x) => x.music), ["up", "none", "none", "none", undefined]);
  assert.equal(r.src, null);
  assert.deepEqual(rantsIn(s), [], "not made yet, so an export lays nothing");
});

test("a line with the sound out stops it dead, another rant takes over, and one too short isn't made into anything", () => {
  const out = withRants([rant("a", 0, 6), shot("a", 6, 4), shot("a", 10, 3, { music: "out" }), shot("a", 13, 4)]);
  assert.deepEqual([out[0]!.rant!.dur, out[2]!.music, out[3]!.music], [10, "out", undefined]);
  const two = withRants([rant("a", 0, 6), shot("a", 6, 4), rant("a", 10, 6), shot("a", 16, 4)]);
  assert.deepEqual([two[0]!.rant!.dur, two[2]!.rant!.at, two[2]!.rant!.dur], [10, 10, 10]);
  assert.equal(withRants([rant("a", 0, 2)])[0]!.rant, undefined);
  const long = withRants([rant("a", 0, 10), ...Array.from({ length: 20 }, (_, i) => shot("a", 10 + i * 10, 10))]);
  assert.ok(long[0]!.rant!.dur <= 90, "it doesn't go on for ever");
});

test("it is known by what it was made from: a line that gets longer makes it again, and nothing else does", () => {
  const mark = (d: number, title = ""): string => withRants([rant("a", 0, 6), shot("a", 6, d, { what: title })])[0]!.rant!.mark;
  assert.equal(mark(4), mark(4, "another picture"));
  assert.notEqual(mark(4), mark(5));
});

test("the three words, on the clip's line or under it; and it says so when nobody is heard above it", () => {
  const under = cuesIn(`"Him."\n[clip: Him | ${V} | 0:03-0:12 | A | free | own sound]\n[becomes the music]`), on = cuesIn(`"Him."\n[clip: Him | ${V} | 0:03-0:12 | A | free | own sound | becomes the music]`);
  for (const g of [under, on]) assert.deepEqual([g.problems, g.parts[0]!.cues[0]!.link!.look?.rant], [[], true]);
  assert.match(cuesIn(`He drives.\n[clip: A road | ${V} | 0:03-0:12 | A | free]\n[becomes the music]`).problems.join(), /needs somebody talking above it/);
});

async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Him", script: `# One\n\nHe starts.\n\n"They will ruin you. They will ruin you and they will laugh."\n[clip: Him | ${V} | 0:03-0:12 | A | free | own sound]\n\nNobody asked him.\n\n# Two\n\nThat is that.` });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  await addFilmClip(db, { projectId: id, ref: { section: "s1", i: 1 }, key: "u/u1/him.mp4", mime: "video/mp4", durMs: 60_000, startMs: 3000, ownSound: true, stock: { credit: "A", url: V, licence: "free" } } as unknown as Parameters<typeof addFilmClip>[1]);
  raw.prepare("UPDATE film_clips SET own_sound = 1").run();
  const project = (await getProject(db, id, "u1"))!, at = { section: "s1", i: 1 };
  const press = async (does: string) => changeOver(db, project, (await getFilmPlan(db, id))!, at, { does, text: "", on: "", k: 0 });
  /* What the shot's own page says of it. */
  const says = async () => { const n = await now(); return overAt(n, at, undefined, shotsNow(n).find((s) => s.clip?.sound))!.heard!.rant; };
  return { raw, db, id, now, says, press, at, shots: async () => shotsNow(await now()), script: async () => filmScript(await now()) };
}
const bucket = () => { const kept = new Map<string, number>(); return { kept, MEDIA: { put: async (k: string, v: ArrayBuffer) => void kept.set(k, v.byteLength) } as unknown as R2Bucket }; };

test("ACCEPTANCE: one press on the shot, it is made once, the page and the file both play it, and a second press takes it off", async () => {
  const w = await world(), before = await w.script();
  assert.equal((await w.says()), "off");
  await w.press("rant");
  assert.match(await w.script(), /becomes the music \| own sound/);
  assert.equal((await w.says()), "making");
  const b = bucket(), made: number[] = [], make = async (_: unknown, seed: number) => { made.push(seed); return new ArrayBuffer(4000); };
  const run = () => runRants({ DB: w.db, MEDIA: b.MEDIA }, { userId: "u1", projectId: w.id }, w.shots, make);
  assert.deepEqual(await run(), { made: 1, failed: 0 });
  assert.deepEqual(await run(), { made: 0, failed: 0 }, "and not made twice");
  const [key] = [...b.kept.keys()], on = (await w.shots()).find((s) => s.rant)!;
  assert.ok(key!.startsWith(`u/u1/films/${w.id}/rants/`));
  assert.equal(on.rant!.src, `/media/${key}`);
  assert.equal((await w.says()), "on");
  assert.deepEqual(rantsIn(await w.shots()), [{ key, at: on.rant!.at, dur: on.rant!.dur }]);
  await w.press("rant-off");
  assert.equal(await w.script(), before);
  assert.deepEqual(rantsIn(await w.shots()), []);
});

test("one that can't be made is tried three times with a wait between, then left alone", async () => {
  const w = await world();
  await w.press("rant");
  let at = 1_000_000;
  const go = () => runRants({ DB: w.db, MEDIA: bucket().MEDIA }, { userId: "u1", projectId: w.id }, w.shots, async () => { throw new Error("there isn't enough of it"); }, () => at);
  assert.deepEqual(await go(), { made: 0, failed: 1 });
  assert.deepEqual(await go(), { made: 0, failed: 0 }, "not straight away");
  for (let i = 0; i < 4; i++) { at += 6 * 60_000; await go(); }
  assert.equal((await rantsOf(w.db, w.id)).failed.values().next().value!.tries, 3);
  assert.equal(rantsLeft(await w.shots(), await rantsOf(w.db, w.id), at + 1e9).length, 0);
});

test("the export has it where it goes, and a video made in parts has it whole once", async () => {
  const w = await world();
  await w.press("rant");
  await runRants({ DB: w.db, MEDIA: bucket().MEDIA }, { userId: "u1", projectId: w.id }, w.shots, async () => new ArrayBuffer(4000));
  const shots = await w.shots(), plan = filmRenderPlan(shots, {} as never);
  const p = "problem" in plan ? null : plan;
  assert.equal(p?.rants?.length, 1, JSON.stringify(plan).slice(0, 300));
  assert.equal(p!.rants![0]!.at, shots.find((s) => s.rant)!.rant!.at);
  const end = p!.rants![0]!.at + p!.rants![0]!.dur;
  assert.ok(!("rants" in partPlan(p!, { from: 0, till: p!.cuts.length - 1 })), "the pictures are made without it");
  const joined = joinPlan(p!, 0, p!.cuts.length - 1).rants!;
  assert.deepEqual([joined.length, joined[0]!.at, joined[0]!.at + joined[0]!.dur], [1, p!.rants![0]!.at, end], "and joining them lays it once");
});

test("the sound itself: nothing before it comes up, quieter under somebody talking, and silent at the last sample", { skip: !python() }, () => {
  const dir = mkdtempSync("/tmp/rant-test-");
  try {
    /* Somebody shouting, near enough: bursts of a voice's buzz with a hiss at the front of each. */
    execFileSync("python3", ["-I", "-c", `
import numpy as np, wave
SR=48000; r=np.random.default_rng(1); x=np.zeros(SR*9)
for k in range(24):
    a=int(SR*(0.2+k*0.35)); n=int(SR*0.2); t=np.arange(n)/SR
    v=sum(np.sin(2*np.pi*120*h*t)/h for h in range(1,12))*np.exp(-t*9)
    v[:900]+=r.normal(0,1,900)*.8
    x[a:a+n]+=v
x=x/np.abs(x).max()*.8
w=wave.open("${dir}/him.wav","wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32767).astype("<i2").tobytes()); w.close()`]);
    writeFileSync(`${dir}/ask.json`, JSON.stringify({ clip: `${dir}/him.wav`, from: 0, to: 9, long: 24, starts: 4, ends: 9, talk: [[0, 9], [14, 19]], seed: 7 }));
    const said = JSON.parse(execFileSync("python3", ["container/rant.py", `${dir}/ask.json`, `${dir}/out.f32`], { encoding: "utf8" }));
    assert.ok(said.ok && said.bpm > 60 && said.bpm < 190, JSON.stringify(said));
    const raw = readFileSync(`${dir}/out.f32`), f = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4), rms = (a: number, b: number) => Math.sqrt(f.slice(a * 96000, b * 96000).reduce((n, v) => n + v * v, 0) / ((b - a) * 96000));
    assert.ok(Math.abs(f.length / 96000 - 24) < 0.01);
    assert.ok(rms(0, 3.5) < 0.001, "nothing before it comes up");
    assert.ok(rms(10, 13.5) > 1.6 * rms(15, 18.5) && rms(15, 18.5) > 0.005, `${rms(10, 13.5)} against ${rms(15, 18.5)}`);
    assert.ok(Math.abs(f[f.length - 1]!) < 0.001 && f.every((v) => Math.abs(v) <= 1));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
function python(): boolean { try { execFileSync("python3", ["-c", "import numpy"], { stdio: "ignore" }); execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; } }

test("the machine has what makes it, and lays it", () => {
  const r = readFileSync("container/render.mjs", "utf8");
  assert.ok(readFileSync("container/Dockerfile", "utf8").includes("COPY rant.py ."));
  assert.match(r, /path === "\/rant"/);
});
