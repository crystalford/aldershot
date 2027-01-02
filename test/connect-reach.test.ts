/**
 * WHAT A CONNECTED CHAT CAN LOOK FOR BY ITSELF (src/connect-reach.ts, decision
 * 250), in the person's terms: when YouTube is slow my chat is told how long
 * it will be and gets on with something else; it can look through the free
 * libraries and break an old film into shots before I have a script; and it
 * can't spend my money on Scout unless I have said it may, and how often.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { connectServer, INSTRUCTIONS } from "../src/connect-tools.ts";
import { lineSays, scoutLeave, setScoutLeave } from "../src/connect-reach.ts";
import type { JobMessage } from "../src/queue.ts";
import { claudeBlock } from "../src/ui/pages/connect.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const text = (r: any): string => r.content[0].text, MIN = 60_000;
const ok = (v: unknown) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => v });
const DOC = { identifier: "bread-1937", title: "Our Daily Bread", date: "1937-01-01", creator: "Prelinger", licenseurl: "https://creativecommons.org/publicdomain/mark/1.0/", mediatype: "movies" };
/** The libraries, as they answer: the Archive has one film, Commons is down, and NASA has nothing. */
const web = async (u: string) => {
  const url = String(u);
  if (url.includes("advancedsearch")) return ok({ response: { docs: [DOC] } });
  if (url.includes("/metadata/")) return ok({ metadata: { ...DOC }, files: [{ name: "bread_512kb.mp4", format: "512Kb MPEG4", size: "5000000" }] });
  if (url.includes("wikimedia")) return { ok: false, status: 503, headers: { get: () => null }, json: async () => ({}) };
  if (url.includes("nasa.gov")) return ok({ collection: { items: [] } });
  throw new Error(`nobody should ask ${url}`);
};
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, sent: JobMessage[] = [], tiles: any[] = [];
  let keyed = true;
  raw.prepare("INSERT INTO v2_users (id, email, is_owner, created_at) VALUES ('u1', 'a@example.com', 1, 1)").run();
  const s = connectServer(db, "u1", "g1", "https://aldershot.io", async (_, t) => { tiles.push(t); return new Uint8Array([1]); }, null, undefined, async (m) => void sent.push(m), null, { get: web as never, pixabay: async () => null, claude: async () => keyed });
  await s.call("start_collecting", { title: "Plants" });
  const id = (raw.prepare("SELECT id FROM v2_projects").get() as { id: string }).id;
  return { raw, db, sent, tiles, id, key: (v: boolean) => { keyed = v; }, call: async (n: string, a: object = {}) => (await s.call(n, { film_id: id, ...a })) as any };
}

test("ACCEPTANCE: eight previews asked for when YouTube has been refusing him: each is told its place and how long, never “a minute”", async () => {
  const w = await world(), now = Date.now(), told = [1, 2, 3].map((h) => ({ at: now - h * 60 * MIN, hour: 4 }));
  w.raw.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, made_at, seen_at, version, asked, told) VALUES ('u1', 'h', 't', 1, ?, 'one-3', ?, ?)").run(now, JSON.stringify([now - 5 * MIN]), JSON.stringify(told));
  const ids = ["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc", "ddddddddddd", "eeeeeeeeeee"], says: string[] = [];
  for (const v of ids) says.push(text(await w.call("look_at_video", { url: `https://www.youtube.com/watch?v=${v}` })));
  assert.match(says[0], /It is in line\. YouTube has been refusing.*asks it for 4 things an hour at most, for Aldershot and Canopticon together/);
  assert.match(says[4], /with 4 ahead of it.*between an hour and 2 and a half hours\..*search_archives/);
  assert.ok(says.every((x) => !/in a minute/.test(x)), says.join("\n"));
  assert.match(text(await w.call("look_at_video", { url: `https://www.youtube.com/watch?v=${ids[1]}` })), /with 1 ahead/, "asked again, it keeps its place");
  assert.match(text(await w.call("find_line", { line: "treachery by any other name" })), /searches YouTube for.*with 5 ahead of it/);
});

test("when YouTube isn't refusing anybody, a minute is a minute", () => {
  const now = Date.now();
  assert.deepEqual(lineSays(0, { asked: "[]", told: "[]" }, true, now), { soon: true, says: "Call this again in a minute." });
  assert.equal(lineSays(0, { pause_until: now + 30 * MIN, asked: "[]", told: JSON.stringify([{ at: now - MIN, hour: 1 }]) }, false, now).soon, false, "and a rest is not");
  assert.match(lineSays(3, { asked: "[]", told: JSON.stringify([{ at: now - MIN, hour: 1 }]) }, false, now).says, /12 things an hour at most\. That makes it about 15 minutes/);
});

