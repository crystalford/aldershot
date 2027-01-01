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
import { computerNow } from "../src/home-now.ts";
import { clipsSay, aboutSays, placeSays, tillIn, againAll, arriving, arrivingStamp, holds, leftSays, shotStamp, tidyList } from "../src/home-arriving.ts";
import { claimNext, FETCHED_TERMS, queueWanted, TOGETHER_S, type FetchJob, type Wanted, windowsOf } from "../src/home-fetch.ts";
import { inBackground } from "../src/background.ts";
import { arrivingStrip, wayCount, wayFrame, wayLine, wayTile } from "../src/ui/pages/film-arriving.ts";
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
    "s1:1 now: Downloading now", "s1:2 next: Next in line to download", "s1:3 next: 2nd in line to download", "s1:4 failed: Your computer couldn’t get this one: The video isn’t there any more.",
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
  assert.equal((await arriving(db, "u1", "p", w, [], T0, says, T0))!.left, "about 7 minutes left", "a minute of this one still to go, then two, each three minutes after the one before");
  a = (await arriving(db, "u1", "p", w, [], T0, says, T0))!;
  assert.equal(a.shots.get("s1:3")!.says, "2nd in line to download, about 7 minutes");
  assert.deepEqual(a.shots.get("s1:3")!.clip, { head: "2nd in line", under: "about 7 minutes" });
  /* The computer is off: said, and no time is promised. One it began a minute ago says it isn't: it doesn't ask while it is working. */
  assert.equal((await arriving(db, "u1", "p", w, [], T0 - 3_600_000, says, T0))!.stalled, null);
  set(raw, 1, `claimed_at = ${T0 - 3_600_000}`);
  a = (await arriving(db, "u1", "p", w, [], T0 - 3_600_000, says, T0))!;
  assert.match(a.stalled!, /your computer/i);
  assert.deepEqual([a.left, a.shots.get("s1:2")!.says], [null, "Waiting for your computer"]);
  /* All in: nothing to say. */
  assert.equal(await arriving(db, "u1", "p", [], [clip(0, A)], T0, says, T0), null);
  assert.equal(arrivingStamp(null), "");
  assert.deepEqual([leftSays(20), leftSays(600), leftSays(3 * 3600)], ["about a minute left", "about 10 minutes left", "about 3 hours left"]);
});

test("another film's clips in front of this one's count, since the computer takes what was asked for last first", async () => {
  const { raw, db } = fresh();
  await queueWanted(db, "u1", "first", [want(1, A, 1), want(2, `${A}x`, 2)], T0 + 5);
  await queueWanted(db, "u2", "theirs", [want(1, A, 1)], T0 + 9);
  await queueWanted(db, "u1", "p", [want(1, B, 1)], T0);
  const a = (await arriving(db, "u1", "p", [want(1, B, 1)], [], T0, says, T0))!;
  assert.equal(a.shots.get("s1:1")!.says, "3rd in line to download", "and nobody else's");
  /* Its place is its video's: a hundred stretches of one that is in front of it are one ask. */
  raw.prepare("UPDATE home_fetch_jobs SET url = ? WHERE project_id = 'first'").run(A);
  assert.equal((await arriving(db, "u1", "p", [want(1, B, 1)], [], T0, says, T0))!.shots.get("s1:1")!.says, "2nd in line to download");
  raw.prepare("UPDATE home_fetch_jobs SET url = url || 'x' WHERE project_id = 'first' AND block = 2").run();
  assert.match(arrivingStrip("p", a, T0), /Your computer is getting 2 clips for something else first\./);
  raw.prepare("UPDATE home_fetch_jobs SET status = 'claimed' WHERE project_id = 'first' AND block = 1").run();
  assert.equal((await arriving(db, "u1", "p", [want(1, B, 1)], [], T0, says, T0))!.first, 2, "the one being fetched for another video counts too");
});

