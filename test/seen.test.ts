/**
 * FIND IT BY WHAT'S SEEN (src/seen.ts, decision 262). In the person's terms: I
 * type "laughing" and get the moments somebody is laughing, closest first,
 * and where nothing of mine looks like that, it says so.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { filmVideos } from "../src/film-footage.ts";
import { createFilmFromScript } from "../src/film-store.ts";
import { askSeen, base64, everyOf, filesOf, findSeen, placed, runSeen, seenLeft, type Eyes, type FrameSaid } from "../src/seen.ts";
import { renderSeen } from "../src/ui/pages/seen.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

/** A made-up picture or sentence: how much of each of four things it has. Its bytes are written as the machine writes them. */
const vec = (x: number[]): string => { const all = Float32Array.from({ length: 512 }, (_, i) => x[i] ?? 0.0004 * ((i % 7) - 3)), top = Math.max(...all.map(Math.abs)); return base64(Uint8Array.from(all, (v) => Math.round(Math.sign(v) * Math.sqrt(Math.abs(v) / top) * 127) & 255)); };
/** The ten ordinary things it is nearest, and how near. "A person laughing" and its like are three of them, as near as the asking is, and mean the same. */
const near = (top: number, which = 0): string => base64(Uint8Array.from([...Array.from({ length: 10 }, (_, k) => which + k), ...Array.from({ length: 10 }, (_, k) => { const n = Math.round((top - k * 0.01) * 10_000); return [n & 255, n >> 8]; }).flat()]));
const LAUGH = [1, 0, 0, 0], ROAD = [0, 1, 0, 0], frame = (n: number, x: number[], top = 0.5): FrameSaid => ({ n, v: vec(x), b: near(top) });
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Him", script: "# One\n\nHe laughs.\n\nA road.\n\nA photo." });
  for (const [i, key, mime] of [[0, "u/u1/him.mp4", "video/mp4"], [1, "u/u1/road.mp4", "video/mp4"], [2, "u/u1/p.jpg", "image/jpeg"]] as const)
    await addFilmClip(db, { projectId: id, ref: { section: "s1", i }, key, mime, durMs: mime[0] === "v" ? 20_000 : null, startMs: 3000, ownSound: false, stock: { credit: "A", url: `https://www.youtube.com/watch?v=aaaaaaaaaa${i}`, licence: "free" } } as unknown as Parameters<typeof addFilmClip>[1]);
  raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, from_s, at_s, r2_key, created_at, status) VALUES ('j', 'u1', ?, 's1', 0, 'x', 57, 60, 'u/u1/him.mp4', 1, 'done')").run(id);
  const asked: string[][] = [], words: string[] = [];
  const eyes: Eyes = {
    async frames(files) { asked.push(files.map((f) => f.key)); return files.map((f) => (f.key.includes("him") ? [frame(0, [0.5, 0.5, 0, 0], 0.74), frame(4, LAUGH, 1.02), frame(5, LAUGH, 1.025)] : f.key.includes("road") ? [frame(0, ROAD)] : [frame(0, [0, 0, 1, 0])])); },
    async words(w) { words.push(w); return { v: vec(w.includes("laugh") ? LAUGH : w.includes("road") ? ROAD : [0, 0, 0, 1]), same: w.includes("laugh") ? [0, 1, 2] : [] }; },
  };
  return { raw, db, id, eyes, asked, words, run: () => runSeen({ DB: db }, "u1", eyes) };
}

test("ACCEPTANCE: everything is looked at once, then laughing is found where it is, closest first, with its time in the whole video", async () => {
  const w = await world();
  assert.deepEqual(await findSeen(w.db, "u1", "laughing", w.eyes), [], "nothing looked at, nothing found");
  assert.deepEqual(await w.run(), { more: false, done: 3, failed: 0 });
  assert.deepEqual(await w.run(), { more: false, done: 0, failed: 0 });
  assert.equal(w.asked.flat().length, 3, "once each");
  const got = await findSeen(w.db, "u1", " Laughing ", w.eyes);
  assert.deepEqual(got.map((f) => [f.key, f.atS, f.word]), [["u/u1/him.mp4", 8, "strong"], ["u/u1/him.mp4", 0, "strong"]], "the two frames two seconds apart are one find");
  const p = await placed(w.db, "u1", got, await filmVideos(w.db, "u1"));
  assert.deepEqual([p[0]!.wholeS, p[0]!.used.map((u) => u.at), p[0]!.url], [65, ["s1:0"], "https://www.youtube.com/watch?v=aaaaaaaaaa0"]);
  await findSeen(w.db, "u1", "laughing", w.eyes);
  assert.equal(w.words.filter((x) => x === "laughing").length, 1, "the words are read by the machine once");
});

