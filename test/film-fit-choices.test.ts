/**
 * MORE THAN ONE MOMENT FOR AN EMPTY SHOT (src/film-fits.ts, src/film-clips.ts).
 *
 * In the person's terms: a shot is offered up to three moments, the nearest
 * first; each one near enough by itself; none twice; none they refused; To
 * do names the first and says how many more; the shot's page lists them all
 * at the head of its footage, tagged.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { FIT_CHOICES, FIT_WORDS, firstOf, footageChoices, footageFits, type ClipMoment } from "../src/film-clips.ts";
import { fitChoices, MEANT_NEAR, meantChoices, meantFits, openShots, type MeantDeps } from "../src/film-fits.ts";
import { moreSays, todo } from "../src/film-todo.ts";
import { todoLens } from "../src/ui/pages/film-lenses.ts";
import { filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import type { Env } from "../src/env.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const T = 1_800_000_000_000;
const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const env = { DB: db } as unknown as Env;
  const id = await openSampleFilm(db, "u1");
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  raw.prepare("INSERT INTO sources (id, user_id, title) VALUES ('src1','u1','Niagara, October')").run();
  const moment = (mid: string, quote: string, at = T) =>
    raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, kept, origin, created_at, deleted_at) VALUES (?,?,?,?,?,?,1,'read',?,NULL)").run(mid, "u1", "src1", 72_000, 80_000, quote, at);
  const asked: string[][] = [];
  const near = new Map<string, Array<{ id: string; score: number }>>();
  const deps: MeantDeps = {
    embed: async (_e, texts) => { asked.push(texts); return texts.map((_, i) => [asked.length, i]); },
    nearest: async (_e, _u, v) => near.get(asked[v[0] - 1][v[1]]) ?? [],
  };
  const first = await now();
  return { raw, db, env, id, now, moment, asked, near, deps, shots: openShots(first.film, first.clips) };
};
const m = (id: string, quote: string): ClipMoment => ({ id, source_id: "src1", source_title: "Niagara, October", start_ms: 1000, end_ms: 5000, quote, created_at: T });

test("ACCEPTANCE: by meaning, a shot gets up to three moments, nearest first, and only the ones near enough by themselves", async () => {
  const w = await open();
  const [a, b] = w.shots;
  for (const id of ["m1", "m2", "m3", "m4", "m5"]) w.moment(id, `Moment ${id} says something`);
  /* Out of order on purpose, one too far, and more near ones than are offered. */
  w.near.set(a.said, [{ id: "m2", score: MEANT_NEAR + 0.02 }, { id: "m1", score: MEANT_NEAR + 0.2 }, { id: "m3", score: MEANT_NEAR - 0.01 }, { id: "m4", score: MEANT_NEAR + 0.1 }, { id: "m5", score: MEANT_NEAR + 0.01 }]);
  w.near.set(b.said, [{ id: "m3", score: MEANT_NEAR }]);
  /* A third shot whose nearest things are all too far has no choices at all. */
  w.near.set(w.shots[2].said, [{ id: "m1", score: MEANT_NEAR - 0.01 }, { id: "m2", score: 0.2 }]);
  const n = await w.now();
  const got = await meantChoices(w.env, "u1", w.id, n.film, n.clips, T + 1000, w.deps);
  assert.equal(FIT_CHOICES, 3);
  assert.deepEqual(got.get(a.at)!.map((x) => x.id), ["m1", "m4", "m2"]);
  assert.deepEqual(got.get(b.at)!.map((x) => x.id), ["m3"]);
  assert.deepEqual([...got.keys()].sort(), [a.at, b.at].sort());
  /* The one-per-shot answer is the first of them. */
  assert.equal((await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 1000, w.deps)).get(a.at)!.id, "m1");
  /* Kept: asked once, and the second look reads the same three back without asking. */
  assert.equal(w.asked.length, 1);
  const again = await meantChoices(w.env, "u1", w.id, n.film, n.clips, T + 2000, w.deps);
  assert.equal(w.asked.length, 1);
  assert.deepEqual(again.get(a.at)!.map((x) => x.id), ["m1", "m4", "m2"]);
  const row = w.raw.prepare("SELECT clip_id, more FROM film_fits_meant WHERE shot = ?").get(a.at) as { clip_id: string; more: string };
  assert.equal(row.clip_id, "m1");
  assert.deepEqual(JSON.parse(row.more), ["m4", "m2"]);
  /* One near thing keeps no list. */
  assert.equal((w.raw.prepare("SELECT more FROM film_fits_meant WHERE shot = ?").get(b.at) as { more: string | null }).more, null);
});

test("a kept choice whose moment has since been deleted is not offered; the others still are", async () => {
  const w = await open();
  const [a] = w.shots;
  for (const id of ["m1", "m2", "m3"]) w.moment(id, `Moment ${id}`);
  w.near.set(a.said, [{ id: "m1", score: 0.95 }, { id: "m2", score: 0.9 }, { id: "m3", score: 0.85 }]);
  const n = await w.now();
  await meantChoices(w.env, "u1", w.id, n.film, n.clips, T + 1000, w.deps);
  w.raw.prepare("UPDATE v2_clips SET deleted_at = ? WHERE id = 'm2'").run(T + 5);
  const got = await meantChoices(w.env, "u1", w.id, n.film, n.clips, T + 2000, w.deps);
  assert.deepEqual(got.get(a.at)!.map((x) => x.id), ["m1", "m3"]);
  /* A kept list that isn't a list reads as none, and the first still stands. */
  w.raw.prepare("UPDATE film_fits_meant SET more = 'not json' WHERE shot = ?").run(a.at);
  assert.deepEqual((await meantChoices(w.env, "u1", w.id, n.film, n.clips, T + 3000, w.deps)).get(a.at)!.map((x) => x.id), ["m1"]);
});