test("what was asked for last comes first, then the video the most shots are waiting on, then from the top; and the pages say the same order the computer goes in", async () => {
  const { raw, db } = fresh(), C = "https://www.youtube.com/watch?v=ccccccccccc", D = "https://www.youtube.com/watch?v=ddddddddddd";
  raw.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, seen_at, made_at) VALUES ('u1', 'h', 'abcd', ?, 1)").run(T0);
  const first = [want(1, A, 1), want(2, B, 1), want(3, C, 1), want(4, C, 100)], added = want(9, D, 1);
  await queueWanted(db, "u1", "p", first, T0);
  await queueWanted(db, "u1", "p", [added], T0 + 60_000);
  const a = (await arriving(db, "u1", "p", [...first, added], [], T0, says, T0))!;
  assert.deepEqual([9, 3, 4, 1, 2].map((i) => a.shots.get(`s1:${i}`)!.ahead), [0, 1, 1, 2, 3]);
  assert.deepEqual((await computerNow(db, "u1", T0))!.next.map((n) => n.what), ["Video 9", "Video 3", "Video 4", "Video 1"]);
  const took: string[] = [];
  for (let at = T0, j; (j = await claimNext(db, "u1", "6", at)); at += 3_600_000) { took.push(j.url); raw.prepare("UPDATE home_fetch_jobs SET status = 'done' WHERE status = 'claimed'").run(); }
  assert.deepEqual(took, [D, C, A, B]);
});

