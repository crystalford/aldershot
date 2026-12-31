/**
 * READ IT THROUGH — a film's lines, the ones most worth a person's eye first.
 *
 * In the person's terms: on the Script tab, "Read it through" lists every
 * line. Lines that name someone come first, then claims resting on little,
 * then lines you rewrote, then lines that changed since you read them, then
 * the rest; each says why it is where it is. You press Read on a line and it
 * moves under "Read"; change its words and it comes back. Counted in lines
 * and sittings of 80.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { claimsOf } from "../src/film-claims.ts";
import { computeFilm, type SectionRule } from "../src/film-plan.ts";
import { fullNames, nameIn, reviewQueue, reviewSays, SITTING_LINES, TIERS } from "../src/film-review.ts";
import { markRead, READ_MAX, readsOf } from "../src/film-review-store.ts";
import { scriptToPlan } from "../src/film-script.ts";
import { READ_THROUGH, readLens, scriptLens } from "../src/ui/pages/film-lenses.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const SCRIPT = "# The move\n\nIt took eleven days to find the kettle.\n\nDave Marsh drove the van on Monday.\n\nThe van was late.\n\n# The kitchen\n\nNext time I label the boxes.\n\nThen Marsh said it was fine.\n\nThe kettle was in a box marked books.";
const film = (rules: SectionRule[] = [], script = SCRIPT) => computeFilm(scriptToPlan({ title: "t", script }), rules);
const refs = (f = film()) => f.sections.flatMap((s) => s.blocks.map((b, i) => ({ k: `${s.id}:${i}`, section: s.id, i, text: b.sound.text })));
const at = (text: string, f = film()) => refs(f).find((r) => r.text.startsWith(text))!;
const rule = (kind: SectionRule["kind"], r: { section: string; i: number }, more: Partial<SectionRule>, id = 1): SectionRule => ({ id, kind, on: true, section: r.section, block: r.i, ...more });
const NONE = new Map<string, string>();

test("a name is two or more capitalised words together; a day, a month or a sentence's first word is not one", () => {
  assert.deepEqual(fullNames("Dave Marsh drove the van on Monday."), ["Dave Marsh"]);
  assert.deepEqual(fullNames("Then Dave Marsh and Mary-Ann O'Neil Smith left in March."), ["Dave Marsh", "Mary-Ann O'Neil Smith"]);
  assert.deepEqual(fullNames("The Kettle was lost. In March Dave left. It was Monday Tuesday."), []);
  assert.deepEqual(fullNames("When Dave Marsh Then left."), ["Dave Marsh"]);
  assert.deepEqual(fullNames("the van was late"), []);
  assert.deepEqual(fullNames("On Monday Marsh left, and in March Dave came."), []);
  /* An acronym is not a name, and its last letter does not start one. */
  assert.deepEqual(fullNames("He told the BBC Dave Marsh was late."), ["Dave Marsh"]);
  assert.deepEqual(fullNames("He told the BBC News it was late."), []);
  /* One word of a name the script spells out elsewhere counts; a capitalised word it never spelled out does not. */
  assert.equal(nameIn("Then Marsh said it was fine.", new Set(["Dave", "Marsh"])), "Marsh");
  assert.equal(nameIn("Then Jones said it was fine.", new Set(["Dave", "Marsh"])), null);
  assert.equal(nameIn("Sam Jones and Marsh.", new Set(["Marsh"])), "Sam Jones");
});

