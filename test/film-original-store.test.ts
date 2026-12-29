/** The originals of a film's clips, looked for and used (src/film-original-store.ts, decision 173). Everybody and everything said here is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { addOwnChannel, advanceOriginals, askOriginals, channelsIn, clipsIn, dropOwnChannel, huntOf, isOwn, ORIGINAL_WHY, originalsOf, originalsWaiting, ownChannels, READS, rowFor, useOriginal } from "../src/film-original-store.ts";
import { filmScript } from "../src/film-write.ts";
import { connectServer } from "../src/connect-tools.ts";
import { answerLook, askLook, CHANNEL_MOST, claimLook, failLook, lookForAgent, type Look } from "../src/home-look.ts";
import { claimFor } from "../src/home-one.ts";
import { aboutsFor, keepAbout } from "../src/video-about.ts";
import { leftSays, renderOriginals } from "../src/ui/pages/film-originals.ts";

const T0 = Date.now(), COPY = "copyaaaaaaa", COPY2 = "copybbbbbbb", ORIG = "origaaaaaaa", OTHER = "origbbbbbbb", LATER = "origccccccc", yt = (v: string): string => `https://www.youtube.com/watch?v=${v}`;
const THEIRS = `UC${"a".repeat(22)}`, CRITIC = `UC${"b".repeat(22)}`, MOMENT = "so the harbour master told me nobody had signed for the crates and I said that is not my handwriting on the receipt at all", MIDDLE = "now to be fair I did pick up two of them on the Tuesday because my brother asked me to";
const TALK = "welcome back everybody it is raining here again so I painted the garden fence and then the kettle broke while the engine was cooling by the window and my teacher phoned about the market bridge", OTHERWISE = "today we are looking at a very old basket somebody found behind the ladder at the paper mill in the winter and nobody has mended it";
const caps = (...parts: Array<[number, string]>): string => JSON.stringify({ events: parts.flatMap(([at, text]) => { const w = text.split(" "), out: unknown[] = []; for (let i = 0; i < w.length; i += 7) { const some = w.slice(i, i + 7); out.push({ tStartMs: (at + i * 0.4) * 1000, dDurationMs: some.length * 400, segs: [{ utf8: some.join(" ") }] }); } return out; }) });
const LEN = MOMENT.split(" ").length * 0.4;
const WORDS: Record<string, string> = { [COPY]: caps([10, OTHERWISE], [60, MOMENT], [90, OTHERWISE]), [ORIG]: caps([0, TALK], [300, MOMENT], [300 + LEN, MIDDLE]), [OTHER]: caps([0, `${TALK} ${OTHERWISE}`]), [LATER]: caps([20, MOMENT]) };
const SCRIPT = `# One\n\nHe told them it was not his handwriting.\n[clip: Him at the desk | ${yt(COPY)} | 1:00-1:09 | A Critic | fair dealing | crop 0 0 70 80]\n\nNothing was signed for.\n[clip: The crates | ${yt(COPY)} | 1:00-1:09 | A Critic]\n[arrow: 62 40 | "here"]\n\nThey had been there for a week.\n[clip: The harbour | ${yt(COPY2)} | 0:05-0:09 | A Critic]\n\nHe drove home.\n[clip: The road | ${yt(OTHER)} | 0:02-0:06 | Him]\n\nA drawing of a boat.`;

async function world(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, created_at, is_owner) VALUES ('u1', 'a@example.com', 1, 1)").run();
  const id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const about = (v: string, channel: string, uc: string, up: string, title = v) => keepAbout(db, "u1", yt(v), { title, channel, page: `https://www.youtube.com/channel/${uc}`, up, secs: 900 });
  await about(COPY, "A Critic", CRITIC, "2021-05-01", "He LOSES it over the crates"); await about(COPY2, "A Critic", CRITIC, "2021-05-01"); await about(OTHER, "Him", THEIRS, "2020-01-02");
  const asked: string[] = [];
  /* Their computer: reads what it is asked to, and what it finds on the channel is what is given here. */
  const computer = async (found: string[] = [], times = 1): Promise<void> => {
    for (let k = 0; k < times; k++) {
      const l = raw.prepare("SELECT * FROM home_looks WHERE status = 'queued' ORDER BY created_at, rowid LIMIT 1").get() as unknown as Look | undefined;
      if (!l) return;
      asked.push(`${l.kind} ${l.ask}`);
      raw.prepare("UPDATE home_looks SET status = 'claimed' WHERE id = ?").run(l.id);
      if (l.kind === "words" && WORDS[l.ask] && [ORIG, LATER, OTHER].includes(l.ask)) await about(l.ask, "Him", THEIRS, l.ask === LATER ? "2022-03-03" : "2020-06-07", `Video ${l.ask}`);
      const hunt = l.kind === "search" ? await answerLook(db, "u1", l.id, JSON.stringify({ entries: found.map((v) => ({ id: v, title: `Video ${v}` })) })) : WORDS[l.ask] ? await answerLook(db, "u1", l.id, WORDS[l.ask]) : await failLook(db, "u1", l.id, "NO WORDS");
      for (const w of await originalsWaiting(db, "u1", hunt!, l.kind === "words" ? l.ask : null)) await advanceOriginals(db, w.project, w.ids);
    }
  };
  const look = async (low = false) => { const n = await now(), own = await ownChannels(db, id), a = await aboutsFor(db, id), ids = await askOriginals(db, "u1", id, clipsIn(n).filter((c) => isOwn(a.get(c.video), own) !== true), low); await advanceOriginals(db, id, ids); return ids; };
  const row = async (v: string) => (await originalsOf(db, id)).find((r) => r.video === v)!;
  return { raw, db, id, now, computer, look, row, asked, about };
}
const near = (a: number, b: number): void => assert.ok(Math.abs(a - b) <= 1.1, `${a} isn't near ${b}`);