test("ACCEPTANCE: a stretch another of your videos has is played from there and never asked for; nobody else's is, nor one of a video that has been deleted", async () => {
  const { raw, db } = fresh();
  const made = (id: string, user: string) => raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES (?, ?, 't', 'film', 1, 1)").run(id, user);
  made("p", "u1"); made("theirs", "u2");
  const done = (id: string, user: string, project: string, key: string) => raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, from_s, to_s, at_s, status, r2_key, seconds, created_at) VALUES (?, ?, ?, 's7', 0, ?, 97, 157, 100, 'done', ?, 60, 1)").run(id, user, project, A, key);
  const w = [want(1, A, 110, 12)];
  done("o1", "u2", "theirs", "theirs.mp4"); done("o2", "u1", "deleted", "gone.mp4");
  assert.equal(await tidyList(db, "p", w, [], () => false, T0), 0);
  made("mine", "u1"); done("o3", "u1", "mine", "mine.mp4");
  assert.equal(await tidyList(db, "p", w, [], () => false, T0), 1);
  assert.deepEqual(raw.prepare("SELECT project_id, block, r2_key, start_ms, credit FROM film_clips").all().map((r) => ({ ...(r as object) })), [{ project_id: "p", block: 1, r2_key: "mine.mp4", start_ms: 13_000, credit: "A channel" }]);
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
  assert.equal(await againAll(db, "u1", "p"), 4, "the video's four, and not the material piece");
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
  assert.match(html, /Your computer is getting the clips: 1 of 3 are in/);
  assert.match(html, /Downloading now: Phil &lt;at&gt; the desk, from A channel/);
  assert.match(html, /\(for 40 seconds\)/);
  assert.deepEqual([...html.matchAll(/data-s="(\w+)"/g)].map((m) => m[1]), ["in", "now", "failed"], "a mark for each clip");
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

test("ACCEPTANCE: the bar always says what the home downloader is doing, nothing included: what it is on, what is next, how long, what came and what didn't", async () => {
  const { raw, db } = fresh();
  assert.equal(await computerNow(db, "u1", T0), null, "a person who hasn't got one is told nothing about it");
  raw.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, seen_at, made_at) VALUES ('u1', 'h', 'abcd', ?, 1)").run(T0 - 20_000);
  raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES ('p', 'u1', 'My film', 'film', 1, 1)").run();
  let c = (await computerNow(db, "u1", T0))!;
  assert.deepEqual([c.state, c.says, c.line, c.now, c.next, c.more], ["ready", "Downloader ready", "Your computer is on, with nothing to download. It checked in just now.", null, [], 0]);
  assert.equal((await computerNow(db, "u1", T0 + 3_600_000))!.says, "Computer off");

  await queueWanted(db, "u1", "p", [1, 2, 3, 4, 5, 6, 7].map((i) => want(i, A, i * 100)), T0);
  set(raw, 1, `status = 'claimed', claimed_at = ${T0 - 40_000}`);
  await queueWanted(db, "u2", "q", [want(1, B, 1)], T0 - 9);
  c = (await computerNow(db, "u1", T0))!;
  assert.deepEqual([c.says, c.now!.says, c.now!.each, c.more], ["Downloading 7 clips", "Downloading now", null, 2], "no time is given with nothing to go by");
  for (let k = 0; k < 3; k++) raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, title, created_at, claimed_at, done_at) VALUES (?, 'u1', 'gone', 's1', ?, 'https://x.example/v', 0, 'done', 'Older', 1, ?, ?)").run(`d${k}`, 20 + k, T0 - 200_000, T0 - 100_000);
  c = (await computerNow(db, "u1", T0))!;
  assert.deepEqual([c.state, c.says, c.now!.what, c.now!.of, c.now!.href, c.now!.says], ["working", "Downloading 7 clips, about 19 minutes", "Video 1", "My film", "/p/p", "about a minute left"]);
  assert.deepEqual(c.next.map((x) => x.says), ["Next in line, about 4 minutes", "2nd in line, about 7 minutes", "3rd in line, about 10 minutes", "4th in line, about 13 minutes"]);
  assert.deepEqual(c.next.map((x) => x.what), ["Video 2", "Video 3", "Video 4", "Video 5"], "and nobody else's");
  assert.deepEqual(c.came.map((x) => [x.what, x.of, x.href, x.says])[0], ["Older", null, null, "Came in 2 minutes ago"], "one for a project that is gone has nowhere to go");
  /* Fetching a long one it asks for nothing: still working. A claim left behind an hour ago isn't. */
  assert.equal((await computerNow(db, "u1", T0 + 10 * 60_000))!.state, "working");
  c = (await computerNow(db, "u1", T0 + 3_600_000))!;
  assert.deepEqual([c.state, c.says, c.now], ["off", "Downloader stopped, 7 clips waiting", null]);
  assert.match(c.line, /^The downloader stopped partway through a clip, and was last heard from 1 hour ago\. If your computer is asleep, it carries on when it wakes\. If it’s on, sign out of Windows/);
  /* One that says it is there while it works is taken at its word: gone quiet, it has stopped, however new the clip. */
  set(raw, 1, `beat_at = ${T0 - 20_000}`);
  assert.equal((await computerNow(db, "u1", T0 + 6 * 60_000))!.state, "off");
  set(raw, 1, "beat_at = NULL");
  assert.match(c.next[0].says, /^Next in line$/, "and no time is promised");
  set(raw, 2, `status = 'failed', error = 'Video unavailable. ', claimed_at = ${T0}`);
  assert.deepEqual((await computerNow(db, "u1", T0))!.failed.map((x) => [x.what, x.says]), [["Video 2", "The video isn’t there any more."]]);
  /* YouTube asked it to wait: on, not off, and when it carries on. */
  set(raw, 1, "status = 'queued', claimed_at = NULL");
  raw.prepare("UPDATE home_fetchers SET pause_until = ?").run(T0 + 14 * 60_000);
  c = (await computerNow(db, "u1", T0))!;
  assert.deepEqual([c.state, c.says], ["resting", "Downloader waiting, 6 clips to go"]);
  assert.match(c.line, /^YouTube asked your computer to slow down.*in about 14 minutes, at up to 20 videos an hour\. 6 clips to go\.$/);
  const a = (await arriving(db, "u1", "p", [want(3, A, 300)], [], T0, says, T0, { pause_until: T0 + 14 * 60_000 }))!;
  assert.match(a.stalled!, /in about 14 minutes, at up to 20 videos an hour\.$/);
  assert.equal(a.left, null, "and no time is promised that leaves the wait out");
  assert.ok(c.next.length > 1 && c.next.every((x) => /in line$/.test(x.says)), "nor for each");
  assert.match(clipsSay(a), /^Tell the person: their computer is on and going slowly on purpose\. 0 of 1 clips of this video are here, and the rest come by themselves\. YouTube asked your computer to slow down/);
  assert.equal((await computerNow(db, "u1", T0 + 3_600_000))!.state, "off");
  /* The hour's worth asked for: waiting on purpose, and said to be. */
  raw.prepare("UPDATE home_fetchers SET pause_until = NULL, asked = ?").run(JSON.stringify(Array.from({ length: 20 }, (_, k) => T0 - 2_400_000 + k * 60_000)));
  c = (await computerNow(db, "u1", T0))!;
  assert.equal(c.state, "resting");
  assert.match(c.line, /^Your computer has asked YouTube for 20 videos in the last hour.*in about 20 minutes\. 6 clips to go\.$/);
});

