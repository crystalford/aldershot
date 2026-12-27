/**
 * PASTE A LINK — the canvas's, for a shot whose picture is something real:
 * "If you already know where one is, paste the link — it stays at its source."
 *
 * A link is a rule (invariant 1), read as a find for its shot
 * (src/film-crew.ts, linkFinds), so it waits for the person's eye like
 * anything that comes back. It is linked, never downloaded (invariant 9).
 * Nobody here has checked it, and everywhere it shows, it says so.
 */
import { countsOf, movesOf } from "../src/film-standing.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseSectionRule, PlanShapeError, type SectionRule } from "../src/film-plan.ts";
import { findFrom, linkFinds, newestFinds, readLink, withFinds, type Find } from "../src/film-crew.ts";
import { filmFrom, filmNow, getFilmPlan, getFilmRules, openSampleFilm, pasteLink, setFilmRule } from "../src/film-store.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { COMING, shotCard } from "../src/film-scenes.ts";
import { planSitting } from "../src/film-sitting.ts";
import { todoFor } from "../src/film-todo.ts";
import { playerShots } from "../src/film-player.ts";
import { renderLook } from "../src/ui/pages/look.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};
/* s5:0 is something real still wanted (Kepler's title page); s3:1 is a drawing. */
const WANTED = { section: "s5", i: 0 }, DRAWING = { section: "s3", i: 1 };

test("a link as typed: the address, and the moment if one is said", () => {
  assert.equal(readLink({ url: " ", when: "" }), null, "nothing typed is nothing");
  assert.deepEqual(readLink({ url: "https://archive.org/details/x" }), { link: { url: "https://archive.org/details/x" } });
  assert.deepEqual(readLink({ url: " https://a.b/c ", when: "2:13" }), { link: { url: "https://a.b/c", atS: 133 } });
  assert.deepEqual(readLink({ url: "https://a.b/c", when: "1:02:03" }), { link: { url: "https://a.b/c", atS: 3723 } });
  assert.deepEqual(readLink({ url: "https://a.b/c", when: "45" }), { link: { url: "https://a.b/c", atS: 45 } });
  /* A YouTube link carries its own moment. */
  assert.deepEqual(readLink({ url: "https://www.youtube.com/watch?v=abc&t=192s" }), { link: { url: "https://www.youtube.com/watch?v=abc&t=192s", atS: 192 } });
  assert.deepEqual(readLink({ url: "https://youtu.be/abc?t=1m5s" }), { link: { url: "https://youtu.be/abc?t=1m5s", atS: 65 } });
  assert.deepEqual(readLink({ url: "archive.org/x" }), { problem: "A link needs its web address, starting with http." });
  assert.deepEqual(readLink({ url: "javascript:alert(1)" }), { problem: "A link needs its web address, starting with http." });
  for (const when of ["2:75", "soon", "1:2:3:4", "-5"]) assert.deepEqual(readLink({ url: "https://a.b", when }), { problem: "Say the moment as minutes and seconds, like 2:13." }, when);
});

test("a link rule is closed like the rest", () => {
  const ok = parseSectionRule({ kind: "link", section: "s5", block: 0, link: { url: "https://a.b/c", atS: 0 } }, "r", true, 3);
  assert.deepEqual(ok.link, { url: "https://a.b/c", atS: 0 });
  for (const bad of [
    { kind: "link", section: "s5", block: 0 },
    { kind: "link", section: "s5", block: 0, link: { url: "ftp://a.b" } },
    { kind: "link", section: "s5", block: 0, link: { url: "https://a.b", atS: -1 } },
    { kind: "link", section: "s5", block: 0, link: { url: "https://a.b", atS: "1.5" } },
    { kind: "link", section: "s5", block: 0, link: { url: "https://a.b", file: "x.mp4" } },
    { kind: "link", section: "s5", link: { url: "https://a.b" } },
    { kind: "link", section: "s5", block: 0, link: { url: "https://a.b" }, picture: { kind: "found", what: "x" } },
  ]) assert.throws(() => parseSectionRule(bad, "r", true, 3), PlanShapeError, JSON.stringify(bad));
});

