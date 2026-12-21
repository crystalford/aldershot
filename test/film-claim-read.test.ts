/**
 * THE SCRIPT, READ FOR CLAIMS SAID IN PLAIN WORDS.
 *
 * In the person's terms: while a film checks its facts, To do's "Might be
 * claims" says how many lines haven't been read and offers to read them.
 * One press: the lines no pattern points at are read once, and the ones
 * that state something a viewer could check join the list with a reason,
 * to mark or dismiss. Nothing is marked for them. A second press reads
 * only what is new or rewritten; a line they dismissed stays dismissed;
 * and when the reader can't be reached or answers with anything but the
 * shape asked for, nothing is written and the page says so.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  CLAIM_KINDS, CLAIM_READ_SCHEMA, CLAIM_READ_VERSION, claimReads, claimReadSystem, claimReadUser, doneFrom, doneParam, KIND_SAYS, READ_CALLS, READ_LINES, READ_PRESS, READ_PROBLEMS, READ_WHAT,
  readClaimAnswer, readClaims, readClaimsWith, readSays, readWhys, spokenLines, unreadCount, unreadSays, WRITE_LOT, type ClaimKind,
} from "../src/film-claim-read.ts";
import { claimLooks, claimRefusals, maybeClaims, refuseClaim } from "../src/film-claim-looks.ts";
import { addFilmRule, createFilmFromScript, filmNow, getFilmPlan, switchWide } from "../src/film-store.ts";
import { MAYBE_NAME, MAYBE_NONE, MAYBE_WHY, MAYBE_WHY_READ } from "../src/ui/pages/film-lenses.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { D1_MAX_BINDS, fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", ...p), "utf8");
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};
/* Six lines. The patterns point at the second (a year) and the fifth (someone's words); the rest are plain. */
const SCRIPT = ["The river used to run clear.", "In 1987 the mill closed.", "I miss it.", "The fish left when the dye works opened.", "The council said it was safe.", "Anyway, on to the bridge."];
const film = async (lines = SCRIPT) => {
  const { raw, db } = fresh();
  const id = await createFilmFromScript(db, "u1", { title: "The river", script: lines.join("\n\n") });
  await switchWide(db, id, "facts", true);
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  return { raw, db, id, now };
};
const answer = (claims: Array<{ n: number; kind: string }>) => ({ response: JSON.stringify({ claims }) });
const shots = async (f: Awaited<ReturnType<typeof film>>) => {
  const n = await f.now();
  return spokenLines(n.film, n.rules, await claimRefusals(f.db, f.id), await claimReads(f.db, f.id));
};

test("the labelled lines the first run reads are lines no pattern points at, half of them claims", () => {
  const set = src("eval", "claim-read.jsonl").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { line: string; claim: boolean });
  assert.equal(set.length, 16);
  assert.equal(set.filter((x) => x.claim).length, 8);
  for (const x of set) assert.equal(claimLooks(x.line), null, x.line);
  assert.equal(new Set(set.map((x) => x.line)).size, 16);
  const run = src("scripts", "first-run.cjs");
  assert.ok(run.includes("eval', 'claim-read.jsonl'") && run.includes("/film/claims/read") && run.includes("film_claim_reads"));
});

test("the script used here is what this test takes it for", () => {
  assert.deepEqual(SCRIPT.map((l) => claimLooks(l) !== null), [false, true, false, false, true, false]);
});

// ── what is asked, and what an answer may be ─────────────────────────────

