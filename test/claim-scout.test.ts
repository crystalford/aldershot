/**
 * SEND SCOUT TO SOURCE A CLAIM.
 *
 * Acceptance in the person's terms: on the Argument tab, a claim with
 * nothing behind it has "Send Scout", with the most it can cost on the
 * button. While he is out it says so. When he is back, what he found is in
 * that line's claim box to read and pick from, or it says he found nothing.
 * A find of his is never attached by the run, and never becomes the shot's
 * picture.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { cantSend, claimBeat, claimSearches, SCOUT_CEILING, searchSays, SEND_SCOUT, SEND_SCOUT_AGAIN, type ClaimSearch } from "../src/claim-scout.ts";
import { beatIdFor, crewFinds, RUN_STALE_MS } from "../src/film-crew.ts";
import { claimsOf } from "../src/film-claims.ts";
import type { BlockRef } from "../src/film-needs.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import type { SectionRule } from "../src/film-plan.ts";
import { createRun, writeBeats } from "../src/scout-store.ts";
import { argumentLens } from "../src/ui/pages/film-lenses.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const plan = sampleFilmPlan();
const A: BlockRef = { section: "s3", i: 0 }, B: BlockRef = { section: "s9", i: 0 };
const RULES: SectionRule[] = [A, B].map((r, k) => ({ id: `c${k}`, on: true, kind: "claim", section: r.section, block: r.i, at: k }));
const film = filmFrom(plan, { rules: RULES });
const claims = claimsOf(film, RULES);
const lineOf = (r: BlockRef) => claims.find((c) => c.ref.section === r.section && c.ref.i === r.i)?.line ?? "a shot that is not a claim";

function world() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  let n = 0;
  const send = async (ref: BlockRef, at: number, trigger: "claim" | "fill" = "claim") => {
    const runId = await createRun(db, { projectId: "p1", trigger, brief: lineOf(ref) }, at);
    await writeBeats(db, { runId, projectId: "p1", beats: [claimBeat(film, ref, lineOf(ref))] });
    return runId;
  };
  const find = (runId: string, ref: BlockRef, at: number, verify = "verified") => {
    n++;
    raw.prepare("INSERT INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, fetched_at) VALUES (?, ?, 'youtube', ?, ?, ?, ?, 0)").run(`src${n}`, runId, `yt${n}`, `https://www.youtube.com/watch?v=yt${n}`, `Film ${n}`, "A channel");
    raw.prepare("INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, crowd_signals_n, is_compilation_only, created_at) VALUES (?, ?, ?, 'subject', ?, ?, ?, '[]', 61, 66, ?, 0, 0, ?)")
      .run(`led${n}`, runId, `${runId}:${beatIdFor(ref)}`, `src${n}`, `words ${n}`, `words ${n}`, verify, at);
    return `led${n}`;
  };
  return { raw, db, send, find };
}

test("Scout's beat for a claim is the line itself, as something a person could be found saying", () => {
  const b = claimBeat(film, A, lineOf(A));
  assert.deepEqual(b, { id: "f:s3:0", role: "subject", name: film.sections.find((s) => s.id === "s3")!.title, behaviour: `Someone on record saying or showing this: ${lineOf(A)}`, needMin: 1 });
});

test("where sourcing a claim stands: out, back with what he found, or back with nothing; and never mixed with Fill's", async () => {
  const w = world();
  const NOW = 10_000_000;
  assert.equal((await claimSearches(w.db, "p1", NOW)).size, 0);
  const runA = await w.send(A, NOW - 5000);
  let s = await claimSearches(w.db, "p1", NOW);
  assert.deepEqual([...s.entries()], [["s3:0", { state: "looking", finds: [] }]]);
  /* He finds two, and one he couldn't verify; then the run finishes. */
  const first = w.find(runA, A, NOW - 3000), second = w.find(runA, A, NOW - 2000);
  w.find(runA, A, NOW - 1000, "paraphrase");
  w.raw.prepare("UPDATE scout_runs SET status = 'done' WHERE id = ?").run(runA);
  s = await claimSearches(w.db, "p1", NOW);
  const a = s.get("s3:0")!;
  assert.equal(a.state, "back");
  assert.deepEqual(a.finds.map((f) => f.ledgerId), [second, first], "verified only, newest first");
  assert.deepEqual(a.finds[0], { ref: A, ledgerId: second, at: NOW - 2000, url: "https://www.youtube.com/watch?v=yt2", title: "Film 2", channel: "A channel", quote: "words 2", startS: 61 });
  /* Another line, sent and finished with nothing. */
  const runB = await w.send(B, NOW - 4000);
  w.raw.prepare("UPDATE scout_runs SET status = 'stopped' WHERE id = ?").run(runB);
  assert.deepEqual((await claimSearches(w.db, "p1", NOW)).get("s9:0"), { state: "back", finds: [] });
  /* Sent again: he is out again, and what he found before is still there to read. */
  await w.send(A, NOW - 500);
  const again = (await claimSearches(w.db, "p1", NOW)).get("s3:0")!;
  assert.deepEqual([again.state, again.finds.length], ["looking", 2]);
  /* A run that never said it finished is read as back once it is past its time. */
  assert.equal((await claimSearches(w.db, "p1", NOW + RUN_STALE_MS + 1)).get("s3:0")!.state, "back");
  /* Evidence is not a picture: Fill's reader sees none of it, and this one sees none of Fill's. */
  assert.deepEqual(await crewFinds(w.db, "p1"), []);
  const fill = await w.send({ section: "s5", i: 1 }, NOW - 100, "fill");
  w.find(fill, { section: "s5", i: 1 }, NOW - 50);
  assert.ok(!(await claimSearches(w.db, "p1", NOW)).has("s5:1"));
  /* A picture Fill found for a shot Scout was also sent to source is still a picture, not evidence. */
  const fillA = await w.send(A, NOW - 90, "fill");
  w.find(fillA, A, NOW - 80);
  assert.equal((await claimSearches(w.db, "p1", NOW)).get("s3:0")!.finds.length, 2);
  assert.equal((await crewFinds(w.db, "p1")).length, 2);
  assert.equal((await claimSearches(w.db, "other", NOW)).size, 0, "another film's are its own");
});