test("a link is a find for its shot, marked as yours; switched off, it is gone; the newest find holds", () => {
  const rule = (id: string, at: number, on = true): SectionRule => ({ id, on, kind: "link", section: "s5", block: 0, link: { url: `https://a.b/${id}`, atS: 12 }, at });
  const [f] = linkFinds([rule("l1", 10)]);
  assert.deepEqual(f, { ref: WANTED, ledgerId: "link:l1", at: 10, url: "https://a.b/l1", title: null, channel: null, quote: "", startS: 12, yours: true });
  assert.equal(findFrom(f), "Your link, not checked by Aldershot");
  assert.deepEqual(linkFinds([rule("l1", 10, false)]), []);
  const scout: Find = { ref: WANTED, ledgerId: "s1", at: 20, url: "https://y/watch?v=a", title: "Somnium", channel: "Archive", quote: "the dream", startS: 3 };
  assert.equal(findFrom(scout), "Somnium · Archive");
  assert.deepEqual(newestFinds([f, scout]).map((x) => x.ledgerId), ["s1"], "Scout came back after the link");
  assert.deepEqual(newestFinds([scout, linkFinds([rule("l2", 30)])[0]]).map((x) => x.ledgerId), ["link:l2"], "a link pasted after Scout's find");
  const other: Find = { ...scout, ref: { section: "s7", i: 1 }, ledgerId: "s2" };
  assert.equal(newestFinds([f, other]).length, 2, "one a shot, not one in all");
});

test("ACCEPTANCE: pasted, the shot waits for your eye with your link; the same link again writes nothing; switched off, it is as it was", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const count = () => (raw.prepare("SELECT COUNT(*) AS n FROM film_rules").get() as { n: number }).n;
  const shot = async () => { const now = await filmNow(db, id, plan); return { now, b: now.film.sections.find((s) => s.id === "s5")!.blocks[0] }; };

  let { now, b } = await shot();
  assert.equal(pictureNeed(b), "empty");
  assert.equal(todoFor(b, "s5:0", new Set(["s5:0"])), "looking", "while Scout is out for it");

  /* Only for something real: a drawing has nothing to link to. */
  assert.equal(await pasteLink(db, id, plan, DRAWING, { url: "https://a.b" }), 0);
  assert.equal(await pasteLink(db, id, plan, { section: "nope", i: 0 }, { url: "https://a.b" }), 0);
  assert.equal(count(), 0);

  assert.equal(await pasteLink(db, id, plan, WANTED, { url: "https://archive.org/details/somnium", atS: 40 }, 1000), 1);
  assert.equal(await pasteLink(db, id, plan, WANTED, { url: "https://archive.org/details/somnium", atS: 40 }, 1001), 0, "the same link again");
  assert.equal(count(), 1);
  const rules = await getFilmRules(db, id, plan.acts.length);
  assert.equal(rules[0].text, "“The man who wrote the dream”, shot 1: linked to https://archive.org/details/somnium.");

  ({ now, b } = await shot());
  assert.equal(b.picture.status, "found");
  assert.equal(pictureNeed(b), "coming", "the person chose it: nobody asks them to check it (decision 94)");
  assert.equal(todoFor(b, "s5:0", new Set()), "record", "the line over it is yours to record first — one thing a shot");
  assert.equal(todoFor({ ...b, sound: { ...b.sound, status: "rec" } }, "s5:0", new Set()), null, "and then there is nothing to do but wait for the footage");
  assert.equal(pictureNeed({ picture: { kind: "wanted", what: "x", status: "found" } }), "waiting", "a find of Scout's is still looked at first");
  assert.ok(!now.film.sections.flatMap((x) => x.blocks).some((x) => pictureNeed(x) === "waiting" && x.picture.yours), "and it isn't counted as something to check");
  assert.equal(countsOf(now.film, []).coming, 1);
  assert.ok(movesOf(countsOf(now.film, [])).every((m) => m.kind !== "fill" || !m.says.includes(String(countsOf(now.film, []).shots - countsOf(now.film, []).pictured - countsOf(now.film, []).waiting))), "nor as one to find a picture for");
  /* On its card and its page: the clip you chose, on its way; nothing to press about whether it is right. */
  const sec5 = now.film.sections.find((x) => x.id === "s5")!, onCard = shotCard(sec5, 0, new Set(), new Set());
  assert.equal(onCard.state, COMING);
  assert.ok(!onCard.acts.some((x) => "act" in x && (x.act === "use" || x.act === "another")));
  const shotPage = renderShot({ projectId: id, film: now.film, section: sec5, i: 0, drawings: [], edited: false, oldTake: false } as never);
  assert.ok(shotPage.includes('data-job="coming"') && shotPage.includes("The clip you chose isn’t here yet") && shotPage.includes("Or keep it as a link"));
  assert.ok(!planSitting({ ...now.film, sections: [sec5] } as never).some((x) => x.kind === "check" && x.ref?.section === "s5" && x.ref.i === 0), "and a sitting doesn't ask you to check it");
  /* Kept or sent back afterwards, it is no longer the link you are waiting on. */
  const after = filmFrom((await getFilmPlan(db, id))!, { rules: [...withFinds(rules, now.finds), { id: "z", on: true, kind: "picture", section: "s5", block: 0, status: "found", at: Date.now() + 9e9 } as never] });
  assert.equal(after.sections.find((x) => x.id === "s5")!.blocks[0].picture.yours, undefined);
  const mine = now.finds.find((f) => f.ref.section === "s5" && f.ref.i === 0)!;
  assert.equal(mine.yours, true);

  /* The walk-through says whose it is and that nobody checked it, and opens it at its moment. */
  const look = renderLook({ projectId: id, film: now.film, state: { scene: "s5", skip: [], kept: 0, again: 0, last: null }, undo: null, finds: now.finds });
  assert.ok(look.includes("You linked this for") && look.includes(">Your link<"), "said as yours");
  assert.ok(look.includes("Your link, not checked by Aldershot"));
  assert.match(look, /href="https:\/\/archive\.org\/details\/somnium"[^>]*>Open it at <span data-content>0:40<\/span>/);
  assert.doesNotMatch(look, /“”/, "no words, because nobody has read them");

  /* The player: a preview, and whose. */
  const sh = playerShots(now.film, { finds: now.finds }).find((x) => x.section === "s5" && x.shot === 1)!;
  assert.deepEqual([sh.label, sh.find?.source, sh.find?.atS], ["Your link, preview", "Your link, not checked by Aldershot", 40]);

  /* Switched off: as it was. Nothing deleted. */
  await setFilmRule(db, id, String(rules[0].id), false);
  ({ b } = await shot());
  assert.equal(pictureNeed(b), "empty");
  assert.equal(count(), 1);
});

