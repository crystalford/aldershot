/**
 * WHAT WAITS FOR THE DOWNLOADER AND ISN'T A CLIP (src/home-now.ts, decision
 * 251), in the person's terms: my chat asked to look at six videos, so the top
 * of the page says six things are waiting and when the next one goes, never
 * that there is nothing; each is called what I saved it as; and I can see that
 * Canopticon has had its turns.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { computerNow, thingsOf, turnsOf } from "../src/home-now.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const MIN = 60_000, T0 = 1_798_850_000_000, P = "01MB92NYBCCPB0B25CCPKHM8X3", V = (n: number) => `video00000${n}`;
function world(version = "one-4") {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES (?, 'u1', 'Factory', 'film', 1, 1)").run(P);
  raw.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, seen_at, made_at, version, asked, told) VALUES ('u1', 'h', 'abcd', ?, 1, ?, ?, ?)").run(T0 - 20_000, version, JSON.stringify([T0 - 50 * MIN, T0 - 35 * MIN, T0 - 20 * MIN, T0 - 5 * MIN]), JSON.stringify([1, 2, 3].map((h) => ({ at: T0 - h * 60 * MIN, hour: 4 }))));
  let n = 0;
  const look = (kind: string, ask: string, status: string, o: { user?: string; hunt?: string; claimed?: number; done?: number } = {}) => void raw.prepare("INSERT INTO home_looks (id, user_id, hunt_id, kind, ask, status, created_at, claimed_at, done_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(`l${++n}`, o.user ?? "u1", o.hunt ?? `see:${P}`, kind, ask, status, T0 - 90 * MIN + n, o.claimed ?? null, o.done ?? null);
  const both = (v: string, status: string, o = {}) => { look("words", v, status, o); look("frames", v, status, o); };
  return { raw, db, look, both, now: async (at = T0) => (await computerNow(db, "u1", at))! };
}

test("ACCEPTANCE: looks and searches waiting are things waiting, with when the next one goes; a video's pictures and words are one thing", async () => {
  const w = world();
  assert.deepEqual([(await w.now()).state, (await w.now()).says], ["ready", "Downloader ready"]);
  for (let k = 1; k <= 5; k++) w.both(V(k), "queued");
  w.look("frames", `${V(1)} 10-20`, "queued");
  w.look("search", "treachery by any other name", "queued", { hunt: `line:${P}` });
  w.both(V(9), "queued", { user: "u2" });
  w.raw.prepare("INSERT INTO material (id, project_id, user_id, kind, url, title, created_at) VALUES ('m', ?, 'u1', 'clip', ?, 'GM Norwood closing', 1)").run(P, `https://www.youtube.com/watch?v=${V(1)}`);
  const c = await w.now();
  assert.deepEqual([c.state, c.says], ["resting", "6 things waiting, next in 10 minutes"]);
  assert.equal(c.line, "Your computer is on. 6 things waiting, and the next goes in 10 minutes. YouTube has been turning your computer away, so it asks for 4 things an hour at most.");
  assert.deepEqual([c.next[0].what, c.next[0].of, c.next[0].href, c.next[0].says], ["Look at “GM Norwood closing”", "Factory", `/p/${P}`, "Goes in 10 minutes"]);
  assert.deepEqual([c.next[1].what, c.next.length, c.more], ["Look at a video", 4, 2]);
  assert.equal((await w.now(T0 + 60 * MIN)).says, "Computer off, 6 things waiting");
  w.raw.exec("UPDATE home_fetchers SET paused = 1");
  assert.equal((await w.now()).says, "Downloader paused, 6 things waiting");
});

test("being looked at now, and just come back, are said too; beside clips, both are counted", async () => {
  const w = world();
  w.both(V(1), "claimed", { claimed: T0 - 5_000 });
  w.look("words", V(2), "done", { done: T0 - 12 * MIN }); w.look("frames", V(2), "queued");
  w.both(V(3), "done", { done: T0 - 7 * MIN, hunt: "see:none" });
  let c = await w.now();
  assert.deepEqual([c.state, c.says, c.now!.says], ["working", "Looking at YouTube, 1 more waiting", "Looking now"], "half a look is still a look waiting");
  assert.deepEqual(c.came.map((x) => [x.what, x.of, x.says]), [["Look at a video", null, "Came back 7 minutes ago"]]);
  w.raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, title, created_at) VALUES ('j', 'u1', ?, 's1', 1, 'https://x.example/v', 0, 'queued', 'A clip', 1)").run(P);
  c = await w.now();
  assert.equal(c.says, "Downloading 1 clip");
  assert.match(c.line, /2 are looks and searches a chat asked for\.$/);
});

test("whose turns they were: what the pace has that isn't ours is Canopticon's", async () => {
  assert.deepEqual(turnsOf([1, 2, 3].map((k) => T0 - k * 15 * MIN).concat(T0 - 70 * MIN), [T0 - 15 * MIN + 12_000, T0 - 45 * MIN + 11_000], T0), { ours: 2, theirs: 1 });
  const w = world();
  w.both(V(1), "done", { claimed: T0 - 50 * MIN + 12_000, done: T0 - 50 * MIN + 20_000 });
  w.both(V(2), "done", { claimed: T0 - 5 * MIN + 12_000, done: T0 - 5 * MIN + 20_000 });
  assert.equal((await w.now()).turns, "It asks YouTube for Aldershot and Canopticon in turn. In the last hour: 2 for Aldershot, 2 for Canopticon.");
  assert.equal((await world("9").now()).turns, null, "the older program works for one");
});

test("a thing's name is its own words, and a part of a video is that video", () => {
  const r = (kind: string, ask: string, status = "queued") => ({ kind, ask, hunt_id: "see:none", status, claimed_at: null, done_at: null });
  assert.deepEqual(thingsOf([r("frames", `${V(1)} 3-9`), r("words", V(1)), r("search", V(1)), r("frames", V(2), "failed"), r("frames", V(3)), r("words", V(3), "done")]).map((t) => [t.key, t.search, t.open]), [[V(1), false, true], [V(1), true, true], [V(2), false, false], [V(3), false, true]]);
});
