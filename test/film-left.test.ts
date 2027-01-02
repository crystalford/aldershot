/**
 * WHERE PEOPLE LEAVE (src/film-left.ts, decision 264). In the person's terms:
 * I give it the table from YouTube and it says which line people left at, and
 * which they went back to; and before I post the next one it says where it is
 * slow and whether my own viewers have minded that before.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { allLeft, curveOf, dropLeft, keepLeft, leftAt, lessons, lessonSays, type Point, slowPlaces, watchingAt, type WasShot } from "../src/film-left.ts";
import type { PlayShot } from "../src/film-player.ts";
import { createFilmFromScript } from "../src/film-store.ts";
import { renderLeft } from "../src/ui/pages/film-left.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

/** A video of a hundred and twenty seconds where one in a hundred and fifty leaves each second, and one shot where they go in a hurry. */
const TOTAL = 200, shot = (k: number, more: Partial<WasShot> = {}): WasShot => ({ n: k + 1, startS: k * 10, dur: 10, says: `Line ${k + 1}.`, kinds: [], ...more });
const SHOTS = Array.from({ length: 20 }, (_, k) => shot(k));
function curve(fast: number | null, back: number | null = null, each = 0.004): Point[] {
  let w = 100;
  return Array.from({ length: 101 }, (_, i) => { const t = (i / 100) * TOTAL; if (i) { const k = Math.floor((t - 0.01) / 10); w *= k === fast ? 0.93 : k === back ? 1.02 : Math.exp(-each * 2); } return { at: i / 100, watching: Math.round(w * 10) / 10 }; });
}
const csv = (c: Point[], row = (p: Point) => `${(p.at * 100).toFixed(0)},${p.watching},0.9`, head = "Video position (%),Absolute audience retention (%),Relative audience retention"): string => [head, ...c.map(row)].filter(Boolean).join("\n");

test("the table is read however it comes: YouTube's file, pasted with tabs, as parts of one, or with only the numbers", () => {
  const c = curve(null), same = (got: Point[] | null): void => { assert.equal(got?.length, 101); assert.ok(Math.abs(watchingAt(got!, 0.5) - watchingAt(c, 0.5)) < 0.2); };
  same(curveOf(csv(c)));
  same(curveOf(`\uFEFF${csv(c, (p) => `${(p.at * 100).toFixed(0)}%\t${p.watching}%`, "Video position\tAbsolute audience retention")}`));
  same(curveOf(csv(c, (p) => `${p.at},${(p.watching / 100).toFixed(4)}`, "Elapsed video time ratio,Audience watch ratio")));
  same(curveOf(csv(c, (p) => `${(p.at * 100).toFixed(0)},${p.watching}`, "")));
  same(curveOf(csv(c, (p) => `0.5,${(p.at * 100).toFixed(0)},${p.watching}`, "Relative retention (%),Video position (%),Absolute audience retention (%)")));
});
test("something else isn't taken for it", () => {
  for (const t of ["", "hello", "Date,Views\n2026-01-01,4\n2026-01-02,5", csv(curve(null), (p) => `${(p.at * 100).toFixed(0)},0.9`, "Video position (%),Relative retention performance"), csv(curve(null).slice(0, 5)), csv(curve(null).slice(0, 40))]) assert.equal(curveOf(t), null, t.slice(0, 30));
});

test("ACCEPTANCE: the line they left at is said, with how many and how fast; the one they went back to; and an even one says nothing", () => {
  const got = leftAt(curve(9, 14), TOTAL, SHOTS);
  assert.deepEqual([got.places.map((p) => p.shot.n), got.again.map((p) => p.shot.n)], [[10], [15]]);
  assert.ok(got.places[0]!.lost > 15 && got.places[0]!.times > 5, JSON.stringify(got.places[0]));
  assert.deepEqual(leftAt(curve(null), TOTAL, SHOTS).places, []);
  assert.deepEqual(leftAt(curve(1), TOTAL, SHOTS).places, [], "the first half minute loses people in any video, and is said by itself");
  assert.ok(leftAt(curve(1), TOTAL, SHOTS).opens!.still < 80);
});