test("the shot page: the box for something real, what it has now said first — and none on a drawing", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  await pasteLink(db, id, plan, WANTED, { url: "https://archive.org/details/somnium", atS: 40 });
  const now = await filmNow(db, id, plan);
  const s5 = now.film.sections.find((s) => s.id === "s5")!;
  const find = now.finds.find((f) => f.ref.section === "s5")!;
  const html = renderShot({ projectId: id, film: now.film, section: s5, i: 0, drawings: [], edited: false, oldTake: false, link: { find, linked: true } });
  assert.match(html, /<form id="link" method="post" action="\/p\/[^/]+\/film\/link"/);
  assert.ok(html.includes('name="at" value="s5:0"'));
  assert.ok(html.includes("If you already know where one is, paste the link — it stays at its source."));
  assert.ok(html.includes("Linked at its source. Look at it before you keep it."));
  assert.ok(html.includes("Your link, not checked by Aldershot"));
  assert.match(html, />Paste a link<\/button>/);
  for (const s of ["Paste a link", "If you already know where one is, paste the link — it stays at its source."]) assert.ok(studio.includes(s), s);
  const problem = renderShot({ projectId: id, film: now.film, section: s5, i: 0, drawings: [], edited: false, oldTake: false, link: { find: null, problem: "Say the moment as minutes and seconds, like 2:13." } });
  assert.ok(problem.includes('role="alert"') && problem.includes("like 2:13"));
  const s3 = now.film.sections.find((s) => s.id === "s3")!;
  assert.doesNotMatch(renderShot({ projectId: id, film: now.film, section: s3, i: 1, drawings: [], edited: false, oldTake: false, link: { find: null } }), /id="link"/, "a drawing has nothing to link to, whatever it is handed");
  /* What a link says can't break out of the page. */
  const evil: Find = { ...find, url: 'https://x/"><script>y</script>' };
  assert.doesNotMatch(renderShot({ projectId: id, film: now.film, section: s5, i: 0, drawings: [], edited: false, oldTake: false, link: { find: evil } }), /<script>y/);
});

test("pasting a link on a shot that isn't in the film, or on a drawn one, isn't said to have linked it", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const route = index.slice(index.indexOf('app.post("/p/:id/film/link"'), index.indexOf("\n});", index.indexOf('app.post("/p/:id/film/link"')));
  const missing = route.indexOf("if (!shot) return c.redirect(`/p/${project.id}/film`, 303);");
  const drawn = route.indexOf('if (!isReal(shot.picture.kind)) return back("");');
  const paste = route.indexOf("const pasted = await pasteLink(");
  const said = route.indexOf('return back("&linked=1");');
  assert.ok(missing > 0 && drawn > missing && paste > drawn && said > paste, "both refusals come before the paste, and 'linked' after it");
  assert.equal(route.split("&linked=1").length - 1, 1, "said in one place");
});
