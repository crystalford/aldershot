/**
 * CALMEST FIRST, AND THE STANDOUTS A CUT MISSED — the first half of the
 * Pattern selector (docs/research/raw/pass-4-choosing-and-composing.md, Q1).
 *
 * In the person's terms: say "calmest first" and the cut runs from its
 * quietest moment to its most heated, by what was measured of each voice —
 * how loud, how far it ranges, how fast the words come. Each moment says
 * where it sits and why, in words ("Third-calmest of the eight: slower and
 * quieter than the five after it."), never as a score. And the Footage tab
 * says when the cut has left out a moment that is in several of its videos,
 * or that is among the most heated in them, with one press to keep it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { calmFirst, count, heatAmong, placeSays, ranks, UNMEASURED_SAYS, type MomentSound } from "../src/intensity.ts";
import { compute, isOrder, ORDERS, orderText, toFootageSet, type Rule } from "../src/rules.ts";
import { parseRules } from "../src/rule-parse.ts";
import { MEASURE_MOST, measureVideos, momentSounds, unmeasured, wordsIn } from "../src/moment-sound.ts";
import type { Env } from "../src/env.ts";
import { footageSetFor } from "../src/footage-set.ts";
import { sharedWith } from "../src/copies.ts";
import { HEATED_NEEDS, missedSays, STANDOUT_MOST, standouts, standoutSays, STANDOUTS_WHY } from "../src/standouts.ts";
import { momentTags } from "../src/moment-tags.ts";
import { renderCut, type CutData } from "../src/ui/pages/cut.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const S = (loud: number | null, pitch: number | null, rate: number | null): MomentSound => ({ loud, pitch, rate });
const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", "src", ...p), "utf8");

// ── the measure ──────────────────────────────────────────────────────────

test("a rank is a place among the values, 0 to 1, ties sharing theirs", () => {
  assert.deepEqual(ranks([10, 30, 20]), [0, 1, 0.5]);
  assert.deepEqual(ranks([5, 5, 9]), [0.25, 0.25, 1]);
  assert.deepEqual(ranks([7, 7, 7, 7]), [0.5, 0.5, 0.5, 0.5]);
  assert.deepEqual(ranks([4]), [0.5]);
  assert.deepEqual(ranks([]), []);
});

test("heat is the mean of a moment's ranks on what was measured of it; nothing measured, no heat", () => {
  const heat = heatAmong([
    { id: "a", sound: S(-4, 2, 2.0) },
    { id: "b", sound: S(0, 5, 3.0) },
    { id: "c", sound: S(6, 9, 4.0) },
    /* Only its rate is known: ranked on that alone, among the four that have one. */
    { id: "d", sound: S(null, null, 5.0) },
    { id: "e", sound: S(null, null, null) },
    { id: "f" },
  ]);
  assert.equal(heat.get("a"), 0);
  assert.equal(heat.get("b"), (0.5 + 0.5 + 1 / 3) / 3);
  assert.equal(heat.get("c"), (1 + 1 + 2 / 3) / 3);
  assert.equal(heat.get("d"), 1);
  assert.equal(heat.has("e"), false);
  assert.equal(heat.has("f"), false);
  /* Ranks, not values: a moment 40 dB louder is no further ahead than one 1 dB louder. */
  const near = heatAmong([{ id: "a", sound: S(0, null, null) }, { id: "b", sound: S(1, null, null) }]);
  const far = heatAmong([{ id: "a", sound: S(0, null, null) }, { id: "b", sound: S(40, null, null) }]);
  assert.deepEqual([...near], [...far]);
});

test("calmest first: the measured by heat, level ones by the tie given, the unmeasured after them", () => {
  const items = [
    { id: "late", t: 9, sound: S(6, 9, 4) },
    { id: "none2", t: 8 },
    { id: "tieB", t: 7, sound: S(0, 5, 3) },
    { id: "calm", t: 6, sound: S(-4, 2, 2) },
    { id: "tieA", t: 5, sound: S(0, 5, 3) },
    { id: "none1", t: 1 },
  ];
  const byT = (a: { t: number }, b: { t: number }) => a.t - b.t;
  const run = calmFirst(items, byT);
  assert.deepEqual(run.seq.map((x) => x.id), ["calm", "tieA", "tieB", "late", "none1", "none2"]);
  assert.equal(run.measured, 4);
  /* The same answer however they are handed over. */
  assert.deepEqual(calmFirst([...items].reverse(), byT).seq.map((x) => x.id), run.seq.map((x) => x.id));
});