test("every part of a video that is in the film, once, with the shots it is on; whose they are is offered, the most used first", async () => {
  const w = await world(), clips = clipsIn(await w.now());
  assert.deepEqual(clips.map((c) => [c.video, c.from, c.on.length]), [[COPY, 60, 2], [COPY2, 5, 1], [OTHER, 2, 1]]);
  const n = await w.now();
  assert.deepEqual(clipsIn({ film: n.film, finds: n.finds.map(({ yours: _y, ...f }) => f) }), [], "only links a person gave: what Scout is offering isn't in the script");
  const carried = await world(SCRIPT.replace("\n\nA drawing of a boat.", `\n\n[quiet: Still driving | ${yt(OTHER)} | carry on | Him | 6 seconds]`));
  assert.equal(clipsIn(await carried.now()).filter((c) => c.video === OTHER).length, 1, "one that carries on has no time to change");
  assert.deepEqual(channelsIn(clips, await aboutsFor(w.db, w.id)).map((c) => [c.name, c.n, c.page]), [["A Critic", 2, `channel/${CRITIC}`], ["Him", 1, `channel/${THEIRS}`]]);
});

test("ACCEPTANCE: a clip is read, their channel is searched, the likeliest are read, and the same moment is found with its time", async () => {
  const w = await world();
  await addOwnChannel(w.db, w.id, `https://www.youtube.com/channel/${THEIRS}`, await aboutsFor(w.db, w.id));
  await w.look();
  assert.deepEqual(await w.look(), [], "being looked for already");
  assert.deepEqual([(await w.row(COPY)).state, (await w.row(COPY2)).state], ["reading", "reading"]);
  await w.computer([], 2);
  assert.deepEqual([(await w.row(COPY)).state, (await w.row(COPY2)).state, (await w.row(COPY2)).why], ["searching", "none", ORIGINAL_WHY.silent]);
  await w.computer([LATER, OTHER, ORIG], 1);
  assert.equal((await w.row(COPY)).state, "searching", "the second search is still out");
  await w.computer([ORIG], 1);
  assert.equal((await w.row(COPY)).state, "checking");
  await w.computer([], 9);
  const r = await w.row(COPY);
  assert.equal(r.state, "found");
  assert.equal(r.places[0].video, ORIG, "of two just as good, the one that went up first");
  near(r.places[0].from, 300); near(r.places[0].till, 309);
  assert.ok(w.asked.filter((a) => a.startsWith("search")).every((a) => a.startsWith(`search channel/${THEIRS} `)) && w.asked.filter((a) => a.startsWith("search")).length === 2, w.asked.join("\n"));
  assert.match(w.asked.join("\n"), /crates/);
  assert.equal(w.asked.filter((a) => a === `words ${COPY}`).length, 1);
});

