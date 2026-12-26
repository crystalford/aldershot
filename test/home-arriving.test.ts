/**
 * CLIPS ON THEIR WAY (decision 96), in the person's terms: the film says how
 * many of its clips are in, which is coming down now, how long is left, and
 * which didn't come; every page says what is going on; a stretch of video
 * already here is used and not fetched twice; and what no shot wants any
 * more is taken off the list, without being forgotten.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { againAll, arriving, arrivingStamp, holds, leftSays, shotStamp, tidyList } from "../src/home-arriving.ts";
import { FETCHED_TERMS, queueWanted, type FetchJob, type Wanted } from "../src/home-fetch.ts";
import { inBackground } from "../src/background.ts";
import { arrivingStrip, wayCount, wayLine } from "../src/ui/pages/film-arriving.ts";
import { liveMarker, liveScript } from "../src/ui/pages/film-live.ts";
import type { FilmClip } from "../src/film-clips.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const T0 = Date.UTC(2026, 11, 26, 14);
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};
const A = "https://www.youtube.com/watch?v=aaaaaaaaaaa", B = "https://www.youtube.com/watch?v=bbbbbbbbbbb";
const want = (i: number, url: string, startS: number, shotS = 10, spoken = false): Wanted => ({ ref: { section: "s1", i }, find: { url, startS, title: `Video ${i}`, channel: "A channel", at: T0, ref: { section: "s1", i } } as unknown as Wanted["find"], shotS, spoken });
const clip = (i: number, url: string) => ({ ref: { section: "s1", i }, stock: { licence: FETCHED_TERMS, url } }) as unknown as FilmClip;
const says = (w: { ref: { i: number } }) => `shot ${w.ref.i}`;
type Raw = DatabaseSync;
const set = (raw: Raw, block: number, cols: string) => raw.prepare(`UPDATE home_fetch_jobs SET ${cols} WHERE block = ?`).run(block);
const states = (raw: Raw) => (raw.prepare("SELECT block, status FROM home_fetch_jobs ORDER BY block, created_at").all() as Array<{ block: number; status: string }>).map((r) => `${r.block} ${r.status}`);

test("the film says how many are in, which is downloading, how many are in front of each, how long is left, and which didn't come", async () => {
  const { raw, db } = fresh();
  const w = [want(1, A, 10), want(2, A, 100), want(3, B, 5), want(4, B, 50)];
  assert.equal(await arriving(db, "u1", "p", w, [], T0, says, T0), null, "nothing asked for, nothing to say");
  await queueWanted(db, "u1", "p", w, T0);
  set(raw, 1, `status = 'claimed', claimed_at = ${T0 - 40_000}`);
  set(raw, 4, "status = 'failed', error = 'Video unavailable. '");
  let a = (await arriving(db, "u1", "p", w, [clip(0, A), clip(9, "x")], T0, says, T0))!;
  assert.deepEqual([a.in, a.of, a.waiting, a.failed, a.firstFailed, a.stalled, a.left], [2, 6, 3, 1, "s1:4", null, null], "no time is guessed with nothing to go on");
  assert.deepEqual(a.now, { what: "shot 1", from: "A channel", since: T0 - 40_000, sending: false });
  assert.deepEqual([...a.shots].map(([k, s]) => `${k} ${s.state}: ${s.says}`), [
    "s1:1 now: Downloading now", "s1:2 next: Downloads next", "s1:3 next: In line to download, 1 ahead of it", "s1:4 failed: Your computer couldn’t get this one: Video unavailable.",
  ]);
  /* Begun sending: it is on the computer and on its way here. */
  const before = arrivingStamp(a);
  set(raw, 1, "upload_id = 'up'");
  a = (await arriving(db, "u1", "p", w, [], T0, says, T0))!;
  assert.equal(a.shots.get("s1:1")!.says, "Downloaded, coming in now");
  assert.notEqual(arrivingStamp(a), before, "and the open page notices");
  /* From how long the last ones took, and the wait between two. */
  for (let k = 0; k < 3; k++) {
    assert.equal((await arriving(db, "u1", "p", w, [], T0, says, T0))!.left, null, `${k} is too few to go by`);
    raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, created_at, claimed_at, done_at) VALUES (?, 'u1', 'other', 's1', ?, 'https://x.example/v', 0, 'done', 1, ?, ?)").run(`d${k}`, 20 + k, T0 - 200_000, T0 - 100_000);
  }
  assert.equal((await arriving(db, "u1", "p", w, [], T0, says, T0))!.left, "about 6 minutes left", "three to go at 100 seconds and a 20 second wait each");
  /* The computer is off: said, and no time is promised. */
  a = (await arriving(db, "u1", "p", w, [], T0 - 3_600_000, says, T0))!;
  assert.match(a.stalled!, /your computer/i);
  assert.deepEqual([a.left, a.shots.get("s1:2")!.says], [null, "Waiting for your computer"]);
  /* All in: nothing to say. */
  assert.equal(await arriving(db, "u1", "p", [], [clip(0, A)], T0, says, T0), null);
  assert.equal(arrivingStamp(null), "");
  assert.deepEqual([leftSays(20), leftSays(600), leftSays(3 * 3600)], ["about a minute left", "about 10 minutes left", "about 3 hours left"]);
});