test("the sentence: where it sits, and the measures on which it really is less than what follows", () => {
  const eight = [S(-6, 2, 1.8), S(-3, 3, 2.0), S(-2, 4, 2.1), S(0, 6, 2.6), S(1, 6, 2.8), S(2, 7, 3.0), S(3, 8, 3.2), S(6, 10, 3.9)].map((sound) => ({ sound }));
  assert.equal(placeSays(eight, 2), "Third-calmest of the eight: slower, quieter and flatter than the five after it.");
  assert.equal(placeSays(eight, 0), "The calmest of the eight: slower, quieter and flatter than the seven after it.");
  assert.equal(placeSays(eight, 6), "Seventh-calmest of the eight: slower, quieter and flatter than the one after it.");
  assert.equal(placeSays(eight, 7), "The most heated of the eight: faster, louder and higher-ranging than the seven before it.");
  /* The research's own example: slower and quieter, and nothing said of a measure it isn't less on. */
  const mixed = [{ sound: S(-5, 9, 1.5) }, { sound: S(0, 4, 2.5) }, { sound: S(2, 5, 3.0) }];
  assert.equal(placeSays(mixed, 0), "The calmest of the three: slower and quieter than the two after it.");
  /* Less on nothing it can be compared on: just where it sits. */
  const level = [{ sound: S(1, null, null) }, { sound: S(1, null, null) }];
  assert.equal(placeSays(level, 0), "The calmest of the two.");
  /* A measure the others don't have isn't compared. */
  assert.equal(placeSays([{ sound: S(-2, 3, null) }, { sound: S(0, null, null) }], 0), "The calmest of the two: quieter than the one after it.");
  assert.equal(placeSays([{ sound: S(1, 1, 1) }], 0), "");
  assert.equal(count(12), "twelve");
  assert.equal(count(13), "13");
  const many = Array.from({ length: 14 }, (_, i) => ({ sound: S(i, i, i) }));
  assert.equal(placeSays(many, 12), "13th-calmest of the 14: slower, quieter and flatter than the one after it.");
});

// ── the order, in the engine ─────────────────────────────────────────────

const pool = [
  { id: "m1", source_id: "v1", start_ms: 0, end_ms: 10_000, quote: "strong one" },
  { id: "m2", source_id: "v1", start_ms: 20_000, end_ms: 30_000, quote: "second" },
  { id: "m3", source_id: "v1", start_ms: 40_000, end_ms: 50_000, quote: "third" },
  { id: "m4", source_id: "v2", start_ms: 5_000, end_ms: 15_000, quote: "fourth" },
  { id: "m5", source_id: "v2", start_ms: 60_000, end_ms: 70_000, quote: "fifth" },
];
const SOUNDS: Record<string, MomentSound> = { m1: S(6, 9, 4), m2: S(-4, 2, 2), m3: S(0, 5, 3), m5: S(3, 7, 3.5) };
const set = () => toFootageSet(pool, () => ["all"], (id) => SOUNDS[id]);
const keep: Rule = { id: 1, kind: "keep", tag: "all", on: true, text: "Keep everything." };
const calm: Rule = { id: 2, kind: "order", order: "calm", on: true, text: orderText("calm") };

test("ACCEPTANCE: a cut told calmest first runs from its quietest moment to its most heated, each saying why, and an unmeasured moment after them", () => {
  const out = compute([keep, calm], { set: set() });
  const run = out.rows.filter((r) => r.kind === "clip").map((r) => String(r.moment!.id));
  assert.deepEqual(run, ["m2", "m3", "m5", "m1", "m4"]);
  const place = new Map(out.st.map((m) => [String(m.id), m.place]));
  assert.equal(place.get("m2"), "The calmest of the four: slower, quieter and flatter than the three after it.");
  assert.equal(place.get("m3"), "Second-calmest of the four: slower, quieter and flatter than the two after it.");
  assert.equal(place.get("m1"), "The most heated of the four: faster, louder and higher-ranging than the three before it.");
  assert.equal(place.get("m4"), UNMEASURED_SAYS);
  /* The same rules in time order: as it happened, and nothing says a place. */
  const timed = compute([keep, { ...calm, order: "time", text: orderText("time") }], { set: set() });
  assert.deepEqual(timed.rows.filter((r) => r.kind === "clip").map((r) => String(r.moment!.id)), ["m1", "m2", "m3", "m4", "m5"]);
  assert.ok(timed.st.every((m) => m.place === undefined));
  /* Switched off, the rule orders nothing. */
  const off = compute([keep, { ...calm, on: false }], { set: set() });
  assert.deepEqual(off.rows.filter((r) => r.kind === "clip").map((r) => String(r.moment!.id)), ["m1", "m2", "m3", "m4", "m5"]);
});

