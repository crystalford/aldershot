/**
 * A VIDEO SEEN BEFORE IT IS IN A FILM (decision 152). In the person's terms: a
 * chat gives a link, and has frames of it with their times, what it is called
 * and what is said, with nothing put in a film and no video downloaded.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import type { ToolResult } from "../src/connect-mcp.ts";
import type { Tile } from "../src/film-see.ts";
import { agentPs1 } from "../src/home-fetch-agent.ts";
import { answerLook, askLook, claimLook, failLook, lookForAgent, WORDS_KEPT_MS } from "../src/home-look.ts";
import { dropLooks, FRAMES, framesAsk, framesOf, partOf, readSeen, seeVideo, sheetKey, spoken } from "../src/see-video.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const ID = "abcdefghijk", URL_ = `https://www.youtube.com/watch?v=${ID}`, text = (r: ToolResult) => (r.content[0] as { text: string }).text;
/** Two hours, a frame every five seconds, nine to a sheet. */
const SAID = { title: "A day in the shop", channel: "A channel", secs: 7200, date: "20260102", w: 320, h: 180, rows: 3, cols: 3, every: 5 };
/** What the program does with what it is given: which sheets hold the moments, as it works them out (src/home-fetch-agent.ts, Run-Frames). */
const sheetsFor = (j: { from?: number; to?: number; frames?: number }, s = SAID): number[] => {
  const from = Math.min(j.from ?? 0, s.secs), to = Math.max(from, Math.min(j.to ?? s.secs, s.secs)), n = j.frames!, out: number[] = [], all = Math.ceil(s.secs / s.every / (s.rows * s.cols));
  for (let k = 0; k < n; k++) { const f = Math.floor((from + ((to - from) * (k + 0.5)) / n) / s.every + 0.5), at = Math.min(all - 1, Math.floor(f / (s.rows * s.cols))); if (!out.includes(at)) out.push(at); }
  return out;
};
const caps = (...said: Array<[number, string]>) => JSON.stringify({ events: said.map(([s, t]) => ({ tStartMs: s * 1000, dDurationMs: 2000, segs: [{ utf8: t }] })) });

function world() {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, looked: Tile[][] = [];
  raw.prepare("INSERT INTO v2_users (id, email, created_at, is_owner) VALUES ('u1', 'a@example.com', 1, 1)").run();
  raw.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, made_at, seen_at) VALUES ('u1', 'h', 't', 1, ?)").run(Date.now());
  /* The computer: does whatever is waiting for it. */
  const works = async (s = SAID, captions = caps([10, "good morning"], [1300, "he said nothing"], [1302, "at all"], [7000, "good night"])) => {
    const did: string[] = [];
    const turn = () => { raw.exec("UPDATE home_fetchers SET asked = NULL"); return claimLook(db, "u1"); };
    for (let l = await turn(); l; l = await turn()) {
      const j = lookForAgent(l, 5) as { kind: string; ask: string; from?: number; to?: number; frames?: number };
      did.push(`${j.kind} ${j.ask}`);
      await answerLook(db, "u1", l.id, j.kind === "frames" ? JSON.stringify({ ...s, sheets: sheetsFor(j, s) }) : captions);
    }
    return did;
  };
  return { raw, db, looked, works, see: (a: Record<string, unknown> = {}) => connectServer(db, "u1", "g", "https://x.test", async (_p, tiles) => { looked.push(tiles); return new Uint8Array([255, 216, 255]); }).call("look_at_video", { url: URL_, ...a }) };
}

test("ACCEPTANCE: a link is looked at with nothing in a film: asked for once, then its frames with their times, its name and what is said", async () => {
  const w = world();
  assert.match(text(await w.see()), /getting its pictures now/);
  assert.match(text(await w.see()), /getting its pictures now/);
  assert.deepEqual((await w.works()).sort(), [`frames ${URL_}`, `words ${URL_}`], "asked for once, however often it is called");
  const r = await w.see(), t = w.looked[0];
  assert.match(text(r), /^“A day in the shop”, A channel, put up 2026-01-02, 2:00:00 long\. https:\/\/www\.youtube\.com\/watch\?v=abcdefghijk\n[\s\S]*What is said:\n0:10 good morning\n21:40 he said nothing at all\n1:56:40 good night$/);
  assert.equal((r.content[1] as { type: string }).type, "image");
  assert.equal(t.length, FRAMES, "all of them were on the sheets that were brought");
  const at = t.map((x) => x.label.split(":").reduce((n, p) => n * 60 + Number(p), 0));
  assert.ok(at.every((s, k) => !k || s > at[k - 1]) && at[0] < 200 && at.at(-1)! > 7000, "spread over the whole of it, in order");
  /* Each is where its time says: the frame, on its sheet, in its row and column. */
  t.forEach((x, k) => { const f = at[k] / 5, on = f % 9; assert.deepEqual([x.key, x.box!.map((n) => Math.round(n * 3))], [sheetKey("u1", /looks\/([^/]+)/.exec(x.key!)![1], Math.floor(f / 9)), [on % 3, Math.floor(on / 3), (on % 3) + 1, Math.floor(on / 3) + 1]]); });
});

test("a part of it, closer; the captions are for that part and are read once", async () => {
  const w = world();
  await w.see(); await w.works();
  await w.see({ from: "21:00", to: "23:00" });
  assert.deepEqual(await w.works(), [`frames ${URL_}`], "what is said has been read already");
  const r = await w.see({ from: "21:00", to: "23:00" }), t = w.looked.at(-1)!;
  assert.ok(t.length >= 22 && t.every((x) => /^2[1-3]:/.test(x.label)), t.map((x) => x.label).join());
  assert.match(text(r), /What is said:\n21:40 he said nothing at all$/);
  for (const bad of [{ from: "soon" }, { from: "3:00", to: "2:00" }, { url: "https://vimeo.com/1" }]) assert.equal((await w.see(bad)).isError, true);
  assert.deepEqual([partOf(framesAsk(ID, 12.7, 40.2)), partOf(framesAsk(ID, null, null)), partOf(framesAsk(ID, 5, null)), partOf("x; rm")], [{ video: ID, from: 12, to: 41 }, { video: ID, from: null, to: null }, { video: ID, from: 5, to: null }, { video: "", from: null, to: null }]);
});

