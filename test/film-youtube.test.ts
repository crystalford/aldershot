/**
 * WHAT GOES UNDER THE FILM ON YOUTUBE (decision 170).
 *
 * Acceptance in the person's terms: I copy it, paste it under the video, and
 * YouTube shows the chapters. Every video I used is there once, in the order
 * it comes up, with who made it and when.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { connectServer } from "../src/connect-tools.ts";
import { shotsNow } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { chaptersOf, CHAPTERS_HEAD, NO_CHAPTERS, SOURCES_HEAD, sourcesOf, stamp, youtubeWords, YT_MOST } from "../src/film-youtube.ts";
import { keepAbout } from "../src/video-about.ts";
import { renderFilmExport, YT_COPY, YT_HEAD, YT_NONE } from "../src/ui/pages/film-export.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const url = (k: string) => `https://www.youtube.com/watch?v=${k.padEnd(11, "0")}`, short = (k: string) => `https://youtu.be/${k.padEnd(11, "0")}`;
async function filmOf(script: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script });
  raw.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@example.com', 1)").run();
  return { db, id, words: async () => { const n = await filmNow(db, id, (await getFilmPlan(db, id))!); return youtubeWords(shotsNow(n), n.finds, n.clips, n.abouts ?? new Map()); } };
}
const at = (section: string, startS: number, dur: number, sceneTitle = section) => ({ section, sceneTitle, startS, dur });

test("chapters: from 0:00, ten seconds or longer, one section's shots are one, and the roll at the end is none", () => {
  assert.deepEqual(chaptersOf([at("a", 0, 6, "The start"), at("a", 6, 20, "The start"), at("b", 26.7, 4, "Too short"), at("c", 30.7, 60, "The <middle>"), at("d", 90.7, 15, "The end"), at("", 105.7, 26, "Credits")]), [{ at: 0, name: "The start" }, { at: 26, name: "Too short" }, { at: 90, name: "The end" }]);
  assert.deepEqual(chaptersOf([at("a", 0, 4), at("b", 4, 30), at("c", 34, 30), at("d", 64, 5)]).map((c) => c.at), [0, 34], "one that would be cut off by the end isn't one either");
  assert.deepEqual(chaptersOf([at("a", 2, 30, "A <b> c")]), [{ at: 0, name: "A b c" }], "from 0:00, or YouTube shows none of them");
  assert.deepEqual([stamp(0), stamp(65), stamp(3725), stamp(7580)], ["0:00", "1:05", "1:02:05", "2:06:20"]);
});

const LONG = "This is a line that goes on for a good long while so that the shot is up for more than ten seconds, which is what a chapter on YouTube has to be before it is shown at all, and then a little more than that.";
const SCRIPT = `# The first day\n\n${LONG}\n[clip: Him at the door | ${url("a")} | 1:02-1:08 | Channel A | free]\n[then: The step | ${url("b")} | 0:40-0:44 | YouTube | free]\n\n# The second day\n\n${LONG}\n[clip: The same video, later | ${url("a")} | 9:02-9:08 | Channel A | free]\n\n# The last day\n\n${LONG}\n[photo: A letter | https://example.org/letter.jpg | A museum | public domain]`;
test("ACCEPTANCE: the chapters and each source once, in the order they are seen, with whose it is and its day", async () => {
  const f = await filmOf(SCRIPT);
  await keepAbout(f.db, "u1", url("b"), { title: "Out <on> the step", channel: "Channel B", page: null, up: "2019-03-14", secs: 9 });
  const y = await f.words(), lines = y.text.split("\n");
  assert.equal(lines[0], CHAPTERS_HEAD);
  assert.ok(lines[1] === "0:00 The first day" && /^\d+:\d\d The second day$/.test(lines[2]) && /^\d+:\d\d The last day$/.test(lines[3]) && lines[4] === "", y.text);
  assert.deepEqual(lines.slice(5), [SOURCES_HEAD, `Channel A: ${short("a")}`, `Out on the step, Channel B, 14 Mar 2019: ${short("b")}`, "A museum: https://example.org/letter.jpg"]);
  assert.deepEqual([y.noChapters, y.left, y.sources.map((s) => s.at > 0)], [null, 0, [false, false, true]]);
  const chat = (await connectServer(f.db, "u1", "g", "https://x.test").call("youtube_description", { film_id: f.id })).content[0] as { text: string };
  assert.equal(chat.text, y.text);
});

test("with too few sections there are no chapters, and it says so instead of giving ones YouTube won't show", async () => {
  const y = await (await filmOf(SCRIPT.replace("# The second day\n\n", "").replace("# The last day\n\n", ""))).words();
  assert.ok(!y.text.includes(CHAPTERS_HEAD) && y.noChapters === NO_CHAPTERS && y.text.startsWith(SOURCES_HEAD));
});

test("more than YouTube takes: the titles go, then the last sources, and how many is counted", () => {
  const n = 160, shots = Array.from({ length: n }, (_, i) => ({ section: `s${i}`, sceneTitle: i % 40 ? "" : `Part ${i / 40}`, shot: 1, startS: i * 5, dur: 5 })) as never, finds = Array.from({ length: n }, (_, i) => ({ ref: { section: `s${i}`, i: 0 }, url: url(`v${i}x`), title: "A title of some length ".repeat(4), channel: `Channel ${i}`, startS: 0 })) as never;
  const y = youtubeWords(shots, finds, [], new Map());
  assert.ok(y.text.length <= YT_MOST - 500 && !y.text.includes("A title") && y.left > 0 && y.sources.length === n, `${y.text.length}`);
  assert.equal(y.text.split("\n").filter((l) => l.includes("youtu.be")).length, n - y.left);
  const few = youtubeWords(shots, (finds as unknown[]).slice(0, 20) as never, [], new Map());
  assert.ok(few.text.includes("A title") && few.left === 0);
});

test("a file on the shot is what is seen, and one put on in place of its link is the one named", () => {
  const shots = [{ section: "s1", shot: 1, startS: 0 }], finds = [{ ref: { section: "s1", i: 0 }, url: url("a"), title: "T", channel: "A", startS: 0 }] as never, clip = (u: string) => [{ ref: { section: "s1", i: 0 }, stock: { credit: "NASA", url: u, licence: "" } }] as never;
  assert.deepEqual(sourcesOf(shots, finds, clip("https://images.nasa.gov/x"), new Map()).map((s) => [s.url, s.who]), [["https://images.nasa.gov/x", "NASA"]]);
  assert.deepEqual(sourcesOf(shots, finds, clip(url("a")), new Map()).map((s) => [s.url, s.title]), [[short("a"), "T"]]);
  assert.deepEqual(sourcesOf(shots, [{ ref: { section: "s1", i: 0 }, url: "javascript:x", title: null, channel: null, startS: 0 }] as never, [], new Map()), []);
});

test("the page has it to copy, and says when there is nothing to say", () => {
  const d = { projectId: "p", title: "T", length: "1:00", checks: [], files: [], zipName: "t.zip" }, y = { text: "0:00 <a>", chapters: [], noChapters: null, sources: [], left: 2 };
  const html = renderFilmExport({ ...d, youtube: y } as never);
  assert.ok(html.includes(YT_HEAD) && html.includes(`>${YT_COPY}</button>`) && html.includes("0:00 &lt;a&gt;</textarea>") && html.includes("the last 2 of 0 sources"));
  const none = renderFilmExport({ ...d, youtube: { ...y, text: "", left: 0 } } as never);
  assert.ok(none.includes(YT_NONE) && !none.includes("<textarea"));
});