test("ranked among what the cut keeps, not the footage: drop the loudest and the next is the most heated", () => {
  const out = compute([keep, { id: 3, kind: "drop", words: ["strong"], on: true, text: "Lose the strong one." } as Rule, calm], { set: set() });
  const place = new Map(out.st.map((m) => [String(m.id), m.place]));
  assert.equal(place.get("m5"), "The most heated of the three: faster, louder and higher-ranging than the two before it.");
  assert.equal(place.get("m1"), undefined);
});

test("with no sound measured at all, it runs in time order and says nothing it can't back", () => {
  const out = compute([keep, calm], { set: toFootageSet(pool, () => ["all"]) });
  assert.deepEqual(out.rows.filter((r) => r.kind === "clip").map((r) => String(r.moment!.id)), ["m1", "m2", "m3", "m4", "m5"]);
  assert.ok(out.st.every((m) => !m.place));
});

test("it is an order like the others: named, explained by what it measures, said in words, and asked for in words", () => {
  assert.equal(isOrder("calm"), true);
  assert.deepEqual(ORDERS.calm, { name: "calmest first", why: "It starts quiet and builds: each moment by how loud, how fast and how far the voice ranges." });
  assert.equal(orderText("calm"), "Run it calmest first.");
  for (const said of ["calmest first", "Run it calmest first.", "quietest first please", "go from calm to heated", "start quiet and build", "make it escalate", "build up from calm"]) {
    assert.deepEqual(parseRules(said).rules, [{ kind: "order", order: "calm", on: true, text: "Run it calmest first." }], said);
  }
  /* Not everything with a calm word in it is an order. */
  assert.ok(!parseRules("keep the calm bits").rules.some((r) => r.kind === "order"));
});

// ── kept once ────────────────────────────────────────────────────────────

/* A stored sound: `seconds` long, quiet except where told, a steady voice except where told. */
const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64");
function stored(seconds: number, loudAt: (s: number) => number, pitchAt: (tenth: number) => number) {
  return { v: 1, seconds, loud: b64(Uint8Array.from({ length: seconds }, (_, i) => loudAt(i))), pitch: b64(Uint8Array.from({ length: seconds * 10 }, (_, i) => pitchAt(i))), print: "" };
}
function world() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  raw.prepare("INSERT INTO sources (id, user_id, title) VALUES ('v1','u1','One'), ('v2','u1','Two'), ('v3','u1','Three')").run();
  raw.prepare("UPDATE sources SET sound_r2_key = 'k/v1.sound.json' WHERE id = 'v1'").run();
  raw.prepare("UPDATE sources SET sound_r2_key = 'k/gone.sound.json' WHERE id = 'v3'").run();
  const files: Record<string, unknown> = {
    /* v1: its usual speech is code 200 (−20 dB); seconds 20–29 are 14.8 dB louder, and the voice ranges there. */
    "k/v1.sound.json": stored(60, (s) => (s >= 20 && s < 30 ? 237 : 200), (t) => (t >= 200 && t < 300 ? 30 + (t % 10) * 6 : 60)),
  };
  let gets = 0;
  const MEDIA = { get: async (k: string) => (gets++, files[k] ? { json: async () => files[k] } : null) };
  return { raw, env: { DB: fakeD1(raw) as unknown as D1Database, MEDIA: MEDIA as never }, gets: () => gets, files };
}