test("what none of it looks like comes back as nothing, and the page and a chat say so", async () => {
  const w = await world();
  await w.run();
  assert.deepEqual(await findSeen(w.db, "u1", "an elephant", w.eyes), []);
  assert.match(renderSeen({ q: "an elephant", finds: [], done: 3, of: 3, going: false }), /Nothing looks like that\./);
  const s = connectServer(w.db, "u1", "g", "https://x.test", null, null, undefined, null, null, { get: fetch, pixabay: async () => null, claude: async () => false, eyes: w.eyes }), ask = async (what: string): Promise<string> => JSON.stringify(await s.call("find_by_picture", { what }));
  assert.match(await ask("an elephant"), /Nothing in their footage looks like “an elephant”/);
  assert.match(await ask("laughing"), /Strong: .*at 1:05 of https:\/\/www\.youtube\.com/);
});

test("somebody else's footage is never looked in, nor a clip of a project that was deleted", async () => {
  const w = await world();
  await w.run();
  assert.deepEqual([(await filesOf(w.db, "u2")).length, await findSeen(w.db, "u2", "laughing", w.eyes)], [0, []]);
  w.raw.prepare("UPDATE v2_projects SET deleted_at = 1").run();
  assert.deepEqual(await findSeen(w.db, "u1", "laughing", w.eyes), []);
});

test("one that can't be read is tried again later, three times and no more, and holds nothing up", async () => {
  const w = await world();
  let at = 1_000_000, calls = 0;
  const bad: Eyes = { ...w.eyes, frames: async (files) => { calls++; return (await w.eyes.frames(files)).map((f, k) => (files[k]!.key.includes("road") ? null : f)); } };
  const go = () => runSeen({ DB: w.db }, "u1", bad, undefined, () => at);
  assert.deepEqual(await go(), { more: false, done: 2, failed: 1 });
  await go();
  assert.equal(calls, 1, "not straight away");
  for (let i = 0; i < 5; i++) { at += 11 * 60_000; await go(); }
  assert.deepEqual([calls, (await seenLeft(w.db, "u1", at + 1e9)).left.length], [3, 0]);
});

test("it is asked for once while one is going, and a long video's frames are further apart", async () => {
  const w = await world(), sent: unknown[] = [];
  await askSeen(w.db, async (m) => void sent.push(m), "u1");
  await askSeen(w.db, async (m) => void sent.push(m), "u1");
  assert.equal(sent.length, 1);
  assert.deepEqual([everyOf(20), everyOf(null), everyOf(7200)], [2, 2, 8]);
});

test("nothing typed in it runs, and a long shot is under its own heading", async () => {
  const f = { key: "a.mp4", atS: 4, near: 0.001, title: "<i>x", who: null, url: null, wholeS: null, still: false, href: "/x", used: [{ projectId: "p", film: "<b>", at: "s1:0" }], source: null }, html = renderSeen({ q: "\"><script>", finds: [{ ...f, word: "strong" }, { ...f, word: "long" }], done: 1, of: 2, going: true });
  assert.ok(!html.includes("<script>\"") && !html.includes("<i>x") && !html.includes("<b>") && html.indexOf("Long shots") > html.indexOf("Strong"));
  assert.match(html, /Looked at 1 of 2 so far/);
});

test("the machine has the model, its script, and answers both", () => {
  const d = readFileSync("container/Dockerfile", "utf8"), r = readFileSync("container/render.mjs", "utf8");
  for (const x of ["COPY seen.py .", "/opt/seen/vision.onnx", "/opt/seen/text.onnx", "/opt/seen/tokenizer.json"]) assert.ok(d.includes(x), x);
  assert.ok(r.includes('path === "/seen"') && r.includes('path === "/seen/words"'));
  const bank = /BANK = """([\s\S]*?)"""/.exec(readFileSync("container/seen.py", "utf8"))![1]!.trim().replace(/\n/g, " ").split("|");
  assert.ok(bank.length > 120 && bank.length < 256, "each one's place has to fit a byte");
  void execFileSync;
});