test("the place a shot's picture goes says where its clip is, and is never markup from somewhere else", async () => {
  const { raw, db } = fresh(), w = [want(1, A, 10), want(2, A, 100), want(3, A, 200)];
  await queueWanted(db, "u1", "p", w, T0);
  for (let k = 0; k < 3; k++) raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, created_at, claimed_at, done_at) VALUES (?, 'u1', 'other', 's1', ?, 'https://x.example/v', 0, 'done', 1, ?, ?)").run(`d${k}`, 20 + k, T0 - 200_000, T0 - 100_000);
  set(raw, 1, `status = 'claimed', claimed_at = ${T0 - 70_000}`);
  set(raw, 3, "status = 'failed', error = '<b>gone</b>'");
  const a = (await arriving(db, "u1", "p", w, [], T0, says, T0))!, on = (i: number) => a.shots.get(`s1:${i}`)!;
  assert.match(wayFrame(on(1), "p", "s1:1"), new RegExp(`class="way-ring" data-going="${T0 - 70_000}" data-each="100"`), "counted by the page from when it began");
  assert.match(wayFrame(on(1), "p", "s1:1"), /<b>Downloading<\/b><span[^>]*data-says>about 30 seconds left</);
  assert.match(wayFrame(on(2), "p", "s1:2"), /<b>Next in line<\/b><span>about 4 minutes</);
  const bad = wayFrame(on(3), "p", "s1:3");
  assert.ok(bad.includes("&lt;b&gt;gone") && !bad.includes("<b>gone") && bad.includes('action="/p/p/film/shot/fetch" data-again') && bad.includes('value="s1:3"'));
  assert.deepEqual([wayTile(on(2)), wayTile(on(3))].map((t) => /<b>([^<]*)/.exec(t)![1]), ["Next", "Didn’t come"]);
  assert.deepEqual([0, 1, 2, 3, 10, 20, 21, 111].map(placeSays).map((x) => x.split(" ")[0]), ["Next", "2nd", "3rd", "4th", "11th", "21st", "22nd", "112th"]);
  assert.deepEqual([4, 34, 70, 200, 6000].map(aboutSays), ["about 10 seconds", "about 30 seconds", "about a minute", "about 3 minutes", "about 2 hours"]);
  assert.deepEqual([tillIn(24, null, 29, T0), tillIn(24, null, 29, T0, { most: 12, used: 0 }), tillIn(400, null, 9, T0, { most: 12, used: 9 })].map((x) => Math.floor(x / 60)), [90, 150, 69], "spread over the hour, as slowly as it is going now, and one that takes longer than the gap is followed by a breath");
  assert.ok(tillIn(100, T0 - 900_000, -1, T0) > 0, "one that has gone on too long is never said to be done");
});

test("ACCEPTANCE: parts of one video that are near each other are one download, which goes on every shot it holds; ones far apart are their own", async () => {
  const { raw, db } = fresh();
  const w = [want(1, A, 325, 9), want(2, B, 10), want(3, A, 368, 17), want(4, A, 343, 5), want(5, A, 500)];
  await queueWanted(db, "u1", "p", w, T0);
  const rows = raw.prepare("SELECT block, from_s, to_s, at_s FROM home_fetch_jobs ORDER BY block").all() as Array<{ block: number; from_s: number; to_s: number; at_s: number }>;
  assert.deepEqual(rows.map((r) => [r.block, r.from_s, r.to_s, r.at_s]), [[1, 322, 389, 325], [2, 7, 24, 10], [3, 322, 389, 368], [4, 322, 389, 343], [5, 497, 514, 500]]);
  /* The first of them arrives, and is what all three were waiting for. */
  const file = { status: "done" as const, r2_key: "k", url: A, from_s: 322, to_s: 389, seconds: 67 };
  assert.deepEqual(w.map((x) => holds(file, x)), [true, false, true, true, false]);
  /* No more than five minutes of a video at once, however close its parts are. */
  const many = windowsOf(Array.from({ length: 20 }, (_, k) => want(k, A, k * 30, 20)));
  assert.ok(many.every((x) => x.to - x.from <= TOGETHER_S) && new Set(many.map((x) => x.from)).size === 2, JSON.stringify(many));
  assert.ok(many.every((x, k) => x.from <= Math.max(0, k * 30 - 3) && x.to >= k * 30 + 20), "and each has the whole of its own part in it");
});