test("a moment's sound is read off its video's the first time and kept; a video with no sound gives its moments none", async () => {
  const w = world();
  const got = await momentSounds(w.env, pool, 1000);
  /* m1 is in the quiet part: level with the video's usual, a voice that doesn't range, two words in ten seconds. */
  assert.deepEqual(got.get("m1"), { loud: 0, pitch: 0, rate: 0.2 });
  /* m2 is the loud stretch: 14.8 dB over, ranging, and its one word. */
  assert.deepEqual(got.get("m2"), { loud: 14.8, pitch: 8, rate: 0.1 });
  assert.deepEqual([...got.keys()].sort(), ["m1", "m2", "m3"]);
  assert.equal(w.gets(), 1);
  /* Kept: the second time reads no file, and says the same. */
  const again = await momentSounds(w.env, pool, 2000);
  assert.deepEqual([...again], [...got]);
  assert.equal(w.gets(), 1);
  const rows = w.raw.prepare("SELECT moment_id, source_id, created_at FROM moment_sound ORDER BY moment_id").all();
  assert.deepEqual(rows.map((r) => [r.moment_id, r.source_id, r.created_at]), [["m1", "v1", 1000], ["m2", "v1", 1000], ["m3", "v1", 1000]]);
  assert.equal(wordsIn("  two   words "), 2);
  assert.equal(wordsIn("   "), 0);
});

test("a moment whose span changed is read again; a video measured later is picked up; a sound file that is gone is tried again, not kept as silence", async () => {
  const w = world();
  await momentSounds(w.env, pool, 1000);
  const moved = pool.map((m) => (m.id === "m1" ? { ...m, start_ms: 20_000, end_ms: 30_000 } : m));
  const got = await momentSounds(w.env, moved, 2000);
  assert.equal(got.get("m1")!.loud, 14.8);
  assert.equal(w.raw.prepare("SELECT start_ms FROM moment_sound WHERE moment_id = 'm1'").get()!.start_ms, 20_000);
  /* v2 is measured now. */
  w.raw.prepare("UPDATE sources SET sound_r2_key = 'k/v2.sound.json' WHERE id = 'v2'").run();
  w.files["k/v2.sound.json"] = stored(80, () => 200, () => 60);
  assert.deepEqual([...(await momentSounds(w.env, pool, 3000)).keys()].sort(), ["m1", "m2", "m3", "m4", "m5"]);
  /* v3 names a file that isn't there: nothing kept for its moment, and it is asked for again next time. */
  const lost = [{ id: "x1", source_id: "v3", start_ms: 0, end_ms: 5000, quote: "lost" }];
  const before = w.gets();
  assert.equal((await momentSounds(w.env, lost)).size, 0);
  assert.equal((await momentSounds(w.env, lost)).size, 0);
  assert.equal(w.gets(), before + 2);
  assert.equal(w.raw.prepare("SELECT COUNT(*) AS n FROM moment_sound WHERE moment_id = 'x1'").get()!.n, 0);
  assert.equal((await momentSounds(w.env, [])).size, 0);
});

test("the one place a footage set is built reads the sound onto its moments, so every page computes the same cut", async () => {
  const w = world();
  const got = await footageSetFor(w.env, "u1", pool);
  const m2 = got.set.CLIPS.find((m) => m.id === "m2")!;
  assert.deepEqual(m2.sound, { loud: 14.8, pitch: 8, rate: 0.1 });
  assert.equal(got.set.CLIPS.find((m) => m.id === "m4")!.sound, undefined);
  assert.deepEqual(got.sounds.get("m2"), m2.sound);
  /* And the tags are still the tagger's. */
  assert.deepEqual(m2.tags, momentTags({ quote: "second" }));
});

// ── standouts ────────────────────────────────────────────────────────────

test("how many other videos a moment is in: counted for the fullest copy as for the others, once a video", () => {
  const P = [
    { id: "a1", source_id: "A", start_ms: 10_000, end_ms: 20_000 },
    { id: "a2", source_id: "A", start_ms: 100_000, end_ms: 110_000 },
    { id: "b1", source_id: "B", start_ms: 0, end_ms: 10_000 },
    { id: "c1", source_id: "C", start_ms: 50_000, end_ms: 60_000 },
  ];
  const shared = sharedWith(P, [
    { a_source: "A", b_source: "B", a_ms: 9_000, b_ms: 0, dur_ms: 12_000 },
    { a_source: "A", b_source: "C", a_ms: 10_000, b_ms: 50_000, dur_ms: 10_000 },
    /* The same pair again, a second stretch: still one other video. */
    { a_source: "A", b_source: "C", a_ms: 12_000, b_ms: 52_000, dur_ms: 8_000 },
  ]);
  assert.deepEqual([...shared].sort(), [["a1", 2], ["b1", 1], ["c1", 1]]);
  /* A stretch that only grazes a moment doesn't make it shared. */
  assert.equal(sharedWith(P, [{ a_source: "A", b_source: "B", a_ms: 19_000, b_ms: 9_000, dur_ms: 5_000 }]).size, 0);
});