test("ACCEPTANCE: a video of theirs that has been read already is gone through first, and then nothing is searched for", async () => {
  const w = await world();
  await addOwnChannel(w.db, w.id, `https://www.youtube.com/channel/${THEIRS}`, await aboutsFor(w.db, w.id));
  await w.about(ORIG, "Him", THEIRS, "2020-06-07");
  await askLook(w.db, "u1", "x", "words", ORIG, T0); await askLook(w.db, "u1", "x", "words", COPY, T0);
  await w.computer([], 2);
  await w.look();
  assert.deepEqual([(await w.row(COPY)).state, (await w.row(COPY)).places[0].video], ["found", ORIG]);
  assert.ok(!w.asked.some((a) => a.startsWith("search")));
});

test("words asked for by something else start it again, and a whole film's looks wait behind the clips", async () => {
  const w = await world();
  await addOwnChannel(w.db, w.id, `https://www.youtube.com/channel/${THEIRS}`, await aboutsFor(w.db, w.id));
  await askLook(w.db, "u1", "said:p", "words", COPY, T0);
  await w.look(true);
  assert.equal(w.raw.prepare("SELECT COUNT(*) AS n FROM home_looks WHERE ask = ?").get(COPY)!.n, 1, "not asked for twice");
  await w.computer([], 1);
  assert.equal((await w.row(COPY)).state, "searching");
  assert.ok((w.raw.prepare("SELECT hunt_id FROM home_looks WHERE kind = 'search'").all() as Array<{ hunt_id: string }>).every((l) => l.hunt_id.startsWith("said:orig:")));
  assert.equal(huntOf({ id: "x", low: 0 }), "orig:x");
});

test("a clip nobody knew the channel of that turns out to be theirs is said to be, and no more than a few are read for one", async () => {
  const w = await world();
  await addOwnChannel(w.db, w.id, `https://www.youtube.com/channel/${THEIRS}`, await aboutsFor(w.db, w.id));
  w.raw.exec("DELETE FROM video_about");
  await w.look();
  await w.about(COPY, "Him", THEIRS, "2020-01-01");
  await w.computer([], 1);
  assert.equal((await w.row(COPY)).state, "own");
  const x = await world();
  await addOwnChannel(x.db, x.id, `https://www.youtube.com/channel/${THEIRS}`, await aboutsFor(x.db, x.id));
  await x.look(); await x.computer(["v1aaaaaaaaa", "v2aaaaaaaaa", "v3aaaaaaaaa", "v4aaaaaaaaa", "v5aaaaaaaaa", "v6aaaaaaaaa"], 4);
  assert.equal((await x.row(COPY)).tried.length, READS);
});

