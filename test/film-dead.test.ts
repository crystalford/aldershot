/**
 * STOPS DEAD (decision 128).
 *
 * Acceptance in the person's terms: [sound out] under a line, and whatever
 * was playing is gone the moment the line before it ends; there is just under
 * a second of nothing; the line is said with nothing under it; and the music
 * comes back after it as it always does.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { addFilmClip } from "../src/film-clips.ts";
import { MUSIC_UNDER, musicSpans } from "../src/film-music.ts";
import { DEAD_S } from "../src/film-pace.ts";
import { playerShots, type PlayShot } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { filmSounds } from "../src/film-underscore.ts";
import { setWide } from "../src/film-wide.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { housePlan } from "../src/house.ts";
import { scoreEngine } from "../src/scene-score.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

async function film(script: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Six years", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const shots = async (): Promise<PlayShot[]> => { const f = await now(); return playerShots(f.film, f, f.wide).filter((s) => s.section); };
  return { raw, db, id, now, shots };
}
const SCRIPT = (cue: string) => `# One\n\nHe came to every one of the hearings and sat at the back.\n\nHe told all of them that he had never met her.\n\nThey were married for six years.${cue}\n\nNobody had thought to ask before that day.`;

test("ACCEPTANCE: there is a moment of nothing between the two lines, and only there", async () => {
  const plain = await (await film(SCRIPT(""))).shots(), s = await (await film(SCRIPT("\n[sound out]"))).shots();
  assert.equal(s[2].music, "out");
  assert.ok(Math.abs(s[1].breath! - DEAD_S) < 0.02 && plain[1].breath! < DEAD_S - 0.2, `${plain[1].breath} then ${s[1].breath}`);
  assert.deepEqual([s[0].dur, s[2].dur, s[3].dur], [plain[0].dur, plain[2].dur, plain[3].dur], "no other shot is any longer");
  assert.deepEqual(s.map((x) => x.dead !== undefined), [false, true, false, false]);
  const nothing = s[1].dur - s[1].dead!;
  assert.ok(nothing > 0.7 && nothing < DEAD_S, `${nothing} s of nothing`);
});

test("ACCEPTANCE: the film's own music is gone at once, stays gone under the line, and comes back", async () => {
  const s = await (await film(SCRIPT("\n[sound out]"))).shots(), { score } = filmSounds(s, { score: true, track: false, touches: false })[s[0].section];
  const rate = 8000, [l] = scoreEngine().make(score, rate), rms = (a: number, b: number) => { const x = l.slice(Math.round(a * rate), Math.round(b * rate)); return Math.sqrt(x.reduce((p, c) => p + c * c, 0) / x.length); };
  const at = s[1].startS + s[1].dead!, before = rms(at - 0.4, at);
  assert.ok(before > 0.002, `something was playing: ${before}`);
  assert.ok(rms(at - 0.1, at) > before * 0.5, "right up to it, not faded");
  assert.ok(rms(at + 0.04, s[2].startS + s[2].dur - 0.7) < before / 50, "and then nothing, under the line too");
  assert.ok(rms(s[3].startS + 1.5, s[3].startS + s[3].dur) > before * 0.3, "and back after it");
});

test("a track of the person's own stops there and then in the file and in the page, and so does the house's own bed", async () => {
  const s = await (await film(SCRIPT("\n[sound out]"))).shots(), at = s[1].startS + s[1].dead!, spans = musicSpans(s);
  assert.deepEqual(spans.map((x) => [x.level, x.dead ?? false]), [[MUSIC_UNDER, false], [0, true], [MUSIC_UNDER, false]]);
  assert.ok(Math.abs(spans[0].end - at) < 0.001 && Math.abs(spans[1].end - s[3].startS) < 0.001);
  assert.equal(spans.at(-1)!.end, s[3].startS + s[3].dur, "all of the film is in it");
  const mjs = readFileSync("container/render.mjs", "utf8"), page = readFileSync("src/ui/pages/film-player.ts", "utf8");
  assert.match(mjs, /over: x\.dead \? 0\.02 : ramp/);
  assert.match(mjs, /spans\[i\]\.over\.toFixed\(3\)/);
  assert.match(page, /shots\[k\]\.dead !== undefined && T - shots\[k\]\.startS >= shots\[k\]\.dead\) \{ tune\.volume = 0;/);
  const bed = housePlan(s, { music: false, font: "" }).bed!;
  assert.deepEqual(bed.silent.map(([a, b]) => [Math.round(a * 100) / 100, Math.round(b * 100) / 100]), [[Math.round(at * 100) / 100, Math.round((s[1].startS + s[1].dur) * 100) / 100], [s[2].startS, Math.round((s[2].startS + s[2].dur) * 100) / 100]]);
});

test("after somebody in a clip it is their last word it stops on; with the breaths off it stops at the cut", async () => {
  const V = "https://www.youtube.com/watch?v=him00000000", f = await film(`# One\n\n"I have never met her in my life."\n[clip: Him | ${V} | 0:10-0:13.4 | A | free | own sound]\n\nThey were married for six years.\n[sound out]`), n = await f.now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(f.db, { projectId: f.id, ref: w.ref, key: "him.mp4", mime: "video/mp4", durMs: 60_000, startMs: 10_000, stock: { credit: "A", url: V, licence: "free", note: "" }, ...(w.find.look ? { look: w.find.look } : {}) });
  f.raw.exec("UPDATE film_clips SET own_sound = 1, quiet = '[]'");
  const [a] = await f.shots();
  assert.ok(a.clip!.sound && a.heard, "he is heard");
  assert.ok(a.dead! >= a.heard!.to && a.dead! - a.heard!.to < 0.2, `${a.heard!.to} then ${a.dead}`);
  assert.ok(a.dur - a.dead! > 0.6, `${a.dur - a.dead!} s of nothing`);
  /* Two pieces of one video are cut straight together, but not with this between them. */
  const two = await film(`# One\n\n"I have never met her in my life."\n[clip: Him | ${V} | 0:10-0:13.4 | A | free | own sound]\n\n"I was married to her."\n[clip: Him | ${V} | 0:40-0:42.6 | A | free | own sound]\n[sound out]`), m = await two.now();
  for (const w of wantedOf(m.film, m.finds, m.clips)) await addFilmClip(two.db, { projectId: two.id, ref: w.ref, key: "him.mp4", mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: "A", url: V, licence: "free", note: "" }, ...(w.find.look ? { look: w.find.look } : {}) });
  two.raw.exec("UPDATE film_clips SET own_sound = 1, quiet = '[]'");
  assert.ok(((x) => x.dur - x.dead!)((await two.shots())[0]) > 0.6);
  const g = await film(SCRIPT("\n[sound out]"));
  await setWide(g.db, g.id, "pace", false);
  const s = await g.shots();
  assert.ok(s[1].dur - s[1].dead! < 0.1);
});

test("it can open a section, and the script has it either way", async () => {
  const f = await film("# One\n\nHe told all of them that he had never met her.\n\n# Two\n\nThey were married for six years.\n[sound out]\n\nAnd so on."), s = await f.shots();
  assert.ok(s[0].dead! < s[0].dur - 0.7, "across the end of a section");
  assert.match(filmScript(await f.now()), /six years\.\n\[sound out\]/);
});
