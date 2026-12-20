/**
 * ONE COPY OF EACH MOMENT.
 *
 * Acceptance in the person's terms: a cut made from a stream and a clip of
 * it doesn't play the same moment twice. It uses the stream's, because the
 * stream has what came before; the rule that did it is a sentence in the
 * pane and switching it off brings the clip's back. A cut made from the
 * clip alone still has the moment.
 *
 * Underneath: the engine is untouched — the lesser copies carry a tag and
 * an ordinary drop rule names it — and every place that computes a cut
 * builds its footage set through the same tagger.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { COPY_TAG, copyTagger, lesserCopies, ONE_COPY_RULE, type SharedStretch, type Spanned } from "../src/copies.ts";
import { compute, toFootageSet, type Rule } from "../src/rules.ts";
import { momentTags } from "../src/moment-tags.ts";
import { parseRules } from "../src/rule-parse.ts";
import { assembleFromLibrary, previewFromRules } from "../src/assemble.ts";
import { loadRules } from "../src/rule-store.ts";
import type { Env } from "../src/env.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const m = (id: string, source_id: string, startS: number, endS: number): Spanned & { quote: string } => ({ id, source_id, start_ms: startS * 1000, end_ms: endS * 1000, quote: `What ${id} says while working it out.` });
/* A stream, and a clip of it: the clip's 10–50 s is the stream's 600–640 s. The pair is written stream first only if its id sorts first. */
const PAIR: SharedStretch = { a_source: "clip", b_source: "stream", a_ms: 10_000, b_ms: 600_000, dur_ms: 40_000 };
const stream = [m("s1", "stream", 560, 598), m("s2", "stream", 598, 622), m("s3", "stream", 622, 645), m("s4", "stream", 700, 720)];
const clip = [m("c0", "clip", 0, 9), m("c1", "clip", 12, 30), m("c2", "clip", 30, 49), m("c3", "clip", 46, 70)];
const ids = (s: Set<string>) => [...s].sort();

test("the clip's moments inside the shared stretch are the lesser copies; the stream's, and the clip's own before and after, are not", () => {
  assert.deepEqual(ids(lesserCopies([...stream, ...clip], [PAIR])), ["c1", "c2"]);
  /* c0 is before the shared stretch; c3 is mostly after it (4 of its 24 seconds are shared). */
  /* The pair written the other way round is the same answer: which is fuller is read from the lead-in, not from the order. */
  assert.deepEqual(ids(lesserCopies([...clip, ...stream], [{ a_source: "stream", b_source: "clip", a_ms: 600_000, b_ms: 10_000, dur_ms: 40_000 }])), ["c1", "c2"]);
  assert.deepEqual(ids(lesserCopies([...stream, ...clip], [])), []);
});

test("a moment is only a lesser copy when the fuller one is in this cut's footage", () => {
  assert.deepEqual(ids(lesserCopies(clip, [PAIR])), [], "the clip alone: its moments are the only copy the cut has");
  /* The stream attached, but with no moment over the stretch (nothing was kept there): the clip's stay. */
  assert.deepEqual(ids(lesserCopies([stream[0], stream[3], ...clip], [PAIR])), []);
  /* The stream holding only the first part: the clip's moment over that part goes, the one over the rest stays. */
  assert.deepEqual(ids(lesserCopies([stream[1], ...clip], [PAIR])), ["c1"]);
  /* Half is the least: a stream moment over 8 of c1's 18 seconds isn't enough to stand in for it. */
  assert.deepEqual(ids(lesserCopies([m("part", "stream", 602, 610), ...clip], [PAIR])), []);
  assert.deepEqual(ids(lesserCopies([m("part", "stream", 602, 611.5), ...clip], [PAIR])), ["c1"]);
});

test("four fifths of a moment inside the stretch makes it a copy; less, and it is its own moment", () => {
  const edge = (startS: number) => ids(lesserCopies([...stream, m("e", "clip", startS, startS + 10)], [PAIR]));
  assert.deepEqual(edge(42), ["e"], "8 of its 10 seconds are shared");
  assert.deepEqual(edge(43), [], "7 of 10");
  assert.deepEqual(edge(1), [], "1 of 10, at the front");
  assert.deepEqual(ids(lesserCopies([...stream, m("zero", "clip", 20, 20)], [PAIR])), [], "a moment with no length is nothing to copy");
});