test("the reader is asked for line numbers and one of four kinds, and never for a time or a reason of its own", () => {
  const sys = claimReadSystem();
  for (const k of CLAIM_KINDS) assert.ok(sys.includes(k), k);
  assert.deepEqual([...CLAIM_KINDS], ["happened", "is", "cause", "compare"]);
  assert.ok(sys.includes("a viewer could check") && sys.includes("An empty list is a good answer"));
  assert.doesNotMatch(sys, /second|timestamp|how long|score|confidence|percent/i);
  assert.equal(claimReadUser(["One.", "  Two\n lines. "]), "LINES:\n1: One.\n2: Two lines.");
  /* The schema is the same closed shape: a list of {n, kind}, and nothing else anywhere. */
  const s = CLAIM_READ_SCHEMA.schema;
  assert.deepEqual([s.additionalProperties, s.required, s.properties.claims.items.additionalProperties, s.properties.claims.items.required], [false, ["claims"], false, ["n", "kind"]]);
  assert.deepEqual([...s.properties.claims.items.properties.kind.enum], [...CLAIM_KINDS]);
  assert.deepEqual(Object.keys(s.properties.claims.items.properties), ["n", "kind"]);
  /* Every kind has a sentence of ours, and they differ. */
  assert.equal(new Set(Object.values(KIND_SAYS)).size, CLAIM_KINDS.length);
  for (const v of Object.values(KIND_SAYS)) assert.match(v, /^It [a-z, ]+\.$/);
});

test("an answer is closed: numbers that were sent, each once, each with a kind on the list — or the whole answer is refused", () => {
  assert.deepEqual([...readClaimAnswer(answer([{ n: 1, kind: "is" }, { n: 4, kind: "cause" }]), 6)!], [[0, "is"], [3, "cause"]]);
  assert.equal(readClaimAnswer(answer([]), 6)!.size, 0, "none is an answer");
  assert.deepEqual([...readClaimAnswer('Here you go: {"claims":[{"n":2,"kind":"happened"}]}', 6)!], [[1, "happened"]]);
  for (const bad of [
    answer([{ n: 7, kind: "is" }]),
    answer([{ n: 0, kind: "is" }]),
    answer([{ n: 1.5, kind: "is" }]),
    answer([{ n: 1, kind: "opinion" }]),
    answer([{ n: 1, kind: "is" }, { n: 1, kind: "cause" }]),
    { response: JSON.stringify({ claims: [{ n: 1, kind: "is", why: "because" }] }) },
    { response: JSON.stringify({ claims: [{ n: 1, kind: "is" }], note: "x" }) },
    { response: JSON.stringify({ claims: [{ n: "1", kind: "is" }] }) },
    { response: JSON.stringify({ claims: "1" }) },
    { response: JSON.stringify([{ n: 1, kind: "is" }]) },
    { response: "I could not read these." },
    { response: "" },
    null,
  ]) assert.equal(readClaimAnswer(bad, 6), null, JSON.stringify(bad));
});

// ── which lines are asked about ──────────────────────────────────────────

test("a line is asked about when no pattern points at it and nobody has decided, dismissed or read it in the words it has", async () => {
  const f = await film();
  let lines = await shots(f);
  assert.deepEqual(lines.map((l) => l.text), SCRIPT, "every spoken line, in order");
  assert.deepEqual(lines.map((l) => l.ask), [true, false, true, true, false, true]);
  assert.equal(unreadCount(lines), 4);
  const at = (k: number) => lines[k].shot;
  /* Dismissed in these words. */
  await refuseClaim(f.db, f.id, at(0), SCRIPT[0]);
  /* Decided: a claim rule on its shot, on or off. */
  const [section, block] = at(2).split(":");
  await addFilmRule(f.db, f.id, { kind: "claim", section, block: Number(block), text: "x" }, (await getFilmPlan(f.db, f.id))!.acts.length, 5000);
  lines = await shots(f);
  assert.deepEqual(lines.map((l) => l.ask), [false, false, false, true, false, true]);
  /* Read: written down with its words, a claim or not. */
  f.raw.prepare("INSERT INTO film_claim_reads (project_id, shot, said, kind, model, at) VALUES (?, ?, ?, '', 'm', 1), (?, ?, ?, 'is', 'm', 1)").run(f.id, at(3), SCRIPT[3], f.id, at(5), "Some earlier words.");
  lines = await shots(f);
  assert.deepEqual(lines.map((l) => l.ask), [false, false, false, false, false, true], "read in other words is not read");
  const reads = await claimReads(f.db, f.id);
  assert.deepEqual([reads.get(at(3))!.get(SCRIPT[3]), reads.get(at(5))!.get("Some earlier words.")], [null, "is"]);
});

