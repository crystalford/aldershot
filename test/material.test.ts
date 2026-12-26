/**
 * Material (src/material.ts, decision 89): what a paste is read as, what is
 * made ready of it, what goes on the computer's list, and that nothing of it
 * is lost.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { addPieces, clipJobs, clockS, clockSays, fileOf, graphicOf, isVideoLink, materialCounts, materialOf, namePiece, pieceOf, putPieceAway, queueClips, readPiece, savePiece, stretchOf, WHOLE_S, type Piece } from "../src/material.ts";
import { clipStands, groupsOf, renderCollect, renderMaterial, type MaterialPageData } from "../src/ui/pages/material.ts";
import { claimNext, retryShot } from "../src/home-fetch.ts";
import { writeOnto, getFilmPlan, addToFilm } from "../src/film-store.ts";
import { STARTS } from "../src/ui/pages/home-projects.ts";

const YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const read1 = (t: string) => { const r = readPiece(t); assert.equal(r.length, 1, `one piece, not ${r.length}`); return r[0]; };
const piece = (p: Partial<Piece>): Piece => ({ id: "m1", project_id: "p1", user_id: "u1", kind: "note", words: "", who: null, note: null, url: null, title: null, from_s: null, to_s: null, part_of: null, r2_key: null, mime: null, created_at: 1, off_at: null, ...p });
const F = { may: true, on: true, seenAt: 1000 };
const data = (d: Partial<MaterialPageData> = {}): MaterialPageData => ({ projectId: "p1", title: "Factory", pieces: [], jobs: new Map(), fetcher: F, script: null, now: 2000, ...d });

test("quotation marks make a quote, and what follows the dash is who said it", () => {
  assert.deepEqual([read1("“The whole line.” — A Person, 1962").kind, read1("“The whole line.” — A Person, 1962").words, read1("“The whole line.” — A Person, 1962").who], ["quote", "The whole line.", "A Person, 1962"]);
  assert.equal(read1('"Straight marks" - Someone').who, "Someone");
  assert.equal(read1("“Two sentences. And “one inside” it.” (A Person)").words, "Two sentences. And “one inside” it.");
  const from = read1(`“Said here” — A Person\n${YT}`);
  assert.deepEqual([from.kind, from.url, from.who], ["quote", YT, "A Person"], "where a quote is from stays with it");
  assert.equal(read1("He called it “cheap” and left").kind, "note", "a quote inside a sentence is still the sentence");
});

test("a video's link is a clip, with the part that was said and the words left as its note", () => {
  const c = read1(`${YT} 2:14 to 2:31 the part with nobody in it`);
  assert.deepEqual(c, { kind: "clip", words: "", who: null, note: "the part with nobody in it", url: YT, from_s: 134, to_s: 151 });
  assert.deepEqual([read1(`${YT} 1:02:03-1:02:10`).from_s, read1(`${YT} 1:02:03-1:02:10`).to_s], [3723, 3730]);
  assert.equal(read1(`${YT}&t=95s`).from_s, 95, "the link's own time counts");
  assert.equal(read1(`${YT} from 0:40`).note, null);
  assert.equal(read1(`${YT} 2:31 to 2:14`).to_s, null, "an end before its start is not an end");
  assert.equal(read1("https://example.org/story.").url, "https://example.org/story");
  assert.equal(read1("https://example.org/story").kind, "link");
  assert.equal(isVideoLink("https://notyoutube.com/watch"), false);
  assert.equal(isVideoLink("https://example.org/film.mp4"), true);
});

test("links on lines of their own are a piece each; words with several links stay whole", () => {
  assert.deepEqual(readPiece(`${YT}\nhttps://example.org/a\n\nhttps://example.org/b`).map((p) => p.kind), ["clip", "link", "link"]);
  const both = "Compare https://example.org/a with https://example.org/b";
  assert.deepEqual([read1(both).kind, read1(both).words, read1(both).url], ["note", both, null]);
});

test("a line that asks is a question, lines of numbers are figures, and the rest is a note", () => {
  assert.equal(read1("Who has filmed a plant with the lights off?").kind, "question");
  const f = read1("Robots sold\n1990: 40\n2000: 62%\n2010: 1,088");
  assert.deepEqual([f.kind, f.who, f.words], ["figures", "Robots sold", "1990: 40\n2000: 62%\n2010: 1,088"]);
  assert.equal(read1("Note: 5").kind, "note", "one number is a sentence");
  assert.equal(read1("What gets reset?\nThe machine, or the person.").kind, "note");
  assert.equal(read1("What gets reset?\nIs it the machine?").kind, "note", "more than one line is a note, whatever it ends in");
  assert.deepEqual(readPiece("  \n "), []);
});

test("a quote and figures are drawn, and one that can't be says why", () => {
  const q = graphicOf({ kind: "quote", words: "The line", who: "A Person" });
  assert.ok(q && "drawing" in q && q.drawing.design === "quote" && q.drawing.words.text === "The line" && q.drawing.words.who === "A Person");
  assert.match((graphicOf({ kind: "quote", words: "x".repeat(401), who: null }) as { why: string }).why, /too long/);
  const c = graphicOf({ kind: "figures", words: "a: 1\nb: 2", who: "Of what" });
  assert.ok(c && "drawing" in c && c.drawing.words.caption === "Of what");
  assert.ok("why" in graphicOf({ kind: "figures", words: "not numbers", who: null })!);
  assert.equal(graphicOf({ kind: "note", words: "a", who: null }), null);
});

test("times go in and come out as they are written", () => {
  assert.deepEqual([clockS("2:14"), clockS("1:02:03"), clockS("2"), clockS("a:b")], [134, 3723, null, null]);
  assert.deepEqual([clockSays(134), clockSays(3723)], ["2:14", "1:02:03"]);
});

function world() {
  const db = new DatabaseSync(":memory:");
  schema(db);
  for (const id of ["p1", "p2"]) db.prepare("INSERT INTO v2_projects (id,user_id,title,kind,created_at,updated_at) VALUES (?,'u1','Factory','collection',1,1)").run(id);
  db.exec("INSERT INTO home_fetchers (user_id, token_hash, tail, made_at) VALUES ('u1','h','abcd',1)");
  return { db, d1: fakeD1(db) as never as D1Database };
}
const jobs = (db: DatabaseSync) => db.prepare("SELECT section, from_s, to_s, at_s, status FROM home_fetch_jobs ORDER BY created_at, id").all() as Array<{ section: string; from_s: number; to_s: number; at_s: number; status: string }>;

test("pieces are kept, changed and put away, and one put away can come back", async () => {
  const w = world();
  const [a, b] = (await addPieces(w.d1, "p1", "u1", [{ ...read1("A note"), part_of: "  Robots  " }, read1("Why?")], 100))!;
  assert.deepEqual((await materialOf(w.d1, "p1")).map((p) => p.id), [b, a], "newest first");
  assert.equal((await pieceOf(w.d1, "p1", a))!.part_of, "Robots");
  assert.equal(await pieceOf(w.d1, "p2", a), null, "another project's piece is not this one's");
  await putPieceAway(w.d1, "p1", a, true, 200);
  assert.equal((await pieceOf(w.d1, "p1", a))!.off_at, 200);
  assert.equal((await materialCounts(w.d1, "u1")).get("p1")!.n, 1, "what is put away isn't counted");
  await putPieceAway(w.d1, "p1", a, false, 300);
  assert.equal((await pieceOf(w.d1, "p1", a))!.off_at, null);
  assert.equal((w.db.prepare("SELECT updated_at AS t FROM v2_projects WHERE id='p1'").get() as { t: number }).t, 300, "collecting is working on it");
});

test("a page's name goes on the link it was asked of, and never over what the person wrote", async () => {
  const w = world(), [id, own] = (await addPieces(w.d1, "p1", "u1", [read1(YT), { ...read1(YT), who: "Mine" }], 100))!, there = { state: "there" as const, title: "A film", who: "A channel" };
  await namePiece(w.d1, id, YT, there);
  await namePiece(w.d1, own, YT, there);
  assert.deepEqual([(await pieceOf(w.d1, "p1", id))!.title, (await pieceOf(w.d1, "p1", id))!.who, (await pieceOf(w.d1, "p1", own))!.who], ["A film", "A channel", "Mine"]);
  const p = (await pieceOf(w.d1, "p1", id))!;
  await savePiece(w.d1, "p1", id, { ...p, note: "x" });
  assert.equal((await pieceOf(w.d1, "p1", id))!.title, "A film", "saving something else keeps its name");
  await savePiece(w.d1, "p1", id, { ...p, url: "https://youtu.be/aaaaaaaaaaa" });
  assert.equal((await pieceOf(w.d1, "p1", id))!.title, null, "another page's name isn't this one's");
  await namePiece(w.d1, id, YT, there);
  assert.equal((await pieceOf(w.d1, "p1", id))!.title, null, "an answer that comes back late is for the link it was asked of");
});

test("a clip is fetched once: the part with room round it, or the start of it when no part is said", async () => {
  assert.deepEqual(stretchOf(piece({ from_s: 134, to_s: 151 })), { from: 124, to: 161, at: 134 });
  assert.deepEqual(stretchOf(piece({})), { from: 0, to: WHOLE_S, at: 0 });
  assert.equal(stretchOf(piece({ from_s: 4, to_s: 9 })).from, 0);
  assert.equal(stretchOf(piece({ from_s: 100, to_s: 9000 })).to, 90 + WHOLE_S, "a part is not a broadcast");
  const w = world();
  await addPieces(w.d1, "p1", "u1", [read1(`${YT} 2:14 to 2:31`), read1("A note"), read1("https://example.org/a"), { ...read1(YT), r2_key: "u/u1/x.mp4" }], 100);
  const go = async (now: number) => queueClips(w.d1, "u1", await materialOf(w.d1, "p1"), await clipJobs(w.d1, "p1"), now);
  assert.equal(await go(200), 1, "only the clip, and not one whose file is here");
  assert.equal(await go(300), 0, "asked once");
  assert.deepEqual(jobs(w.db).map((j) => [j.from_s, j.to_s]), [[124, 161]]);
});

test("a part moved outside what was fetched is fetched again, one moved inside it isn't, and one that failed waits to be asked", async () => {
  const w = world(), [id] = (await addPieces(w.d1, "p1", "u1", [read1(`${YT} 2:14 to 2:31`)], 100))!;
  const go = async (now: number) => queueClips(w.d1, "u1", await materialOf(w.d1, "p1"), await clipJobs(w.d1, "p1"), now), to = async (from_s: number, to_s: number) => savePiece(w.d1, "p1", id, { ...(await pieceOf(w.d1, "p1", id))!, from_s, to_s });
  await go(200);
  w.db.exec("UPDATE home_fetch_jobs SET status='done', r2_key='u/u1/f.mp4', seconds=37");
  await to(130, 158);
  assert.equal(await go(300), 0, "inside what is here");
  await to(134, 400);
  assert.equal(await go(400), 1, "the same start and a later end");
  assert.deepEqual(jobs(w.db).map((j) => [j.to_s, j.status]), [[410, "queued"]], "the one job, asked again");
  await to(600, 620);
  assert.equal(await go(500), 1);
  assert.equal((await clipJobs(w.d1, "p1")).get(id)!.at_s, 600, "the newest is the piece's");
  w.db.exec("UPDATE home_fetch_jobs SET status='failed', error='gone', tries=3");
  assert.equal(await go(600), 0, "a failed one isn't asked for on every look");
  assert.equal(await retryShot(w.d1, "u1", "p1", { section: `material-${id}`, i: 0 }), true);
});

test("the computer is sent a piece's clip like any other, and its file is the piece's", async () => {
  const w = world(), [id] = (await addPieces(w.d1, "p1", "u1", [read1(`${YT} 2:14 to 2:31`)], 100))!;
  await queueClips(w.d1, "u1", await materialOf(w.d1, "p1"), new Map(), 200);
  assert.equal((await claimNext(w.d1, "u1", "1", 300))?.url, YT);
  const p = (await pieceOf(w.d1, "p1", id))!, j = () => clipJobs(w.d1, "p1").then((m) => m.get(id)!);
  assert.equal(fileOf(p, await j()), null, "not until it is here");
  w.db.exec("UPDATE home_fetch_jobs SET status='done', r2_key='u/u1/f.mp4', seconds=37");
  assert.deepEqual(fileOf(p, await j()), { key: "u/u1/f.mp4", mime: "video/mp4", startsAt: 124 });
  assert.equal(fileOf({ ...p, url: "https://youtu.be/aaaaaaaaaaa" }, await j()), null, "another link's file isn't this one's");
});

test("where a clip is, said truly for each way it can be", () => {
  const p = piece({ kind: "clip", url: YT, from_s: 134, to_s: 151 }), job = (o: object) => ({ url: YT, from_s: 124, to_s: 161, seconds: 37, tries: 0, not_before: null, error: null, ...o }) as never;
  assert.equal(clipStands(p, job({ status: "done" }), F, 2000)!.tag, "Fetched, 2:14 to 2:31");
  assert.match(clipStands(p, job({ status: "failed", error: "Private video" }), F, 2000)!.line, /Private video/);
  assert.equal(clipStands(p, job({ status: "queued" }), { ...F, seenAt: 1 }, 10_000_000)!.tag, "Waiting for your computer");
  assert.match(clipStands(p, job({ status: "queued" }), { ...F, seenAt: 1 }, 39 * 3_600_000)!.line, /39 hours ago\. If it’s on, the downloader on it has stopped: sign out of Windows/);
  assert.doesNotMatch(clipStands(p, job({ status: "queued" }), { ...F, seenAt: 1 }, 10 * 60_000)!.line, /stopped/, "ten minutes quiet is a computer asleep");
  assert.equal(clipStands(p, undefined, { ...F, on: false }, 2000)!.tag, "Linked");
  assert.equal(clipStands(p, undefined, { may: false, on: false, seenAt: null }, 2000), null, "nobody without it is told of it");
  assert.match(clipStands(piece({ kind: "clip", url: YT }), { ...(job({ status: "done" }) as object), from_s: 0, to_s: WHOLE_S, seconds: 300 } as never, F, 2000)!.line, /whole video/);
});

test("the page: groups by the person's own names, loose ones last, and what was typed is never markup", () => {
  const ps = [piece({ id: "a", words: "loose <b>" }), piece({ id: "b", words: "in one", part_of: "Robots" }), piece({ id: "c", words: "in one too", part_of: "robots" }), piece({ id: "d", words: "gone", off_at: 5 })];
  assert.deepEqual(groupsOf(ps.slice(0, 3)).map((g) => [g.name, g.pieces.length]), [["Robots", 2], [null, 1]]);
  const html = renderMaterial(data({ pieces: ps }));
  assert.ok(html.indexOf(">Robots<") < html.indexOf(">Loose<"));
  assert.ok(!html.includes("loose <b>") && html.includes("loose &lt;b&gt;"));
  assert.match(html, /3 pieces of material/);
  assert.match(html, /Put away <span data-content>1</);
  assert.match(renderMaterial(data()), /Start with anything you have/);
  assert.doesNotMatch(renderMaterial(data({ fetcher: { may: false, on: false, seenAt: null } })), /your computer fetches/, "nobody without the downloader is promised it");
});

test("a quote's card carries its graphic, and an open piece takes the script's place", () => {
  const q = piece({ id: "q", kind: "quote", words: "The line itself", who: "A Person" });
  const shut = renderMaterial(data({ pieces: [q] })), open = renderMaterial(data({ pieces: [q], open: "q" }));
  assert.match(shut, /<svg[\s\S]*Graphic ready/);
  assert.match(shut, /Script, so far/);
  assert.doesNotMatch(open, /Script, so far/);
  assert.match(open, /Who said it, and when/);
});

test("the first part of a script makes the collection a film, and the next goes after it", async () => {
  const w = world();
  await writeOnto(w.d1, { id: "p1", title: "Factory" }, "# Robots\nThe line runs in the dark. Nobody is in the building at all.");
  assert.deepEqual((await getFilmPlan(w.d1, "p1"))!.sections.map((s) => s.title), ["Robots"]);
  await addToFilm(w.d1, "p1", "# Work\nWhat is a job for, if the building runs without one.");
  assert.deepEqual((await getFilmPlan(w.d1, "p1"))!.sections.map((s) => s.title), ["Robots", "Work"]);
  await assert.rejects(writeOnto(w.d1, { id: "p2", title: "Other" }, "  "));
  assert.equal(await getFilmPlan(w.d1, "p2"), null, "nothing is written of a part that can't be read");
});

test("collecting is the first way to start, and asks for a name only", () => {
  assert.equal(STARTS[0].href, "/collect");
  assert.equal((renderCollect().match(/<input|<textarea|<select/g) ?? []).length, 1);
});