test("the order: names someone, a claim resting on little, rewritten by you, then the rest in the film's order; each with its reason", () => {
  const f0 = film();
  const late = at("The van was late"), label = at("Next time"), books = at("The kettle was"), days = at("It took");
  const rules = [
    rule("claim", late, {}, 1),
    rule("claim", books, { receipt: { url: "https://example.com/a", says: "x", from: "A paper", standing: "attributed" } }, 2),
    rule("claim", days, { receipt: { url: "https://example.com/b", says: "x", from: "A paper", standing: "confirmed" } }, 3),
    rule("shot", label, { line: "Next time I label the boxes." }, 4),
  ];
  const f = film(rules);
  const q = reviewQueue(f, claimsOf(f, rules), rules, NONE);
  assert.deepEqual(q.left.map((l) => [l.tier, l.text, l.why]), [
    ["person", "Dave Marsh drove the van on Monday.", "It names Dave Marsh."],
    ["person", "Then Marsh said it was fine.", "It names Marsh."],
    ["receipt", "The van was late.", "It claims something, and nothing backs it."],
    ["receipt", "The kettle was in a box marked books.", "It claims something, and rests on someone saying so."],
    ["yours", "Next time I label the boxes.", "You rewrote this line."],
    ["rest", "It took eleven days to find the kettle.", ""],
  ]);
  assert.deepEqual(q.read, []);
  assert.equal(q.left[0]!.scene, "The move");
  assert.equal(q.left[1]!.sceneN, 2);
  assert.deepEqual(TIERS, ["person", "receipt", "yours", "changed", "rest"]);
  /* Secondary says so; a rule that is off or carries no line rewrote nothing; a line that both names and claims is read for the name. */
  const sec = [rule("claim", late, { receipt: { url: "", says: "x", from: "A book", standing: "secondary" } }, 1), { ...rule("shot", label, { line: "x" }, 2), on: false }, rule("shot", days, { device: "held" }, 3), rule("claim", at("Dave Marsh"), {}, 4)];
  const f2 = film(sec);
  const q2 = reviewQueue(f2, claimsOf(f2, sec), sec, NONE);
  assert.equal(q2.left.find((l) => l.text === "The van was late.")!.why, "It claims something, and its source is secondary only.");
  assert.deepEqual(q2.left.filter((l) => l.tier === "yours"), []);
  assert.equal(q2.left[0]!.why, "It names Dave Marsh.");
  assert.equal(f0.sections.length, 2);
});

test("read is read while the words stand; changed words come back, saying so, and keep the higher reason", () => {
  const f = film();
  const days = at("It took"), dave = at("Dave Marsh"), late = at("The van was late");
  const q = reviewQueue(f, [], [], new Map([[days.k, days.text], [dave.k, dave.text]]));
  assert.deepEqual(q.read.map((l) => l.text), [days.text, dave.text]);
  assert.equal(q.left.length, 4);
  assert.ok(!q.left.some((l) => l.text === days.text));
  const changed = reviewQueue(f, [], [], new Map([[late.k, "The van was on time."], [dave.k, "Dave drove."]]));
  assert.deepEqual(changed.read, []);
  assert.deepEqual(changed.left.map((l) => [l.tier, l.why]).slice(0, 3), [
    ["person", "It names Dave Marsh. It has changed since you read it."],
    ["person", "It names Marsh."],
    ["changed", "It has changed since you read it."],
  ]);
  assert.equal(changed.left[2]!.text, "The van was late.");
});

test("a shot with nothing said, or only music, is not a line", () => {
  const f = film();
  f.sections[0]!.blocks[0]!.sound = { ...f.sections[0]!.blocks[0]!.sound, mode: "music" as never };
  f.sections[0]!.blocks[2]!.sound = { ...f.sections[0]!.blocks[2]!.sound, text: "  " };
  assert.equal(reviewQueue(f, [], [], NONE).left.length, 4);
});