// ── the reading ──────────────────────────────────────────────────────────

test("one press: the whole script goes once, in order; what is said of the asked-about lines is written, and of the rest thrown away", async () => {
  const f = await film();
  const lines = await shots(f);
  const asked: string[] = [];
  const wrote: Array<{ shot: string; said: string; kind: ClaimKind | null }> = [];
  const done = await readClaimsWith(
    async (system, user) => {
      asked.push(user);
      assert.equal(system, claimReadSystem());
      /* It points at 1 and 4 (plain claims), and at 2, which a pattern already has. */
      return answer([{ n: 1, kind: "is" }, { n: 2, kind: "happened" }, { n: 4, kind: "cause" }]);
    },
    lines,
    async (rows) => void wrote.push(...rows),
  );
  assert.deepEqual(asked, [claimReadUser(SCRIPT)], "one call, every line in it");
  assert.deepEqual(done, { read: 4, found: 2, left: 0 });
  assert.deepEqual(wrote.map((r) => [r.said, r.kind]), [[SCRIPT[0], "is"], [SCRIPT[2], null], [SCRIPT[3], "cause"], [SCRIPT[5], null]]);
});

test("nothing to read calls nobody; a failure writes nothing and says which; a long film goes in runs, and a press stops after three", async () => {
  const f = await film();
  const lines = (await shots(f)).map((l) => ({ ...l, ask: false }));
  let calls = 0;
  assert.deepEqual(await readClaimsWith(async () => (calls++, answer([])), lines, async () => assert.fail("nothing to write")), { read: 0, found: 0, left: 0 });
  assert.equal(calls, 0);
  const real = await shots(f);
  assert.deepEqual(await readClaimsWith(async () => { throw new Error("down"); }, real, async () => assert.fail("wrote after a failure")), { problem: "away" });
  assert.deepEqual(await readClaimsWith(async () => ({ response: "no" }), real, async () => assert.fail("wrote an answer it refused")), { problem: "nothing" });
  assert.deepEqual(await readClaimsWith(async () => answer([{ n: 99, kind: "is" }]), real, async () => assert.fail("wrote an answer it refused")), { problem: "nothing" });
  /* Runs of READ_LINES, each sent whole; a run with nothing to ask about is skipped; READ_CALLS runs a press. */
  const many = Array.from({ length: READ_LINES * 5 }, (_, k) => ({ shot: `s1:${k}`, text: `Plain line ${k}.`, ask: !(k >= READ_LINES && k < READ_LINES * 2) }));
  const sizes: number[] = [];
  let written = 0;
  const first = await readClaimsWith(async (_s, user) => (sizes.push(user.split("\n").length - 1), answer([{ n: 1, kind: "is" }])), many, async (rows) => void (written += rows.length));
  assert.deepEqual(sizes, [READ_LINES, READ_LINES, READ_LINES]);
  assert.deepEqual(first, { read: READ_LINES * 3, found: 3, left: READ_LINES });
  assert.equal(written, READ_LINES * 3);
  assert.equal(READ_CALLS, 3);
  /* A failure after a run has come back keeps that run. */
  let n = 0;
  const part = await readClaimsWith(async () => { if (n++) throw new Error("down"); return answer([]); }, many, async () => undefined);
  assert.deepEqual(part, { read: READ_LINES, found: 0, left: READ_LINES * 3 });
});

