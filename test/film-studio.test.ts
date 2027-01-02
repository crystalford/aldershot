/**
 * STUDIO SOUND (src/film-studio.ts, decision 247), in the person's terms: the
 * lines I recorded are cleaned up by themselves and that is what I hear; a
 * line I read far from the microphone isn't quieter than the one before it;
 * somebody in a clip isn't louder than me; what I recorded is still there; and
 * what goes out has all of it done.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { createFilmFromScript, filmNow, getFilmPlan, voiceOnShot } from "../src/film-store.ts";
import { AGAIN_MS, CLIP_LUFS, keepSound, levelFor, soundsLeft, soundsOf, STUDIO_MADE, studioKey, studioSays, TRIES, VOICE_LUFS } from "../src/film-studio.ts";
import { askSounds, NotYet, runSounds, type Studio } from "../src/film-studio-run.ts";
import { setWide, wideAsk } from "../src/film-wide.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const U = "https://archive.org/details/plow";
const SCRIPT = `# One\n\n"So we go to the car wash."\n[clip: Him | ${U} | 1:00-1:05 | A | public domain | own sound]\n\nThis is the first line I read.\n[clip: Road | ${U} | 2:00-2:06 | A | public domain]\n\nThis is the second line I read.`;
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script: SCRIPT }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), sec = (await now()).film.sections[0].id, t = Date.now();
  raw.prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, from_url) VALUES ('c1', ?, ?, 0, 'u/u1/him.mp4', 'video/mp4', 9000, 0, ?, 2000, 1, ?)").run(id, sec, t, U);
  for (const [n, k] of [[1, "a"], [2, "b"]] as const) raw.prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at, mime, in_ms, out_ms) VALUES (?, ?, ?, ?, ?, 6000, ?, 'audio/wav', 1000, 4000)").run(`t${n}`, id, sec, n, `u/u1/${k}.wav`, t + n);
  const files = new Map<string, number>(), env = { DB: db, MEDIA: { get: async () => null, put: async (k: string, b: ArrayBuffer) => void files.set(k, b.byteLength) } } as never;
  return { raw, db, id, now, files, env, shots: async () => shotsNow(await now()) };
}
const studio = (o: Partial<Studio> = {}): Studio & { asked: string[] } => { const asked: string[] = []; return { asked, voice: async (k) => { asked.push(k); return { bytes: new ArrayBuffer(5000), lufs: VOICE_LUFS }; }, loud: async (s) => { asked.push(...s.map((x) => `${x.key} ${x.from}-${x.to}`)); return s.map(() => ({ lufs: -9.5 })); }, ...o }; };

test("ACCEPTANCE: every line he recorded is cleaned up once and is what is heard, in the page and in the file; his clip is brought under it; switched off, everything is as it came", async () => {
  const w = await world(), s = studio(), before = (await w.shots()).map((x) => x.sound.take);
  assert.deepEqual(before.slice(1, 3), ["/media/u/u1/a.wav", "/media/u/u1/b.wav"]);
  assert.match(studioSays(await w.now(), await w.shots()), /^2 lines of 2 still to be cleaned up/);
  assert.deepEqual(await runSounds(w.env, { userId: "u1", projectId: w.id }, s), { more: false, done: 3, failed: 0 });
  assert.equal(s.asked.length, 3);
  const shots = await w.shots();
  assert.deepEqual(shots.slice(1, 3).map((x) => x.sound.take), ["/media/" + studioKey("u/u1/a.wav"), "/media/" + studioKey("u/u1/b.wav")]);
  assert.deepEqual([...w.files.keys()].sort(), [studioKey("u/u1/a.wav"), studioKey("u/u1/b.wav")]);
  assert.deepEqual(shots.slice(1, 3).map((x) => [x.sound.from, x.sound.to]), (await (async () => { await setWide(w.db, w.id, "studio", false); const y = await w.shots(); return y.slice(1, 3).map((x) => [x.sound.from, x.sound.to]); })()), "nothing moved in time");
  const off = await w.shots(), plain = filmRenderPlan(off, {}, undefined, false, false, undefined, false);
  assert.deepEqual([off.map((x) => x.sound.take), off[0].clip!.level, plain.steady, plain.cuts.some((c) => "level" in c)], [before, undefined, undefined, false]);
  await setWide(w.db, w.id, "studio", true);
  assert.equal(shots[0].clip!.level, -10, "he was 8 dB over the line that was read after him");
  const plan = filmRenderPlan(shots, {}, undefined, false, false, undefined, true);
  assert.deepEqual(plan.cuts.slice(0, 3).map((c) => [c.voiceKey, c.level]), [[undefined, -10], [studioKey("u/u1/a.wav"), undefined], [studioKey("u/u1/b.wav"), undefined]]);
  assert.ok(plan.steady![0][0] === 0 && plan.steady![0][1] > plan.durationS, "and the last clean-up leaves all of it alone");
  for (const c of plan.carries ?? []) if (c.cut === 0) assert.equal(c.level, -10);
  assert.match(studioSays(await w.now(), shots), /^Every line you recorded cleaned up\./);
  assert.equal((await runSounds(w.env, { userId: "u1", projectId: w.id }, s)).done, 0, "once each");
  assert.equal((await runSounds(w.env, { userId: "u2", projectId: w.id }, s)).done, 0, "and nobody else's");
});

test("one that fails holds nothing up, is tried three times and then left as it was recorded, and it is said", async () => {
  const w = await world(), s = studio({ voice: async (k) => { if (k.endsWith("b.wav")) throw new Error("it does not follow what was said (0.31)"); return { bytes: new ArrayBuffer(5000), lufs: -17.5 }; } });
  let t = Date.now();
  assert.deepEqual(await runSounds(w.env, { userId: "u1", projectId: w.id }, s, undefined, () => t), { more: false, done: 2, failed: 1 });
  assert.deepEqual(soundsLeft(await w.now(), await w.shots(), t + 1000).voices, [], "not at once");
  for (let n = 1; n < TRIES; n++) { t += AGAIN_MS + 1; assert.deepEqual(soundsLeft(await w.now(), await w.shots(), t).voices, ["u/u1/b.wav"]); await runSounds(w.env, { userId: "u1", projectId: w.id }, s, undefined, () => t); }
  t += AGAIN_MS + 1;
  const left = soundsLeft(await w.now(), await w.shots(), t);
  assert.deepEqual([left.voices, left.spans.map((x) => x.key)], [[], []], "and by then it has been measured, to sit at its level all the same");
  const shots = await w.shots();
  assert.deepEqual([shots[2].sound.take, shots[2].sound.level], ["/media/u/u1/b.wav", -8]);
  assert.match(studioSays(await w.now(), shots), /didn’t work on 1 line, so that one is as you recorded it/);
});

test("somebody's old recording and a voice made by a machine are brought to the level and nothing else; a stretch moved by a few frames isn't measured again; a silent clip isn't turned up", async () => {
  const w = await world(), s = studio();
  const sec = (await w.now()).film.sections[0].id;
  await voiceOnShot(w.db, w.id, (await getFilmPlan(w.db, w.id))!, { section: sec, i: 1 }, { key: "u/u1/tape.m4a", ms: 6000, voice: { who: "Somebody", sub: "", url: U, says: "I saw it from the porch." } as never }, Date.now() + 50);
  w.raw.prepare("UPDATE film_takes SET r2_key = 'u/u1/read-abc12.wav' WHERE id = 't2'").run();
  await runSounds(w.env, { userId: "u1", projectId: w.id }, s);
  assert.deepEqual(s.asked.filter((k) => !k.includes(" ")), [], s.asked.join());
  for (const k of ["tape.m4a", "read-abc12.wav"]) assert.ok(s.asked.some((x) => x.startsWith(`u/u1/${k} `)), k);
  const now = await w.now(), shots = await w.shots(), moved = shots.map((x) => (x.clip?.sound ? { ...x, clip: { ...x.clip, fromS: x.clip.fromS + 0.3 } } : x));
  assert.deepEqual(soundsLeft(now, moved).spans, []);
  assert.equal(soundsLeft(now, shots.map((x) => (x.clip?.sound ? { ...x, clip: { ...x.clip, fromS: x.clip.fromS + 30 } } : x))).spans.length, 1);
  assert.deepEqual([levelFor(null, "clip"), levelFor(-60, "clip"), levelFor(CLIP_LUFS + 0.3, "clip"), levelFor(-9.5, "voice"), levelFor(20, "clip")], [0, 15, 0, -8, -18]);
});

test("a clip that can't be measured is as it came, and isn't asked about again straight away", async () => {
  const w = await world(), t = Date.now();
  assert.equal((await runSounds(w.env, { userId: "u1", projectId: w.id }, studio({ loud: async () => { throw new Error("no answer"); } }), undefined, () => t)).failed, 1);
  const now = await w.now(), shots = await w.shots();
  assert.equal(shots[0].clip!.level, undefined);
  assert.deepEqual([soundsLeft(now, shots, t + 1000).spans.length, soundsLeft(now, shots, t + AGAIN_MS + 1).spans.length], [0, 1]);
});

test("a machine that hasn't the new version yet has tried nothing: the line is still there to be done", async () => {
  const w = await world(), t = Date.now(), old = async () => { throw new NotYet("the machine answered 404"); };
  for (const s of [studio({ loud: old }), studio({ voice: old })]) {
    await runSounds(w.env, { userId: "u1", projectId: w.id }, s, undefined, () => t);
    assert.deepEqual(soundsLeft(await w.now(), await w.shots(), t).voices.length, 2);
  }
  for (let n = 0; n < TRIES; n++) await keepSound(w.db, w.id, { key: "u/u1/b.wav", why: "the machine answered 404" }, t);
  assert.equal(soundsLeft(await w.now(), await w.shots(), t).voices.length, 2, "nor does one kept as a try before that was known");
  assert.equal((await runSounds(w.env, { userId: "u1", projectId: w.id }, studio(), undefined, () => t)).done, 2);
});

test("one at a time for a film, asked again when one has stopped; a studio set another way does every line again", async () => {
  const w = await world(), sent: unknown[] = [], send = async (m: unknown) => void sent.push(m), left = { ...soundsLeft(await w.now(), await w.shots()), louds: [], hows: [] };
  assert.equal(await askSounds(w.db, send, "u1", w.id, left), 3);
  await askSounds(w.db, send, "u1", w.id, left);
  assert.equal(sent.length, 1);
  await askSounds(w.db, send, "u1", w.id, left, Date.now() + 3_600_000);
  assert.equal(sent.length, 2);
  await keepSound(w.db, w.id, { key: "u/u1/a.wav", studio: "x.flac" });
  w.raw.prepare("UPDATE film_sounds SET made = ?").run(STUDIO_MADE - 1);
  assert.equal((await soundsOf(w.db, w.id)).voices.size, 0);
});

test("the machine: both asks are answered, the files are in the image, and a level is put on each shot's own sound", () => {
  const src = (f: string) => readFileSync(f, "utf8"), r = src("container/render.mjs"), d = src("container/Dockerfile");
  assert.ok(r.includes('path === "/studio"') && r.includes('path === "/loudness"') && d.includes("COPY studio.mjs .") && d.includes("COPY studio.py ."));
  assert.ok(src("container/studio.py").includes(`"STUDIO_LUFS", "${VOICE_LUFS}"`), "the studio sets a voice where the film's levels think it is");
  assert.match(r, /channel_layouts=stereo\$\{levelOf\(cuts\[i\]\)\}/);
  assert.ok(src("container/voice.mjs").includes("VOICE_LUFS = -18") && /FILM_LUFS = -14/.test(src("container/voice.mjs")));
  for (const [t, on] of [["clean up my voice", true], ["make the clips the same volume", true], ["turn off studio sound", false], ["use my raw recordings", false]] as const) assert.deepEqual(wideAsk(t), { rule: "studio", on }, t);
});
