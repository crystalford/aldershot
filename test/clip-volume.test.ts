/**
 * HOW LOUD A CLIP IS (decision 252), in the person's terms: a clip where
 * somebody mutters and then shouts is brought level by its talking; I can turn
 * one clip up or down, on its block or in the script; and nothing Aldershot
 * works out by itself ever takes that back.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
// @ts-expect-error plain JavaScript, as the image runs it
import { evenChain, usualIn } from "../container/even.mjs";
import { heardFindings, type Heard } from "../src/film-check.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { ScriptError } from "../src/film-script.ts";
import { createFilmFromScript, filmNow, getFilmPlan, setClipVolume } from "../src/film-store.ts";
import { HEARD_MADE, keepSound, soundsLeft } from "../src/film-studio.ts";
import { NotYet, runSounds, type Studio } from "../src/film-studio-run.ts";
import { setWide } from "../src/film-wide.ts";
import { filmScript } from "../src/film-write.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const U = "https://archive.org/details/plow", script = (more = "") => `# One\n\n"So we go to the car wash."\n[clip: Him | ${U} | 1:00-1:05 | A | public domain | own sound${more}]\n\nThis is the line I read.\n[clip: Road | ${U} | 2:00-2:06 | A | public domain]`;
async function world(more = "") {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script: script(more) }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), sec = (await now()).film.sections[0].id;
  raw.prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, from_url, credit, licence) VALUES ('c1', ?, ?, 0, 'u/u1/him.mp4', 'video/mp4', 9000, 0, ?, 2000, 1, ?, 'A', 'public domain')").run(id, sec, Date.now(), U);
  return { raw, db, id, now, ref: { section: sec, i: 0 }, env: { DB: db, MEDIA: { get: async () => null, put: async () => undefined } } as never, shot: async () => shotsNow(await now())[0], plan: async () => (await getFilmPlan(db, id))!, turn: async (v: number) => setClipVolume(db, id, (await getFilmPlan(db, id))!, { section: sec, i: 0 }, v) };
}
const studio = (loud: Studio["loud"]): Studio => ({ voice: async () => { throw new Error("none"); }, loud });
const EVEN = { gain: 7.2, lift: 5.5 };

test("ACCEPTANCE: one that mutters and shouts is evened out in the file, and played as near to that as a page can; one that doesn't is only turned", async () => {
  const w = await world();
  await runSounds(w.env, { userId: "u1", projectId: w.id }, studio(async (s) => s.map(() => ({ lufs: -22.1, usual: -26.7, even: EVEN }))));
  const s = await w.shot(), cut = filmRenderPlan(shotsNow(await w.now())).cuts[0];
  assert.deepEqual([s.clip!.even, s.clip!.level, cut.even], [EVEN, 10.5, EVEN]);
  const p = await world();
  await runSounds(p.env, { userId: "u1", projectId: p.id }, studio(async (x) => x.map(() => ({ lufs: -22.1, usual: -22 }))));
  assert.deepEqual([(await p.shot()).clip!.even, (await p.shot()).clip!.level], [undefined, 2.6]);
});

test("one measured the old way keeps its level until it is measured again, and is asked for once; a machine that only says the average has said nothing", async () => {
  const w = await world();
  await runSounds(w.env, { userId: "u1", projectId: w.id }, studio(async (x) => x.map(() => ({ lufs: -14, usual: -14 }))));
  w.raw.prepare("UPDATE film_sounds SET made = ? WHERE part != ''").run(HEARD_MADE - 1);
  assert.equal((await w.shot()).clip!.level, -5.5);
  assert.equal(soundsLeft(await w.now(), [await w.shot()]).spans.length, 1);
  await runSounds(w.env, { userId: "u1", projectId: w.id }, studio(async () => { throw new NotYet("missing url"); }));
  assert.equal((await w.shot()).clip!.level, -5.5);
  await runSounds(w.env, { userId: "u1", projectId: w.id }, studio(async (x) => x.map(() => ({ lufs: -14, usual: -18, even: { gain: -1.5, lift: 6 } }))));
  assert.deepEqual([(await w.shot()).clip!.even, soundsLeft(await w.now(), [await w.shot()]).spans], [{ gain: -1.5, lift: 6 }, []]);
});

test("the middle of how loud it is, with the pauses left out, and never from too little", () => {
  const says = (l: number[]) => l.map((x) => `frame\nlavfi.r128.M=${x}`).join("\n"), talk = Array.from({ length: 70 }, () => -27), shout = Array.from({ length: 10 }, () => -14), pause = Array.from({ length: 200 }, () => -50);
  assert.deepEqual(usualIn(says([-70, -70, -70, ...talk, ...shout, ...pause]), -22), { usual: -27, top: -14 });
  assert.equal(usualIn(says([-20, -20, -20, -20]), -20), null);
  assert.match(evenChain(EVEN), /^volume=7\.2dB,acompressor=threshold=0\.0707\d*:ratio=4.*volume=5\.5dB,alimiter/);
});

test("I turn one clip: it is on top of what Studio sound did, in the file and the script, holds with Studio sound off, and nothing takes it back", async () => {
  const w = await world();
  await runSounds(w.env, { userId: "u1", projectId: w.id }, studio(async (x) => x.map(() => ({ lufs: -22.1, usual: -26.7, even: EVEN }))));
  assert.equal(await w.turn(4), true);
  let s = await w.shot();
  assert.deepEqual([s.clip!.volume, s.clip!.level, s.clip!.even], [4, 14.5, { gain: 7.2, lift: 9.5 }]);
  assert.match(filmScript(await w.now()), /\| own sound \| louder 4\]|\| louder 4 \| own sound\]/);
  await keepSound(w.db, w.id, { key: "u/u1/him.mp4", part: "2000-7000", lufs: -19.5, even: null });
  s = await w.shot();
  assert.equal(s.clip!.volume, 4, "measured again, his own turn is still there");
  await setWide(w.db, w.id, "studio", false);
  assert.deepEqual([(await w.shot()).clip!.level, (await w.shot()).clip!.even], [4, undefined]);
  assert.equal(await w.turn(-3), true);
  assert.deepEqual([(await w.shot()).clip!.volume, filmScript(await w.now()).includes("quieter 3")], [-3, true]);
  assert.equal(await w.turn(0), true);
  assert.deepEqual([(await w.shot()).clip!.volume, /louder|quieter/.test(filmScript(await w.now()))], [undefined, false]);
  for (const bad of [13, -25, 1.5, NaN]) assert.equal(await w.turn(bad), false, String(bad));
});

test("a script says it in words, and is told when it can't be", async () => {
  assert.equal((await (await world(" | louder 4")).shot()).clip!.volume, 4);
  assert.equal((await (await world(" | Quieter 3 dB")).shot()).clip!.volume, -3);
  await assert.rejects(world(" | louder 40"), (e) => e instanceof ScriptError && /turned further than it can be/.test(JSON.stringify(e) + e.message));
  await assert.rejects(createFilmFromScript((await world()).db, "u1", { title: "T", script: script(" | louder 4").replace(" | own sound", "") }), (e) => /isn’t heard/.test(JSON.stringify(e) + (e as Error).message));
});

test("the check says nothing of a step I asked for, and still says one I didn't", () => {
  const shot = (k: number, volume?: number): PlayShot => ({ section: "s1", shot: k + 1, startS: k * 3, dur: 3, what: "", sound: { mode: "sync", text: "Words" }, clip: { src: "/media/a", durS: 3, fromS: 0, sound: true, ...(volume ? { volume } : {}) } }) as never;
  const h: Heard = { hz: 20, said: [...Array(60).fill(-14), ...Array(60).fill(-26)], all: [...Array(60).fill(-14), ...Array(60).fill(-26)], ends: [] };
  assert.deepEqual(heardFindings([shot(0), shot(1)], h).map((f) => f.kind), ["jump"]);
  assert.deepEqual([heardFindings([shot(0), shot(1, -6)], h), heardFindings([shot(0, 3), shot(1)], h)], [[], []]);
});

test("the image has what evens a clip, and the film's sound and what runs on past a cut both use it", () => {
  const r = readFileSync("container/render.mjs", "utf8");
  assert.ok(readFileSync("container/Dockerfile", "utf8").includes("COPY even.mjs ."));
  assert.equal(r.match(/\$\{levelOf\(/g)!.length, 2);
  assert.match(r, /c\.even && Number\.isFinite\(c\.even\.gain\)/);
});
