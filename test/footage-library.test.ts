/**
 * FOOTAGE AS A LIBRARY (src/footage-library.ts, decision 197).
 *
 * In the person's terms: every video I have is there once however it came in;
 * a group fills itself, now and when more comes in; what I put in or take out
 * by hand stays that way; I can find where something is said; and I can keep
 * a video by its link before any film needs it.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { changeGroup, dropGroup, groupToOffer, groupWords, keepLink, library, linksIn, makeGroup, personOf, pickInto, saidInLibrary, wordsFit, type LibItem } from "../src/footage-library.ts";
import { listSources } from "../src/sources.ts";
import { libCard, LIB, renderLibrary } from "../src/ui/pages/footage-library.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const yt = (id: string): string => `https://www.youtube.com/watch?v=${id}`;
function setup() {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  for (const [id, user, gone] of [["p1", "ann", null], ["p2", "ann", null], ["p3", "bob", null], ["p4", "ann", 5]] as const) raw.prepare("INSERT INTO v2_projects (id,user_id,title,kind,created_at,updated_at,deleted_at) VALUES (?,?,?,'essay',1,1,?)").run(id, user, `Film ${id}`, gone);
  let n = 0;
  const clip = (project: string, url: string | null, o: { credit?: string; mime?: string; note?: string } = {}) => raw.prepare("INSERT INTO film_clips (id,project_id,section,block,r2_key,mime,off,created_at,start_ms,note,from_url,credit) VALUES (?,?,'s1',?,?,?,0,?,0,?,?,?)").run(`c${++n}`, project, n, `k/${n}`, o.mime ?? "video/mp4", n, o.note ?? "", url, o.credit ?? null);
  const saved = (project: string, url: string, title: string) => raw.prepare("INSERT INTO material (id, project_id, user_id, kind, url, title, created_at) VALUES (?, ?, 'ann', 'clip', ?, ?, ?)").run(`m${++n}`, project, url, title, n);
  const wanted = (project: string, url: string, title: string, status = "queued") => raw.prepare("INSERT INTO home_fetch_jobs (id,user_id,project_id,section,block,url,at_s,title,status,created_at) VALUES (?,'ann',?,'s1',?,?,0,?,?,?)").run(`j${++n}`, project, n, url, title, status, n);
  const source = (id: string, user: string, title: string) => raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, transcript_state, created_at, duration_s) VALUES (?, ?, ?, 'upload', ?, 'ready', ?, 60)").run(id, user, title, `u/${id}`, ++n);
  const lib = async (user = "ann") => library(db, user, await listSources(db, user));
  return { raw, db, clip, saved, wanted, source, lib };
}

test("ACCEPTANCE: every video is there once however it came in, says what uses it, and nobody else's is", async () => {
  const w = setup();
  w.source("v1", "ann", "Walk by the river"); w.source("v2", "bob", "Not hers");
  w.clip("p1", yt("aaaaaaaaaaa"), { credit: "Phil, March to October 2024", note: "The stream" }); w.clip("p1", `${yt("aaaaaaaaaaa")}&t=9`); w.clip("p2", yt("aaaaaaaaaaa")); w.clip("p3", yt("bbbbbbbbbbb")); w.clip("p4", yt("ccccccccccc"));
  w.clip("p1", null, { mime: "image/jpeg", note: "A portrait" });
  w.raw.prepare("INSERT INTO film_clips (id,project_id,section,block,r2_key,mime,off,created_at,source_id) VALUES ('own','p1','s1',90,'k/own','video/mp4',0,1,'v1')").run();
  w.saved("p2", yt("aaaaaaaaaaa"), "The stream"); w.saved("p2", yt("ddddddddddd"), "Saved for later"); w.saved("p4", yt("hhhhhhhhhhh"), "In a film that was deleted"); w.saved("p2", "https://example.org/essay", "A page, not a video");
  w.wanted("p1", yt("eeeeeeeeeee"), "Coming down"); w.wanted("p1", yt("fffffffffff"), "Came already", "done");
  await keepLink(w.db, "ann", yt("ggggggggggg"), { title: "Kept by its link", who: "A channel" });
  const { items } = await w.lib(), of = (t: string) => items.find((i) => i.title === t)!;
  assert.deepEqual(items.map((i) => i.title).sort(), ["A portrait", "Coming down", "Kept by its link", "Saved for later", "The stream", "Walk by the river"]);
  assert.deepEqual([of("The stream").who, of("The stream").films.map((f) => [f.name, f.used])], ["Phil", [["Film p2", 1], ["Film p1", 2]]]);
  assert.deepEqual(items.map((i) => [i.title, i.kind]).filter(([, k]) => k !== "web").sort(), [["A portrait", "photo"], ["Walk by the river", "mine"]]);
  assert.deepEqual(of("Walk by the river").films.map((f) => [f.name, f.used]), [["Film p1", 1]], "a video of hers says the film it is on");
  assert.deepEqual(items.filter((i) => i.coming).map((i) => i.title), ["Coming down"]);
  assert.ok(libCard(of("Saved for later")).includes("Saved in Film p2") && libCard(of("Coming down")).includes("On its way") && libCard(of("Kept by its link")).includes("Not used yet") && libCard(of("The stream")).includes("2 clips in Film p1 and 1 more project"));
});

test("ACCEPTANCE: a group fills itself from its names, now and as more comes in; what is put in or taken out by hand stays so", async () => {
  const w = setup();
  w.clip("p1", yt("aaaaaaaaaaa"), { note: "DSP’s victim segment" }); w.clip("p1", yt("bbbbbbbbbbb"), { note: "The wrap", credit: "DSPGaming" }); w.clip("p1", yt("ccccccccccc"), { note: "A clasped hand" });
  const id = (await makeGroup(w.db, "ann", " Phil ", groupWords("Phil, DSP,dsp , ")))!, inIt = async () => (await w.lib()).items.filter((i) => i.groups.includes(id)).map((i) => i.id).sort();
  assert.deepEqual(await inIt(), ["aaaaaaaaaaa", "bbbbbbbbbbb"]);
  assert.equal(await makeGroup(w.db, "ann", "phil", []), id, "one of a name");
  w.clip("p2", yt("ddddddddddd"), { note: "Phil goes shopping" });
  assert.deepEqual(await inIt(), ["aaaaaaaaaaa", "bbbbbbbbbbb", "ddddddddddd"], "without anybody putting it there");
  assert.equal(await pickInto(w.db, "bob", id, ["aaaaaaaaaaa"], false), null, "only by whoever's it is");
  await pickInto(w.db, "ann", id, ["ccccccccccc"], true); await pickInto(w.db, "ann", id, ["aaaaaaaaaaa"], false);
  assert.deepEqual(await inIt(), ["bbbbbbbbbbb", "ccccccccccc", "ddddddddddd"]);
  await changeGroup(w.db, "ann", id, "", ["DSP", "wrap"]);
  assert.deepEqual([await inIt(), (await w.lib()).groups[0].name], [["bbbbbbbbbbb", "ccccccccccc"], "Phil"], "taken out by hand stays out; a name left empty is left alone");
  await dropGroup(w.db, "bob", id); assert.equal((await w.lib()).groups.length, 1);
  await dropGroup(w.db, "ann", id);
  assert.deepEqual([(await w.lib()).groups.length, (await w.lib()).items.length], [0, 4], "the group goes and nothing in it does");
});

test("a name is matched as a word, or as what a channel's name starts with", () => {
  const fit = (title: string, who: string | null = null) => wordsFit(["DSP"], { title, who });
  assert.deepEqual([fit("DSP reacts"), fit("dsp's day"), fit("The DSPs"), fit("Clasped"), fit("x", "DSPGaming"), fit("x", "Not DSP"), fit("DSPlay")], [true, true, true, false, true, true, false]);
  assert.equal(wordsFit([" ", "!"], { title: "Anything", who: null }), false, "nothing to look for finds nothing");
  assert.deepEqual([personOf("Phil, March to October 2024"), personOf("Library of Congress, Prints"), personOf("")], ["Phil", "Library of Congress, Prints", null]);
});

test("a group is offered for a name in many titles from several channels, and never once there is one", () => {
  const it = (n: number, title: string, who: string, groups: string[] = []): LibItem => ({ id: `v${n}`, kind: "web", title, who, day: null, dated: false, secs: null, url: null, picture: null, frame: null, films: [], edits: 0, coming: false, added: n, groups });
  const many = Array.from({ length: 12 }, (_, n) => it(n, `The Daily ${n}: DSP talks`, `Channel ${n % 4}`));
  assert.deepEqual(groupToOffer(many, []), { word: "Daily", n: 12 });
  assert.equal(groupToOffer(many.map((x) => ({ ...x, title: x.title.replace("Daily ", "") })), [{ id: "g", name: "Phil", words: ["dsp"] }]), null);
  assert.equal(groupToOffer(many.map((x) => ({ ...x, who: "One channel" })), []), null, "one channel is a channel");
  assert.equal(groupToOffer(many.slice(0, 7), []), null);
});

test("links are read out of whatever was pasted, each once; keeping one again doesn't lose what it was called", async () => {
  assert.deepEqual(linksIn(`see ${yt("aaaaaaaaaaa")}, and https://youtu.be/aaaaaaaaaaa?t=4\n(https://vimeo.com/12). javascript:alert(1)`), ["https://youtu.be/aaaaaaaaaaa?t=4", "https://vimeo.com/12"]);
  const w = setup();
  await keepLink(w.db, "ann", yt("aaaaaaaaaaa"), { title: "Its name", who: "A" }); await keepLink(w.db, "ann", yt("aaaaaaaaaaa"), { title: null, who: null });
  assert.deepEqual((await w.lib()).items.map((i) => [i.title, i.who]), [["Its name", "A"]]);
});

test("ACCEPTANCE: words are found where they are said, in what has been read and is theirs, and it says how many were looked in", async () => {
  const w = setup();
  w.source("v1", "ann", "Walk"); w.source("v2", "bob", "His"); w.source("v3", "ann", "Quiet");
  const seg = (id: string, source: string, ms: number, text: string) => w.raw.prepare("INSERT INTO segments (id, source_id, idx, start_ms, end_ms, text) VALUES (?, ?, ?, ?, ?, ?)").run(id, source, ms, ms, ms + 1000, text);
  seg("a", "v1", 5000, "I was Talking about the river"); seg("b", "v1", 9000, "about the river again"); seg("c", "v2", 0, "about the river too"); seg("d", "v3", 0, "100% done");
  const items = (await w.lib()).items;
  assert.deepEqual(await saidInLibrary(w.db, "ann", items, "  About the RIVER "), { hits: [{ item: "s:v1", atS: 5, line: "I was Talking about the river", more: 1 }], read: 2 });
  assert.deepEqual((await saidInLibrary(w.db, "ann", items, "0_ done")).hits, [], "what is typed is words and not a pattern");
  assert.deepEqual(await saidInLibrary(w.db, "ann", items, "a"), { hits: [], read: 0 });
});

test("the page: one box over the videos and nothing chosen yet, every way to narrow it down the side with how many, and no player opened with it", async () => {
  const w = setup();
  for (let k = 0; k < 12; k++) w.clip(k % 2 ? "p1" : "p2", yt(`aaaaaaaaa${String(k).padStart(2, "0")}`), { note: `Clip <${k}>`, credit: `Channel ${k}` });
  w.source("v1", "ann", "Mine"); w.clip("p1", null, { note: "No picture" });
  await makeGroup(w.db, "ann", "Phil", ["Phil"]);
  const { items, groups } = await w.lib(), html = renderLibrary({ items, groups, sources: new Map(), films: [], offer: null, also: [{ name: "Documents", n: 2, href: "/footage?tab=documents" }] });
  assert.equal(html.split('class="lib-c"').length - 1, 14, "all of them");
  assert.ok(html.indexOf('class="lib-rail"') < html.indexOf('id="lib-q"') && html.indexOf('id="lib-q"') < html.indexOf('id="footage-grid"'));
  const side = html.slice(html.indexOf('class="lib-rail"'), html.indexOf('class="lib-main"')), over = html.slice(html.indexOf('class="lib-main"'), html.indexOf('id="footage-grid"'));
  for (const h of [LIB.groups, LIB.kind, LIB.films, LIB.who, LIB.more]) assert.ok(side.includes(`<h2>${h}</h2>`), h);
  assert.match(side, /data-f="f" data-v="p1"[^>]*><span data-content>Film p1<\/span><span data-content class="lib-k">7</);
  assert.ok(!over.includes("lib-o\"") && over.includes('<span id="lib-on"></span>'), "nothing over the videos looks like a tab");
  assert.ok(side.includes("Show all 12") && side.split("data-rest hidden").length - 1 === 5, "seven channels, and the rest when asked for");
  assert.ok(!/<video[^>]* src=/.test(html) && html.includes("Clip &lt;3&gt;") && !/<script type="application\/json"[^>]*>[^<]*<(?!\/script)/.test(html));
});