test("counted in lines and sittings of eighty", () => {
  assert.equal(SITTING_LINES, 80);
  const f = film();
  const all = new Map(refs(f).map((r) => [r.k, r.text]));
  assert.deepEqual(reviewSays(reviewQueue(f, [], [], NONE)), { count: "0 of 6 lines read", sittings: "6 lines left, about 1 sitting. 2 come first for a reason, said under each." });
  assert.deepEqual(reviewSays(reviewQueue(f, [], [], all)), { count: "6 of 6 lines read", sittings: "Every line is read as it now stands." });
  const one = film([], "The van was late.");
  assert.deepEqual(reviewSays(reviewQueue(one, [], [], NONE)), { count: "0 of 1 line read", sittings: "1 line left, about 1 sitting." });
  const named = film([], "Dave Marsh was late.");
  assert.equal(reviewSays(reviewQueue(named, [], [], NONE)).sittings, "1 line left, about 1 sitting. 1 comes first for a reason, said under each.");
  const line = (k: number) => ({ ref: { section: "s", i: k }, scene: "S", sceneN: 1, startS: k, text: `l${k}`, tier: "rest" as const, why: "" });
  const many = (k: number) => reviewSays({ left: Array.from({ length: k }, (_, i) => line(i)), read: [] }).sittings;
  assert.equal(many(80), "80 lines left, about 1 sitting.");
  assert.equal(many(81), "81 lines left, about 2 sittings.");
});

test("kept: the newest mark for a line is how it stands, with the words that were read; another film's marks are its own", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const a = { section: "s1", i: 0 }, b = { section: "s1", i: 1 };
  await markRead(db, "p1", a, "First words.", true, 1);
  await markRead(db, "p1", b, "Other line.", true, 2);
  await markRead(db, "p2", a, "Someone else's.", true, 3);
  assert.deepEqual([...(await readsOf(db, "p1"))], [["s1:0", "First words."], ["s1:1", "Other line."]]);
  await markRead(db, "p1", a, "Second words.", true, 4);
  await markRead(db, "p1", b, "Other line.", false, 5);
  assert.deepEqual([...(await readsOf(db, "p1"))], [["s1:0", "Second words."]]);
  /* Nothing was rewritten or deleted. */
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM film_reads WHERE project_id = 'p1'").get() as { n: number }).n, 4);
  /* Marks in the same millisecond stand in the order they were written. */
  for (let k = 0; k < 40; k++) await markRead(db, "p1", { section: "s9", i: 0 }, `words ${k}`, k % 2 === 1, 7);
  assert.equal((await readsOf(db, "p1")).get("s9:0"), "words 39");
  await markRead(db, "p1", b, "x".repeat(READ_MAX + 50), true, 6);
  assert.equal((await readsOf(db, "p1")).get("s1:1")!.length, READ_MAX);
});

