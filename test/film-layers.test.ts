/**
 * MUSIC IN LAYERS, TIED TO WORDS (decision 291).
 *
 * Acceptance in the person's terms: my strings come in on one word and the
 * synth creeps in on another. I record my lines, they run longer than they
 * were planned, and both still land where I said, with nobody mixing anything.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
// @ts-expect-error — the container's own file, plain JavaScript
import { layerCurve } from "../container/mix.mjs";
import { takeDrop } from "../src/file-drop.ts";
import { connectServer } from "../src/connect-tools.ts";
import { addFilmLayer, dropFilmLayer, filmLayers, layerOf, layersFor, layersIn, layersMissing, layersSay, layerSaid, readLayer, volAt, withLayers, type LayerCue, type LayerFile, type LayerPlay } from "../src/film-layers.ts";
import { MUSIC_FULL, MUSIC_UNDER } from "../src/film-music.ts";
import { joinPlan, partPlan, planOf } from "../src/film-parts.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { filmScript } from "../src/film-write.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const near = (a: number, b: number, by = 0.011): void => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const FILES: LayerFile[] = ["strings", "synth"].map((name) => ({ id: name, name, key: `u/1/${name}.wav`, durMs: null }));
/** Shots of a given length: with nobody talking unless it says. */
const shot = (startS: number, dur: number, more: Partial<PlayShot> = {}): PlayShot => ({ section: "s1", startS, dur, sound: { mode: "breathe", text: "" }, ...more }) as unknown as PlayShot;
const talk = { sound: { mode: "vo", text: "x" } } as unknown as Partial<PlayShot>;
const all = (shots: PlayShot[]): Array<LayerPlay & { t: number }> => shots.flatMap((s) => (s.layers ?? []).map((l) => ({ ...l, t: s.startS + l.at })));
const loud = (p: LayerPlay & { t: number }, t: number): number => volAt(p.vol, t - p.t);

const SCRIPT = `# One\n\nEvery shoe came from a town like this one and nobody there thought twice about it.\n[layer: strings | in | over 3]\n\nThen came the robots and the town went quiet.\n[layer: synth | in at 40% | on "robots" | over 8]\n\nNow the floor is empty.\n[layer: strings | out | on "empty" | over 0]`;
async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const send = (name: string, durMs: number | null = 200_000, at = Date.now()) => addFilmLayer(db, { projectId: id, name, key: `u/u1/${name}-${at}.wav`, mime: "audio/wav", durMs }, at);
  return { raw, db, id, now, send };
}

test("ACCEPTANCE: each comes in on its word; a line that runs longer moves them, and nothing was stored that had to be changed", async () => {
  const f = await film();
  await f.send("strings"); await f.send("synth");
  const now = await f.now(), before = shotsNow(now), [strings, synth] = all(before), robots = before.find((s) => s.layered?.some((c) => c.name === "synth"))!;
  assert.deepEqual([strings!.name, synth!.name, strings!.t], ["strings", "synth", 0]);
  assert.ok(synth!.t > robots.startS + 0.3 && synth!.t < robots.startS + robots.dur, "inside its line, where the word is");
  /* The first line, recorded, is four seconds longer. */
  const later = withLayers(before.map(({ layers: _l, ...s }, k) => ({ ...s, startS: s.startS + (k ? 4 : 0), dur: s.dur + (k ? 0 : 4) })), now.layers), [s2, y2] = all(later);
  near(y2!.t, synth!.t + 4);
  near(s2!.dur, strings!.dur + 4);
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM film_layers").get() as { n: number }).n, 2);
  /* And the script says it as it was written. */
  for (const said of ["[layer: strings | in | over 3]", '[layer: synth | in at 40% | on "robots" | over 8]', '[layer: strings | out | on "empty" | over 0]']) assert.ok(filmScript(now).includes(said), said);
});

test("how loud: it comes in over the time it was given, drops under words, comes up where nobody talks, and goes at once when told to", () => {
  const shots = [shot(0, 10, { layered: [{ name: "strings", does: "in", at: 0, over: 4 }] }), shot(10, 10, talk), shot(20, 10, { layered: [{ name: "strings", does: "out", at: 5, over: 0 }] }), shot(30, 10)], [p] = all(withLayers(shots, FILES));
  near(loud(p!, 0), 0); near(loud(p!, 2), MUSIC_FULL / 2); near(loud(p!, 8), MUSIC_FULL);
  near(loud(p!, 15), MUSIC_UNDER); near(loud(p!, 24), MUSIC_FULL);
  near(p!.dur, 25.02); near(loud(p!, 24.99), MUSIC_FULL);
  /* A share of that, which can change, and the shot's own music up and down. */
  const [q] = all(withLayers([shot(0, 10, { layered: [{ name: "synth", does: "in", at: 0, level: 40 }, { name: "synth", does: "to", at: 5, level: 90 }] }), shot(10, 10, { ...talk, music: "up" }), shot(20, 10, { ...talk, music: "none" })], FILES));
  near(loud(q!, 4.9), MUSIC_FULL * 0.4); near(loud(q!, 9), MUSIC_FULL * 0.9); near(loud(q!, 15), MUSIC_UNDER * 1.9 * 0.9); near(loud(q!, 25), 0);
  /* Nothing plays into a moment everything stops dead for. */
  const [d] = all(withLayers([shot(0, 10, { dead: 8, layered: [{ name: "strings", does: "in", at: 0 }] }), shot(10, 5, talk)], FILES));
  near(loud(d!, 7.9), MUSIC_FULL); near(loud(d!, 8.1), 0);
  /* And out with the film. */
  near(loud(d!, 15), 0);
});