test("the free libraries are searched at once; one that is down says so and the rest are there; words, not an address, are asked for", async () => {
  const w = await world(), r = text(await w.call("search_archives", { words: "bread" }));
  assert.match(r, /Internet Archive: 1 thing\n- Film: Our Daily Bread, 1937\n  https:\/\/archive\.org\/details\/bread-1937\n  .*\| Public domain/);
  assert.match(r, /Wikimedia Commons: .*(answer|reach|minute)/i);
  assert.match(r, /NASA: nothing for those words/);
  assert.match(r, /Pixabay: .*own Pixabay key/);
  assert.match(r, /break_into_shots/);
  const one = text(await w.call("search_archives", { words: "bread", where: ["archive"] }));
  assert.ok(!/NASA|Commons/.test(one), one);
  assert.equal((await w.call("search_archives", { words: " ?! " })).isError, true);
});

test("an old film is broken into shots for a project with no script: copied in once, and then every shot with its times and a picture", async () => {
  const w = await world(), link = "https://archive.org/details/bread-1937";
  assert.match(text(await w.call("break_into_shots", { link })), /is being copied in/);
  assert.match(text(await w.call("break_into_shots", { link: "bread-1937" })), /still being gone through/);
  assert.deepEqual(w.sent.map((m) => m.type), ["film-reel"], "asked for once");
  const shot = (k: number) => ({ from: k * 5, to: k * 5 + 5, best: k * 5 + 1, how: "cut", light: 90, contrast: 50, sharp: 0.9, move: 3, panX: 0, panY: 0, jolt: 0, still: null });
  w.raw.prepare("UPDATE film_reels SET r2_key = 'u/u1/r.mp4', seconds = 70, shots = ?").run(JSON.stringify(Array.from({ length: 14 }, (_, k) => shot(k))));
  const r = await w.call("break_into_shots", { link });
  assert.match(text(r), /has 14 shots\. These are 1 to 12\. For the next ones, from_shot 13\./);
  assert.match(text(r), /\n2\. 0:05(\.0)? to 0:10(\.0)?, /);
  assert.match(text(r), /\[clip: what is seen \| https:\/\/archive\.org\/details\/bread-1937 \| start-end \|/);
  assert.equal(r.content[1].type, "image");
  assert.deepEqual([w.tiles[0].length, w.tiles[0][1].key, w.tiles[0][1].at], [12, "u/u1/r.mp4", 6]);
  assert.match(text(await w.call("break_into_shots", { link, from_shot: 13 })), /These are 13 to 14\.\n/);
  assert.equal((await w.call("break_into_shots", { link: "https://www.youtube.com/watch?v=aaaaaaaaaaa" })).isError, true, "only what may be copied");
  assert.equal(w.sent.length, 1);
});

test("SCOUT COSTS MONEY: he isn't sent until the person has said so in Settings, and then no more often than they said; the question is kept either way", async () => {
  const w = await world(), q = { question: "Who has filmed inside a memory plant?" }, scouts = () => w.sent.filter((m) => m.type === "scout").length;
  assert.match(text(await w.call("send_scout", q)), /He wasn't sent: he costs up to .*haven't let connected chats.*The question is saved.*\/material/s);
  await w.call("send_scout", q);
  assert.deepEqual([scouts(), (w.raw.prepare("SELECT COUNT(*) AS n FROM material").get() as { n: number }).n], [0, 1], "kept once");
  await setScoutLeave(w.db, "u1", 999);
  assert.equal((await scoutLeave(w.db, "u1")).a_day, 0, "only what Settings offers");
  await setScoutLeave(w.db, "u1", 3);
  w.key(false);
  assert.match(text(await w.call("send_scout", q)), /your own Claude key/);
  w.key(true);
  assert.match(text(await w.call("send_scout", q)), /Scout is looking, for up to .* 2 more today/);
  assert.match(text(await w.call("send_scout", q)), /still looking/, "asked again, he isn't sent twice");
  for (const x of ["two", "three", "four"]) await w.call("send_scout", { question: `Who has filmed plant ${x}?` });
  assert.equal(scouts(), 3, "three a day is three");
  assert.match(text(await w.call("send_scout", { question: "Who has filmed plant four?" })), /as many as they allow/);
  w.raw.exec("UPDATE connect_log SET at = at - 90000000");
  assert.equal((await scoutLeave(w.db, "u1")).left, 3, "and tomorrow is another day");
  w.raw.exec("UPDATE scout_runs SET status = 'done'");
  assert.match(text(await w.call("send_scout", q)), /Scout is back.*He found nothing/s);
  await setScoutLeave(w.db, "u1", 0);
  assert.match(text(await w.call("send_scout", { question: "Who has filmed plant five?" })), /haven't let/);
  assert.match(INSTRUCTIONS, /Only send_scout costs money, and it runs only if the person has let/);
});

test("Settings: it is off until chosen, says what each time can cost, and shows what was chosen", () => {
  const h = (scouts?: number) => claudeBlock({ site: "https://aldershot.io", connections: [], did: [], scouts }, (t) => t);
  assert.match(h(), /<option value="0" selected>No<\/option><option value="3">Up to 3 a day/);
  assert.match(h(), /up to \$?[\d.]+.* on your Claude key/);
  assert.match(h(10), /<option value="10" selected>/);
});
