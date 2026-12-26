/**
 * Scout sent for a saved question (src/material-scout.ts, decision 92). The
 * runs here are rows, not searches: nothing in this file asks anybody
 * anything or costs anything.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { addPieces, already, materialOf, pieceOf, putPieceAway, type Piece } from "../src/material.ts";
import { cantAsk, keptPiece, pieceFromBeat, questionBeat, questionSearches, subjectOf, type QuestionSearch } from "../src/material-scout.ts";
import { allFound, crewFinds, fillRuns, RUN_STALE_MS } from "../src/film-crew.ts";
import { claimSearches } from "../src/claim-scout.ts";
import { createRun, writeBeats } from "../src/scout-store.ts";
import { askedTag, renderMaterial } from "../src/ui/pages/material.ts";

const NOW = 50_000_000, YT = (n: string) => `https://www.youtube.com/watch?v=${n.padEnd(11, "x")}`, ASK = "Who has filmed a plant running with the lights off?";
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  raw.exec("INSERT INTO v2_projects (id,user_id,title,kind,created_at,updated_at) VALUES ('p1','u1','Factory','collection',1,1)");
  const db = fakeD1(raw) as unknown as D1Database, [qid, other] = (await addPieces(db, "p1", "u1", [{ kind: "question", words: ASK, part_of: "Robots" }, { kind: "question", words: "Why?" }], 100))!, q = (await pieceOf(db, "p1", qid))!;
  let n = 0;
  const send = async (at: number, status = "done", p = q) => { const id = await createRun(db, { projectId: "p1", trigger: "question", brief: p.words }, at); await writeBeats(db, { runId: id, projectId: "p1", beats: [questionBeat(p)] }); raw.prepare("UPDATE scout_runs SET status = ? WHERE id = ?").run(status, id); return id; };
  const source = (run: string, url: string, title: string, transcript: string | null) => { n++; raw.prepare("INSERT INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, transcript, transcript_url, fetched_at) VALUES (?, ?, 'youtube', ?, ?, ?, 'A channel', ?, ?, 0)").run(`s${n}`, run, `x${n}`, url, title, transcript ?? "none", transcript ? "https://t" : null); return `s${n}`; };
  const find = (run: string, url: string, a: number, quote: string, verify = "verified", p = q) => raw.prepare("INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, crowd_signals_n, is_compilation_only, created_at) VALUES (?, ?, ?, 'subject', ?, ?, ?, '[]', ?, ?, ?, 0, 0, ?)").run(`l${++n}`, run, `${run}:${questionBeat(p).id}`, source(run, url, "Inside a dark plant", "ok"), quote, quote, a, a + 6.2, verify, n);
  const at = async (now = NOW) => (await questionSearches(db, "p1", await materialOf(db, "p1"), now)).get(qid);
  return { raw, db, q, other, send, source, find, at };
}

test("Scout is told the question and the note on it, and searches by the words that say what it is about", () => {
  const b = questionBeat({ id: "01ABC", words: ASK, note: "Japan first" });
  assert.deepEqual([b.id, pieceFromBeat(`run:${b.id}`), pieceFromBeat("run:f:s1:0")], ["q:01ABC", "01ABC", null]);
  assert.ok(b.behaviour.includes(ASK) && b.behaviour.includes("Japan first"));
  assert.ok(/plant/.test(subjectOf(ASK)) && /lights/.test(subjectOf(ASK)) && !/\b(who|has|the|with)\b/.test(subjectOf(ASK)), subjectOf(ASK));
  assert.equal(subjectOf(ASK), "plant running lights off");
  assert.equal(subjectOf("Why is it so?"), "Why is it so?", "with nothing telling in it, its own words");
});

test("where he stands on a question: not sent, out, back, broken, or dead without saying so", async () => {
  const w = await world();
  assert.equal(await w.at(), undefined);
  await w.send(NOW, "running");
  assert.equal((await w.at())!.state, "looking");
  assert.equal((await w.at(NOW + RUN_STALE_MS + 1))!.state, "broke", "a run that died isn't out for ever");
  await w.send(NOW + 1, "failed");
  assert.equal((await w.at())!.state, "broke");
  await w.send(NOW + 2, "stopped");
  assert.equal((await w.at())!.state, "back", "the newest run says");
  assert.deepEqual([askedTag(undefined), askedTag(await w.at())!.text], [null, "Scout found nothing"]);
});

test("ACCEPTANCE: what he checked and what nobody has listened to come back apart, for the question they were for, and only what was checked is called checked", async () => {
  const w = await world(), run = await w.send(NOW);
  w.find(run, YT("a"), 134.6, "no lights and nobody here");
  w.find(run, YT("b"), 10, "never said this", "failed");
  w.source(run, YT("c"), "A plant with the lights off, at night", null);
  w.source(run, YT("d"), "Holiday lights in the park", null);
  const s = (await w.at())!;
  assert.deepEqual(s.finds.map((f) => [f.url, f.fromS, f.toS, f.quote]), [[YT("a"), 134, 141, "no lights and nobody here"]]);
  assert.deepEqual(s.unheard.map((u) => u.url), [YT("c")], "one that couldn't be it isn't shown");
  assert.equal(askedTag(s)!.text, "Scout found 2");
  assert.equal((await questionSearches(w.db, "p1", await materialOf(w.db, "p1"), NOW)).get(w.other), undefined, "another question's page says nothing of it");
  const again = await w.send(NOW + 5);
  w.find(again, YT("a"), 135, "no lights and nobody here");
  assert.equal((await w.at())!.finds.length, 1, "the same moment from two runs is one find");
});

test("a question's run is never a shot's picture or a claim's source, and a connected chat still reads what it found", async () => {
  const w = await world(), run = await w.send(NOW);
  w.find(run, YT("a"), 134, "no lights");
  assert.deepEqual([(await crewFinds(w.db, "p1")).length, (await fillRuns(w.db, "p1")).length, (await claimSearches(w.db, "p1")).size], [0, 0, 0]);
  assert.deepEqual((await allFound(w.db, "p1")).map((f) => [f.url, f.ref]), [[YT("a"), null]]);
});

test("ACCEPTANCE: kept, a find is a clip of the moment with what they say, in the question's group; only something he found can be kept", async () => {
  const w = await world(), run = await w.send(NOW);
  w.find(run, YT("a"), 134.6, "no lights and nobody here");
  w.source(run, YT("c"), "A plant with the lights off, at night", null);
  w.source(run, "https://example.org/story", "The plant with its lights off", null);
  const s = (await w.at())!, f = keptPiece(s, s.finds[0].id, w.q)!;
  assert.deepEqual([f.kind, f.url, f.from_s, f.to_s, f.part_of, f.note], ["clip", YT("a"), 134, 141, "Robots", "They say: “no lights and nobody here”"]);
  assert.deepEqual([keptPiece(s, YT("c"), w.q)!.kind, keptPiece(s, YT("c"), w.q)!.note, keptPiece(s, "https://example.org/story", w.q)!.kind], ["clip", undefined, "link"], "one nobody listened to says nothing of its words");
  assert.equal(keptPiece(s, "https://evil.example/x", w.q), null);
  const shown = async () => renderMaterial({ projectId: "p1", title: "F", pieces: await materialOf(w.db, "p1"), jobs: new Map(), fetcher: { may: false, on: false, seenAt: null }, script: null, open: w.q.id, asked: new Map([[w.q.id, s]]), scoutKey: true });
  assert.equal(((await shown()).match(/>Keep it</g) ?? []).length, 3);
  const [id] = (await addPieces(w.db, "p1", "u1", [f]))!;
  assert.ok(already(f, await materialOf(w.db, "p1")));
  let html = await shown();
  assert.ok((html.match(/>Keep it</g) ?? []).length === 2 && html.includes("In your material."), "one kept can't be kept twice");
  await putPieceAway(w.db, "p1", id, true);
  html = await shown();
  assert.ok(html.includes("You put this away."));
});

test("he goes only for a question, only once at a time, and only on the person's own key", async () => {
  const w = await world(), q = w.q, out = { state: "looking", finds: [], unheard: [], back: null } as unknown as QuestionSearch;
  assert.equal(cantAsk(q, undefined, true), null);
  assert.equal(cantAsk(q, { ...out, state: "back" }, true), null, "again, once he is back");
  assert.match(cantAsk(q, { ...out }, true)!, /already looking/);
  assert.match(cantAsk(q, undefined, false)!, /your own Claude key/);
  for (const p of [null, { ...q, kind: "note" } as Piece, { ...q, off_at: 1 }, { ...q, words: " " }]) assert.ok(cantAsk(p, undefined, true));
});

test("the page: the price is on the button, there is no button without a key or while he is out, and the page looks again until he is back", async () => {
  const w = await world(), page = async (o: object) => renderMaterial({ projectId: "p1", title: "F", pieces: await materialOf(w.db, "p1"), jobs: new Map(), fetcher: { may: false, on: false, seenAt: null }, script: null, open: w.q.id, scoutKey: true, ...o });
  assert.match(await page({}), /value="scout"[\s\S]*Send Scout · up to \$1\.50</);
  const none = await page({ scoutKey: false });
  assert.ok(!none.includes('value="scout"') && none.includes("Add it in Settings"));
  const looking = await page({ asked: new Map([[w.q.id, { state: "looking", finds: [], unheard: [], back: null }]]) });
  assert.ok(!looking.includes('value="scout"') && looking.includes('data-project="p1" data-waiting>') && !none.includes('data-project="p1" data-waiting>') && looking.includes("Scout is looking"));
  assert.match(await page({ asked: new Map([[w.q.id, { state: "broke", finds: [], unheard: [], back: null }]]) }), /broke before it finished[\s\S]*Send Scout again/);
});