test("the standouts: the five in the most other videos, then the five most heated; a lesser copy is never one; a moment that is both is listed once, as clipped", () => {
  const P = Array.from({ length: 16 }, (_, i) => ({ id: `m${String(i).padStart(2, "0")}`, sound: S(i, i, i) }));
  const shared = new Map([["m00", 1], ["m01", 3], ["m02", 3], ["m03", 2], ["m04", 1], ["m05", 1], ["m15", 4], ["m09", 9]]);
  const got = standouts(P, shared, new Set(["m09"]));
  assert.deepEqual(got.filter((s) => s.why === "clipped").map((s) => [s.id, s.others]), [["m15", 4], ["m01", 3], ["m02", 3], ["m03", 2], ["m00", 1]]);
  /* m15 is the most heated too, and is already there; m09 is a lesser copy. */
  assert.deepEqual(got.filter((s) => s.why === "heated").map((s) => s.id), ["m14", "m13", "m12", "m11"]);
  assert.equal(got.length, 9);
  assert.equal(STANDOUT_MOST, 5);
  /* With few moments measured, "the most heated" would be most of them: none are called that. */
  assert.equal(HEATED_NEEDS, 12);
  assert.deepEqual(standouts(P.slice(0, 11), new Map(), new Set()), []);
  assert.equal(standouts(P.slice(0, 12), new Map(), new Set()).length, 5);
  /* Nothing shared and nothing measured: no standouts. */
  assert.deepEqual(standouts([{ id: "a" }, { id: "b" }], new Map(), new Set()), []);
});

test("what a standout says, and the line over the ones a cut left out", () => {
  assert.equal(standoutSays({ id: "a", why: "clipped", others: 1 }), "Also in 1 other video here.");
  assert.equal(standoutSays({ id: "a", why: "clipped", others: 4 }), "Also in 4 other videos here.");
  assert.equal(standoutSays({ id: "a", why: "heated" }), "Among the most heated moments in this footage: louder, faster or higher-ranging than most.");
  assert.equal(missedSays(1), "1 standout moment is not in this cut.");
  assert.equal(missedSays(3), "3 standout moments are not in this cut.");
});

// ── on the page ──────────────────────────────────────────────────────────

const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 359000, keptCount: 0, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, beats: [], job: null, addable: [], blockRule: {}, cutLine: "", rules: [], moments: [], passes: [], blocks: [{ id: "s:0", origin: "footage", start_ms: 0, end_ms: 4000, struck: false, text: "a line", words: [], score: null, why: null }] } as unknown as CutData;
const row = (id: string, o: object) => ({ id, quote: `What ${id} said.`, source_title: "Clip", in: true, contest: null, byRule: "r1", dropRule: null, note: "in · rule 01 · click to cut", ...o });