test("a slow one goes on coming in across a cut, without a jump", () => {
  const [p] = all(withLayers([shot(0, 5, { layered: [{ name: "synth", does: "in", at: 0, over: 10 }] }), shot(5, 20)], FILES));
  near(loud(p!, 5), MUSIC_FULL / 2); near(loud(p!, 10), MUSIC_FULL);
  /* Still coming in as somebody starts to talk: both are going on, and it is the two together at every moment. */
  const [q] = all(withLayers([shot(0, 5, { layered: [{ name: "synth", does: "in", at: 0, over: 6 }] }), shot(5, 20, talk)], FILES));
  near(loud(q!, 5.25), MUSIC_FULL * 0.6 * (5.25 / 6), 0.003);
  for (let t = 0; t < 22; t += 0.1) assert.ok(Math.abs(loud(p!, t + 0.1) - loud(p!, t)) < 0.02, `a jump at ${t}`);
});

test("in step plays from where the other has got to; a hit lands on its word and starts that much sooner; told to come in again it goes on", () => {
  const shots = [shot(0, 10, { layered: [{ name: "strings", does: "in", at: 2 }] }), shot(10, 20, { layered: [{ name: "synth", does: "in", at: 3, step: true }] })], [, y] = all(withLayers(shots, FILES));
  near(y!.t, 13); near(y!.from, 11);
  const [h] = all(withLayers([shot(0, 10), shot(10, 20, { layered: [{ name: "synth", does: "in", at: 5, lands: 12.5 }] })], FILES));
  near(h!.t, 2.5); near(h!.from, 0); near(loud(h!, 5), MUSIC_FULL);
  /* Sooner than the film starts: it is that far into the file when the film does. */
  const [e] = all(withLayers([shot(0, 20, { layered: [{ name: "synth", does: "in", at: 5, lands: 12.5 }] })], FILES));
  near(e!.t, 0); near(e!.from, 7.5);
  assert.equal(all(withLayers([shot(0, 10, { layered: [{ name: "synth", does: "in", at: 0 }, { name: "synth", does: "in", at: 5, level: 50 }] })], FILES)).length, 1);
  /* Gone, and back later, it starts again. */
  assert.equal(all(withLayers([shot(0, 10, { layered: [{ name: "synth", does: "in", at: 0 }, { name: "synth", does: "out", at: 3, over: 1 }, { name: "synth", does: "in", at: 8 }] })], FILES)).length, 2);
});

test("a file that runs out is over, unless it goes round; one nobody has sent is not heard, and is said", () => {
  const short = [{ ...FILES[0]!, durMs: 6000 }], cue = (round?: true) => [shot(0, 20, { layered: [{ name: "strings", does: "in", at: 1, ...(round ? { round } : {}) }] })];
  near(all(withLayers(cue(), short))[0]!.dur, 6); near(all(withLayers(cue(true), short))[0]!.dur, 19);
  const shots = [shot(0, 10, { layered: [{ name: "strings", does: "in", at: 0 }, { name: "drums", does: "in", at: 1 }] })];
  assert.deepEqual([all(withLayers(shots, FILES)).map((x) => x.name), layersMissing(shots, FILES)], [["strings"], ["drums"]]);
  assert.match(layersSay(shots, FILES)!, /calls for a layer nobody has sent: “drums”[\s\S]*never brings it in: “synth”/);
  assert.equal(layersSay([shot(0, 3)], []), null);
});

