/**
 * A FILM'S RECEIPTS FOR VIEWERS (src/film-receipts.ts) — the canvas's "a
 * receipts page viewers can open", on the cut's page (src/receipts.ts).
 *
 * Every shot in the film that is somebody else's, with the words Scout
 * checked or, for a link the maker pasted, that nobody checked it; every
 * claim with what stands behind it or that nothing does. Built from the film
 * as it stands each time it is read, and carrying nothing else.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { filmReceipts } from "../src/film-receipts.ts";
import { publishedReceipt, receiptsHtml } from "../src/receipts.ts";
import { filmFrom, getFilmPlan, openSampleFilm, pasteLink, sampleFilmPlan, setClaim } from "../src/film-store.ts";
import { claimsOf } from "../src/film-claims.ts";
import { playerShots } from "../src/film-player.ts";
import { setWide, WIDE_DEFAULT } from "../src/film-wide.ts";
import type { SectionRule } from "../src/film-plan.ts";
import type { Find } from "../src/film-crew.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const FIND: Find = { ref: { section: "s6", i: 0 }, ledgerId: "l1", at: 5, url: "https://www.youtube.com/watch?v=xyz", title: "Man in Space", channel: "Disney", quote: "the words <b>said</b>", startS: 72 };
const LINK: Find = { ref: { section: "s5", i: 0 }, ledgerId: "link:r9", at: 6, url: "javascript:alert(1)", title: null, channel: null, quote: "", startS: 40, yours: true };
const R = { url: "https://example.org/letter", says: "purely rear-view mirror", from: "McLuhan, a letter, 1977" };
const RULES: SectionRule[] = [
  { id: "c1", on: true, kind: "claim", section: "s3", block: 1, receipt: R, at: 60 },
  { id: "c2", on: true, kind: "claim", section: "s4", block: 0, at: 61 },
  { id: "c3", on: true, kind: "claim", section: "s6", block: 0, receipt: { url: FIND.url, says: FIND.quote, from: "Man in Space · Disney", find: "l1" }, at: 62 },
];

/* A find for a shot whose picture is a drawing: never on screen, so never on the page. */
const STRAY: Find = { ...FIND, ref: { section: "s3", i: 1 }, ledgerId: "l2", url: "https://example.org/stray" };
const page = () => {
  const plan = sampleFilmPlan();
  const film = filmFrom(plan, { rules: RULES, finds: [FIND, LINK, STRAY] });
  const shots = playerShots(film, { finds: [FIND, LINK, STRAY] }, { ...WIDE_DEFAULT, credits: true });
  return { film, shots, page: filmReceipts({ title: "NASA as a medium", claim: plan.claim, shots, finds: [FIND, LINK, STRAY], claims: claimsOf(film, RULES) }) };
};

test("someone else's shots: Scout's checked word for word, a pasted link checked by nobody, each with where to go and look", () => {
  const { page: p, shots } = page();
  assert.equal(p.receipts.length, shots.filter((s) => s.find).length);
  const scout = p.receipts.find((r) => r.url === FIND.url)!;
  assert.deepEqual(scout, { who: "Disney", quote: FIND.quote, at: "1:12", url: FIND.url, verify: "verified", says: "Checked word for word against the source." });
  const mine = p.receipts.find((r) => r.url === LINK.url)!;
  assert.deepEqual([mine.quote, mine.verify, mine.says, mine.at], ["", null, "Nobody checked this against the source.", "0:40"]);
  assert.equal(p.checked, 1);
  assert.ok(!p.receipts.some((r) => r.url === STRAY.url), "only what is on screen");
  assert.equal(p.receipts.length, 2);
  assert.deepEqual(p.pictures, [], "the maker's drawings aren't anybody's source");
});