test("by words: up to three that share enough of the shot's words, best first; the one-per-shot answer is unchanged", async () => {
  const w = await open();
  const n = await w.now();
  const [a] = w.shots;
  const words = [...new Set(a.said.toLowerCase().match(/[a-z]{5,}/g) ?? [])];
  assert.ok(words.length >= 4, `the sample shot has too few long words to test with: ${a.said}`);
  const pool = [
    m("w2", `${words[0]} and ${words[1]}`),
    m("w4", `${words[0]} ${words[1]} ${words[2]} ${words[3]}`),
    m("w1", `only ${words[0]} here`),
    m("w3", `${words[0]} ${words[1]} ${words[2]}`),
    m("w2b", `${words[2]} with ${words[3]}`),
  ];
  const got = footageChoices(n.film, n.clips, pool).get(a.at)!;
  assert.equal(got.length, 3);
  assert.deepEqual(got.slice(0, 2).map((x) => x.id), ["w4", "w3"]);
  assert.ok(!got.some((x) => x.id === "w1"), `one shared word is not a fit (FIT_WORDS is ${FIT_WORDS})`);
  assert.equal(footageFits(n.film, n.clips, pool).get(a.at)!.id, "w4");
  assert.equal(firstOf(footageChoices(n.film, n.clips, pool)).get(a.at)!.id, "w4");
  /* One shared word is not a fit, however short the list. */
  assert.deepEqual(footageChoices(n.film, n.clips, [pool[2], pool[0]]).get(a.at)!.map((x) => x.id), ["w2"]);
  assert.equal(footageChoices(n.film, n.clips, [pool[2]]).has(a.at), false);
  /* Refuse the best: it leaves the list and the next ones move up. */
  const no = new Map([[a.at, new Set(["w4"])]]);
  const after = footageChoices(n.film, n.clips, pool, no).get(a.at)!;
  assert.ok(!after.some((x) => x.id === "w4"));
  assert.equal(after[0].id, "w3");
  assert.equal(after.length, 3);
});

test("both kinds as one list: meaning first, then words, no moment twice, none refused, three at most", () => {
  const meant = new Map([["s1:0", [m("a", "A"), m("b", "B")]], ["s1:1", [m("x", "X")]]]);
  const worded = new Map([["s1:0", [m("b", "B"), m("c", "C"), m("d", "D")]], ["s2:0", [m("y", "Y")]]]);
  const got = fitChoices(meant, worded);
  assert.deepEqual(got.get("s1:0")!.map((x) => x.id), ["a", "b", "c"]);
  assert.deepEqual(got.get("s1:1")!.map((x) => x.id), ["x"]);
  assert.deepEqual(got.get("s2:0")!.map((x) => x.id), ["y"]);
  /* Refused for one shot only. */
  const no = new Map([["s1:0", new Set(["a", "c"])], ["s2:0", new Set(["y"])]]);
  const less = fitChoices(meant, worded, no);
  assert.deepEqual(less.get("s1:0")!.map((x) => x.id), ["b", "d"]);
  assert.equal(less.has("s2:0"), false, "a shot whose only moment was refused has no fit");
  assert.deepEqual(less.get("s1:1")!.map((x) => x.id), ["x"]);
});

test("To do names the first and says how many more; one moment says nothing extra", async () => {
  const w = await open();
  const n = await w.now();
  const [a, b] = w.shots;
  const fits = new Map([[a.at, { ...m("a", "Over the falls"), more: 2 }], [b.at, { ...m("b", "At the rail"), more: 0 }]]);
  const group = todo(n.film, new Set(), new Set(), fits).find((g) => g.kind === "fits")!;
  const ia = group.items.find((x) => `${x.ref.section}:${x.ref.i}` === a.at)!;
  const ib = group.items.find((x) => `${x.ref.section}:${x.ref.i}` === b.at)!;
  assert.equal(ia.more, 2);
  assert.equal("more" in ib, false);
  assert.equal(moreSays(1), "and 1 more to choose from");
  assert.equal(moreSays(2), "and 2 more to choose from");
  const html = todoLens(w.id, n.film, new Set(), new Set(), { miles: [], sitting: null }, fits, new Set());
  assert.equal((html.match(/more to choose from/g) ?? []).length, 1);
  assert.match(html, /Over the falls[^<]*<\/span> <span[^>]*>and 2 more to choose from</);
});

test("the pages are wired to the choices: the film route counts the rest, the shot's page leads with them and tags them", () => {
  const index = readFileSync("src/index.ts", "utf8");
  assert.match(index, /const choices = looks \? fitChoices\(await meantChoices\(/);
  assert.match(index, /more: list\.length - 1/);
  /* The shot's page: no search, so its own choices lead and the rest follow without repeating them. */
  assert.match(index, /if \(q\) return \{ list: worded, q, any: all\.length > 0 \};/);
  assert.match(index, /\[\.\.\.lead, \.\.\.worded\.filter\(\(m\) => !led\.has\(m\.id\)\)\]/);
  assert.match(index, /fits: lead\.length \}/);
  const shot = readFileSync("src/ui/pages/film-shot.ts", "utf8");
  assert.match(shot, /n < \(m\.fits \?\? 0\) \? `<span[^`]*\$\{FITS_TAG\}/);
  /* The real index asks for as many as are offered. */
  assert.match(readFileSync("src/film-fits.ts", "utf8"), /topK: FIT_CHOICES/);
});
