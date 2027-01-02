/**
 * OLD CLIPS LOOK THEIR AGE (src/film-age.ts, decision 263). In the person's
 * terms: I turn it on, and his clip from 2008 is small and nearly square, the
 * one from 2013 bigger, and the one from last year fills the screen; off, and
 * every clip is as it was; and nothing is written into my script.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { addFilmClip } from "../src/film-clips.ts";
import { placeFor } from "../src/film-age.ts";
import { shotsNow } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { setWide, wideAsk } from "../src/film-wide.ts";
import { filmScript } from "../src/film-write.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = (k: number): string => `https://www.youtube.com/watch?v=aaaaaaaaaa${k}`;
async function world(under: Record<number, string> = {}, own: Record<number, string> = {}) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, days = ["2007-03-01", "2013-05-05", "2026-01-01", null];
  const id = await createFilmFromScript(db, "u1", { title: "Years", script: `# One\n\n${days.map((_, k) => `He is at it again number ${k}.\n[clip: Him ${k} | ${V(k)} | 0:03-0:09 | A | free${own[k] ?? ""}]${under[k] ?? ""}`).join("\n\n")}` });
  for (const [i, up] of days.entries()) {
    await addFilmClip(db, { projectId: id, ref: { section: "s1", i }, key: `u/u1/${i}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: 3000, ownSound: false, stock: { credit: "A", url: V(i), licence: "free" } } as unknown as Parameters<typeof addFilmClip>[1]);
    if (up) raw.prepare("INSERT INTO video_about (user_id, video, title, channel, page, up, secs, at) VALUES ('u1', ?, 't', 'A', '', ?, 60, 1)").run(`aaaaaaaaaa${i}`, up);
  }
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), places = async () => shotsNow(await now()).filter((s) => s.clip).map((s) => s.clip!.view?.place ?? null);
  return { db, id, now, places };
}

test("ACCEPTANCE: on, each clip is the size of its year; off, all fill the screen; the script says nothing of it", async () => {
  const w = await world(), before = filmScript(await w.now());
  assert.deepEqual(await w.places(), [null, null, null, null]);
  await setWide(w.db, w.id, "age", true);
  const [a, b, c, d] = await w.places();
  assert.deepEqual(a, [0.275, 0.2, 0.725, 0.8], "four by three, a little over half the height");
  assert.deepEqual(b, [0.09, 0.09, 0.91, 0.91]);
  assert.deepEqual([c, d], [null, null], "a new one, and one whose day isn't known");
  assert.equal(filmScript(await w.now()), before);
  await setWide(w.db, w.id, "age", false, Date.now() + 5);
  assert.deepEqual(await w.places(), [null, null, null, null]);
});

test("one with a ring on it, or a place of its own, is left as it was", async () => {
  const w = await world({ 0: "\n[circle: 50 50 20]" });
  await setWide(w.db, w.id, "age", true);
  assert.deepEqual((await w.places()).map(Boolean), [false, true, false, false]);
  assert.deepEqual([placeFor("2008-11-24")?.[1], placeFor("2009-01-01"), placeFor("2016-01-01"), placeFor(null), placeFor("no")], [0.2, [0.17, 0.17, 0.83, 0.83], null, null, null]);
});

test("asked for in words, and said when it is something else that is meant", () => {
  for (const t of ["make the old clips look their age", "I want older footage to look old", "the early videos should be small"]) assert.deepEqual(wideAsk(t), { rule: "age", on: true }, t);
  assert.deepEqual(wideAsk("make all the clips fill the screen"), { rule: "age", on: false });
  assert.notEqual((wideAsk("find an old clip of him") as { rule?: string } | null)?.rule, "age");
});
