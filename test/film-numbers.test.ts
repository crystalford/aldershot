/** THE CUT IN NUMBERS (decision 287): a chat opening a video is told how long its pictures stay, where it drags and what is in it twice. */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { connectServer } from "../src/connect-tools.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { holdsIn, numbersSay, twiceIn } from "../src/film-numbers.ts";
import { numbered } from "../src/film-see.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

async function world(script: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  raw.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@example.com', 1)").run();
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const put = async (n: number, key: string, fromMs: number) => { const x = numbered(await now()).find((s) => s.n === n)!; await addFilmClip(db, { projectId: id, ref: { section: x.section, i: x.i }, key, mime: "video/mp4", durMs: 90_000, startMs: fromMs }); };
  return { db, id, now, put };
}
const q = (n: number, s: number) => `[quiet: Picture ${n} | ${s} seconds]`;

test("ACCEPTANCE: the slow section, the picture that stays longest and the footage used twice are named, by the numbers a person sees", async () => {
  const w = await world(`# Slow\n\n${q(1, 10)}\n\n${q(2, 12)}\n\n${q(3, 20)}\n\n# Quick\n\n${q(4, 2)}\n\n${q(5, 2)}\n\n${q(6, 2)}`);
  await w.put(1, "a.mp4", 0);
  await w.put(3, "a.mp4", 30_000);
  await w.put(5, "a.mp4", 31_000);
  const n = await w.now(), held = holdsIn(n);
  assert.deepEqual(held.map((h) => h.pictures), [1, 1, 1, 1, 1, 1]);
  assert.deepEqual(twiceIn(n), [{ n: 5, of: 3 }], "two parts of one video are two things, and the same part is one");
  const says = numbersSay(n);
  for (const want of [/6 pictures in 0:4\d/, /slowest section is “Slow”, 14(\.\d)? seconds a picture; the quickest is “Quick”, 2(\.\d)? seconds/, /stay longest: shot 3, 20(\.\d)? seconds; shot 2, 12/, /shot 5 and shot 3/]) assert.match(says, want);
  const s = connectServer(w.db, "u1", "g", "https://x.test");
  assert.ok((((await s.call("get_film", { film_id: w.id })).content[0]) as { text: string }).text.includes(says));
});

test("a video with next to nothing in it has no numbers worth saying", async () => {
  assert.equal(numbersSay(await (await world(`# One\n\n${q(1, 5)}`)).now()), "");
});

test("a run of cuts on one shot is as many pictures, each for its own time", async () => {
  const c = (n: number, f: number) => `[${n ? "then" : "quiet"}: Fire ${n} | https://www.youtube.com/watch?v=v${n}000000000 | 0:10-0:20 | A | free | for ${f} frames]`;
  const w = await world(`# Fire\n\n${[30, 60, 15].map((f, n) => c(n, f)).join("\n")}`), x = numbered(await w.now())[0]!;
  for (const cut of [0, 1, 2]) await addFilmClip(w.db, { projectId: w.id, ref: { section: x.section, i: x.i }, key: `${cut}.mp4`, mime: "video/mp4", durMs: 90_000, startMs: 0, cut, stock: { credit: "A", url: `https://www.youtube.com/watch?v=v${cut}000000000`, licence: "free", note: "" } });
  assert.deepEqual(holdsIn(await w.now()).map((h) => [h.pictures, h.hold]), [[3, 2]]);
});