test("with the computer off it says so at once; a video that can't be looked at says why; nobody else's computer is asked", async () => {
  const w = world();
  w.raw.exec(`UPDATE home_fetchers SET seen_at = ${Date.now() - 86_400_000}`);
  assert.match(text(await w.see()), /^Nobody has looked at it yet\. Their computer last checked in[\s\S]*Tell the person now/);
  const turn = (k: number) => { w.raw.exec("UPDATE home_fetchers SET asked = NULL"); return claimLook(w.db, "u1", Date.now() + k * 120_000); };
  for (let k = 0; k < 3; k++) for (let l = await turn(k); l; l = await turn(k)) await failLook(w.db, "u1", l.id, l.kind === "words" ? "NO WORDS" : "ERROR: This video is private", Date.now() + k * 120_000);
  assert.match(text(await w.see()), /couldn't be looked at: The video is private/);
  w.raw.exec("UPDATE v2_users SET is_owner = 0");
  assert.match(text(await w.see()), /none is connected/);
});

test("what comes back is read whole or not at all; frames on a sheet that didn't come are left out; a short video repeats none", async () => {
  const good = { ...SAID, sheets: [0, 3] };
  assert.deepEqual([readSeen(JSON.stringify(good))!.date, readSeen(JSON.stringify(good))!.sheets], ["2026-01-02", [0, 3]]);
  /* PowerShell writes a list of one as the one. */
  assert.deepEqual(readSeen(JSON.stringify({ ...good, sheets: 4 }))!.sheets, [4]);
  for (const bad of [{ title: "" }, { secs: 0 }, { sheets: [] }, { sheets: [1.5] }, { sheets: ["../x"] }, { rows: 0 }, { every: 0 }, { w: 9999 }]) assert.equal(readSeen(JSON.stringify({ ...good, ...bad })), null, JSON.stringify(bad));
  const w = world();
  await w.see();
  const l = (await claimLook(w.db, "u1"))!;
  w.raw.exec("UPDATE home_fetchers SET asked = NULL");
  const f = l.kind === "frames" ? l : (await claimLook(w.db, "u1"))!;
  await answerLook(w.db, "u1", f.id, "{}");
  assert.equal((w.raw.prepare("SELECT status FROM home_looks WHERE id = ?").get(f.id) as { status: string }).status, "queued", "tried again");
  const s = { ...readSeen(JSON.stringify(good))!, secs: 60 }, t = framesOf("u1", "l", { ...s, sheets: [0] }, null, null);
  assert.deepEqual([t.length, new Set(t.map((x) => x.label)).size, t.every((x) => x.key === sheetKey("u1", "l", 0))], [9, 9, true]);
  assert.deepEqual(spoken([{ s: 1, e: 2, t: "a" }, { s: 5, e: 6, t: " b\nc " }, { s: 14, e: 15, t: "" }, { s: 20, e: 21, t: "d" }]), ["0:01 a b c", "0:20 d"]);
});

test("kept a week, and then the pictures go with it", async () => {
  const w = world(), files = new Set<string>(), t = Date.now();
  await w.see(); await w.works();
  const got = await seeVideo(w.db, "u1", "none", ID, null, null);
  assert.equal(got.state, "seen");
  const look = (got as { look: string }).look;
  files.add(sheetKey("u1", look, 0)); files.add("u/u1/films/f/clips/a.mp4");
  const env = { DB: w.db, MEDIA: { delete: async (k: string[]) => { for (const x of k) files.delete(x); }, list: async ({ prefix }: { prefix: string }) => ({ objects: [...files].filter((k) => k.startsWith(prefix)).map((key) => ({ key, size: 1 })), truncated: false }) } as unknown as R2Bucket };
  assert.equal(await dropLooks(env, t + WORDS_KEPT_MS - 60_000), 0);
  /* Whatever else is asked for after its week leaves the row, or nothing would know the pictures are there. */
  await askLook(w.db, "u1", "x", "words", "zzzzzzzzzzz", t + WORDS_KEPT_MS + 60_000);
  assert.equal(await dropLooks(env, t + WORDS_KEPT_MS + 60_000), 1);
  assert.deepEqual([...files], ["u/u1/films/f/clips/a.mp4"]);
  assert.equal((await seeVideo(w.db, "u1", "none", ID, null, null)).state, "asked");
});

test("the program asks yt-dlp for the pictures alone, brings the sheets the moments are on, and a title keeps its letters", () => {
  const ps = agentPs1("https://aldershot.example"), run = ps.slice(ps.indexOf("function Run-Frames"), ps.indexOf("function Run-Look"));
  for (const s of ["'--simulate', '-f', 'sb0/sb1/sb2'", "'--', $look.ask", "(\"{0}/fetcher/look/{1}/sheet/{2}\" -f $Site, $look.look, $n)", "[Text.Encoding]::UTF8.GetBytes($body)", "/ $every + 0.5)"]) assert.ok(run.includes(s), s);
  assert.ok(!/merge-output|bv\*|'-o'/.test(run), "no video is downloaded");
  assert.ok(ps.includes("if ($look.kind -eq 'frames') { Run-Frames $look; return }"));
  assert.ok(!ps.includes("${"));
});