test("another film's clips in front of this one's count, since the computer takes them in turn", async () => {
  const { raw, db } = fresh();
  await queueWanted(db, "u1", "first", [want(1, A, 1), want(2, A, 2)], T0 - 5);
  await queueWanted(db, "u2", "theirs", [want(1, A, 1)], T0 - 9);
  await queueWanted(db, "u1", "p", [want(1, B, 1)], T0);
  const a = (await arriving(db, "u1", "p", [want(1, B, 1)], [], T0, says, T0))!;
  assert.equal(a.shots.get("s1:1")!.says, "In line to download, 2 ahead of it", "and nobody else's");
  assert.match(arrivingStrip("p", a, T0), /Your computer is getting 2 clips for something else first\./);
  raw.prepare("UPDATE home_fetch_jobs SET status = 'claimed' WHERE project_id = 'first' AND block = 1").run();
  assert.equal((await arriving(db, "u1", "p", [want(1, B, 1)], [], T0, says, T0))!.first, 2, "the one being fetched for another film counts too");
});

test("a stretch already here goes on the next shot from the right second, and isn't asked for again", async () => {
  const { raw, db } = fresh();
  await queueWanted(db, "u1", "p", [want(1, A, 100, 10)], T0);
  /* Asked for 97 to 114; it all came. */
  set(raw, 1, "status = 'done', r2_key = 'k1.mp4', seconds = 60, to_s = 157");
  const more = want(2, A, 110, 12);
  await queueWanted(db, "u1", "p", [more, want(3, A, 150, 12), want(4, B, 110, 3)], T0);
  assert.equal(await tidyList(db, "p", [more, want(3, A, 150, 12), want(4, B, 110, 3)], [clip(1, A)], () => false, T0), 1, "the one inside it; not one that runs past its end, nor another video's");
  const on = raw.prepare("SELECT block, r2_key, start_ms, from_url FROM film_clips").all().map((r) => ({ ...(r as object) }));
  assert.deepEqual(on, [{ block: 2, r2_key: "k1.mp4", start_ms: 13_000, from_url: A }], "110 is thirteen seconds into a file that starts at 97");
  assert.deepEqual(states(raw), ["1 done", "2 dropped", "3 queued", "4 queued"]);
  /* Somebody took it off: it isn't put back. */
  raw.prepare("UPDATE film_clips SET off = 1").run();
  assert.equal(await tidyList(db, "p", [more], [], () => false, T0), 0);
  /* Somebody speaking, with no end said, is fetched with room for the whole thought. */
  assert.equal(await tidyList(db, "p", [want(5, A, 110, 12, true)], [], () => false, T0), 0);
  assert.equal(await tidyList(db, "p", [want(5, A, 110, 12, true)], [], () => true, T0), 1);
  const j = { status: "done", r2_key: "k", url: A, from_s: 97, to_s: 157, seconds: 60 } as FetchJob;
  assert.deepEqual([holds(j, want(1, A, 96)), holds(j, want(1, A, 97, 60)), holds(j, want(1, A, 98, 60)), holds({ ...j, status: "queued" } as FetchJob, want(1, A, 100)), holds({ ...j, seconds: null } as FetchJob, want(1, A, 100)), holds(j, want(1, B, 100))], [false, true, false, false, false, false]);
});