test("the claims, each with what backs it or that nothing does — only while the film checks its facts", () => {
  const { page: p, film, shots } = page();
  assert.deepEqual(
    p.claims!.map((c) => [c.scene.length > 0, c.backing?.who ?? null, c.backing?.verify ?? null]),
    [[true, "McLuhan, a letter, 1977", null], [true, null, null], [true, "Man in Space · Disney", "verified"]],
  );
  assert.equal(p.claims![1].backing, null);
  assert.equal(p.claims![0].at, (() => { const s = Math.round(film.sections[2].blocks[1].startS); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; })());
  const off = filmReceipts({ title: "t", claim: null, shots, finds: [FIND], claims: [] });
  assert.equal("claims" in off, false);
});

test("the page: the claims said plainly, nothing unchecked passed off, nothing unsafe linked, the words escaped", () => {
  const html = receiptsHtml(page().page);
  assert.ok(html.includes("<h2>What each claim stands on</h2>"));
  assert.ok(html.includes("Nothing backs this."));
  assert.ok(html.includes("It makes 3 claims; 2 of 3 have something behind them."));
  assert.ok(html.includes("McLuhan, a letter, 1977. Nobody checked this against the source."));
  assert.ok(html.includes("Man in Space · Disney. Checked word for word against the source."));
  assert.ok(html.includes("the words &lt;b&gt;said&lt;/b&gt;") && !html.includes("<b>said</b>"));
  assert.ok(!html.includes("javascript:"), "a link that isn't http(s) is never an href");
  assert.ok(html.includes("No link was recorded for this one."));
  /* A pasted link has no words: no empty quote marks standing in for them. */
  assert.ok(!html.includes("<blockquote></blockquote>"));
  /* A claim's words and its source are somebody's text on a public page: escaped, and only http(s) linked. */
  const odd = receiptsHtml({ ...page().page, claims: [{ line: "a <script>x</script> line", at: "0:01", scene: "<i>s</i>", backing: { who: "<u>w</u>", quote: "q", at: "", url: "javascript:alert(1)", verify: null, says: "Nobody checked this against the source." } }] });
  assert.ok(!odd.includes("<script>x") && !odd.includes("<i>s</i>") && !odd.includes("<u>w</u>"));
  assert.ok(!odd.includes("javascript:") && odd.includes("No link was recorded for this one."));
  /* One claim, backed. */
  const one = receiptsHtml({ ...page().page, claims: [page().page.claims![0]] });
  assert.ok(one.includes("It makes 1 claim; it has something behind it."));
  const all = receiptsHtml({ ...page().page, claims: [page().page.claims![0], page().page.claims![2]] });
  assert.ok(all.includes("It makes 2 claims; every one has something behind them."));
});

test("ACCEPTANCE: published from a film, the page is the film's as it stands — a source added after publishing is on it", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  await setWide(db, id, "facts", true, 100);
  const plan = (await getFilmPlan(db, id))!;
  await setClaim(db, id, plan, { section: "s3", i: 1 }, { claim: true }, 1000);
  raw.prepare("INSERT INTO receipt_pages (project_id, user_id, token, published_at, revoked_at) VALUES (?,?,?,?,NULL)").run(id, "u1", "tok1", 1);

  const before = (await publishedReceipt(db, "tok1"))!;
  assert.equal(before.claims!.length, 1);
  assert.equal(before.claims![0].backing, null);
  assert.equal(before.receipts.length, 0);

  await setClaim(db, id, plan, { section: "s3", i: 1 }, { claim: true, receipt: R }, 2000);
  assert.equal(await pasteLink(db, id, plan, { section: "s5", i: 0 }, { url: "https://archive.org/details/somnium", atS: 40 }, 3000), 1);
  const after = (await publishedReceipt(db, "tok1"))!;
  assert.equal(after.claims![0].backing?.who, "McLuhan, a letter, 1977");
  assert.deepEqual(after.receipts.map((r) => [r.url, r.verify, r.at]), [["https://archive.org/details/somnium", null, "0:40"]]);
  assert.equal(after.title, (raw.prepare("SELECT title FROM v2_projects WHERE id=?").get(id) as { title: string }).title);

  /* Taken down: gone, the same as never there. */
  raw.prepare("UPDATE receipt_pages SET revoked_at=5 WHERE project_id=?").run(id);
  assert.equal(await publishedReceipt(db, "tok1"), null);
});