test("a channel's own search is handed only to the program that knows to stop, with how many are enough", async () => {
  const w = await world(), l = { id: "a".repeat(16), kind: "search" as const, ask: `@some.name harbour & "crates"` };
  assert.deepEqual(lookForAgent(l, 8), { look: l.id, kind: "search", ask: "https://www.youtube.com/@some.name/search?query=harbour%20%26%20crates", most: CHANNEL_MOST });
  assert.deepEqual(lookForAgent({ ...l, ask: "harbour crates" }, 8), { look: l.id, kind: "search", ask: "ytsearch8:harbour crates" });
  await askLook(w.db, "u1", "orig:x", "search", l.ask, T0);
  assert.equal(await claimLook(w.db, "u1", T0), null);
  const id = (w.raw.prepare("SELECT id FROM home_looks").get() as { id: string }).id;
  assert.deepEqual((await claimFor(w.db, "u1", { id }, T0)).map((j) => [j.mode, j.most]), [["search", CHANNEL_MOST]]);
});

test("nothing on the channel, or not in the likeliest, is said as that, and can be looked for again", async () => {
  const w = await world();
  await addOwnChannel(w.db, w.id, "@him", await aboutsFor(w.db, w.id));
  await w.look(); await w.computer([], 9);
  assert.deepEqual([(await w.row(COPY)).state, (await w.row(COPY)).why], ["none", ORIGINAL_WHY.nothing]);
  await w.look(); await w.computer([OTHER], 9);
  assert.deepEqual([(await w.row(COPY)).state, (await w.row(COPY)).why, (await w.row(COPY)).tried.map((t) => t.id)], ["none", ORIGINAL_WHY.not, [OTHER]]);
  assert.ok((await w.row(COPY)).tried.length <= READS);
  assert.deepEqual(await ownChannels(w.db, w.id).then((o) => o.map((x) => [x.page, x.name, x.uc])), [["@him", "Him", `channel/${THEIRS}`]], "and which channel that name is was learnt on the way");
});

test("ACCEPTANCE: using it changes every shot that part is on: the link, the time and whose it is, less what only fitted the other picture; and it is theirs now", async () => {
  const w = await world();
  await addOwnChannel(w.db, w.id, `https://www.youtube.com/channel/${THEIRS}`, await aboutsFor(w.db, w.id));
  await w.look(); await w.computer([ORIG], 12);
  const r = await w.row(COPY);
  assert.equal(await useOriginal(w.db, { id: w.id, title: "One" }, r.id, 7), 0, "a place that isn't there");
  assert.equal(await useOriginal(w.db, { id: w.id, title: "One" }, r.id, 0), 2);
  const n = await w.now(), script = filmScript(n), clips = clipsIn(n);
  assert.ok(!script.includes(COPY) && script.split(ORIG).length === 3 && script.includes("| Him | fair dealing]") && !/crop|arrow/.test(script), script);
  assert.deepEqual(clips.map((c) => [c.video, c.on.length]), [[ORIG, 2], [COPY2, 1], [OTHER, 1]]);
  near(clips[0].from, 300); near(clips[0].till, 309);
  assert.equal(isOwn((await aboutsFor(w.db, w.id)).get(ORIG), await ownChannels(w.db, w.id)), true);
  assert.equal(await useOriginal(w.db, { id: w.id, title: "One" }, r.id, 0), 0, "once");
});

test("whose a video is: by its channel's address, or its name where only that was given, and not known is not somebody else's", () => {
  const him = [{ page: `channel/${THEIRS}`, name: "Him", uc: `channel/${THEIRS}` }], at = [{ page: "@somebodyelse", name: null, uc: null }];
  assert.equal(isOwn({ page: `https://www.youtube.com/channel/${THEIRS}`, channel: "New name" }, him), true);
  assert.equal(isOwn({ page: `https://www.youtube.com/channel/${CRITIC}`, channel: "Him" }, him), false, "a channel that calls itself that isn't it");
  assert.equal(isOwn({ page: null, channel: "Somebody Else" }, at), true);
  assert.equal(isOwn({ page: `https://www.youtube.com/channel/${THEIRS}`, channel: "New name" }, [{ page: "@him", name: "Him", uc: `channel/${THEIRS}` }]), true, "given by name, and learnt since");
  assert.equal(isOwn(undefined, him), null);
});

