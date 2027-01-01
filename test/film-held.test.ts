/**
 * READ EVERY LINE THAT NAMES SOMEONE BEFORE IT GOES OUT — a rule of a film.
 *
 * In the person's terms: switch it on under Rules (or say it), and the film
 * can't be rendered or taken as a package until each line that names
 * someone is read on the read-through. The export page says why where the
 * buttons were, with a way to the lines. Read them and it goes out; change
 * one and it is held again. Off, nothing is held.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { filmChecks, type ExportParts } from "../src/film-export.ts";
import { computeFilm } from "../src/film-plan.ts";
import { heldSays, reviewQueue, unreadNames } from "../src/film-review.ts";
import { heldBy, markRead } from "../src/film-review-store.ts";
import { scriptToPlan } from "../src/film-script.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { getWide, setWide, WIDE_DEFAULT, WIDE_RULES, WIDE_TEXT, wideAsk, wideSays } from "../src/film-wide.ts";
import { renderFilmExport } from "../src/ui/pages/film-export.ts";
import { readLens } from "../src/ui/pages/film-lenses.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const SCRIPT = "# One\n\nDave Marsh drove the van.\n\nThe van was late.\n\n# Two\n\nThen Marsh said it was fine.";

test("the rule: off by default, last under Rules, in words that say what it holds and how it is lifted; said in the conversation", () => {
  assert.equal(WIDE_DEFAULT.read, false);
  assert.equal(WIDE_RULES.at(-1), "read");
  assert.equal(WIDE_TEXT.read.name, "Read every line that names someone before it goes out");
  assert.equal(WIDE_TEXT.read.line, "For a video about a real person: it can’t be rendered or exported until you have read each line that names someone, on the Script tab’s read-through. A line that changes has to be read again. Off by default.");
  for (const t of ["I read every line about him before it goes out", "read each line first", "Nothing goes out unread"]) assert.deepEqual(wideAsk(t), { rule: "read", on: true }, t);
  for (const t of ["stop making me read every line", "don't make me read all the lines"]) assert.deepEqual(wideAsk(t), { rule: "read", on: false }, t);
  for (const t of ["read the script", "did I read every line?", "every line needs a picture"]) assert.notEqual(wideAsk(t)?.rule, "read", t);
  assert.equal(wideSays("read", true, false), "The video can’t be rendered or exported until every line that names someone is read. It’s a rule now, so you can switch it back under Rules.");
  assert.equal(wideSays("read", false, true), "The video goes out whether or not its lines are read. It was already that way.");
});

test("what holds it: the unread lines that name someone, and nothing else", () => {
  const f = computeFilm(scriptToPlan({ title: "t", script: SCRIPT }));
  const q = reviewQueue(f, [], [], new Map());
  assert.equal(unreadNames(q), 2);
  const late = f.sections[0]!.blocks[1]!;
  assert.equal(unreadNames(reviewQueue(f, [], [], new Map([[`${f.sections[0]!.id}:0`, "Dave Marsh drove the van."]]))), 1);
  assert.equal(unreadNames(reviewQueue(f, [], [], new Map([[`${f.sections[0]!.id}:1`, late.sound.text]]))), 2);
  assert.equal(heldSays(1), "1 line that names someone is still to read. This video can’t be rendered or exported until it is: that is a rule of this video, and it can be switched off under Rules.");
  assert.equal(heldSays(3), "3 lines that name someone are still to read. This video can’t be rendered or exported until they are: that is a rule of this video, and it can be switched off under Rules.");
});

test("kept: held only with the rule on, until each named line is read as it stands; a changed line holds it again", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "t", script: SCRIPT });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  assert.equal(await heldBy(db, id, await now()), 0, "off: nothing is held");
  await setWide(db, id, "read", true);
  assert.equal((await getWide(db, id)).read, true);
  const n = await now();
  assert.equal(await heldBy(db, id, n), 2);
  const [one, two] = n.film.sections;
  await markRead(db, id, { section: one!.id, i: 0 }, one!.blocks[0]!.sound.text, true);
  assert.equal(await heldBy(db, id, await now()), 1);
  /* Reading a line that names nobody lifts nothing. */
  await markRead(db, id, { section: one!.id, i: 1 }, one!.blocks[1]!.sound.text, true);
  assert.equal(await heldBy(db, id, await now()), 1);
  await markRead(db, id, { section: two!.id, i: 0 }, two!.blocks[0]!.sound.text, true);
  assert.equal(await heldBy(db, id, await now()), 0);
  /* The words read were other words: held again. And taking a read back holds it. */
  await markRead(db, id, { section: two!.id, i: 0 }, "Then Marsh said nothing.", true);
  assert.equal(await heldBy(db, id, await now()), 1);
  await markRead(db, id, { section: one!.id, i: 0 }, one!.blocks[0]!.sound.text, false);
  assert.equal(await heldBy(db, id, await now()), 2);
  await setWide(db, id, "read", false);
  assert.equal(await heldBy(db, id, await now()), 0);
});

