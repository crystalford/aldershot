/**
 * WHAT THE MUSIC DOES, SAID IN THE SCRIPT (decision 109), and hold music.
 *
 * Acceptance in the person's terms: [hold music] under a heading puts a
 * cheerful telephone tune under the whole section, low under whoever is
 * talking; the later in the film it is the slower, lower and further out of
 * tune it gets; [music up], [music down] and [no music] do that to one line;
 * and a chat that reads the script has them all to send back.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { swapSays } from "../src/connect-tools.ts";
import type { PlayShot } from "../src/film-player.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { addToFilm, createFilmFromScript, editShot, filmNow, getFilmPlan } from "../src/film-store.ts";
import { seeSwap, swapIn } from "../src/film-swap-store.ts";
import { filmSounds, HOLD_LINE, HOLD_UNDER_THEM, underscoreOf, UNDER_LINE } from "../src/film-underscore.ts";
import { filmScript } from "../src/film-write.ts";
import { scoreEngine } from "../src/scene-score.ts";
import { swapSame } from "../src/ui/pages/film-swap.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const SCRIPT = `# The queue

[hold music]

He had been in the shop for an hour by then.

Nobody had said a word to him in all that time.
[music up]

And that was the whole of his complaint about it.
[music back]

# The street

Outside it was raining, as it had been since the morning.

He waited for the bus with his coat over his head.
[no music]

The bus did not come for a very long time.
[hold music]`;

async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Queue", script });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const music = async () => (await now()).film.sections.map((s) => s.blocks.map((b) => b.own?.music ?? null));
  return { db, id, now, music, text: async () => filmScript(await now()) };
}

test("ACCEPTANCE: what the script says of the music is on its shots, and written back word for word", async () => {
  const f = await film();
  assert.deepEqual(await f.music(), [["hold", "up", "film"], [null, "none", "hold"]]);
  assert.equal(await f.text(), SCRIPT);
  const s = (await seeSwap(f.db, f.id, SCRIPT, "Queue"))!;
  assert.ok(swapSame(s) && !s.changes);
});

test("a direction put in, changed or taken out of the script is that in the film, and is said before it is done", async () => {
  const f = await film(), other = SCRIPT.replace("in all that time.\n[music up]", "in all that time.").replace("since the morning.", "since the morning.\n[music down]");
  const s = (await seeSwap(f.db, f.id, other, "Queue"))!;
  assert.ok(!swapSame(s));
  assert.match(swapSays(s), /On “Nobody had said[^”]*” the music does as the video has it\.\nOn “Outside it was[^”]*” the music goes down\./);
  await swapIn(f.db, f.id, other, "Queue", Date.now() + 50);
  assert.equal(await f.text(), other);
});

test("more of a script brings its directions with it, and one with nothing after it is said", async () => {
  const f = await film();
  await addToFilm(f.db, f.id, "# The end\n\n[hold music]\n\nHe went home in the end, and he told everybody.");
  assert.deepEqual((await f.music()).at(-1)!.filter(Boolean), ["hold"]);
  assert.ok(swapSame((await seeSwap(f.db, f.id, await f.text(), "Queue"))!));
  assert.throws(() => scriptToFilm({ title: "t", script: "# A\n\nWords that are said here.\n\n# B\n\n[music up]" }), /\[music up\] has nothing after it/);
});

test("it is chosen on the shot's page too, and taken back there", async () => {
  const f = await film(), plan = (await getFilmPlan(f.db, f.id))!, ref = { section: "s2", i: 0 };
  await editShot(f.db, f.id, plan, ref, { own: { music: { to: "up", was: "plain" } } }, Date.now() + 10);
  assert.equal((await f.music())[1][0], "up");
  await editShot(f.db, f.id, plan, ref, { own: { music: { to: "plain", was: "up" } } }, Date.now() + 20);
  assert.equal(await f.text(), SCRIPT);
});

const vo = (startS: number, o: Partial<PlayShot> = {}): PlayShot => ({ section: "s", startS, dur: 6, look: "picture", clip: null, sound: { mode: "vo", says: "", text: "", take: null }, ...o }) as unknown as PlayShot;
const them = { look: "clip", clip: { src: "", fromS: 0, durS: 60, sound: true }, sound: { mode: "sync", says: "", text: "", take: null } } as unknown as Partial<PlayShot>;
const on = { music: true, touches: false, first: true };
const levelAt = (s: { levels: Array<[number, number, 1?]> }, t: number): number => s.levels.filter(([at]) => at <= t).at(-1)![1];

test("hold music goes on under somebody talking, where the film's own stops for them, and is the only music there is while it is on", () => {
  const own = underscoreOf([vo(0), vo(6, them), vo(12)], on)!, held = underscoreOf([vo(0), vo(6, { ...them, music: "hold" }), vo(12), vo(18, { music: "film" })], on)!;
  assert.deepEqual([levelAt(own, 7), levelAt(held, 7), levelAt(held, 13), levelAt(held, 19)], [0, HOLD_UNDER_THEM, HOLD_LINE, UNDER_LINE]);
  assert.deepEqual(held.hold!.map((h) => [h.at, h.to]), [[6, 18]]);
  assert.deepEqual(held.chords.map((c) => [c.at, c.to ?? null]), [[0, 6], [18, null]], "the chords stop where it starts and are back where it ends");
  assert.equal(underscoreOf([vo(0, { music: "hold" })], { ...on, music: false }), null, "none where the video's music is off or is a track of the person's own");
});

test("up, down and none are for the one shot", () => {
  const s = underscoreOf([vo(0), vo(6, { music: "up" }), vo(12, { music: "down" }), vo(18, { music: "none" }), vo(24)], on)!;
  const [a, up, down, none, b] = [1, 7, 13, 19, 25].map((t) => levelAt(s, t));
  assert.ok(up > a * 1.5 && down < a / 2 && down > 0 && none === 0 && b === a, JSON.stringify(s.levels));
  assert.ok(levelAt(underscoreOf([vo(0), vo(6, { ...them, music: "up" })], on)!, 7) > 0, "brought up under somebody talking, it is there");
});

test("it wears as the film goes on, and a long section keeps it from one stretch to the next", () => {
  const at = (id: string, k: number, music?: "hold") => vo(k, { section: id, ...(music ? { music } : {}) });
  const s = filmSounds([at("a", 0, "hold"), at("b", 6, "hold"), at("c", 12, "hold")], { score: true, track: false, touches: false });
  assert.deepEqual(Object.values(s).map((x) => x.score.hold![0].wear), [0, 0.5, 1]);
  const long = Array.from({ length: 80 }, (_, k) => vo(k * 6, k ? {} : { music: "hold" })), parts = Object.values(filmSounds(long, { score: true, track: false, touches: false }));
  assert.ok(parts.length === 2 && parts[1].score.hold![0].at === 0 && !parts[1].score.chords.length);
});

test("the tune can be heard down a telephone, the same every time, and is slower and lower worn", () => {
  const make = (wear: number) => scoreEngine().make({ dur: 8, chords: [], events: [], levels: [[0, 1]], hold: [{ at: 0, to: 8, wear }], rate: 24000 }, 24000)[0];
  const fresh = make(0), worn = make(1);
  assert.deepEqual(fresh.slice(5000, 5050), make(0).slice(5000, 5050));
  const loud = (x: Float32Array) => 10 * Math.log10(x.slice(24000, 168000).reduce((n, v) => n + v * v, 0) / 144000);
  assert.ok(loud(fresh) > -26 && loud(fresh) < -14 && Math.abs(loud(fresh) - loud(worn)) < 4, `${loud(fresh)} ${loud(worn)}`);
  assert.ok(fresh.every((v) => Math.abs(v) < 0.95) && worn.every((v) => Math.abs(v) < 0.95));
  /* The first note of the tune is a C, 523 Hz; worn, it is four notes down. */
  const tone = (x: Float32Array, f: number): number => { let a = 0, b = 0; for (let i = 1200; i < 9600; i++) { a += x[i] * Math.cos((i * f * 2 * Math.PI) / 24000); b += x[i] * Math.sin((i * f * 2 * Math.PI) / 24000); } return Math.hypot(a, b); };
  assert.ok(tone(fresh, 523) > 3 * tone(fresh, 480) && tone(worn, 415) > 2 * tone(worn, 480), JSON.stringify([523, 480, 415].map((f) => [tone(fresh, f), tone(worn, f)])));
});