const play = (k: number, dur: number, who: "you" | "them" | null, more: object = {}): PlayShot => ({ section: "s1", shot: k + 1, startS: 0, dur, look: "clip", what: "A thing", sound: { mode: who === "them" ? "sync" : who ? "vo" : "silence", text: who ? "Words." : "" }, clip: { src: "/media/a", durS: dur, fromS: 0, sound: who === "them" }, ...more }) as never;
const laid = (...s: PlayShot[]): PlayShot[] => { let t = 0; return s.map((x) => { const y = { ...x, startS: t }; t += x.dur; return y; }); };
test("slow places are counted: a late start, one picture too long, me talking too long, a clip with no cut, and nothing said", () => {
  const kinds = (...s: PlayShot[]): string[] => slowPlaces(laid(...s)).map((x) => `${x.kind} ${x.n}`);
  assert.deepEqual(kinds(play(0, 5, "you"), play(1, 8, "them"), play(2, 6, "you"), play(3, 8, "them")), []);
  assert.deepEqual(kinds(...Array.from({ length: 5 }, (_, k) => play(k, 5, "you")), play(5, 8, "them")), ["open 1"]);
  assert.deepEqual(kinds(play(0, 5, "them"), play(1, 14, "you")), ["held 2"]);
  assert.deepEqual(kinds(play(0, 5, "them"), play(1, 14, "you", { montage: { cuts: [] } })), []);
  assert.deepEqual(kinds(play(0, 5, "them"), ...Array.from({ length: 6 }, (_, k) => play(k + 1, 8, "you")), play(7, 5, "them")), ["talk 2"]);
  assert.deepEqual(kinds(play(0, 31, "them")), ["long 1"]);
  assert.deepEqual(kinds(play(0, 5, "them"), play(1, 5, null)), ["nothing 2"]);
  assert.match(slowPlaces(laid(play(0, 31, "them")))[0]!.why, /^One clip plays for 31 seconds with no cut\.$/);
});

test("what his own viewers did at a kind of place is said of the next one, and not from two of them", () => {
  const shots = SHOTS.map((s, k) => ({ ...s, kinds: [5, 9, 12].includes(k) ? ["held" as const] : k === 15 || k === 16 ? ["talk" as const] : [] }));
  let w = 100;
  const c = Array.from({ length: 101 }, (_, i) => { const k = Math.floor(((i / 100) * TOTAL - 0.01) / 10); if (i) w *= [5, 9, 12].includes(k) ? 0.975 : 0.99; return { at: i / 100, watching: w }; });
  const got = lessons([{ projectId: "a", title: "A", curve: c, total: TOTAL, shots, at: 1 }]);
  assert.deepEqual([...got.keys()], ["held"]);
  assert.match(lessonSays(got.get("held")), /^People left about 2\.\d times as fast as usual at places like this, in the video you’ve given/);
  assert.match(lessonSays({ times: 1, places: 4, videos: 2 }), /haven’t cost you anybody, in the 2 videos/);
  assert.equal(lessonSays(undefined), "");
  assert.equal(lessons([{ projectId: "a", title: "A", curve: c, total: TOTAL, shots: SHOTS.map((s) => ({ ...s, kinds: ["talk" as const] })), at: 1 }]).size, 0, "a video that is all one kind teaches nothing of it");
});

test("it is kept with the shots as they were, is only ever mine, and goes when I take it off; nothing typed in it runs", async () => {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script: "# One\n\nHe came." });
  assert.equal(await keepLeft(db, id, curve(9), laid(play(0, 100, "you", { sound: { mode: "vo", text: "<i>x" } }), play(1, 100, "them"))), true);
  const [l] = await allLeft(db, "u1");
  assert.deepEqual([l!.shots.map((s) => s.says), l!.total, (await allLeft(db, "u2")).length], [["<i>x", "Words."], 200, 0]);
  const html = renderLeft({ projectId: id, slow: slowPlaces(laid(play(0, 31, "them"))), left: l!, lessons: new Map() });
  assert.ok(html.includes("Where they left") && html.includes("One clip plays for 31 seconds") && !html.includes("<i>x") && !html.includes("undefined") && !html.includes("NaN"));
  await dropLeft(db, id);
  assert.equal((await allLeft(db, "u1")).length, 0);
});