test("the Footage tab: a moment's place under its words; a standout says what it is; the ones left out are listed above with one press to keep each", () => {
  const moments = [
    row("a", { place: "The calmest of the three: slower than the two after it." }),
    row("b", { standout: "Also in 2 other videos here." }),
    row("c", { in: false, standout: "Also in 3 other videos here.", note: "out · no rule keeps it · click to keep" }),
    row("d", { in: false, standout: "Among the most heated moments in this footage: louder, faster or higher-ranging than most.", note: "out · rule 02 · click to keep" }),
    row("e", { in: false, note: "out · rule 02 · click to keep" }),
  ];
  const html = renderCut({ ...base, view: "footage", rules: [{ id: "r1", kind: "keep", on: true, text: "x" }], moments } as unknown as CutData);
  assert.match(html, /What a said\.<\/span><span class="moment-place"[^>]*>The calmest of the three: slower than the two after it\.<\/span>/);
  assert.match(html, /What b said\.<\/span><span class="moment-standout"[^>]*>Also in 2 other videos here\.<\/span>/);
  const block = html.slice(html.indexOf('class="standouts-missed"'), html.indexOf('class="moment-list"'));
  assert.match(block, />2 standout moments are not in this cut\.<\/div>/);
  assert.ok(block.includes(STANDOUTS_WHY.replace("’", "’")));
  assert.deepEqual([...block.matchAll(/<button class="moment-hand" type="button" data-moment="(\w+)" data-in="0"/g)].map((m) => m[1]), ["c", "d"]);
  assert.match(block, /What c said\.<\/span><span data-content[^>]*>Also in 3 other videos here\.<\/span>[\s\S]*?Keep it<\/span>/);
  /* The block comes before the list it is about, and a cut that has every standout shows none. */
  assert.ok(html.indexOf('class="standouts-missed"') < html.indexOf('class="moment-list"'));
  assert.doesNotMatch(renderCut({ ...base, view: "footage", rules: [{ id: "r1", kind: "keep", on: true, text: "x" }], moments: moments.slice(0, 2) } as unknown as CutData), /standouts-missed/);
  /* A row with neither says neither. */
  const plain = renderCut({ ...base, view: "footage", rules: [{ id: "r1", kind: "keep", on: true, text: "x" }], moments: [row("z", {})] } as unknown as CutData);
  assert.doesNotMatch(plain, /moment-place|moment-standout|standouts-missed/);
});

test("the order row stays the prototype's three chips, and shows calmest first only while the cut runs that way", () => {
  const chips = (order: string) => [...renderCut({ ...base, view: "rules", rules: [{ id: "r9", kind: "order", order, on: true, text: "x" }] } as unknown as CutData).matchAll(/class="rule-order"[^>]*data-order="(\w+)"( data-current)?/g)].map((m) => m[1] + (m[2] ? "*" : ""));
  assert.deepEqual(chips("strand"), ["strand*", "time", "open"]);
  assert.deepEqual(chips("calm"), ["strand", "time", "open", "calm*"]);
  const html = renderCut({ ...base, view: "rules", rules: [{ id: "r9", kind: "order", order: "calm", on: true, text: "x" }] } as unknown as CutData);
  assert.ok(html.includes(ORDERS.calm.why));
});

test("the cut's page reads the place and the standouts off the one footage set", () => {
  const index = src("index.ts");
  assert.ok(index.includes("const { set, copies: copyWhy, shared, sounds } = await footageSetFor(c.env, user.id, pool);"));
  assert.ok(index.includes("standouts(pool.map((m) => ({ id: m.id, sound: sounds.get(m.id) })), shared, new Set(copyWhy.keys()))"));
  /* A place is said of a moment that is in the cut; one that is out has no place in it. */
  assert.ok(index.includes('place: m.in ? m.place ?? "" : "",'));
  assert.ok(index.includes('standout: standout.get(String(m.id)) ?? "",'));
});

test("sending an instruction throws nothing in the browser: the older handler binds only to the form it was written for", () => {
  const client = src("ui", "client.ts");
  assert.ok(client.includes('if (passForm && passForm.querySelector(\'input[name="instruction"]\')) {'));
  /* The composer is a textarea, which is why the old handler found no box. */
  assert.match(src("ui", "pages", "cut.ts"), /<form class="pass-form"[\s\S]{0,1200}<textarea/);
});

// ── footage read before sound was measured ───────────────────────────────

function library() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const add = (id: string, user: string, proxy: string | null, sound: string | null) => raw.prepare("INSERT INTO sources (id, user_id, title, r2_key, proxy_r2_key, sound_r2_key) VALUES (?, ?, 't', ?, ?, ?)").run(id, user, `u/${id}.mp4`, proxy, sound);
  add("old1", "u1", "u/old1.edit.mp4", null);
  add("old2", "u1", "u/old2.edit.mp4", null);
  add("done", "u1", "u/done.edit.mp4", "u/done.sound.json");
  add("nocopy", "u1", null, null);
  add("theirs", "u2", "u/theirs.edit.mp4", null);
  return { raw, env: { DB: fakeD1(raw) as unknown as D1Database } as unknown as Env };
}