test("before it goes out: the check comes first and stops it, with the way to the lines; read, it is fine; off, it isn't a check", () => {
  const f = computeFilm(scriptToPlan({ title: "t", script: SCRIPT }));
  const parts = (wide: ExportParts["wide"], unread?: number): ExportParts => ({ claims: [], wide, shots: [], unread });
  const held = filmChecks(f, parts({ ...WIDE_DEFAULT, read: true }, 2));
  assert.deepEqual(held[0], { name: "Read through", state: "stop", line: heldSays(2), fix: { label: "Read them", to: "read" } });
  assert.deepEqual(filmChecks(f, parts({ ...WIDE_DEFAULT, read: true }, 1))[0]!.fix, { label: "Read it", to: "read" });
  assert.deepEqual(filmChecks(f, parts({ ...WIDE_DEFAULT, read: true }, 0))[0], { name: "Read through", state: "ok", line: "Every line that names someone is read as it now stands.", fix: null });
  assert.ok(!filmChecks(f, parts({ ...WIDE_DEFAULT }, 2)).some((c) => c.name === "Read through"));
});

test("on the pages: the reason stands where Render and the package's links were, and on the read-through", () => {
  const f = computeFilm(scriptToPlan({ title: "t", script: SCRIPT }));
  const checks = filmChecks(f, { claims: [], wide: { ...WIDE_DEFAULT, read: true }, shots: [], unread: 2 });
  const files = [{ name: "script.md", what: "The script.", data: "x" }];
  const held = renderFilmExport({ projectId: "p1", title: "t", length: "1:00", checks, files, zipName: "t.zip", held: heldSays(2) });
  assert.equal([...held.matchAll(/data-held[^>]*>Held until the lines that name someone are read\.</g)].length, 2);
  assert.doesNotMatch(held, /action="\/p\/p1\/film\/render"/);
  assert.doesNotMatch(held, /href="\/p\/p1\/film\/export\//);
  assert.match(held, /<span data-content[^>]*>script\.md<\/span>/);
  assert.match(held, /<a href="\/p\/p1\/film\?lens=script&amp;read=1#read"[^>]*>Read them<\/a>/);
  assert.ok(held.includes(">One thing to fix before this goes out.<"));
  const free = renderFilmExport({ projectId: "p1", title: "t", length: "1:00", checks: [], files, zipName: "t.zip" });
  assert.match(free, /action="\/p\/p1\/film\/render"/);
  assert.match(free, /href="\/p\/p1\/film\/export\/t\.zip"/);
  assert.match(free, /href="\/p\/p1\/film\/export\/script\.md"/);
  assert.doesNotMatch(free, /data-held/);
  const q = reviewQueue(f, [], [], new Map());
  assert.match(readLens("p1", q, [], heldSays(2)), /<div data-held[^>]*>2 lines that name someone are still to read\./);
  assert.doesNotMatch(readLens("p1", q, []), /data-held/);
});

test("everything that sends a film out asks: the render, each file of the package, the weekly copy; the pages are told", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const render = index.slice(index.indexOf('app.post("/p/:id/film/render"'), index.indexOf('app.get("/p/:id/film/export/:name"'));
  assert.ok(render.indexOf("if (await heldBy(c.env.DB, project.id, await filmNow(c.env.DB, project.id, plan))) return back;") > 0);
  assert.ok(render.indexOf("if (await heldBy(") < render.indexOf("createRender("), "asked before a render is made");
  const file = index.slice(index.indexOf('app.get("/p/:id/film/export/:name"'));
  assert.ok(file.indexOf("if (x.held) return c.text(x.held, 409);") > 0 && file.indexOf("if (x.held) return c.text(x.held, 409);") < file.indexOf("zip(x.files)"));
  assert.ok(index.includes("const unread = await heldBy(c.env.DB, project.id, now);"));
  assert.ok(index.includes("held: unread ? heldSays(unread) : null, files: filmPackage("));
  assert.ok(index.includes("checks: filmChecks(x.film, x.parts), held: x.held, files: x.files,"));
  assert.ok(index.includes("if (kp && (await heldBy(env.DB, f.projectId, await filmNow(env.DB, f.projectId, kp)))) continue;"));
  const page = readFileSync(join(import.meta.dirname, "..", "src", "ui", "pages", "film.ts"), "utf8");
  assert.ok(page.includes("claims, wide.read && unreadNames(reviewQueue(film, claims, d.rules, d.reads)) ? heldSays(unreadNames(reviewQueue(film, claims, d.rules, d.reads))) : null)"));
});