test("for real, against the store: read once, listed with a reason, marked for nobody; a second press reads only a rewritten line", async () => {
  const f = await film();
  const sent: Array<{ model: string; user: string }> = [];
  let reply = answer([{ n: 1, kind: "is" }, { n: 4, kind: "cause" }]);
  const env = { DB: f.db, AI: { run: async (model: string, input: { messages?: Array<{ role: string; content: string }> }) => (sent.push({ model, user: String(input.messages?.find((m) => m.role === "user")?.content ?? "") }), reply) } } as never;
  const done = await readClaims(env, "u1", f.id, await shots(f), 7000);
  assert.deepEqual(done, { read: 4, found: 2, left: 0 });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].user, claimReadUser(SCRIPT));
  /* Written down, each with who read it and under which prompt. */
  const rows = f.raw.prepare("SELECT said, kind, model, at FROM film_claim_reads ORDER BY rowid").all() as Array<{ said: string; kind: string; model: string; at: number }>;
  assert.deepEqual(rows.map((r) => [r.said, r.kind]), [[SCRIPT[0], "is"], [SCRIPT[2], ""], [SCRIPT[3], "cause"], [SCRIPT[5], ""]]);
  assert.ok(rows.every((r) => r.model === `${sent[0].model} ${CLAIM_READ_VERSION}` && r.at === 7000));
  /* The call is on the meter. */
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM usage_events WHERE user_id = 'u1'").get() as { n: number }).n, 1);
  /* Listed: the pattern's two with the pattern's reason, the reading's two with the kind's sentence, in film order. */
  let now = await f.now();
  const reads = await claimReads(f.db, f.id);
  const maybes = maybeClaims(now.film, now.rules, await claimRefusals(f.db, f.id), readWhys(reads));
  assert.deepEqual(maybes.map((m) => [m.line, m.why]), [[SCRIPT[0], KIND_SAYS.is], [SCRIPT[1], "It has a year in it."], [SCRIPT[3], KIND_SAYS.cause], [SCRIPT[4], "It says what someone said."]]);
  /* A reading that said something of a line a pattern points at changes nothing: the pattern's reason is a fact about the words. */
  const both = new Map([[maybes[1].ref.section + ":" + maybes[1].ref.i, new Map([[SCRIPT[1], KIND_SAYS.compare]])]]);
  assert.equal(maybeClaims(now.film, now.rules, new Map(), both).find((m) => m.line === SCRIPT[1])!.why, "It has a year in it.");
  /* Nothing was marked. */
  assert.equal(now.rules.filter((r) => r.kind === "claim").length, 0);
  /* A second press has nothing to read and calls nobody. */
  assert.deepEqual(await readClaims(env, "u1", f.id, await shots(f)), { read: 0, found: 0, left: 0 });
  assert.equal(sent.length, 1);
  /* "Not a claim" holds for a line the reading pointed at. */
  await refuseClaim(f.db, f.id, maybes[0].ref.section + ":" + maybes[0].ref.i, SCRIPT[0]);
  now = await f.now();
  assert.ok(!maybeClaims(now.film, now.rules, await claimRefusals(f.db, f.id), readWhys(reads)).some((m) => m.line === SCRIPT[0]));
  /* A line rewritten is a line unread: it leaves the list, and the next press reads it — and only it is written. */
  const third = (await shots(f))[3];
  const [section, block] = third.shot.split(":");
  await addFilmRule(f.db, f.id, { kind: "shot", section, block: Number(block), line: "The fish came back.", text: "x" }, (await getFilmPlan(f.db, f.id))!.acts.length, 8000);
  now = await f.now();
  assert.ok(!maybeClaims(now.film, now.rules, await claimRefusals(f.db, f.id), readWhys(await claimReads(f.db, f.id))).some((m) => m.ref.section === section && m.ref.i === Number(block)));
  assert.equal(unreadCount(await shots(f)), 1);
  reply = answer([{ n: 4, kind: "happened" }]);
  assert.deepEqual(await readClaims(env, "u1", f.id, await shots(f), 9000), { read: 1, found: 1, left: 0 });
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM film_claim_reads WHERE at = 9000").get() as { n: number }).n, 1);
  /* A refused answer writes nothing. */
  await addFilmRule(f.db, f.id, { kind: "shot", section, block: Number(block), line: "The fish came back again.", text: "x" }, (await getFilmPlan(f.db, f.id))!.acts.length, 9500);
  reply = { response: "not json" };
  const before = (f.raw.prepare("SELECT COUNT(*) AS n FROM film_claim_reads").get() as { n: number }).n;
  assert.deepEqual(await readClaims(env, "u1", f.id, await shots(f)), { problem: "nothing" });
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM film_claim_reads").get() as { n: number }).n, before);
});