test("on the page: the Script tab offers it with the count; the read-through lists this sitting under scene names, each line with its reason, its receipt and one button", () => {
  const f = film();
  const late = at("The van was late"), dave = at("Dave Marsh");
  const rules = [rule("claim", late, { receipt: { url: "https://example.com/a", says: "x", from: "A paper", standing: "attributed" } }, 1)];
  const f1 = film(rules);
  const claims = claimsOf(f1, rules);
  const q = reviewQueue(f1, claims, rules, new Map([[dave.k, dave.text]]));
  const script = scriptLens("p1", f1, q);
  assert.match(script, /<a data-read-through href="\/p\/p1\/film\?lens=script&amp;read=1#read"[^>]*>Read it through<span[^>]*>1 of 6 lines read<\/span><\/a>/);
  assert.doesNotMatch(scriptLens("p1", f), /data-read-through/);
  assert.equal(READ_THROUGH, "Read it through");
  const html = readLens("p1", q, claims);
  assert.match(html, /<span data-read-count[^>]*>1 of 6 lines read<\/span>/);
  assert.ok(html.includes("5 lines left, about 1 sitting. 2 come first for a reason, said under each."));
  /* The order on the page is the queue's, and a scene's name comes back when the queue returns to it. */
  const order = [...html.matchAll(/data-read-line="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order, [...q.left.map((l) => `${l.ref.section}:${l.ref.i}`), dave.k]);
  assert.deepEqual([...html.matchAll(/>(\d)\. (The move|The kitchen)</g)].map((m) => m[2]), ["The kitchen", "The move", "The kitchen"]);
  const row = (k: string) => html.slice(html.indexOf(`data-read-line="${k}"`)).split("</form>")[0]!;
  assert.match(row(late.k), /<div data-read-why[^>]*>It claims something, and rests on someone saying so\.<\/div>/);
  assert.ok(row(late.k).includes("Backed by A paper: Your source, not checked by Aldershot."));
  assert.match(row(late.k), /action="\/p\/p1\/film\/read"[\s\S]*name="at" value="[^"]+"><input type="hidden" name="said" value="The van was late\."><input type="hidden" name="read" value="1">\s*<button[^>]*>Read<\/button>/);
  /* A read line: under Read, with the way back and no reason. */
  assert.match(html, /<details data-read-done[^>]*><summary[^>]*>Read \(1\)<\/summary>/);
  assert.ok(html.indexOf("data-read-done") < html.indexOf(`data-read-line="${dave.k}"`));
  assert.match(row(dave.k), /name="read" value="0">\s*<button[^>]*>Not read<\/button>/);
  assert.doesNotMatch(row(dave.k), /data-read-why/);
  assert.doesNotMatch(readLens("p1", reviewQueue(f, [], [], NONE), []), /data-read-done/);
  /* A line's words are escaped where they are shown and where they are sent back. */
  const odd = film([], 'He said "no" <twice>.');
  const oh = readLens("p1", reviewQueue(odd, [], [], NONE), []);
  assert.ok(oh.includes('value="He said &quot;no&quot; &lt;twice&gt;."') && !oh.includes("<twice>"));
});

test("a long script shows one sitting and says how many come after", () => {
  const line = (k: number) => ({ ref: { section: "s", i: k }, scene: "S", sceneN: 1, startS: k, text: `Line ${k}.`, tier: "rest" as const, why: "" });
  const html = readLens("p1", { left: Array.from({ length: 83 }, (_, i) => line(i)), read: [] }, []);
  assert.equal([...html.matchAll(/data-read-line=/g)].length, 80);
  assert.ok(html.includes(">3 more after these.<"));
  assert.doesNotMatch(readLens("p1", { left: Array.from({ length: 80 }, (_, i) => line(i)), read: [] }, []), /more after/);
});

test("the route keeps what was on the page, only for a shot the film has, and the film page reads the marks on the Script tab alone", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  /* The button and the route it presses are the same address: one was moved without the other on 30 Dec 2026. */
  assert.match(readFileSync("src/ui/pages/film-lenses.ts", "utf8"), /<form method="post" action="\/p\/\$\{esc\(projectId\)\}\/film\/read"/);
  const route = index.slice(index.indexOf('app.post("/p/:id/film/read"'), index.indexOf('app.post("/p/:id/film/doubt"'));
  assert.ok(route.includes('const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);'));
  assert.ok(route.includes('if (ref && plan && text("said") && (await filmNow(c.env.DB, project.id, plan)).film.sections.some((s) => s.id === ref.section && ref.i < s.blocks.length)) await markRead(c.env.DB, project.id, ref, text("said"), text("read") !== "0");'));
  assert.ok(route.includes("return c.redirect(`/p/${project.id}/film?lens=script&read=1#read`, 303);"));
  assert.ok(index.includes('reads: lens === "script" ? await readsOf(c.env.DB, project.id) : undefined, reading: c.req.query("read") === "1",'));
  const page = readFileSync(join(import.meta.dirname, "..", "src", "ui", "pages", "film.ts"), "utf8");
  assert.ok(page.includes(": d.reading && d.reads ? readLens(d.projectId, reviewQueue(film, claims, d.rules, d.reads), claims, wide.read && unreadNames(reviewQueue(film, claims, d.rules, d.reads)) ? heldSays(unreadNames(reviewQueue(film, claims, d.rules, d.reads))) : null) : scriptLens(d.projectId, film, d.reads ? reviewQueue(film, claims, d.rules, d.reads) : undefined, [...voiceLints(film, new Set((d.takes ?? []).filter((t) => t.voice).map((t) => `${t.ref.section}:${t.ref.i}`))), ...scriptLints(film)], scriptWith)}"));
});