test("as it is written: every form reads and says itself again, and what can't be done is said in words", () => {
  const ok = ["strings | in", "synth | in at 40% | on \"robots\" | over 8", "synth | 90%", "strings | out | over 0", "low note | in | 12.5 lands", "synth | in | in step", "drone | in | goes round"];
  for (const t of ok) { const l = readLayer(t, 60) as LayerCue; assert.ok(!("problem" in l), JSON.stringify(l)); assert.equal(layerSaid(l), `[layer: ${t}]`); assert.deepEqual(layerOf(JSON.parse(JSON.stringify(l)), 60), l); }
  for (const t of ["", "strings", "strings | 0%", "strings | 400%", "strings | in | out", "strings | over 90 | in", "strings | out | in step", "a/b | in", "strings | in | loudly", "synth | in | in step | 3 lands"]) assert.ok("problem" in readLayer(t, 60), t);
  for (const bad of [{ name: "a", does: "to" }, { name: "A", does: "in" }, { name: "a", does: "in", extra: 1 }, { name: "a", does: "out", level: 4 }, null, []]) assert.equal(layerOf(bad, 60), null, JSON.stringify(bad));
  assert.throws(() => scriptToFilm({ title: "T", script: "# A\n\nOne two three.\n[layer: strings | in | on \"four\"]" }), /isn’t in the words above \[layer: strings/);
});

test("straight under a heading it is for the shot that comes next", async () => {
  const f = await film("# One\n\n[layer: strings | in]\n\nThe first line of it.\n\nThe second."), shots = shotsNow(await f.now());
  assert.deepEqual(shots.filter((s) => s.layered).map((s) => s.startS), [0]);
});

test("the encoder is given the same, on the film's clock, and a part of a film has its own stretch of each and the whole none of it twice", () => {
  const shots = withLayers([shot(0, 10, { layered: [{ name: "strings", does: "in", at: 2, over: 0 }] }), shot(10, 10, talk), shot(20, 10)], FILES), [p] = all(shots), [e] = layersIn(shots);
  assert.deepEqual([e!.key, e!.at], ["u/1/strings.wav", 2]);
  const [m] = layersFor([e!], 8, 15);
  near(m!.at, 0); near(m!.from, 6); near(m!.dur, 7);
  for (const t of [8, 9.9, 10.2, 12, 14.9]) near(volAt(m!.vol, t - 8), loud(p!, t));
  assert.deepEqual(layersFor([e!], 0, 1.5), []);
  const plan = { cuts: [{ start_s: 0, end_s: 10 }, { start_s: 10, end_s: 20 }, { start_s: 20, end_s: 30 }], durationS: 30, layers: [e!] } as never;
  assert.equal(partPlan(plan, { from: 0, till: 1 }).layers, undefined, "a section's picture isn't made again because the music moved");
  assert.equal(joinPlan(plan, 0, 3).layers!.length, 1);
  near(planOf(plan, 1, 2).layers![0]!.from, 8);
  assert.ok(filmRenderPlan([]).layers === undefined);
});

/** What ffmpeg makes of a sum, for the few things these use. */
const ff = (x: string, t: number): number => new Function("t", "gte", "lt", `return ${x}`)(t, (a: number, b: number) => Number(a >= b), (a: number, b: number) => Number(a < b)) as number;
test("the encoder's sum is the page's line", () => {
  const vol: Array<[number, number]> = [[0, 0], [2, 0.6], [8, 0.6], [8.5, 0.12], [20, 0.12], [20.02, 0]], x = layerCurve(vol);
  for (const t of [0, 1, 2, 5, 8.2, 10, 20.01, 25]) near(ff(x, t), volAt(vol, t), 0.002);
  assert.equal(layerCurve([[0, 0], [5, 0]]), "0");
  near(ff(layerCurve([[0, 0.5], [1, 0.3]]), 9), 0.3, 0.002);
});

test("ACCEPTANCE: a chat sends a layer by name, it replaces the one before it, and the track is left alone; taken off, an older one doesn't come back", async () => {
  const f = await film();
  f.raw.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@example.com', 1)").run();
  f.raw.prepare("INSERT INTO oauth_grants (id, user_id, client_id, client_name, created_at) VALUES ('g1', 'u1', 'c', 'Claude', 1)").run();
  const s = connectServer(f.db, "u1", "g1", "https://x.test"), say = async (n: string, a: object) => { const r = await s.call(n, { film_id: f.id, ...a }); return { bad: Boolean(r.isError), t: (r.content[0] as { text: string }).text }; };
  assert.match((await say("get_film", {})).t, /nobody has sent: “strings”, “synth”/);
  assert.equal((await say("send_file", { as: "layer", name: "what/is this", made: "made for this video" })).bad, true);
  const wav = new Uint8Array([..."RIFF0000WAVE0000"].map((c) => c.charCodeAt(0))), MEDIA = { put: async () => undefined } as unknown as R2Bucket;
  for (const secs of [30, 40]) {
    const asked = await say("send_file", { as: "layer", name: "Strings", seconds: secs, made: "made for this video" }), word = /\/drop\/([\w-]{43})\n/.exec(asked.t)![1]!;
    const got = await takeDrop({ DB: f.db, MEDIA }, word, 16, async () => wav.buffer.slice(0) as ArrayBuffer, Date.now() + secs);
    assert.ok(got.ok, JSON.stringify(got));
  }
  assert.deepEqual((await filmLayers(f.db, f.id)).map((l) => [l.name, l.durMs]), [["strings", 40_000]]);
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM film_music").get() as { n: number }).n, 0);
  assert.match((await say("get_film", {})).t, /nobody has sent: “synth”/);
  await dropFilmLayer(f.db, f.id, "strings");
  assert.deepEqual(await filmLayers(f.db, f.id), []);
});
