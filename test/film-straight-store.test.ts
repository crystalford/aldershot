/** A recording of the whole script, put on its lines (src/film-straight-store.ts, decision 241). The listening is a stand-in; the cutting is the container's own. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { askStraight, keepStraight, latestStraight, runStraight, straightExt, StraightNothing, type Ears } from "../src/film-straight-store.ts";
import type { HeardWord } from "../src/film-straight.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { linesOf, takeSpan } from "../src/film-takes.ts";
import { renderStraight } from "../src/ui/pages/film-straight.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
// @ts-expect-error the container's own code has no types
import { pieceAsk, pieceOut } from "../container/pieces.mjs";

const LINES = ["The wind came over the grass in the spring of that year.", "Nobody thought about what it was carrying.", "Four men rode out to the county line to look at it."];
const say = (text: string): HeardWord[] => { let t = 1; const out: HeardWord[] = []; for (const w of text.split(/\s+/)) { if (w === "|") { t += 1.5; continue; } out.push({ w, s: t, e: t + 0.3 }); t += 0.35; } return out; };
async function world(said: string) {
  const raw = new DatabaseSync(":memory:"); await realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, files = new Map<string, unknown>(), sent: Array<{ type: string; takeId?: string }> = [], cuts: number[][] = [];
  const id = await createFilmFromScript(db, "me", { title: "T", claim: "", script: `# One\n\n${LINES.join("\n\n")}` }), words = say(said);
  await keepStraight(db, { id: "st1", userId: "me", projectId: id, key: "u/me/r.m4a" });
  const ears: Ears = { listen: async () => ({ words, secs: words.at(-1)?.e ?? 3 }), cut: async (_k, a, b) => { cuts.push([a, b]); return new ArrayBuffer(8); } };
  const env = { DB: db, MEDIA: { put: async (k: string, v: unknown) => void files.set(k, v) } } as never;
  return { db, id, files, sent, cuts, run: (who = "me") => runStraight(env, who, id, "st1", ears, async (m) => void sent.push(m as never)), now: async () => filmNow(db, id, (await getFilmPlan(db, id))!) };
}

test("ACCEPTANCE: each line plays the last reading of it, every reading is kept, and what is missing and what is new are on the page", async () => {
  const w = await world(`${LINES[0]} | ${LINES[1]} | ${LINES[1]} | and my grandmother could still taste it a week after that`), d = await w.run();
  assert.deepEqual(d.lines.map((l) => [l.text, l.keys.length]), [[LINES[0], 1], [LINES[1], 2]]);
  assert.deepEqual([d.missed.map((m) => m.text), d.asides.map((a) => [a.text, a.after])], [[LINES[2]], [["and my grandmother could still taste it a week after that", LINES[1]]]]);
  const now = await w.now(), lines = linesOf(now.film);
  assert.deepEqual(lines.map((l) => l.block.sound.status === "rec"), [true, true, false]);
  const mine = now.takes.filter((t) => t.ref.i === lines[1].ref.i);
  assert.deepEqual(mine.map((t) => t.r2Key), d.lines[1].keys, "both are there, the last one newest");
  assert.ok(takeSpan(mine[1])!.from >= 0);
  assert.deepEqual(w.sent.map((m) => m.type), ["film-take", "film-take"], "the newest of each is lined up with its words");
  assert.ok(w.cuts.every(([a, b]) => b > a) && w.files.size === 4);
  assert.deepEqual((await latestStraight(w.db, "me", w.id))!.done, d);
  const h = renderStraight({ projectId: w.id, sections: [{ title: "One", lines: LINES }], going: null, failed: null, done: d });
  for (const x of ["2 of 3 lines found, 1 of them read more than once", "Read 2 times", "Four men rode out", "my grandmother"]) assert.ok(h.includes(x), x);
});

test("cut off and begun again, a line isn't put on twice; somebody else's recording isn't theirs to sort", async () => {
  const w = await world(LINES.join(" | "));
  await w.run(); const n = (await w.now()).takes.length;
  await w.run();
  assert.equal((await w.now()).takes.length, n);
  await assert.rejects(w.run("her"), /isn't here/);
});

test("a recording of something else says so, and puts nothing on the script", async () => {
  const w = await world("this is a shopping list with eggs and bread and milk on it for tomorrow morning");
  await assert.rejects(w.run(), (e: Error) => e instanceof StraightNothing && /Is it the right recording/.test(e.message));
  assert.equal((await w.now()).takes.length, 0);
  const q = await world(""); await assert.rejects(q.run(), /Nobody could be heard/);
  const jobs: unknown[] = []; await askStraight(q.db, async (m) => void jobs.push(m), "me", q.id, "st1"); assert.equal(jobs.length, 1);
});

test("what a phone makes is taken, by its type or its name, and nothing else", () => {
  assert.deepEqual([straightExt("audio/x-m4a", "a"), straightExt("", "Voice 12.M4A"), straightExt("audio/webm;codecs=opus", "x"), straightExt("video/quicktime", "IMG.MOV"), straightExt("application/pdf", "a.pdf")], ["m4a", "m4a", "webm", "mov", null]);
});

test("a piece is that stretch of the recording to the sample, opened once, with nothing to hear at its ends", async () => {
  const dir = mkdtempSync(`${tmpdir()}/piece-`), file = `${dir}/r.webm`;
  /* A second each of 300, 600 and 900 Hz. */
  const made = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "aevalsrc='0.4*sin(2*PI*300*(1+floor(t))*t)':s=48000:d=3", "-c:a", "libopus", "-y", file]);
  if (made.status !== 0) return void writeFileSync(`${dir}/skip`, "no ffmpeg here");
  const hz = (b: Buffer): number => { const s = new Int16Array(b.buffer.slice(b.byteOffset + 44, b.byteOffset + b.length)); let n = 0; for (let i = 1; i < s.length; i++) if (s[i - 1] < 0 && s[i] >= 0) n++; return n / (s.length / 48000); };
  for (const [from, want] of [[0.2, 300], [1.2, 600], [2.2, 900]]) {
    const b = await pieceOut(pieceAsk({ url: file, name: file, from, to: from + 0.5 })) as Buffer;
    assert.equal((b.length - 44) / 2, 24000);
    assert.ok(Math.abs(hz(b) - want) < 12, `${hz(b)} and not ${want}`);
    assert.equal(b.readInt16LE(44), 0);
  }
  assert.equal(pieceAsk({ url: "x", name: "y", from: 3, to: 2 }), null);
  await assert.rejects(pieceOut({ url: file, name: file, from: 50, to: 51 }), /stops before/);
});
