/**
 * THE OPPOSITE OF A SHOT (src/film-opposite.ts, decision 292). In the person's
 * terms: the crowd walks out through the gates, and the next picture is those
 * gates with nobody there. Found in what I have, with the closest match to
 * look at put first, and never the shot itself.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { oppositesOf, PAIRS_MOST } from "../src/film-opposite.ts";
import { createFilmFromScript } from "../src/film-store.ts";
import { base64, runSeen, type Eyes, type FrameSaid } from "../src/seen.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

/** A made-up picture: how much of each thing it has. 0 a crowd, 1 nobody, 2 the gates, 3 a beach. */
const vec = (x: number[]): string => { const all = Float32Array.from({ length: 512 }, (_, i) => x[i] ?? 0.0004 * ((i % 7) - 3)), top = Math.max(...all.map(Math.abs)); return base64(Uint8Array.from(all, (v) => Math.round(Math.sign(v) * Math.sqrt(Math.abs(v) / top) * 127) & 255)); };
const near = (top: number): string => base64(Uint8Array.from([...Array.from({ length: 10 }, (_, k) => k), ...Array.from({ length: 10 }, (_, k) => { const n = Math.round((top - k * 0.01) * 10_000); return [n & 255, n >> 8]; }).flat()]));
const frame = (n: number, x: number[], top = 0.5): FrameSaid => ({ n, v: vec(x), b: near(top) });
const SEEN: Record<string, FrameSaid[]> = {
  "u/u1/crowd.mp4": [frame(0, [1, 0, 1, 0]), frame(3, [0, 1, 1, 0])],
  "u/u1/beach.mp4": [frame(0, [0, 1, 0, 0.9])],
  "u/u1/gates.mp4": [frame(0, [0.1, 1, 1.3, 0]), frame(10, [0, 1, 1.3, 0]), frame(20, [0, 1, 1.3, 0]), frame(30, [0, 1, 1.3, 0])],
  "u/u1/party.mp4": [frame(0, [1, 0, 0, 1])],
  /* Hardly shows it at all: a long shot. */
  "u/u1/dim.mp4": [frame(0, [0, 1, 0, 0], 1.018)],
};
async function world(looked = Object.keys(SEEN)) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Gates", script: "# One\n\nThey all came out at six.\n[clip: The crowd]\n\nA beach.\n[clip: A beach]\n\nThe gates.\n[clip: The gates]\n\nA party.\n[clip: A party]\n\nNothing here.\n[draw: A map]\n\nDim.\n[clip: Dim]" });
  for (const [i, key] of Object.keys(SEEN).entries()) await addFilmClip(db, { projectId: id, ref: { section: "s1", i: i > 3 ? 5 : i }, key, mime: "video/mp4", durMs: 90_000, startMs: 0, stock: { credit: "A", url: `https://www.youtube.com/watch?v=aaaaaaaaaa${i}`, licence: "free", note: "" } });
  const eyes: Eyes = { async frames(files) { return files.map((f) => (looked.includes(f.key) ? SEEN[f.key]! : null)); }, async words(w) { return { v: vec(w.includes("dancing") ? [1, 0, 0, 0] : w.includes("nobody") ? [0, 1, 0, 0] : w.includes("gates") ? [0, 0, 1, 0] : [0, 0, 0, 0, 1]), same: [] }; } };
  await runSeen({ DB: db }, "u1", eyes);
  const s = connectServer(db, "u1", "g", "https://x.test", async (_id, tiles) => { shown.push(tiles.map((t) => t.label)); return new Uint8Array([255, 216]); }, null, undefined, null, null, { get: fetch, pixabay: async () => null, claude: async () => false, eyes });
  const shown: string[][] = [], ask = async (a: object) => { const r = await s.call("find_opposite", { film_id: id, ...a }); return { bad: Boolean(r.isError), t: (r.content[0] as { text: string }).text, pic: r.content.length > 1 }; };
  return { db, id, eyes, ask, shown };
}
const CROWD = { key: "u/u1/crowd.mp4", atS: 1 };

test("ACCEPTANCE: of the moments with nobody there, the same gates come before the beach; not the shot's own moment, and no file is the whole answer", async () => {
  const w = await world(), got = await oppositesOf(w.db, "u1", CROWD, ["nobody there"], w.eyes), keys = got.finds.map((f) => f.key);
  assert.equal(got.compared, true);
  assert.equal(keys[0], "u/u1/gates.mp4");
  assert.ok(keys.includes("u/u1/beach.mp4"), "still an answer, after it");
  assert.ok(!keys.includes(CROWD.key) && !keys.includes("u/u1/party.mp4"), keys.join());
  assert.equal(keys.filter((k) => k === "u/u1/gates.mp4").length, 2);
  assert.ok(keys.length <= PAIRS_MOST);
});

test("asked a few ways, each says which it answers; with the shot not looked at yet, they come by how well they show it, and it says so", async () => {
  const w = await world(["u/u1/beach.mp4", "u/u1/gates.mp4"]), got = await oppositesOf(w.db, "u1", CROWD, ["an elephant", "nobody there"], w.eyes);
  assert.equal(got.compared, false);
  assert.ok(got.finds.length && got.finds.every((f) => f.ask === "nobody there"));
});

test("a chat sees the shot and its answers in one picture, in order; what nothing looks like is said, and so is where else to look", async () => {
  const w = await world(), a = await w.ask({ shot: 1, would_show: ["nobody there"] });
  assert.match(a.t, /^For shot 1, \d moments, the ones most like it[\s\S]*1\. “nobody there”\. (?:Strong|Worth a look): .*youtube/);
  assert.match(a.t, /ask the person which pair/);
  assert.deepEqual([a.pic, w.shown[0]!.slice(0, 2)], [true, ["Shot 1", "1: nobody there"]]);
  const none = await w.ask({ shot: 1, would_show: ["an elephant"] });
  assert.match(none.t, /^Nothing in their footage looks like “an elephant”\. search_archives/);
  assert.deepEqual([(await w.ask({ shot: 99, would_show: ["x y"] })).bad, (await w.ask({ shot: 1, would_show: [] })).bad], [true, true]);
  /* A shot with no picture on it can still be answered. */
  assert.match((await w.ask({ shot: 5, would_show: ["nobody there"] })).t, /^For shot 5, \d moments\./);
});

test("the shot is compared by the frame it uses, a moment two askings find says the one it shows better, and a long shot is left out where there is something surer", async () => {
  const w = await world(), at = async (atS: number, asks: string[]) => (await oppositesOf(w.db, "u1", { key: "u/u1/crowd.mp4", atS }, asks, w.eyes)).finds, place = (fs: Awaited<ReturnType<typeof at>>, k: string) => fs.findIndex((f) => f.key.includes(k));
  /* The crowd is there at one second, and by six it has gone: each is beside what is like it. */
  const first = await at(1, ["dancing", "nobody there"]), later = await at(6, ["dancing", "nobody there"]);
  assert.ok(place(first, "party") < place(first, "beach"), JSON.stringify(first.map((f) => f.key)));
  assert.ok(place(later, "beach") < place(later, "party"), JSON.stringify(later.map((f) => f.key)));
  for (const asks of [["nobody there", "gates"], ["gates", "nobody there"]]) assert.ok((await at(1, asks)).filter((f) => f.key.includes("gates")).every((f) => f.ask === "gates"), asks.join());
  assert.equal(place(await at(1, ["nobody there"]), "dim"), -1);
});