test("what is said, and when he can't be sent", () => {
  const found = (n: number): ClaimSearch => ({ state: "back", finds: Array.from({ length: n }, () => ({}) as never) });
  assert.equal(searchSays(undefined), null);
  assert.equal(searchSays({ state: "looking", finds: [] }), "Scout is looking for a source.");
  assert.equal(searchSays({ state: "looking", finds: found(2).finds }), "Scout is looking for a source.");
  assert.equal(searchSays(found(0)), "Scout looked and found nothing that says this.");
  assert.equal(searchSays(found(1)), "Scout found one thing that may say this. Read it and decide.");
  assert.equal(searchSays(found(3)), "Scout found 3 things that may say this. Read them and decide.");
  assert.deepEqual([SCOUT_CEILING, SEND_SCOUT, SEND_SCOUT_AGAIN], ["$1.50", "Send Scout · up to $1.50", "Send Scout again · up to $1.50"]);
  const ok = { facts: true, isClaim: true, backed: false, search: undefined };
  assert.equal(cantSend(ok), null);
  assert.equal(cantSend({ ...ok, search: found(0) }), null, "back with nothing: he can be sent again");
  assert.equal(cantSend({ ...ok, facts: false }), "That line isn't marked as a claim.");
  assert.equal(cantSend({ ...ok, isClaim: false }), "That line isn't marked as a claim.");
  assert.equal(cantSend({ ...ok, backed: true }), "That claim already has a source.");
  assert.equal(cantSend({ ...ok, search: { state: "looking", finds: [] } }), "Scout is already looking for that one.");
});