test("a channel is added once, four at most, and only one that is one", async () => {
  const w = await world(), add = (s: string) => addOwnChannel(w.db, w.id, s, new Map());
  assert.deepEqual([await add("nope"), await add("@one"), await add("https://youtube.com/@One/videos")], [{ problem: "none" }, { page: "@one" }, { page: "@One" }]);
  for (const s of ["@two", "@three", "@four"]) await add(s);
  assert.deepEqual(await add("@five"), { problem: "many" });
  await dropOwnChannel(w.db, w.id, "@one");
  assert.deepEqual((await ownChannels(w.db, w.id)).map((o) => o.page), ["@two", "@three", "@four"]);
});

test("a connected chat asks whose, starts it, and is told what was found, what was left out, and what couldn't be", async () => {
  const w = await world(), tool = async (a: Record<string, unknown> = {}) => (await connectServer(w.db, "u1", "g", "https://x.test", null).call("find_originals", { film_id: w.id, ...a })).content.map((c) => (c.type === "text" ? c.text : "")).join("");
  w.raw.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, made_at, seen_at) VALUES ('u1', 'h', 't', 1, ?)").run(T0);
  assert.match(await tool(), /Whose own channel[\s\S]*A Critic \(https:\/\/www\.youtube\.com\/channel\/UCb+, 2\), Him/);
  assert.match(await tool({ channel: "nope" }), /isn't a YouTube channel/);
  assert.match(await tool({ channel: `https://www.youtube.com/channel/${THEIRS}` }), /^2 of 3 clips aren't from Him\. 0 found, 2 being looked for\./);
  await w.computer([ORIG], 12);
  const t = await tool();
  assert.match(t, /1 found, 0 being looked for, 1 not found/);
  assert.match(t, new RegExp(`Shot 1, 2: now ${yt(COPY).replace("?", "\\?")} \\| 1:00-1:09\n  Original: ${yt(ORIG).replace("?", "\\?")} \\| 5:0`));
  assert.match(t, /Shot 3: This video has no captions/);
  assert.equal(await tool(), t, "and what couldn't be found isn't started again every time it is asked");
});

test("the page: both beside each other, what was left out, and nothing anybody typed is markup", async () => {
  const w = await world();
  await addOwnChannel(w.db, w.id, `https://www.youtube.com/channel/${THEIRS}`, await aboutsFor(w.db, w.id));
  await w.look(); await w.computer([ORIG], 12);
  const n = await w.now(), rows = await originalsOf(w.db, w.id), abouts = await aboutsFor(w.db, w.id), own = await ownChannels(w.db, w.id), clips = clipsIn(n);
  rows[0].places.forEach((p) => { p.left = [{ atS: 300, secs: 14.2, words: "<b>and then</b> he said" }]; });
  for (const r of rows) r.places.forEach((p) => { p.left = [{ atS: 300, secs: 14.2, words: "<b>and then</b> he said" }]; p.steady = false; });
  const html = renderOriginals({ projectId: w.id, own, channels: channelsIn(clips, abouts), clips: clips.map((clip) => ({ clip, row: rowFor(rows, clip), own: isOwn(abouts.get(clip.video), own) })), abouts, computer: "on", problem: null });
  assert.match(html, /leaves out 14 seconds here: “&lt;b&gt;and then/); assert.doesNotMatch(html, /<b>and then/);
  assert.match(html, /the pace isn’t/); assert.match(html, /embed\/origaaaaaaa/); assert.match(html, /embed\/copyaaaaaaa/);
  assert.match(html, /2 clips are from somebody else’s videos, and 1 from their own\. 1 original found\./);
  for (const t of html.match(/data-content[^>]*>[^<]*/g)!) assert.doesNotMatch(t.replace(/^[^>]*>/, ""), /%|0\.\d/, "how sure it is is never a number");
  assert.deepEqual(leftSays({ left: [] }), []);
});
