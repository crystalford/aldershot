/** A LINE OF HIS TURNED UP OR DOWN (decision 275): on the page and in the file, over Studio sound, and it stays with its own recording. */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { addFilmTake, filmTakes, turnTake as turnOn, type FilmTake } from "../src/film-takes.ts";
import { copyFilm } from "../src/film-versions.ts";
import { filmScript } from "../src/film-write.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const turnTake = (db: D1Database, id: string, t: FilmTake, by: number): Promise<boolean> => turnOn(db, id, t.ref, `/media/${t.r2Key}`, by);
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "F", script: "# One\n\nHe tried the door, and then it fell apart.\n\nNobody came to look." });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), section = (await now()).film.sections[0]!.id;
  for (const i of [0, 1]) await addFilmTake(db, { projectId: id, ref: { section, i }, r2Key: `u/u1/films/${id}/t${i}.wav`, durMs: 3000, mime: "audio/wav" } as never);
  const shots = async () => shotsNow(await now()).filter((s) => s.section), take = async (i: number) => (await filmTakes(db, id)).filter((t) => t.ref.i === i).at(-1)!;
  return { raw, db, id, section, now, shots, take };
}

test("ACCEPTANCE: a line turned down is heard quieter, by that much, on the page and in the file; the next one isn't", async () => {
  const w = await world();
  assert.ok(await turnTake(w.db, w.id, await w.take(0), -4));
  const [a, b] = await w.shots();
  assert.deepEqual([a!.sound.level, a!.sound.turned, b!.sound.level ?? 0], [-4, -4, 0]);
  const n = await w.now();
  assert.match(JSON.stringify(filmRenderPlan(shotsNow(n), { total: n.film.totalS } as never)), /-4\b/);
  await turnTake(w.db, w.id, await w.take(0), 0);
  assert.equal((await w.shots())[0]!.sound.level, undefined);
});

test("it goes on top of what Studio sound does to the recording", async () => {
  const w = await world();
  w.raw.prepare("INSERT INTO film_sounds (r2_key, part, project_id, lufs, tries, made, created_at) VALUES (?, '0-3000', ?, -27.5, 0, 2, 1)").run(`u/u1/films/${w.id}/t0.wav`, w.id);
  const level = (await w.shots())[0]!.sound.level ?? 0;
  await turnTake(w.db, w.id, await w.take(0), -4);
  assert.equal((await w.shots())[0]!.sound.level, level - 4);
});

test("it stays with its recording: a new reading starts level, a changed script and a copy keep it, and nobody else's is turned", async () => {
  const w = await world();
  await turnTake(w.db, w.id, await w.take(0), 3);
  await swapIn(w.db, w.id, `${filmScript(await w.now())}\n\nAnd that was that.`, "F", Date.now(), true);
  assert.equal((await w.take(0)).turned, 3);
  w.raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES ('copy', 'u1', 'Copy', 'film', 1, 1)").run();
  await copyFilm(w.db, w.id, "copy");
  assert.ok((await filmTakes(w.db, "copy")).some((t) => t.turned === 3));
  assert.ok(await turnTake(w.db, "copy", await w.take(0), 5));
  assert.equal((await w.take(0)).turned, 3, "a copy is its own");
  await addFilmTake(w.db, { projectId: w.id, ref: (await w.take(0)).ref, r2Key: "new.wav", durMs: 3000, mime: "audio/wav" } as never);
  assert.equal((await w.take(0)).turned, undefined);
  assert.ok(await turnOn(w.db, w.id, (await w.take(0)).ref, "/media/new.wav.studio1.flac", 2), "heard cleaned up, it is the same recording");
  assert.equal(await turnOn(w.db, w.id, (await w.take(0)).ref, "/media/other.wav", 2), false, "recorded again since");
  for (const n of [2.5, 40, -60, NaN]) assert.equal(await turnTake(w.db, w.id, await w.take(0), n), false, String(n));
});