test("on the Argument tab: the button with its ceiling on an unbacked claim; what he is doing; what to do with what he found", () => {
  const row = (html: string, ref: BlockRef) => html.split(`name="at" value="${ref.section}:${ref.i}"`).length - 1;
  const none = argumentLens("p1", claims);
  assert.equal(none.split('data-claim-scout').length - 1, 2, "both claims have nothing behind them");
  assert.match(none, /<form method="post" action="\/p\/p1\/film\/claim\/scout"[^>]*><input type="hidden" name="at" value="s3:0"><button type="submit" data-claim-scout[^>]*>Send Scout · up to \$1\.50<\/button>/);
  assert.ok(!none.includes("claim-search"));
  const s = new Map<string, ClaimSearch>([["s3:0", { state: "looking", finds: [] }], ["s9:0", { state: "back", finds: [{} as never, {} as never] }]]);
  const html = argumentLens("p1", claims, s);
  assert.equal(row(html, A), 0, "no second press while he is out");
  assert.match(html, /class="claim-search" data-state="looking"[^>]*>Scout is looking for a source\.<\/span>/);
  assert.match(html, /class="claim-search" data-state="back"[^>]*>Scout found 2 things that may say this\. Read them and decide\.<\/span>/);
  assert.match(html, /value="s9:0"><button type="submit" data-claim-scout[^>]*>Send Scout again · up to \$1\.50<\/button><\/form>\s*<a href="\/p\/p1\/film\/shot\?at=s9%3A0#claim"[^>]*>Read them<\/a>/);
  /* A claim that has its source has no button and no search line, whatever was looked for before. */
  const backed = argumentLens("p1", [{ ...claims[0], receipt: { url: "https://a.b", says: "w", from: "Who" } }], s);
  assert.ok(!backed.includes("data-claim-scout") && !backed.includes("claim-search"));
  assert.ok(!argumentLens("p1", [{ ...claims[0], receipt: { url: "https://a.b", says: "w", from: "Who" } }]).includes("data-claim-scout"), "nor with nothing ever looked for");
  assert.match(argumentLens("p1", [claims[1]], new Map([["s9:0", { state: "back", finds: [] }]])), />Back it<\/a>/);
});

test("the routes: sent only for an unbacked claim he isn't out for, as a run of its own kind; and what he found can be picked in the claim box", () => {
  const src = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const route = src.slice(src.indexOf('app.post("/p/:id/film/claim/scout"'), src.indexOf("THE BOOTH: the script, one line at a time"));
  assert.match(route, /if \(cantSend\(\{ facts: now\.wide\.facts, isClaim: !!claim, backed: !!claim\?\.receipt, search \}\)\) return back;/);
  assert.ok(route.indexOf("cantSend(") < route.indexOf("createRun("), "nothing is started for a line he can't be sent for");
  assert.match(route, /createRun\(c\.env\.DB, \{ projectId: project\.id, trigger: "claim", brief: claim!\.line \}\)/);
  assert.match(route, /writeBeats\(c\.env\.DB, \{ runId, projectId: project\.id, beats: \[claimBeat\(now\.film, ref, claim!\.line\)\] \}\)/);
  assert.doesNotMatch(route, /setClaim\(/, "a run attaches nothing to a claim");
  /* The claim box lists what he was sent to find for this line, first; and a find picked there is found among them. */
  assert.match(src, /finds: \[\.\.\.\(\(await claimSearches\(c\.env\.DB, project\.id\)\)\.get\(shotKey\)\?\.finds \?\? \[\]\), \.\.\.now\.finds\.filter/);
  assert.match(src, /\(await claimSearches\(c\.env\.DB, project\.id\)\)\.get\(`\$\{ref\.section\}:\$\{ref\.i\}`\)\?\.finds\.find\(\(x\) => x\.ledgerId === text\("find"\)\)\)/);
  assert.match(src, /searches: lens === "argument" \|\| \(lens === "todo" && now\.wide\.facts\) \? await claimSearches\(c\.env\.DB, project\.id\) : undefined/);
});
