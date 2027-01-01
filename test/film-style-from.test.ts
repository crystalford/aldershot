/**
 * USE THE STYLE OF ANOTHER VIDEO (decision 224), in the person's terms: pick
 * a video of mine, and this one is cut and looks the same; what it is about is
 * left alone; I'm told what changed; and one press puts it back.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { changeSettings, getSettings } from "../src/film-settings.ts";
import { namesOf, styleFrom, stylePutBack, STYLE_SWITCHES } from "../src/film-style-from.ts";
import { WIDE_RULES } from "../src/film-wide.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  return fakeD1(raw) as unknown as D1Database;
}
const style = async (db: D1Database, id: string): Promise<Record<string, unknown>> => { const s = await getSettings(db, id); return { ...Object.fromEntries(STYLE_SWITCHES.map((r) => [r, s.wide[r]])), finish: s.finish, room: s.room, look: s.look }; };
const about = async (db: D1Database, id: string) => { const s = await getSettings(db, id); return [s.count, s.words, ...WIDE_RULES.filter((r) => !(STYLE_SWITCHES as readonly string[]).includes(r)).map((r) => s.wide[r])]; };

test("ACCEPTANCE: it is cut and looks like the other, what it is about stays, and one press puts all of it back", async () => {
  const db = world();
  await changeSettings(db, "a", { switches: { captions: true, match: true, touches: false, facts: true, loop: true, camera: false, strict: true, read: true }, finish: "film", room: "tight", look: "painted", count: "Houses lost", words: "slow" }, 10);
  await changeSettings(db, "b", { switches: { credits: false, captions: false }, count: "Trees" }, 20);
  const was = await style(db, "b"), its = await about(db, "b");
  const back = await styleFrom(db, "b", "a", 30);
  assert.deepEqual(await style(db, "b"), await style(db, "a"));
  assert.deepEqual(await about(db, "b"), its, "its count, its words, its facts, and the two that stop something going out");
  const names = namesOf(back);
  assert.ok(names.includes("The finish") && names.includes("Captions on every spoken line") && names.includes("How much room after each line") && !names.includes("The house look"));
  assert.equal(await styleFrom(db, "b", "a", 40), "", "and again, nothing is different");
  await stylePutBack(db, "b", back, 50);
  assert.deepEqual(await style(db, "b"), was);
  assert.deepEqual(await about(db, "b"), its);
});

test("a video with its finish or its pacing switched off is taken as it is, and put back", async () => {
  const db = world();
  await changeSettings(db, "a", { switches: {}, finish: "glow", room: "loose" }, 10);
  await changeSettings(db, "a", { switches: { house: false, pace: false } }, 20);
  const was = await style(db, "b"), back = await styleFrom(db, "b", "a", 30), now = await style(db, "b");
  assert.ok(now.house === false && now.pace === false);
  await stylePutBack(db, "b", back, 40);
  assert.deepEqual(await style(db, "b"), was);
  /* The other way: what was off with something kept under it goes off again. */
  const mine = await style(db, "a"), other = await styleFrom(db, "a", "b", 50);
  assert.equal((await style(db, "a")).house, true);
  await stylePutBack(db, "a", other, 60);
  assert.equal((await style(db, "a")).house, mine.house);
  assert.equal((await style(db, "a")).pace, mine.pace);
});

test("an address somebody has typed in changes nothing it shouldn't", async () => {
  const db = world(), its = await about(db, "b"), was = await style(db, "b");
  for (const x of ["", "strict.1,read.0", "finish.nothing", "captions", "x.y.z", "look.<b>", "camera.0"]) { await stylePutBack(db, "b", x, 10); assert.deepEqual(namesOf(x).filter((n) => /[<>]/.test(n)), []); }
  assert.deepEqual([await about(db, "b"), await style(db, "b")], [its, was]);
});
