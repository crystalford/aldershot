/** An export from the outside (src/film-exported.ts, decision 280): is the file still the video, how long is left, and the word that it is done. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { askTell, exportMail, exportSays, leftSays, movedOn, stageSays, takesSays, tellExport, timeLeft, tookOf, videoIs } from "../src/film-exported.ts";
import { filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { setWide } from "../src/film-wide.ts";
import { hasPicture, pictureNeed } from "../src/film-needs.ts";
import type { Env } from "../src/env.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const world = async () => {
  const raw = new DatabaseSync(":memory:"); schema(raw);
  const db = fakeD1(raw) as unknown as D1Database, id = await openSampleFilm(db, "u1");
  raw.prepare("INSERT OR IGNORE INTO v2_users (id, email, plan) VALUES ('u1', 'a@example.com', 'creator')").run();
  raw.prepare("INSERT INTO renders (id, project_id, user_id, kind, format, aspect, state, created_at) VALUES ('r1', ?, 'u1', 'film', 'mp4_1080', '16:9', 'running', 1)").run(id);
  return { raw, db, id };
};

test("a file is the video until the video changes, and is again when it is put back", async () => {
  const { db, id } = await world(), is = async () => await videoIs(db, id, await filmNow(db, id, (await getFilmPlan(db, id))!));
  const was = await is();
  assert.equal(await is(), was, "read twice, it is the same video");
  await setWide(db, id, "house", false, 10);
  assert.equal(movedOn({ of: was, createdAt: 5 }, await is(), 0), true);
  await setWide(db, id, "house", true, 11);
  assert.equal(movedOn({ of: was, createdAt: 5 }, await is(), 99), false, "what it is, and not when it was touched");
  /* One from before this was kept. */
  assert.deepEqual([movedOn({ of: null, createdAt: 5 }, was, 6), movedOn({ of: null, createdAt: 5 }, was, 4)], [true, false]);
});

test("how long is left: the last one's time at first, then how fast this one is going, and never up and down by much", () => {
  const before = { wallS: 600, lengthS: 800 };
  assert.equal(Math.round(timeLeft({ elapsedS: 0, pct: 0, lengthS: 800, before })), 600);
  assert.equal(Math.round(timeLeft({ elapsedS: 0, pct: 0, lengthS: 400, before })), 300);
  /* Going twice as fast as the last one: what is said comes down to that, and ends at nothing. */
  let last = Infinity;
  for (let pct = 10; pct <= 100; pct += 5) { const t = timeLeft({ elapsedS: ((pct - 10) / 90) * 300, pct, lengthS: 800, before }); assert.ok(t <= last + 1, `at ${pct}% it went up to ${t}`); last = t; }
  assert.equal(last, 0);
  /* Slower than the last, it never says nothing is left while there is. */
  assert.ok(timeLeft({ elapsedS: 900, pct: 40, lengthS: 800, before }) > 300);
  assert.deepEqual([20, 70, 250, 4000].map(leftSays), ["Less than a minute left", "About a minute left", "About 4 minutes left", "About 1 h 7 min left"]);
  assert.deepEqual([takesSays(30), takesSays(300)], ["about a minute", "about 5 minutes"]);
  assert.deepEqual(tookOf({ startedAt: 1000, finishedAt: 61_000, durationS: 90 }), { wallS: 60, lengthS: 90 });
  assert.equal(tookOf({ startedAt: null, finishedAt: 61_000, durationS: 90 }), null);
  assert.equal(exportSays({ startedAt: 0, createdAt: 0, pct: 55, stage: "finishing the look" }, before, 800, 300_000).left, "About 5 minutes left");
});

test("every word the encoder and the job say about where they are is said as somebody would say it", () => {
  const said = [...readFileSync("container/render.mjs", "utf8").matchAll(/job\.stage = "([^"]+)"/g)].map((m) => m[1]).filter((t) => t !== "ready" && t !== "failed");
  assert.ok(said.length >= 6, String(said));
  for (const t of [...said, "cleaning up the sound: 3 left", "3 of 12 parts made", "12 of 12 parts made", "joining the parts", "", null]) assert.match(stageSays(t), /^[A-Z][a-z]/, String(t));
  assert.deepEqual([stageSays("3 of 12 parts made"), stageSays("finishing the look"), stageSays("cutting — 3 of 9"), stageSays("matching the levels"), stageSays(null)], ["Making part 4 of 12", "Finishing the picture and sound", "Putting the shots together", "Finishing the picture and sound", "Waiting for a machine"]);
});

test("told when it is done: only when asked, once, and an email that can't go is not the export's trouble", async () => {
  const { raw, db, id } = await world(), sent: Array<{ to: string; subject: string; text: string }> = [];
  const env = { DB: db, MAIL_FROM: "a@aldershot.io", APP_ORIGIN: "https://aldershot.io", EMAIL: { send: async (m: never) => void sent.push(m) } } as unknown as Env;
  await tellExport(env, "r1", null);
  assert.equal(sent.length, 0, "nobody asked");
  await askTell(db, id);
  await tellExport(env, "r1", null); await tellExport(env, "r1", null);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].to === "a@example.com" && / is ready$/.test(sent[0].subject) && sent[0].text.includes(`https://aldershot.io/p/${id}/film/export`));
  assert.match(exportMail({ id, title: "T" }, "It stopped.", "https://aldershot.io").text, /It stopped\./);
  /* Asked for after it ended: there is nothing to wait for. */
  raw.prepare("UPDATE renders SET tell = 0, state = 'ready'").run();
  await askTell(db, id);
  assert.equal((raw.prepare("SELECT tell FROM renders WHERE id = 'r1'").get() as { tell: number }).tell, 0);
  raw.prepare("UPDATE renders SET tell = 1").run();
  await tellExport({ ...env, EMAIL: { send: async () => { throw new Error("no"); } } } as unknown as Env, "r1", "It stopped.");
  /* Both ends of an export say it. */
  const job = readFileSync("src/film-render.ts", "utf8").split("export async function runFilmRender")[1];
  assert.match(job, /await tellExport\(env, renderId, message\)/); assert.match(job, /await tellExport\(env, renderId, null\)/);
});

test("a title card with the screen to itself has its picture, whatever the shot was before it was one", () => {
  for (const status of ["found", "wanted", "have"] as const) for (const mode of ["breathe", "silence"] as const) assert.ok(hasPicture({ picture: { kind: "card", what: "The end", status, ...(status === "found" ? { yours: true } : {}) }, sound: { mode, text: "", status: "" } } as never), `${status}, ${mode}`);
  assert.equal(pictureNeed({ picture: { kind: "card", what: "The end", status: "ghost" }, sound: { mode: "vo", text: "He left.", status: "draft" } } as never), "empty", "one under a line is a picture of it, still to make");
  assert.equal(pictureNeed({ picture: { kind: "sketch", what: "A door", status: "ghost" }, sound: { mode: "breathe", text: "", status: "" } } as never), "empty");
});