test("what no shot wants comes off the list and comes back if the shot does; one being fetched, and more of a clip that is in, are left", async () => {
  const { raw, db } = fresh();
  const w = [want(1, A, 10), want(2, A, 200), want(3, B, 5), want(4, B, 50)];
  await queueWanted(db, "u1", "p", w, T0);
  raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, created_at) VALUES ('m1', 'u1', 'p', 'material-x', 0, 'https://x.example/v', 0, 'queued', 1)").run();
  set(raw, 2, "status = 'claimed'");
  await tidyList(db, "p", [w[0]], [clip(3, B)], () => false, T0);
  assert.deepEqual(states(raw), ["0 queued", "1 queued", "2 claimed", "3 queued", "4 dropped"], "the material piece isn't a shot's, and stays");
  await tidyList(db, "p", w, [], () => false, T0);
  assert.deepEqual(states(raw), ["0 queued", "1 queued", "2 claimed", "3 queued", "4 queued"]);
  raw.prepare("UPDATE home_fetch_jobs SET status = 'failed', tries = 3").run();
  assert.equal(await againAll(db, "u2", "p"), 0, "only their own");
  assert.equal(await againAll(db, "u1", "p"), 4, "the film's four, and not the material piece");
});

test("every page says what is going on, with what it is for, and says once what is going on twice", async () => {
  const { raw, db } = fresh();
  assert.deepEqual(await inBackground(db, "u1", T0), []);
  raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES ('p', 'u1', 'My film', 'film', 1, 1)").run();
  await queueWanted(db, "u1", "p", [want(1, A, 1), want(2, A, 50)], T0);
  await queueWanted(db, "u2", "q", [want(1, A, 1)], T0);
  raw.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, seen_at, made_at) VALUES ('u1', 'h', 'abcd', ?, 1)").run(T0);
  assert.deepEqual(await inBackground(db, "u1", T0), [{ says: "2 clips downloading", of: "My film", href: "/p/p" }]);
  assert.equal((await inBackground(db, "u1", T0 + 3_600_000))[0].says, "2 clips waiting for your computer");
  raw.prepare("UPDATE home_fetch_jobs SET status = 'done'").run();
  const now = Date.now();
  for (const [id, type, pct] of [["j1", "draw", 0], ["j2", "draw", 0], ["j3", "render", 40], ["j4", "something-new", 0]] as const)
    raw.prepare("INSERT INTO jobs (id, user_id, type, ref_id, state, pct, created_at) VALUES (?, 'u1', ?, 'p', 'running', ?, ?)").run(id, type, pct, now);
  assert.deepEqual((await inBackground(db, "u1", now)).map((d) => `${d.says} / ${d.of} / ${d.href}`), ["Sketch is drawing / My film / /p/p", "Making a video file, 40% done / My film / /p/p", "Working / My film / /p/p"]);
});

test("the strip and the cards say it in words, a failed one can be asked for again, and the open page keeps up without loading again", async () => {
  const { raw, db } = fresh();
  const w = [want(1, A, 10), want(2, A, 100)];
  await queueWanted(db, "u1", "p", w, T0);
  set(raw, 1, `status = 'claimed', claimed_at = ${T0 - 40_000}`);
  set(raw, 2, "status = 'failed', error = '<b>gone</b>'");
  const a = (await arriving(db, "u1", "p", w, [clip(0, A)], T0, () => "Phil <at> the desk", T0))!;
  const html = arrivingStrip("p", a, T0);
  assert.match(html, /Getting your clips: 1 of 3 are in/);
  assert.match(html, /Downloading now: Phil &lt;at&gt; the desk, from A channel/);
  assert.match(html, /\(for 40 seconds\)/);
  assert.match(html, /width:33%/);
  assert.match(html, /1 clip didn’t come\./);
  assert.match(html, /action="\/p\/p\/film\/clips\/again"/);
  assert.match(wayLine(a.shots.get("s1:2")!), /&lt;b&gt;gone/, "a program's own words are never markup");
  assert.equal(arrivingStrip("p", null, T0), "<div data-arriving hidden></div>", "its place is kept, for the page to fill");
  assert.deepEqual([wayCount(0), wayCount(1), wayCount(3)], ["", "1 clip on the way", "3 clips on the way"]);
  /* The page asks while any is coming, on the film's own page only. */
  assert.match(liveMarker("p", "s", false, arrivingStamp(a)), /data-waiting="1"[^>]*data-way="/);
  assert.match(liveMarker("p", "s", false, ""), /data-waiting="0"/);
  assert.doesNotMatch(liveMarker("p", "s", true), /data-way/);
  const js = liveScript();
  assert.doesNotThrow(() => new Function(`return async () => {${js.replace(/<\/?script[^>]*>/g, "")}}`), "it is a script a browser can read");
  assert.deepEqual([shotStamp(a.shots.get("s1:1")), shotStamp(a.shots.get("s1:2")), shotStamp(undefined)], [{ stamp: "now", waiting: true }, { stamp: "failed", waiting: false }, { stamp: "in", waiting: false }]);
});