test("the same lead-in within a second is a tie, and the earlier upload wins it", () => {
  const a = [m("a1", "a-first", 100, 120)], b = [m("b1", "b-second", 100.5, 120.5)];
  const tie: SharedStretch = { a_source: "a-first", b_source: "b-second", a_ms: 100_000, b_ms: 100_500, dur_ms: 30_000 };
  assert.deepEqual(ids(lesserCopies([...a, ...b], [tie])), ["b1"], "half a second more lead-in is not more");
  assert.deepEqual(ids(lesserCopies([...a, ...b], [{ ...tie, a_ms: 100_000, b_ms: 100_000 }])), ["b1"]);
  /* Past a second it is a real difference, and the later upload with more before it is the fuller. */
  const more: SharedStretch = { a_source: "a-first", b_source: "b-second", a_ms: 100_000, b_ms: 101_500, dur_ms: 30_000 };
  assert.deepEqual(ids(lesserCopies([...a, m("b2", "b-second", 101.5, 121.5)], [more])), ["a1"]);
});

test("three copies leave one; and a ring of pairs never takes out every copy", () => {
  /* The stream, a clip of it, and a clip of the clip. Each pair found. */
  const third = [m("t1", "third", 2, 20)];
  const chain: SharedStretch[] = [PAIR, { a_source: "clip", b_source: "third", a_ms: 12_000, b_ms: 2_000, dur_ms: 18_000 }, { a_source: "stream", b_source: "third", a_ms: 602_000, b_ms: 2_000, dur_ms: 18_000 }];
  assert.deepEqual(ids(lesserCopies([...stream, ...clip, ...third], chain)), ["c1", "c2", "t1"]);
  /* Only the middle link attached: the third is behind the clip, which is behind the stream. Still one copy left — the stream's. */
  assert.deepEqual(ids(lesserCopies([...stream, ...clip, ...third], chain.slice(0, 2))), ["c1", "c2", "t1"]);
  /*
   * A ring. Three videos with the moment at 100.0, 100.8 and 101.6 seconds:
   * each neighbour is within a second, so the earlier upload wins each of
   * those ties (X over Y, Y over Z) — and across the two, Z has 1.6 seconds
   * more than X, which is not a tie, so Z is fuller than X. Every copy is
   * behind another. One has to stay.
   */
  const x = m("x", "X", 100, 120), y = m("y", "Y", 100.8, 120.8), z = m("z", "Z", 101.6, 121.6);
  const ring: SharedStretch[] = [
    { a_source: "X", b_source: "Y", a_ms: 100_000, b_ms: 100_800, dur_ms: 20_000 },
    { a_source: "Y", b_source: "Z", a_ms: 100_800, b_ms: 101_600, dur_ms: 20_000 },
    { a_source: "X", b_source: "Z", a_ms: 100_000, b_ms: 101_600, dur_ms: 20_000 },
  ];
  assert.deepEqual(ids(lesserCopies([x, y, z], ring)), ["y", "z"], "two go and one stays");
  assert.deepEqual(ids(lesserCopies([z, y, x], ring)), ["y", "z"], "whatever order the footage came in");
});

test("in a cut: the rule takes the lesser copies out and says it was this rule; switched off, they are back; the engine is the same engine", () => {
  const pool = [...stream, ...clip];
  const lesser = lesserCopies(pool, [PAIR]);
  const set = toFootageSet(pool, (x) => (lesser.has(x.id) ? [...momentTags(x), COPY_TAG] : momentTags(x)));
  const keep: Rule = { id: 1, kind: "keep", tag: "core", on: true, text: "Keep the parts where you're working something out." };
  const one: Rule = { ...ONE_COPY_RULE, id: 2 };
  const cut = compute([keep, one], { set });
  const out = cut.st.filter((x) => !x.in);
  assert.deepEqual(out.map((x) => [x.id, x.dropId]), [["c1", 2], ["c2", 2]]);
  /* Taking out a copy is not two rules disagreeing about a moment, so nothing is put in front of the person as a contest… */
  assert.ok(cut.st.every((x) => !x.contest));
  /* …where any other drop rule over a kept moment still is one. */
  const other = compute([keep, { id: 3, kind: "drop", cid: "s4", on: true, text: "Not that one." }], { set });
  assert.deepEqual(other.st.find((x) => x.id === "s4")!.contest, { k: 1, d: 3 });
  assert.equal(cut.st.filter((x) => x.in).length, 6);
  assert.equal(compute([keep, { ...one, on: false }], { set }).st.filter((x) => !x.in).length, 0, "it is a rule: off, and the clip's moments are back");
  /* A copy is still what its words make it: tagged as well, not instead. */
  assert.ok(set.CLIPS.find((x) => x.id === "c1")!.tags.includes("core"));
  assert.deepEqual(ONE_COPY_RULE, { kind: "drop", tag: "copy", on: true, text: "Use one copy of each moment: the one with the most lead-in." });
});

