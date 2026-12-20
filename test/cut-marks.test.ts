/**
 * WHAT A STORY AND A SUPERCUT PUT ON SCREEN (src/cut-marks.ts): the day when
 * it changes, and the count, as rules a person can read and switch off.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { BAND_S, cutMarks, dayWords, daysOf, marksFor, SHOW_COUNT_RULE, SHOW_DAY_RULE, showsOf, showsSaid } from "../src/cut-marks.ts";
import { parseRules } from "../src/rule-parse.ts";
import { effectLine, ruleKey, type Rule } from "../src/rules.ts";
import { loadRules, saveRules } from "../src/rule-store.ts";
import { readFileSync } from "node:fs";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/* The rules table as the app makes it, from the one file that says its shape. */
const RULES_TABLE = /CREATE TABLE IF NOT EXISTS rules \([\s\S]*?\);/.exec(readFileSync("migrations/schema.sql", "utf8"))![0];

const cut = (blockId: string, sourceKey: string, ms = 4000, extra: object = {}) => ({ blockId, sourceKey, start_ms: 0, end_ms: ms, ...extra });
const TUE = Date.UTC(2026, 11, 1, 15); // Tuesday 1 December 2026, afternoon UTC
const WED = Date.UTC(2026, 11, 2, 15);
const days: Record<string, number> = { a: TUE, b: TUE + 3600_000, c: WED };

test("the count: each moment once, a moment split by struck words still one, a card or a voice not a moment", () => {
  const cuts = [cut("c:1", "a"), cut("c:1", "a"), cut("card", "", 2000, { card: "Words" }), cut("c:2", "b"), cut("vo", "v", 2000, { audioOnly: true }), cut("c:3", "c")];
  const m = cutMarks(cuts, { day: false, count: true }, () => null);
  assert.deepEqual(m.map((x) => x.count ?? null), ["1 of 3", "1 of 3", null, "2 of 3", null, "3 of 3"]);
  assert.ok(m.every((x) => !x.band));
  /* The same block again after another is a new moment: it was put there twice. */
  assert.deepEqual(cutMarks([cut("c:1", "a"), cut("c:2", "a"), cut("c:1", "a")], { day: false, count: true }, () => null).map((x) => x.count), ["1 of 3", "2 of 3", "3 of 3"]);
});

test("the day: at the first moment and wherever the next was recorded on another day, not again on the same day", () => {
  const cuts = [cut("c:1", "a"), cut("c:2", "b"), cut("c:3", "c"), cut("c:4", "a", 1000)];
  const m = cutMarks(cuts, { day: true, count: false }, (k) => days[k] ?? null, "UTC");
  assert.deepEqual(m.map((x) => x.band?.text ?? null), ["Tuesday 1 December", null, "Wednesday 2 December", "Tuesday 1 December"]);
  assert.equal(m[0].band!.secs, BAND_S);
  assert.equal(m[3].band!.secs, 1, "never longer than the moment it is on");
  assert.ok(m.every((x) => !x.count));
  /* A video whose day isn't known says nothing, and the next that is known says its day. */
  const gap = cutMarks([cut("c:1", "x"), cut("c:2", "a")], { day: true, count: false }, (k) => days[k] ?? null, "UTC");
  assert.deepEqual(gap.map((x) => x.band?.text ?? null), [null, "Tuesday 1 December"]);
});

test("the day is the person's day, and the year shows only when the cut runs across two", () => {
  const late = Date.UTC(2026, 11, 2, 2); // 9 pm on Tuesday in Toronto, Wednesday in UTC
  assert.equal(dayWords(late, "America/Toronto", false), "Tuesday 1 December");
  assert.equal(dayWords(late, "UTC", false), "Wednesday 2 December");
  assert.equal(dayWords(late, "Not/AZone", false), "Wednesday 2 December", "a zone nobody knows is UTC");
  const two = cutMarks([cut("c:1", "a"), cut("c:2", "n")], { day: true, count: false }, (k) => (k === "n" ? Date.UTC(2027, 0, 4, 15) : TUE), "UTC");
  assert.deepEqual(two.map((x) => x.band?.text), ["Tuesday 1 December 2026", "Monday 4 January 2027"]);
});

test("nothing on screen without the rules, or with them switched off", () => {
  const cuts = [cut("c:1", "a"), cut("c:2", "c")];
  assert.deepEqual(cutMarks(cuts, { day: false, count: false }, (k) => days[k] ?? null), [{}, {}]);
  assert.deepEqual(showsOf([{ id: 1, ...SHOW_DAY_RULE }, { id: 2, ...SHOW_COUNT_RULE, on: false }]), { day: true, count: false });
  assert.deepEqual(showsOf([{ id: 1, kind: "keep", tag: "day", on: true }]), { day: false, count: false }, "a keep on a tag named day is not the day rule");
});

test("a Story and a Supercut, said as the room offers them, make the rules; other sentences don't", () => {
  const has = (s: string, tag: string) => showsSaid(s).some((r) => r.kind === "show" && r.tag === tag);
  for (const s of ["what happened, in order", "make it a story", "Put the day on screen when it changes."]) assert.ok(has(s, "day"), s);
  for (const s of ["every time I mention the house", "a supercut of the kettle", "all the times I said sorry", "Count them on screen."]) assert.ok(has(s, "count"), s);
  for (const s of ["the story of the kettle", "take out the hellos", "keep it under a minute", "in order", "as it happened", "a video about history"]) assert.ok(!has(s, "day") && !has(s, "count"), s);
  /* Read beside the editing, never as it: the patterns still find nothing in a supercut's sentence, so the model is still asked about "no waffle". */
  assert.deepEqual(parseRules("a supercut of everything I said about rent, no waffle").rules, []);
  assert.deepEqual(showsSaid("every time I say rent", [{ kind: "show", tag: "count" }]), [], "nothing on the board twice");
  /* Each its own rule, with its own name, that the store keeps and gives back. */
  assert.notEqual(ruleKey(SHOW_DAY_RULE), ruleKey(SHOW_COUNT_RULE));
});