test("a long script is written in lots the database takes", async () => {
  const lines = Array.from({ length: 70 }, (_, k) => `Plain line number ${["one", "two", "three"][k % 3]} of the ${"abcdefghij"[k % 10]}${Math.floor(k / 10) === 0 ? "" : "x".repeat(Math.floor(k / 10))} kind.`);
  assert.ok(lines.every((l) => claimLooks(l) === null) && new Set(lines).size === lines.length);
  const f = await film(lines);
  const env = { DB: f.db, AI: { run: async () => answer([]) } } as never;
  assert.deepEqual(await readClaims(env, "u1", f.id, await shots(f)), { read: 70, found: 0, left: 0 });
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM film_claim_reads").get() as { n: number }).n, 70);
  assert.ok(WRITE_LOT * 6 <= D1_MAX_BINDS);
});

// ── the page ─────────────────────────────────────────────────────────────

test("To do says how many lines are unread and offers the press, only while the film checks its facts; and says what a press did", async () => {
  const f = await film();
  const now = await f.now();
  const page = (extra: object = {}) => renderFilm({ projectId: f.id, title: "The river", plan: (now as never as { film: unknown }).film as never, rules: now.rules, finds: [], busy: new Set(), failed: new Map(), missed: new Set(), takes: [], drawings: [], clips: [], wide: now.wide, lens: "todo", notClaims: new Map(), claimReads: new Map(), ...extra } as never);
  let html = page();
  assert.ok(html.includes(MAYBE_NAME) && html.includes(unreadSays(4)) && html.includes(READ_WHAT));
  assert.match(html, new RegExp(`<form method="post" action="/p/${f.id}/film/claims/read"[^>]*><button type="submit"[^>]*>${READ_PRESS}</button></form>`));
  /* After a press: what it did, and no press when nothing is left. */
  const at = (await shots(f)).filter((l) => l.ask).map((l) => l.shot);
  const reads = new Map(at.map((shot, k) => [shot, new Map([[SCRIPT[[0, 2, 3, 5][k]], k === 0 ? ("is" as const) : null]])]));
  html = page({ claimReads: reads, claimReadDone: doneFrom("4-1-0") });
  assert.ok(html.includes("4 lines read: one might be a claim, and is listed here.") && html.includes(KIND_SAYS.is));
  /* The list says what it now holds; before a reading put anything on it, it said only the patterns'. */
  assert.ok(html.includes(MAYBE_WHY_READ) && !html.includes(MAYBE_WHY));
  assert.ok(page().includes(MAYBE_WHY) && !page().includes(MAYBE_WHY_READ));
  assert.ok(!html.includes(READ_PRESS) && !html.includes("been read."));
  /* A problem is said, and the press is still there. */
  html = page({ claimReadDone: doneFrom("away") });
  assert.ok(html.includes(READ_PROBLEMS.away) && html.includes(READ_PRESS));
  /* With no line a pattern points at, the block is still there for the press. */
  const plain = await film(["The river used to run clear.", "I miss it."]);
  const pnow = await plain.now();
  const phtml = renderFilm({ projectId: plain.id, title: "x", plan: pnow.film as never, rules: pnow.rules, finds: [], busy: new Set(), failed: new Map(), missed: new Set(), takes: [], drawings: [], clips: [], wide: pnow.wide, lens: "todo", notClaims: new Map(), claimReads: new Map() } as never);
  assert.ok(phtml.includes(MAYBE_NONE) && phtml.includes(unreadSays(2)) && phtml.includes(READ_PRESS));
  /* Not while the film doesn't check its facts. */
  const off = renderFilm({ projectId: f.id, title: "x", plan: now.film as never, rules: now.rules, finds: [], busy: new Set(), failed: new Map(), missed: new Set(), takes: [], drawings: [], clips: [], wide: { ...now.wide, facts: false }, lens: "todo", notClaims: new Map(), claimReads: new Map() } as never);
  assert.ok(!off.includes(READ_PRESS) && !off.includes(MAYBE_NAME));
});