test("the sentence is read: the rule's own words, and the plain ways of saying it", () => {
  const copyRules = (s: string) => parseRules(s).rules.filter((r) => r.tag === COPY_TAG).map((r) => [r.kind, r.text]);
  assert.deepEqual(copyRules("Use one copy of each moment"), [["drop", ONE_COPY_RULE.text]]);
  assert.deepEqual(copyRules("a single copy of every moment, please"), [["drop", ONE_COPY_RULE.text]]);
  assert.deepEqual(copyRules("take out the duplicates"), [["drop", "take out the duplicates"]]);
  assert.deepEqual(copyRules("lose the repeats, keep the hard lines"), [["drop", "lose the repeats"]]);
  assert.deepEqual(copyRules("keep the duplicates"), [["keep", "keep the duplicates"]], "and it can be reversed in words, like any tag");
  assert.deepEqual(copyRules("drop the copies and use one copy of each"), [["drop", "drop the copies and use one copy of each"]], "said twice, it is one rule");
  assert.deepEqual(copyRules("make a copy of the ending"), []);
  assert.deepEqual(copyRules("keep a copy of the last take"), [], "a copy of something is not the copies");
});

test("worked out from the footage each time, for this cut's footage and this person's library", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const put = (s: SharedStretch, user: string) => raw.prepare("INSERT INTO same_sound (a_source, b_source, a_ms, b_ms, dur_ms, user_id, found_at) VALUES (?, ?, ?, ?, ?, ?, 1)").run(s.a_source, s.b_source, s.a_ms, s.b_ms, s.dur_ms, user);
  const tagsOf = async (user: string, pool: Array<Spanned & { quote: string }>) => { const t = await copyTagger(db, user, pool); return pool.filter((x) => t(x).includes(COPY_TAG)).map((x) => x.id); };
  const pool = [...stream, ...clip];
  assert.deepEqual(await tagsOf("u1", pool), [], "nothing found yet");
  put(PAIR, "u1");
  assert.deepEqual(await tagsOf("u1", pool), ["c1", "c2"]);
  assert.deepEqual(await tagsOf("u2", pool), [], "another person's rows are not read");
  assert.deepEqual(await tagsOf("u1", clip), [], "the clip alone");
  /* A stretch shared with a video that isn't in this cut says nothing about this cut. */
  put({ a_source: "clip", b_source: "elsewhere", a_ms: 0, b_ms: 900_000, dur_ms: 9_000 }, "u1");
  assert.deepEqual(await tagsOf("u1", pool), ["c1", "c2"]);
  /* And the words still give the tags they gave: the tagger adds to them. */
  const t = await copyTagger(db, "u1", pool);
  assert.deepEqual(t(pool[0]), momentTags(pool[0]));
  assert.deepEqual(t(clip[1]), [...momentTags(clip[1]), COPY_TAG]);
});

test("a preview of a cut reads the copies too", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const env = { DB: fakeD1(raw) } as unknown as Env;
  for (const s of ["stream", "clip"]) raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, transcript_state, created_at) VALUES (?, 'u1', ?, 'upload', ?, 'ready', 1)").run(s, s, `${s}.mp4`);
  for (const x of [...stream, ...clip]) raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, frame_r2_key, kept, origin, created_at) VALUES (?, 'u1', ?, ?, ?, ?, 'f', 1, 'scan', 1)").run(x.id, x.source_id, x.start_ms, x.end_ms, x.quote);
  raw.prepare("INSERT INTO same_sound (a_source, b_source, a_ms, b_ms, dur_ms, user_id, found_at) VALUES ('clip', 'stream', 10000, 600000, 40000, 'u1', 1)").run();
  const rules: Rule[] = [{ id: 1, kind: "keep", tag: "core", on: true }, { ...ONE_COPY_RULE, id: 2 }];
  const withRule = await previewFromRules(env, { userId: "u1", rules });
  assert.deepEqual(withRule!.moments.map((x) => x.id).sort(), ["c0", "c3", "s1", "s2", "s3", "s4"]);
  const without = await previewFromRules(env, { userId: "u1", rules: [rules[0]] });
  assert.equal(without!.kept, 8);
});