test("the rules keep their name and their tag through the store, and say what they did", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  raw.exec(RULES_TABLE);
  const db = fakeD1(raw) as unknown as D1Database;
  const rules: Rule[] = [SHOW_DAY_RULE, SHOW_COUNT_RULE].map((r) => ({ ...r, id: ruleKey(r) }));
  await saveRules(db, "p1", rules);
  const back = await loadRules(db, "p1");
  assert.deepEqual(back.map((r) => [r.id, r.kind, r.tag, r.on, r.text]), rules.map((r) => [r.id, r.kind, r.tag, r.on, r.text]));
  const set = {
    CLIPS: [
      { id: 1, src: "a", ts: "0:05", dur: 6, tags: ["core"], text: "one" },
      { id: 2, src: "a", ts: "0:30", dur: 6, tags: ["core"], text: "two" },
      { id: 3, src: "c", ts: "0:10", dur: 6, tags: ["core"], text: "three" },
    ],
    STRANDS: [],
  };
  const all: Rule[] = [{ id: "k", kind: "keep", tag: "core", on: true }, { id: "o", kind: "order", order: "time", on: true }, ...rules];
  assert.equal(effectLine(all, rules[1], { set } as never), "3 moments counted on screen");
  assert.equal(effectLine(all, rules[0], { set } as never), "the cut moves to another video once; the day shows at the start and wherever it changes");
  assert.equal(effectLine(all, { ...rules[0], on: false }, { set } as never), "off — footage as shot");
});

test("ACCEPTANCE: the marks for a cut come from its rules and its videos' days, the recording's day before the upload's", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  raw.exec(RULES_TABLE);
  const db = fakeD1(raw) as unknown as D1Database;
  const add = (id: string, key: string, recorded: number | null, created: number) =>
    raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, created_at, recorded_at) VALUES (?, 'u1', ?, 'upload', ?, ?, ?)").run(id, id, key, created, recorded);
  add("s1", "u/u1/a.mp4", TUE, WED);
  add("s2", "u/u1/b.mp4", null, WED);
  raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, created_at, recorded_at) VALUES ('x', 'u2', 'x', 'upload', 'u/u2/x.mp4', ?, ?)").run(TUE, TUE);
  const got = await daysOf(db, "u1", ["u/u1/a.mp4", "u/u1/b.mp4", "u/u2/x.mp4"]);
  assert.deepEqual([...got.entries()], [["u/u1/a.mp4", TUE], ["u/u1/b.mp4", WED]], "only the person's own, recorded day first");
  const cuts = [cut("c:1", "u/u1/a.mp4"), cut("c:2", "u/u1/b.mp4")] as never[];
  assert.deepEqual(await marksFor(db, "u1", "p1", cuts, "UTC"), [{}, {}], "no rules, no marks");
  await saveRules(db, "p1", [{ ...SHOW_DAY_RULE, id: ruleKey(SHOW_DAY_RULE) }, { ...SHOW_COUNT_RULE, id: ruleKey(SHOW_COUNT_RULE) }]);
  const m = await marksFor(db, "u1", "p1", cuts, "UTC");
  assert.deepEqual(m, [
    { band: { text: "Tuesday 1 December", secs: BAND_S }, count: "1 of 2" },
    { band: { text: "Wednesday 2 December", secs: BAND_S }, count: "2 of 2" },
  ]);
});

test("on a cut whose moments are confirmed before it goes out, the count counts only the confirmed ones", async () => {
  const cuts = [cut("c:1", "a"), cut("c:1", "a"), cut("c:2", "b"), cut("c:3", "c")];
  const m = cutMarks(cuts, { day: false, count: true }, () => null, null, (c) => c.sourceKey !== "b");
  assert.deepEqual(m.map((x) => x.count ?? null), ["1 of 2", "1 of 2", null, "2 of 2"]);
  /* Through the database: the duty on, one of two moments confirmed. */
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  raw.exec(RULES_TABLE);
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO sources (id, user_id, title, r2_key, transcript_state, created_at) VALUES ('s', 'u', 't', 'k/s.mp4', 'ready', 1)").run();
  raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, kept, origin, created_at) VALUES ('m1', 'u', 's', 0, 4000, 'q', 1, 'read', 1), ('m2', 'u', 's', 10000, 14000, 'q', 1, 'read', 1)").run();
  raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at) VALUES ('p', 'u', 't', 'cut', 1)").run();
  const count: Rule = { ...SHOW_COUNT_RULE, id: ruleKey(SHOW_COUNT_RULE) } as Rule;
  const two = [{ blockId: "b:1", sourceKey: "k/s.mp4", start_ms: 0, end_ms: 4000 }, { blockId: "b:2", sourceKey: "k/s.mp4", start_ms: 10000, end_ms: 14000 }] as never;
  await saveRules(db, "p", [count]);
  assert.deepEqual((await marksFor(db, "u", "p", two)).map((x) => x.count ?? null), ["1 of 2", "2 of 2"], "no duty, everything counts");
  await saveRules(db, "p", [count, { id: "r-confirm", kind: "confirm", on: true, text: "c" } as Rule]);
  raw.prepare("INSERT INTO cut_confirms (project_id, moment_id, start_ms, end_ms, created_at) VALUES ('p', 'm2', 10000, 14000, 1)").run();
  assert.deepEqual((await marksFor(db, "u", "p", two)).map((x) => x.count ?? null), [null, "1 of 1"]);
});
