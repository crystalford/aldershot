/**
 * A STUTTER (decision 139).
 *
 * Acceptance in the person's terms: the clip catches three times as it starts
 * and goes on from there, the shot is as long as it was, nothing moves out of
 * step with anybody's mouth, and I can take it off.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { addFilmClip } from "../src/film-clips.ts";
import { changeOver, overAt } from "../src/film-over-change.ts";
import { canStutter, playerShots } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { STUTTER_FRAMES, STUTTER_PLAYS, STUTTER_S, stutterAt } from "../src/film-stutter.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { overBlock } from "../src/ui/pages/over.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const clip = (own = "") => `[clip: Him | https://www.youtube.com/watch?v=stutter0000 | 0:05-0:15 | A | free${own}]`;
async function film(script: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, key: "him.mp4", mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: "x", url: w.find.url, licence: "free" } } as Parameters<typeof addFilmClip>[1]);
  return { db, id, now, shot: async () => { const f = await now(); return playerShots(f.film, f, f.wide).filter((s) => s.section)[0]; } };
}

test("ACCEPTANCE: its first frames play three times and it goes on from there, and none of it is skipped", () => {
  const F = STUTTER_FRAMES, seen = Array.from({ length: 40 }, (_, f) => { const at = stutterAt((f + 0.5) / 30, F, STUTTER_PLAYS); return at.again >= 0 ? at.again : Math.floor(at.far * 30 + 1e-6); });
  const first = Array.from({ length: F }, (_, k) => k);
  assert.deepEqual(seen.slice(0, F * STUTTER_PLAYS), [...first, ...first, ...first]);
  assert.deepEqual(seen.slice(F * STUTTER_PLAYS), Array.from({ length: 40 - F * STUTTER_PLAYS }, (_, k) => F + k));
  /* The clip waits where it goes on from while the frames before it are seen again. */
  assert.equal(stutterAt(STUTTER_S * 1.5, F, STUTTER_PLAYS).far, STUTTER_S);
});

test("a script asks for it, the page and the file both have it, the shot is as long as it was, and the script says it again", async () => {
  const plain = await film(`# One\n\nHe walked in at nine and nobody said a word.\n${clip()}`), f = await film(`# One\n\nHe walked in at nine and nobody said a word.\n${clip()}\n[stutter]`), s = await f.shot(), n = await f.now();
  assert.equal(s.stutter, true);
  assert.equal(s.dur, (await plain.shot()).dur);
  const cut = filmRenderPlan(playerShots(n.film, n, n.wide), {}).cuts.find((c) => c.clipKey)!;
  assert.deepEqual(cut.stutter, { frames: STUTTER_FRAMES, plays: STUTTER_PLAYS });
  const p = await plain.now();
  assert.ok(filmRenderPlan(playerShots(p.film, p, p.wide), {}).cuts.every((c) => !c.stutter));
  assert.match(filmScript(n), /\n\[stutter\]/);
});

test("over somebody's words it is refused, and says why; a shot too short for it, or whose picture is held still, doesn't have it", async () => {
  assert.throws(() => scriptToFilm({ title: "One", script: `# One\n\n"I never said that to anybody."\n${clip(" | own sound")}\n[stutter]` } as Parameters<typeof scriptToFilm>[0]), /\[stutter\][^]*out of step with their mouth/);
  const s = await (await film(`# One\n\nHe walked in at nine and nobody said a word.\n${clip()}`)).shot(), v = s.clip!.view ?? { box: [0, 0, 1, 1] as const, push: 0 };
  assert.deepEqual([canStutter(s), canStutter({ ...s, dur: 1.2 }), canStutter({ ...s, clip: { ...s.clip!, view: { ...v, hold: {} } as never } }), canStutter({ ...s, look: "picture" })], [true, false, false, false]);
});

test("the shot's page puts it on and takes it off, and only offers it where it can go", async () => {
  const f = await film(`# One\n\nHe walked in at nine and nobody said a word.\n${clip()}`), ref = { section: "s1", i: 0 }, press = async (does: string) => changeOver(f.db, { id: f.id, title: "One" }, (await getFilmPlan(f.db, f.id))!, ref, { does, text: "", on: "", k: 0 }), html = async () => overBlock("p", "s1:0", overAt(await f.now(), ref, undefined, await f.shot())!);
  assert.match(await html(), /value="stutter"[\s\S]*Make it catch as it starts/);
  await press("stutter");
  assert.equal((await f.shot()).stutter, true);
  assert.match(await html(), /value="stutter-off"/);
  await press("stutter-off");
  assert.equal((await f.shot()).stutter, undefined);
  const spoken = await film(`# One\n\n"I never said that to anybody at all."\n${clip(" | own sound")}`);
  const h = overBlock("p", "s1:0", overAt(await spoken.now(), ref, undefined, { ...(await spoken.shot()), clip: { ...(await spoken.shot()).clip!, sound: true } })!);
  assert.doesNotMatch(h, /value="stutter"/);
});

test("the encoder loops the same frames and keeps the part its length and its sound", () => {
  const mjs = readFileSync("container/render.mjs", "utf8"), at = mjs.indexOf("const st = cut.stutter;"), body = mjs.slice(at, mjs.indexOf("await rename(caught, out);", at));
  assert.match(body, /loop=loop=\$\{Number\(st\.plays\) - 1\}:size=\$\{Number\(st\.frames\)\}:start=0/);
  assert.match(body, /trim=end_frame=\$\{frames\}/);
  assert.match(body, /"-c:a", "copy"/);
});
