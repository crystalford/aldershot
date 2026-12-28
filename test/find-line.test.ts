/** WHERE A FAMOUS LINE CAN BE FOUND (decision 117). */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { findLine, lineSearch, worthReading } from "../src/find-line.ts";
import { waitSays } from "../src/film-said-where.ts";
import { answerLook, claimLook, failLook, type Result } from "../src/home-look.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const r = (id: string, secs: number | null, views = 10): Result => ({ id: id.padEnd(11, "0"), title: id, channel: "Somebody", secs, views });
const world = () => { const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF"); return fakeD1(raw) as unknown as D1Database; };
const captions = (lines: Array<[number, number, string]>) => JSON.stringify({ events: lines.map(([s, e, t]) => ({ tStartMs: s * 1000, dDurationMs: (e - s) * 1000, segs: [{ utf8: t }] })) });

test("a short copy is read before a long one, and a ten-hour loop never", () => {
  assert.deepEqual(worthReading([r("loop", 36_000, 9e6), r("episode", 1300, 500), r("scene", 90, 50), r("clip", 4, 20), r("bigclip", 6, 900)]).map((x) => x.title), ["bigclip", "clip", "scene", "episode"]);
  assert.equal(lineSearch("“I'll allow it.”", "Community, Chang"), "I'll allow it. Community, Chang");
});

test("ACCEPTANCE: asked twice, it goes from searching to the video and the second; a copy with no captions is offered as itself; nothing is guessed", async () => {
  const db = world(), ask = (at: number) => findLine(db, "u1", "p1", "I'll allow it", "Community, Chang", at);
  let at = Date.now();
  assert.equal((await ask(at)).state, "searching");
  assert.equal((await ask(at + 1)).state, "searching", "and isn't asked for twice");
  const l = (await claimLook(db, "u1", at + 2))!;
  assert.deepEqual([l.kind, l.ask], ["search", "I'll allow it Community, Chang"]);
  assert.equal(await claimLook(db, "u1", at + 3), null);
  await answerLook(db, "u1", l.id, JSON.stringify({ entries: [{ id: "sceneAAAAAA", title: "Chang in class", channel: "Community", duration: 95, view_count: 5 }, { id: "clipAAAAAAA", title: "ill allow it", duration: 3, view_count: 7 }, { id: "otherAAAAAA", title: "Best of Chang", duration: 400, view_count: 7 }] }), at + 4);
  assert.equal((await ask(at + 5)).state, "reading");
  const said: Record<string, string> = { sceneAAAAAA: captions([[10, 12, "No fighting in class"], [12, 14, "I'll allow it"]]), otherAAAAAA: captions([[1, 3, "Hello"]]) };
  for (let w = await claimLook(db, "u1", at + 6); w; w = await claimLook(db, "u1", at + 6)) { if (said[w.ask]) await answerLook(db, "u1", w.id, said[w.ask], at + 7); else await failLook(db, "u1", w.id, "NO WORDS", at + 7); }
  const got = await ask(at + 8);
  assert.equal(got.state, "done");
  assert.deepEqual(got.said.map((s) => [s.video.id, s.hits[0].atS, s.hits[0].endS]), [["sceneAAAAAA", 12, 14]]);
  assert.deepEqual([got.likely.map((v) => v.id), got.not.map((v) => v.id)], [["clipAAAAAAA"], ["otherAAAAAA"]]);
});

test("a search that couldn't be made says why, and is made again later", async () => {
  const db = world(), at = Date.now();
  await findLine(db, "u1", "p1", "No.", "", at);
  for (let k = 0; k < 3; k++) { const l = (await claimLook(db, "u1", at + k * 7e4))!; await failLook(db, "u1", l.id, "No internet", at + k * 7e4); }
  const got = await findLine(db, "u1", "p1", "No.", "", at + 3e5);
  assert.deepEqual([got.state, got.why], ["failed", "No internet"]);
  assert.equal((await findLine(db, "u1", "p1", "No.", "", at + 4e6)).state, "searching");
});

test("YouTube asking for a pause stops every video's captions until it is over, and that is what is said", async () => {
  const db = world(), at = Date.now(), ask = (t: number) => findLine(db, "u1", "p1", "No.", "", t);
  await ask(at);
  await answerLook(db, "u1", (await claimLook(db, "u1", at))!.id, JSON.stringify({ entries: ["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"].map((id) => ({ id, title: id, duration: 90 })) }), at);
  assert.deepEqual([(await ask(at + 1)).state, (await ask(at + 1)).until], ["reading", undefined], "nothing is stopping it yet");
  await failLook(db, "u1", (await claimLook(db, "u1", at + 2))!.id, "HTTP Error 429: Too Many Requests", at + 2);
  assert.equal(await claimLook(db, "u1", at + 60_000), null, "the other two aren't asked for, to be refused as well");
  const got = await ask(at + 60_000);
  assert.equal(got.until, at + 2 + 15 * 60_000);
  assert.match(waitSays(got.until, at + 60_000), /slow down.*in about 14 minutes/);
  assert.ok(await claimLook(db, "u1", at + 16 * 60_000), "and it goes on by itself");
  assert.equal((await ask(at + 16 * 60_000)).until, undefined);
});