test("which videos can be measured and haven't been: this person's, with an editing copy and no sound kept; a few at a time", async () => {
  const w = library();
  assert.deepEqual(await unmeasured(w.env.DB, "u1", ["old2", "old1", "done", "nocopy", "theirs", "old1", "missing"]), ["old1", "old2"]);
  assert.deepEqual(await unmeasured(w.env.DB, "u1", []), []);
  for (let i = 0; i < 20; i++) w.raw.prepare("INSERT INTO sources (id, user_id, title, r2_key, proxy_r2_key) VALUES (?, 'u1', 't', 'k', 'p')").run(`more${String(i).padStart(2, "0")}`);
  const many = await unmeasured(w.env.DB, "u1", Array.from({ length: 20 }, (_, i) => `more${String(i).padStart(2, "0")}`));
  assert.equal(many.length, MEASURE_MOST);
  assert.equal(MEASURE_MOST, 8);
});

test("measuring them: each read again first, one that isn't theirs or is already measured left alone, a failure counted and the rest still measured, and each one measured is compared for shared sound", async () => {
  const w = library();
  const asked: string[] = [], compared: string[] = [];
  const measure = async (_env: Env, s: { id: string }) => {
    asked.push(s.id);
    /* The first one fails: the one after it is still measured. */
    if (s.id === "old1") return { ok: false, cpuMs: 40 };
    w.raw.prepare("UPDATE sources SET sound_r2_key = 'k' WHERE id = ?").run(s.id);
    return { ok: true, cpuMs: 900 };
  };
  const after = async (_env: Env, id: string) => void compared.push(id);
  const out = await measureVideos(w.env, "u1", ["old1", "old2", "done", "nocopy", "theirs", "missing"], measure as never, after);
  assert.deepEqual(out, { measured: 1, failed: 1 });
  assert.deepEqual(asked, ["old1", "old2"]);
  assert.deepEqual(compared, ["old2"]);
  /* What the machine time cost is written down, for the one that worked and the one that didn't. */
  const used = w.raw.prepare("SELECT job_type, cpu_ms, outcome FROM usage_events ORDER BY cpu_ms").all();
  assert.deepEqual(used.map((u) => [u.job_type, u.cpu_ms, u.outcome]), [["proxy", 40, "failed"], ["proxy", 900, "found"]]);
  /* Sent again, the one measured is not measured twice. */
  asked.length = 0;
  await measureVideos(w.env, "u1", ["old1", "old2"], measure as never, after);
  assert.deepEqual(asked, ["old1"]);
  /* A comparison that throws doesn't undo the measuring. */
  const w2 = library();
  const got = await measureVideos(w2.env, "u1", ["old1"], (async () => ({ ok: true, cpuMs: 1 })) as never, async () => { throw new Error("no"); });
  assert.deepEqual(got, { measured: 1, failed: 0 });
});

test("told to run calmest first, the route sends the cut's unmeasured videos to be measured, as a job; the queue runs it and finishes it whatever came back", () => {
  const index = src("index.ts");
  assert.ok(index.includes(`      if (asked.rules.some((r) => r.kind === "order" && r.order === "calm")) {
        const pool = await cutPool(c.env.DB, user.id, scope, namedBy(next));
        const ids = await unmeasured(c.env.DB, user.id, pool.map((m) => m.source_id));
        if (ids.length) {
          const job = await createJob(c.env.DB, { user_id: user.id, type: "proxy", ref_id: project.id });
          await dispatch(c.env, c.executionCtx, { type: "sound", jobId: job.id, userId: user.id, sourceIds: ids });
        }
      }`));
  /* After the rules are saved, so a refusal measures nothing. */
  assert.ok(index.indexOf("await saveRules(c.env.DB, project.id, next);\n      /* Told to run calmest first") > 0);
  const queue = src("queue.ts");
  assert.match(queue, /case "sound": \{\n\s+await startJob\(env\.DB, msg\.jobId, "measuring the sound"\);\n\s+const out = await measureVideos\(env, msg\.userId, msg\.sourceIds, undefined, undefined, stepper\(env\.DB, msg\.jobId, 2, 98\)\);[\s\S]{0,260}await finishJob\(env\.DB, msg\.jobId\);/);
});