test("a new cut starts with the rule only when its footage holds the same moment twice", async () => {
  const library = (shared: boolean) => {
    const raw = new DatabaseSync(":memory:");
    schema(raw);
    /* The rules table, as src/schema.ts has it; the helper's schema stops short of it. */
    raw.exec("CREATE TABLE IF NOT EXISTS rules (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, key TEXT NOT NULL, idx INTEGER NOT NULL, kind TEXT NOT NULL, on_ INTEGER NOT NULL, text TEXT, tag TEXT, clip_ids TEXT, ord TEXT, secs REAL, params TEXT, hand INTEGER, wins INTEGER, created_at INTEGER)");
    raw.exec("CREATE TABLE IF NOT EXISTS takes (id TEXT PRIMARY KEY, beat_id TEXT NOT NULL, r2_key TEXT NOT NULL, created_at INTEGER NOT NULL)");
    for (const s of ["stream", "clip"]) raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, transcript_state, created_at) VALUES (?, 'u1', ?, 'upload', ?, 'ready', 1)").run(s, s, `${s}.mp4`);
    const add = (id: string, src: string, a: number, b: number) =>
      raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, frame_r2_key, kept, origin, created_at) VALUES (?, 'u1', ?, ?, ?, ?, 'f', 1, 'scan', 1)").run(id, src, a * 1000, b * 1000, `The kitchen wall came down and ${id} is working out why.`);
    add("s1", "stream", 600, 620);
    add("c1", "clip", 10, 30);
    if (shared) raw.prepare("INSERT INTO same_sound (a_source, b_source, a_ms, b_ms, dur_ms, user_id, found_at) VALUES ('clip', 'stream', 10000, 600000, 40000, 'u1', 1)").run();
    return { DB: fakeD1(raw) } as unknown as Env;
  };
  const started = async (env: Env) => {
    const out = await assembleFromLibrary(env, { userId: "u1", brief: "the kitchen wall" });
    assert.ok("projectId" in out, JSON.stringify(out));
    return { used: out.used, rules: (await loadRules(env.DB, out.projectId)).map((r) => r.text) };
  };
  const twice = await started(library(true));
  assert.equal(twice.rules.filter((t) => t === ONE_COPY_RULE.text).length, 1);
  assert.equal(twice.used, 1, "and the cut has the moment once: the stream's");
  const once = await started(library(false));
  assert.ok(!once.rules.includes(ONE_COPY_RULE.text!), "nothing shared: no rule about nothing");
  assert.equal(once.used, 2);
});

test("one footage set: it is built in one place, with the copies read onto it, and six places ask that place", () => {
  const dir = join(import.meta.dirname, "..", "src");
  const builds: string[] = [];
  let asks = 0;
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".ts") && f !== "rules.ts")) {
    const src = readFileSync(join(dir, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const hit of src.matchAll(/toFootageSet\(([^\n]*)/g)) builds.push(`${f}: ${hit[1].slice(0, 60)}`);
    if (f !== "footage-set.ts") asks += (src.match(/footageSetFor\(/g) ?? []).length;
  }
  /* A set built anywhere else would be a cut computed without its copies or its sound. */
  assert.equal(builds.length, 1, builds.join(" | "));
  /* The copies' tags, and the retellings' added to them (src/retold.ts). */
  assert.ok(builds[0].startsWith("footage-set.ts: pool, tags, (id) => sounds.get(id))"), builds[0]);
  assert.match(readFileSync(join(dir, "footage-set.ts"), "utf8"), /\(m: \{ id: string; quote: string; heat\?: number \| null \}\) => \[\.\.\.copies\.tags\(m\), \.\.\.extra\(m\.id\)\] : copies\.tags;/);
  assert.ok(asks >= 6, `found ${asks}`);
});
