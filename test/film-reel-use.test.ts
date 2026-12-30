/** What was picked for the lines of a film goes on them in one press, and a line with several cuts through them in order. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { toUse, usePicks } from "../src/film-reel-use.ts";
import { addFilmClip, filmClips } from "../src/film-clips.ts";
import { filmReel, type ReelShot } from "../src/film-reels.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { shotsNow } from "../src/film-player.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const LINES = ["So farmers cut the grass and planted wheat, eleven million acres of it.", "Then the rain stopped.", "A lot of people did go.", "Nothing fits this."];
const shot = (i: number): ReelShot => ({ from: i * 5, to: i * 5 + 5, best: i * 5, how: "cut", light: 100, contrast: 40, sharp: 1, move: 0.002, panX: 0, panY: 0, jolt: 0.1, still: [i, 1] });

async function world() {
  const raw = new DatabaseSync(":memory:"); schema(raw);
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Dust", script: LINES.join("\n\n") });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), s = (await now()).film.sections[0].id;
  const pick = (i: number, ...from: number[]) => [`${s}:${i}`, { said: LINES[i], picks: from.map((f) => ({ from: f * 5, why: "It fits." })) }];
  const sees = { seen: {}, usd: 0, picks: Object.fromEntries([pick(0, 6, 1, 4), pick(1, 2), pick(2, 3, 0), pick(3)]) };
  raw.prepare("INSERT INTO film_reels (id, user_id, project_id, item_id, title, credit, from_url, licence, r2_key, stills_key, seconds, shots, sees, asked_at, created_at) VALUES ('r', 'u1', ?, 'plow', 'The Plow', 'c', 'https://archive.org/details/plow', 'Public domain', 'plow.mp4', 'st', 60, ?, ?, 1, 1)").run(id, JSON.stringify(Array.from({ length: 8 }, (_, i) => shot(i))), JSON.stringify(sees));
  const use = async (only: string | null, at: number) => usePicks(db, id, (await getFilmPlan(db, id))!, await now(), (await filmReel(db, id, "r"))!, only, Date.now() + at);
  const on = async (i: number) => (await filmClips(db, id)).filter((c) => c.ref.i === i);
  return { db, id, s, now, use, on, reel: async () => (await filmReel(db, id, "r"))! };
}

test("ACCEPTANCE: one press puts every line's picks on, and a line with three cuts through the three in the order they were picked", async () => {
  const w = await world();
  assert.equal(await w.use(null, 1000), 3);
  assert.deepEqual(await Promise.all([0, 1, 2, 3].map(async (i) => (await w.on(i)).length)), [3, 1, 2, 0]);
  const shots = shotsNow(await w.now());
  assert.deepEqual(shots[0].montage?.cuts.map((c) => c.till), [35, 10, 25]);
  assert.equal(shots[1].montage, undefined);
  assert.equal(shots[1].clip?.tillS, 15);
  assert.equal(shots[2].montage?.cuts.length, 2);
  /* Pressed again, there is nothing left to put on. */
  assert.equal(await w.use(null, 2000), 0);
  assert.deepEqual(toUse(await w.now(), await w.reel(), `${w.s}:0`), []);
});

test("a shot that has something on it is left alone, unless it is that line that is asked for", async () => {
  const w = await world();
  await addFilmClip(w.db, { projectId: w.id, ref: { section: w.s, i: 0 }, key: "mine.mp4", mime: "video/mp4", durMs: 9000 }, 500);
  assert.equal(await w.use(null, 1000), 2);
  assert.deepEqual((await w.on(0)).map((c) => c.key), ["mine.mp4"]);
  assert.equal(await w.use(`${w.s}:0`, 2000), 1);
  assert.deepEqual((await w.on(0)).map((c) => c.key), ["mine.mp4", "plow.mp4", "plow.mp4", "plow.mp4"]);
});
