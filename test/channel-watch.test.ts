/**
 * WATCH THEIR CHANNEL (src/channel-watch.ts, decision 269). In the person's
 * terms: I press Watch on his channel. The newest is there now, and whatever
 * he puts up next turns up by itself with what he says in it, saying which of
 * my videos it might fit and why. Nothing goes in a video unless I press.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { channelIn, channelsToWatch, fitOf, lookAtChannels, LOOK_EVERY_MS, LOOKS_A_SWEEP, markSeen, newWithFits, stopWatching, unseen, uploadsFor, watchChannel, watchedOn, WORDS_AFTER_MS } from "../src/channel-watch.ts";
import { library, makeGroup } from "../src/footage-library.ts";
import { createFilmFromScript } from "../src/film-store.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const UC = (k: string): string => `UC${k.repeat(22)}`, H = 3_600_000, T = Date.UTC(2027, 0, 10), id11 = (k: string): string => k.padEnd(11, "0");
type Up = [string, string, number];
const feed = (ups: Up[], name = "The Brill Show"): string => `<?xml version="1.0"?><feed><title>${name}</title>${ups.map(([v, t, at]) => `<entry><yt:videoId>${id11(v)}</yt:videoId><title>${t}</title><link rel="alternate" href="https://www.youtube.com/watch?v=${id11(v)}"/><author><name>${name}</name></author><published>${new Date(at).toISOString()}</published></entry>`).join("")}</feed>`;
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, g = (await makeGroup(db, "u1", "Ned Brill", ["Ned Brill"]))!, on = new Map<string, Up[] | number>(), asked: string[] = [];
  const get = async (url: string): Promise<Response> => { asked.push(url); const x = on.get(url.split("channel_id=")[1]!); return typeof x === "number" ? new Response("no", { status: x }) : x ? new Response(feed(x)) : Promise.reject(new Error("no answer")); };
  return { raw, db, g, on, asked, look: (now: number, only?: string) => lookAtChannels(db, { get, now, only }), ups: async (now: number) => (await uploadsFor(db, "u1", g, now)).map((u) => u.video.replace(/0+$/, "")) };
}

test("ACCEPTANCE: the newest to start with and no pile; then each one that goes up, in my footage under him with its day; and his words asked for once they're up", async () => {
  const w = await world();
  w.on.set(UC("a"), [["one", "Old thing", T - 90 * H], ["two", "Newest &amp; best", T - H]]);
  assert.ok(await watchChannel(w.db, "u1", w.g, UC("a"), "Brill"));
  await w.look(T, UC("a"));
  assert.deepEqual(await w.ups(T), ["two"]);
  const lib = (await library(w.db, "u1", [])).items;
  assert.deepEqual(lib.map((i) => [i.title, i.who, i.day, i.groups.includes(w.g)]), [["Newest & best", "The Brill Show", "2027-01-09", true]], "in his group, though his name isn't in the title");
  const words = () => (w.raw.prepare("SELECT ask, hunt_id FROM home_looks").all() as Array<{ ask: string; hunt_id: string }>).map((r) => r.ask.replace(/0+$/, ""));
  assert.deepEqual(words(), [], "it has only just gone up, and its words may not be there yet");
  w.on.set(UC("a"), [["two", "Newest &amp; best", T - H], ["three", "A new one", T + 2 * H]]);
  await w.look(T + LOOK_EVERY_MS - H);
  assert.equal(w.asked.length, 1, "not looked at again so soon");
  assert.deepEqual(words(), ["two"], "its words are asked for whether or not a channel was due");
  assert.equal(await w.look(T + LOOK_EVERY_MS + 1), 1);
  assert.deepEqual(await w.ups(T + LOOK_EVERY_MS), ["three", "two"]);
  assert.deepEqual(words(), ["two", "three"]);
  assert.ok((w.raw.prepare("SELECT hunt_id FROM home_looks").all() as Array<{ hunt_id: string }>).every((r) => r.hunt_id.startsWith("said:")), "after everything else the computer has to do");
  assert.ok(WORDS_AFTER_MS > 0);
});

test("a channel that doesn't answer says so, loses nothing, and what went up meanwhile is there when it does", async () => {
  const w = await world(), why = async () => (await watchedOn(w.db, "u1", w.g))[0]!.why;
  w.on.set(UC("a"), [["one", "First", T - H]]);
  await watchChannel(w.db, "u1", w.g, UC("a"), "Brill");
  await w.look(T, UC("a"));
  w.on.set(UC("a"), 503);
  await w.look(T + 13 * H);
  assert.match((await why())!, /503/);
  w.on.delete(UC("a"));
  await w.look(T + 26 * H);
  assert.equal(await why(), "YouTube didn’t answer.");
  w.on.set(UC("a"), 404);
  await w.look(T + 39 * H);
  assert.match((await why())!, /no channel there/);
  w.on.set(UC("a"), [["one", "First", T - H], ["two", "While it was down", T + 14 * H]]);
  await w.look(T + 52 * H);
  assert.deepEqual([await why(), await w.ups(T + 52 * H)], [null, ["two", "one"]]);
});

test("only for a person of mine, only a real channel, no more than a few a sweep, and none once I stop", async () => {
  const w = await world();
  assert.deepEqual([await watchChannel(w.db, "u2", w.g, UC("a"), "x"), await watchChannel(w.db, "u1", w.g, "@brill", "x")], [false, false]);
  assert.deepEqual(["https://www.youtube.com/channel/" + UC("a") + "/videos", UC("b"), " " + UC("c") + " ", "https://www.youtube.com/@brill", "UCshort", UC("d") + "x"].map(channelIn), [UC("a"), UC("b"), UC("c"), null, null, null]);
  await watchChannel(w.db, "u1", w.g, UC("a"), "A");
  for (let i = 0; i < 30; i++) w.raw.prepare("INSERT INTO channel_watch (user_id, group_id, channel, name, created_at) VALUES ('u9', 'g9', ?, 'x', 1)").run(`UC${String(i).padStart(22, "0")}`);
  await w.look(T);
  assert.equal(w.asked.length, LOOKS_A_SWEEP);
  await stopWatching(w.db, "u1", w.g, UC("a"));
  w.asked.length = 0;
  for (let i = 0; i < 3; i++) await w.look(T + 20 * H * (i + 1));
  assert.ok(!w.asked.some((u) => u.includes(UC("a"))));
  assert.deepEqual(await watchedOn(w.db, "u1", w.g), []);
  w.raw.prepare("INSERT INTO channel_watch (user_id, group_id, channel, name, created_at) VALUES ('u9', 'g9', ?, 'x', 1)").run(UC("a"));
  w.on.set(UC("a"), [["one", "First", T]]);
  await w.look(T + 90 * H, UC("a"));
  assert.deepEqual(await uploadsFor(w.db, "u1", w.g, T + 90 * H), [], "somebody else still watching it is no reason to bring it to me");
});

test("the channels to press are the ones his videos are from, the most first, and not one already watched", async () => {
  const w = await world(), put = (v: string, page: string, name: string) => w.raw.prepare("INSERT INTO video_about (user_id, video, title, channel, page, up, secs, at) VALUES ('u1', ?, 't', ?, ?, '2020-01-01', 1, 1)").run(v, name, page);
  put("v1", `https://www.youtube.com/channel/${UC("a")}`, "Brill"); put("v2", `https://www.youtube.com/channel/${UC("b")}`, "Clips"); put("v3", `https://www.youtube.com/channel/${UC("b")}`, "Clips"); put("v4", "https://www.youtube.com/@x", "X"); put("v5", `https://www.youtube.com/channel/${UC("c")}`, "Not his");
  const vids = ["v1", "v2", "v3", "v4"].map((id) => ({ id }));
  assert.deepEqual((await channelsToWatch(w.db, "u1", vids, [])).map((c) => [c.name, c.n]), [["Clips", 2], ["Brill", 1]]);
  assert.deepEqual((await channelsToWatch(w.db, "u1", vids, [{ channel: UC("b"), name: "Clips", lastAt: null, why: null }])).map((c) => c.name), ["Brill"]);
});

test("it fits a video they share more than one thing with, the reason is the words, and his name is no reason", () => {
  const films = [{ id: "f1", name: "The warehouse", words: "Ned Brill worked nights at the warehouse until the manager fired him. The warehouse closed. The manager never spoke." }, { id: "f2", name: "His garden", words: "Ned Brill grew tomatoes. The tomatoes died." }];
  assert.deepEqual(fitOf({ title: "Ned Brill on the warehouse manager", said: "" }, films, ["Ned Brill"]), { film: "f1", name: "The warehouse", both: ["warehouse", "manager"] });
  assert.equal(fitOf({ title: "Ned Brill talks", said: "ned brill here today" }, films, ["Ned Brill"]), null);
  assert.equal(fitOf({ title: "A warehouse", said: "" }, films, []), null, "one thing is a coincidence");
  assert.equal(fitOf({ title: "A warehouse", said: "the warehouse was a warehouse" }, films, []), null, "however often it is said");
  assert.equal(fitOf({ title: "Late night", said: "the warehouse was cold and the manager the warehouse manager he never said a word" }, films, [])!.film, "f1", "by what he says in it");
  const hours = Array.from({ length: 9000 }, (_, i) => `thing${i % 700}x`).join(" ");
  assert.equal(fitOf({ title: "Live", said: `${hours} warehouse manager warehouse manager` }, films, []), null, "twice in an hour is in passing");
  assert.equal(fitOf({ title: "Live", said: `${hours} ${"warehouse manager ".repeat(20)}` }, films, [])!.film, "f1");
  assert.equal(fitOf({ title: "the warehouse manager", said: "" }, [0, 1, 2].map((i) => ({ id: String(i), name: "x", words: "warehouse manager warehouse manager" })), []), null, "what is in every one of mine says nothing about one");
});

test("what is new says so until I've looked, and carries the video it fits once its words are read", async () => {
  const w = await world(), now = Date.now();
  w.on.set(UC("a"), [["one", "Something", now - 9 * H]]);
  await watchChannel(w.db, "u1", w.g, UC("a"), "Brill");
  await w.look(now, UC("a"));
  assert.deepEqual([...(await unseen(w.db, "u1"))], [[w.g, 1]]);
  const film = await createFilmFromScript(w.db, "u1", { title: "Nights", script: "# One\n\nThe warehouse was cold.\n\nThe warehouse manager fired him.\n\nThe manager laughed." }), films = [{ id: film, name: "Nights" }];
  const was = (await newWithFits(w.db, "u1", await uploadsFor(w.db, "u1", w.g), films, ["Ned Brill"]))[0]!;
  assert.deepEqual([was.read, was.fit, was.seen], [false, null, false]);
  w.raw.prepare("UPDATE home_looks SET status = 'done', done_at = ?, answer = ?").run(now, JSON.stringify([[1, 9, "the warehouse the manager at the warehouse"], [9, 12, "that manager"]]));
  const is = (await newWithFits(w.db, "u1", await uploadsFor(w.db, "u1", w.g), films, ["Ned Brill"]))[0]!;
  assert.deepEqual([is.read, is.fit?.name, is.fit?.both], [true, "Nights", ["warehouse", "manager"]]);
  await markSeen(w.db, "u2", w.g);
  assert.equal((await unseen(w.db, "u1")).size, 1);
  await markSeen(w.db, "u1", w.g);
  assert.equal((await unseen(w.db, "u1")).size, 0);
});