test("what a press did travels in the address and is read back strictly", () => {
  assert.equal(doneParam({ read: 12, found: 3, left: 0 }), "12-3-0");
  assert.equal(doneParam({ problem: "away" }), "away");
  assert.deepEqual(doneFrom("12-3-0"), { says: readSays({ read: 12, found: 3, left: 0 }), problem: false });
  assert.deepEqual(doneFrom("nothing"), { says: READ_PROBLEMS.nothing, problem: true });
  for (const bad of [undefined, "", "12-13-0", "x", "1-2", "toString", "12-3-0-1", "-1-0-0"]) assert.equal(doneFrom(bad), null, String(bad));
  assert.equal(readSays({ read: 0, found: 0, left: 0 }), "Every line has been read already.");
  assert.equal(readSays({ read: 1, found: 0, left: 0 }), "1 line read: none of them reads as a claim.");
  assert.equal(readSays({ read: 450, found: 7, left: 30 }), "450 lines read: 7 might be claims, and are listed here. 30 more are still to read.");
  assert.equal(readSays({ read: 2, found: 1, left: 1 }), "2 lines read: one might be a claim, and is listed here. 1 more is still to read.");
  assert.deepEqual([unreadSays(1), unreadSays(3)], ["1 line hasn’t been read.", "3 lines haven’t been read."]);
});

test("the route: the film's own lines, only while it checks its facts, with the classifying model and its prompt's version", () => {
  const index = src("src", "index.ts");
  const route = index.slice(index.indexOf('app.post("/p/:id/film/claims/read"'), index.indexOf('/** "Save the recipe"'));
  assert.match(route, /const project = await getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\);\n  if \(!project\) return c\.notFound\(\);/);
  assert.ok(route.includes("if (!now.wide.facts) return c.redirect("));
  assert.ok(route.includes("const lines = spokenLines(now.film, now.rules, await claimRefusals(c.env.DB, project.id), await claimReads(c.env.DB, project.id));"));
  assert.ok(route.includes("?lens=todo&claimsread=${doneParam(done)}#maybe"));
  assert.ok(index.includes('claimReadDone: lens === "todo" ? doneFrom(c.req.query("claimsread")) : undefined,'));
  const reader = src("src", "film-claim-read.ts");
  assert.ok(reader.includes('const model = resolveFor("classify", env);'));
  assert.ok(reader.includes('callRouted(env, "classify", model, { system, user, maxTokens: room, schema: CLAIM_READ_SCHEMA as unknown as Record<string, unknown> }, { promptVersion: CLAIM_READ_VERSION, where: "claim-read" })'));
  assert.ok(reader.includes("let out = await ask(CLAIM_READ_TOKENS);"));
});

test("an answer cut off by its own thinking is asked for once more with twice the room, and read", async () => {
  /* Found by the real run on the models, in two of four runs: the press said the answer couldn't be read. */
  const f = await film();
  const asked: number[] = [];
  const env = {
    DB: f.db,
    AI: {
      run: async (_model: string, input: { max_tokens?: number; max_completion_tokens?: number }) => {
        const room = Number(input.max_tokens ?? input.max_completion_tokens ?? 0);
        asked.push(room);
        return asked.length === 1
          ? { response: "", usage: { prompt_tokens: 900, completion_tokens: room } }
          : { ...answer([{ n: 1, kind: "is" }]), usage: { prompt_tokens: 900, completion_tokens: 300 } };
      },
    },
  } as never;
  assert.deepEqual(await readClaims(env, "u1", f.id, await shots(f), 7000), { read: 4, found: 1, left: 0 });
  assert.equal(asked.length, 2);
  assert.equal(asked[1], asked[0] * 2);
});
