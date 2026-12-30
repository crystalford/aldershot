/**
 * A GENERATED PICTURE IN A SHOT — the canvas's `gen` kind (doc 22, row 8),
 * stills, with the camera on them.
 *
 * In the person's terms: on a shot's page they choose "Generated still" and
 * say what it shows; the shot is a ghost until its picture is made; Fill, or
 * the shot's own Generate it, makes it — by the maker their account uses,
 * at a price said first, inside the month's limit when it is ours to pay
 * for; what comes back waits for their eye; it plays with a slow push in,
 * under a label that says it was made with AI, and over a line they marked
 * as a claim the label says it is a depiction; the export counts them and
 * lists each in a cue sheet; and the rendered film moves the same picture
 * the same way, with the label still on top.
 *
 * Underneath: nothing but a person's choice makes a shot generated; a
 * failure is a sentence on the shot's row and never the maker's own words;
 * a picture made for one kind of shot isn't the picture of another; and the
 * file is kept where only its owner can read it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PICTURES, parseFilmPlan } from "../src/film-plan.ts";
import { editShot, filmFrom, filmNow, getFilmPlan, openSampleFilm, sampleFilmPlan, SHOT_KINDS, setClaim, shotBack } from "../src/film-store.ts";
import { filmDrawings, pictureKey, pictureOf, pictureOffer, pictureSrc, runFilmDraw, startDrawings, type FilmDrawing, type GenDeps } from "../src/film-drawings.ts";
import { pictureNeed, planFill, whoFills } from "../src/film-needs.ts";
import { MADE_LABEL, playerShots, shotsNow, stillMove, type PlayShot } from "../src/film-player.ts";
import { DEPICTION_LABEL } from "../src/pictures.ts";
import { cloudflareCost, PictureError, type PictureMade } from "../src/picture-makers.ts";
import { NO_MAKER, type PictureMaker } from "../src/maker-keys.ts";
import { CHARGE_MULTIPLE, LIMITED_JOBS } from "../src/spend.ts";
import { computeCost, PRICES } from "../src/usage.ts";
import { ownsByPrefix } from "../src/media-auth.ts";
import { filmRenderPlan, frameParts, pictureUri, pushText, PUSH_FPS, shotFrame } from "../src/film-render.ts";
import { filmChecks, filmPackage } from "../src/film-export.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import { renderShot, WAY_TEXT } from "../src/ui/pages/film-shot.ts";
import { renderFill } from "../src/ui/pages/fill.ts";
import { renderLook } from "../src/ui/pages/look.ts";
import { renderNow, playerScript } from "../src/ui/pages/film-player.ts";
import { sceneView } from "../src/film-scenes.ts";
import { readLook } from "../src/film-look.ts";
import type { Env } from "../src/env.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");

/** A JPEG by its first bytes, which is all anything here reads of it. */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);

/** Storage, as a Map that remembers what each object is. */
function media() {
  const objects = new Map<string, { bytes: Uint8Array; type: string }>();
  return {
    objects,
    async put(key: string, bytes: Uint8Array, o?: { httpMetadata?: { contentType?: string } }) { objects.set(key, { bytes, type: o?.httpMetadata?.contentType ?? "" }); },
    async get(key: string) {
      const o = objects.get(key);
      return o ? { httpMetadata: { contentType: o.type }, arrayBuffer: async () => o.bytes.buffer.slice(o.bytes.byteOffset, o.bytes.byteOffset + o.bytes.byteLength) } : null;
    },
  };
}

const OURS: PictureMaker = { maker: "cloudflare", says: "FLUX.2 [dev], which comes with your plan." };
const THEIRS: PictureMaker = { maker: "openai", key: "sk-their-own-key", says: "OpenAI GPT Image 2.6, on your key." };
const made = (maker: "cloudflare" | "openai", cost: number | null): PictureMade => ({ bytes: JPEG, mime: "image/jpeg", maker, model: maker === "cloudflare" ? "@cf/black-forest-labs/flux-2-dev" : "gpt-image-2.6-flare", paidBy: maker === "cloudflare" ? "us" : "user", costUsd: cost });

/** A film with shots chosen to be generated: s3:1 (a line of yours), s5:1 (under a breath) and s4:2. */
async function film(refs: Array<{ section: string; i: number }> = [{ section: "s3", i: 1 }]) {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, plan) VALUES ('u1', 'a@example.com', 'creator')").run();
  const id = await openSampleFilm(db, "u1");
  let t = 1000;
  for (const r of refs) await editShot(db, id, (await getFilmPlan(db, id))!, r, { kind: "gen", what: `A lighthouse at dusk ${r.section}` }, (t += 10));
  const M = media();
  const env = { DB: db, MEDIA: M } as unknown as Pick<Env, "DB"> & Partial<Env>;
  const state = async () => {
    const plan = (await getFilmPlan(db, id))!;
    return { plan, now: await filmNow(db, id, plan) };
  };
  return { raw, db, id, env, M, state };
}
const blockAt = (f: { sections: Array<{ id: string; blocks: unknown[] }> }, r: { section: string; i: number }) => f.sections.find((s) => s.id === r.section)!.blocks[r.i] as ReturnType<typeof filmFrom>["sections"][number]["blocks"][number];
const S31 = { section: "s3", i: 1 };

/** Send the crew for these shots and run the job with a stand-in maker. */
async function run(f: Awaited<ReturnType<typeof film>>, refs: Array<{ section: string; i: number }>, deps: GenDeps) {
  const { now } = await f.state();
  const ids = await startDrawings(f.db, f.id, refs, Date.now());
  const out = await runFilmDraw(f.env, "u1", f.id, ids, now.film, async () => { throw new Error("Sketch is never asked to draw a generated shot"); }, deps);
  return { ids, out };
}

// ── choosing it ────────────────────────────────────────────────────────

test("ACCEPTANCE: a person chooses Generated still on the shot's page, and the shot is a ghost for a picture maker until it is made", async () => {
  assert.ok((PICTURES as readonly string[]).includes("gen") && (SHOT_KINDS as readonly string[]).includes("gen"));
  /* The way, in the canvas's words (its "gstill"). */
  assert.deepEqual(WAY_TEXT.gen, { name: "Generated still", line: "One picture, drawn or painted, moving gently." });
  assert.ok(studio.includes('name: "Generated still",    line: "One picture, drawn or painted, moving gently."'));

  const f = await film();
  const { plan, now } = await f.state();
  const b = blockAt(now.film, S31);
  assert.deepEqual([b.picture.kind, b.picture.what, b.picture.status], ["gen", "A lighthouse at dusk s3", "ghost"]);
  assert.equal(pictureNeed(b), "empty");
  assert.equal(whoFills(b), "gen");
  const P = planFill(now.film, null, now.busy);
  assert.deepEqual(P.gen, [S31]);
  assert.ok(!P.draw.some((r) => r.section === "s3" && r.i === 1), "it is not Sketch's to draw");
  /* It plays as a ghost, described and not made. */
  const sh = shotsNow(now).find((s) => s.section === "s3" && s.shot === 2)!;
  assert.deepEqual([sh.bare, sh.label.startsWith("No picture yet"), sh.image, sh.faint], [true, true, null, false]);
  /* The scene card offers it in the canvas's words. */
  assert.ok(studio.includes('gen:    { name: "Generate it", who: "sketch", line: "Drawn style, never photoreal, and labelled as generated wherever it plays."'));
  /* Nothing but the person's rule made it so: the stored plan still says a drawing. */
  assert.equal(blockAt(parseFilmPlan(JSON.parse((f.raw.prepare("SELECT plan FROM film_plans WHERE project_id = ?").get(f.id) as { plan: string }).plan)), S31).picture.kind, "sketch");
  assert.equal(plan.sections.find((s) => s.id === "s3")!.blocks[1].picture.kind, "gen");
});

// ── making it ──────────────────────────────────────────────────────────

test("ACCEPTANCE: ours makes it, it is kept under the person's own prefix, counted against the limit, and waits for their eye under its label", async () => {
  const f = await film();
  const asked: Array<{ maker: string; what: string; key?: string }> = [];
  const { ids, out } = await run(f, [S31], { makerFor: async () => OURS, make: async (_e, maker, what, o) => { asked.push({ maker, what, key: o.key }); return made("cloudflare", 0.0232); } });
  assert.deepEqual(out, { drawn: 1, failed: 0 });
  assert.deepEqual(asked, [{ maker: "cloudflare", what: "A lighthouse at dusk s3", key: undefined }], "told what the shot shows, and no key of anyone's");

  /* Kept: the bytes, as what they are, where only u1 can read them. */
  const key = pictureKey("u1", f.id, ids[0], "image/jpeg");
  assert.equal(key, `u/u1/films/${f.id}/pictures/${ids[0]}.jpg`);
  assert.deepEqual([...f.M.objects.keys()], [key]);
  assert.equal(f.M.objects.get(key)!.type, "image/jpeg");
  assert.equal(f.M.objects.get(key)!.bytes, JPEG);
  assert.ok(ownsByPrefix("u1", key) && !ownsByPrefix("u2", key));

  /* The row: done, a picture, with who made it. */
  const rows = await filmDrawings(f.db, f.id);
  assert.deepEqual(rows.map((d) => [d.state, d.drawing, d.picture]), [["done", null, { key, mime: "image/jpeg", maker: "cloudflare", model: "@cf/black-forest-labs/flux-2-dev", look: "drawn" }]]);

  /* Metered as a picture, in the maker's dollars — which is what the limit counts, times three. */
  const use = f.raw.prepare("SELECT job_type, cost_usd, outcome FROM usage_events").all() as Array<{ job_type: string; cost_usd: number; outcome: string }>;
  assert.deepEqual(use.map((u) => [u.job_type, u.outcome]), [["picture", "found"]]);
  assert.ok(Math.abs(use[0].cost_usd - 0.0232) < 1e-6, "its cost in dollars, and a little for keeping it");
  assert.ok((LIMITED_JOBS as readonly string[]).includes("picture"));

  /* Back, waiting for your eye; it plays as the picture, labelled. */
  const { now } = await f.state();
  assert.equal(pictureNeed(blockAt(now.film, S31)), "waiting");
  const sh = shotsNow(now).find((s) => s.section === "s3" && s.shot === 2)!;
  assert.deepEqual([sh.look, sh.label, sh.image, sh.faint, sh.made], ["picture", MADE_LABEL, `/media/${key}`, false, { maker: "cloudflare", model: "@cf/black-forest-labs/flux-2-dev" }]);
  assert.equal(MADE_LABEL, "Made with AI");
  assert.ok(studio.includes('"Depiction · made with AI" : "Made with AI"'), "the canvas's two labels");
});

test("usage: a cost stated in dollars is added to what the meters come to, and never less than nothing", () => {
  assert.equal(computeCost({ user_id: "u", job_type: "picture", usd: 0.5 }, PRICES), 0.5);
  assert.equal(computeCost({ user_id: "u", job_type: "picture" }, PRICES), 0);
  assert.equal(computeCost({ user_id: "u", job_type: "picture", usd: -3 }, PRICES), 0);
  assert.equal(computeCost({ user_id: "u", job_type: "picture", usd: Number.NaN }, PRICES), 0);
});

test("ACCEPTANCE: the limit is checked before each of ours, so a Fill stops at the picture that reaches it", async () => {
  const refs = [S31, { section: "s4", i: 2 }, { section: "s5", i: 1 }];
  const f = await film(refs);
  /* Each costs $1 to run, $3 against the limit; a $5 limit has room for two. */
  f.raw.prepare("UPDATE v2_users SET gen_limit_usd = 5 WHERE id = 'u1'").run();
  let calls = 0;
  const { out } = await run(f, refs, { makerFor: async () => OURS, make: async () => { calls += 1; return made("cloudflare", 1); } });
  assert.equal(calls, 2, "the third was never asked for");
  assert.deepEqual(out, { drawn: 2, failed: 1 });
  const rows = await filmDrawings(f.db, f.id);
  assert.deepEqual(rows.map((d) => d.state), ["done", "done", "failed"]);
  assert.match(rows[2].why!, /^Generated pictures and voices have come to \$6\.00 this month, which is your limit\./);
  assert.equal(f.M.objects.size, 2);
});

test("ACCEPTANCE: on the person's own key it costs us nothing, isn't held to our limit, and the key goes to the maker and nowhere else", async () => {
  const f = await film();
  f.raw.prepare("UPDATE v2_users SET gen_limit_usd = 0 WHERE id = 'u1'").run();
  let got: string | undefined;
  const { out } = await run(f, [S31], { makerFor: async () => THEIRS, make: async (_e, _m, _w, o) => { got = o.key; return made("openai", 0.2); } });
  assert.deepEqual(out, { drawn: 1, failed: 0 });
  assert.equal(got, "sk-their-own-key");
  const use = f.raw.prepare("SELECT job_type, cost_usd FROM usage_events").all() as Array<{ job_type: string; cost_usd: number }>;
  assert.equal(use.length, 1);
  assert.ok(use[0].cost_usd < 0.0001, "the maker's price is theirs, not ours");
  /* The key is in no row and no stored object. */
  const dump = JSON.stringify([f.raw.prepare("SELECT * FROM film_drawings").all(), f.raw.prepare("SELECT * FROM usage_events").all(), [...f.M.objects.keys()]]);
  assert.ok(!dump.includes("sk-their-own-key"));
  assert.equal((await filmDrawings(f.db, f.id))[0].picture!.maker, "openai");
});

test("nothing fails quietly: no maker, a refusal, a maker that breaks, and storage that won't take it are each a sentence on the shot's row", async () => {
  /* Nobody makes them for this account: the two ways to get one, and nothing asked for or metered. */
  let f = await film();
  let calls = 0;
  let r = await run(f, [S31], { makerFor: async () => ({ maker: null, says: NO_MAKER }), make: async () => { calls += 1; return made("cloudflare", 1); } });
  assert.deepEqual([r.out, calls], [{ drawn: 0, failed: 1 }, 0]);
  assert.equal((await filmDrawings(f.db, f.id))[0].why, NO_MAKER);
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM usage_events").get() as { n: number }).n, 0);

  /* The maker refuses: its sentence, as picture-makers wrote it. */
  f = await film();
  r = await run(f, [S31], { makerFor: async () => THEIRS, make: async () => { throw new PictureError("OpenAI wouldn’t make that picture."); } });
  assert.equal((await filmDrawings(f.db, f.id))[0].why, "OpenAI wouldn’t make that picture.");
  assert.deepEqual((f.raw.prepare("SELECT job_type, outcome, cost_usd FROM usage_events").all() as unknown[]).map((u) => Object.values(u as object)), [["picture", "failed", 0]]);

  /* Anything else a maker throws can quote the key it was sent: none of it reaches the row. */
  f = await film();
  r = await run(f, [S31], { makerFor: async () => THEIRS, make: async () => { throw new Error("401 Incorrect API key provided: sk-their-own-key"); } });
  const why = (await filmDrawings(f.db, f.id))[0].why!;
  assert.equal(why, "The picture couldn’t be made. Try again in a minute.");
  assert.ok(!JSON.stringify(f.raw.prepare("SELECT * FROM film_drawings").all()).includes("sk-their"));

  /* Made, and storage won't take it: said, and still paid for. */
  f = await film();
  f.M.put = async () => { throw new Error("R2 is down"); };
  r = await run(f, [S31], { makerFor: async () => OURS, make: async () => made("cloudflare", 0.0232) });
  assert.deepEqual(r.out, { drawn: 0, failed: 1 });
  assert.equal((await filmDrawings(f.db, f.id))[0].why, "The picture was made, and couldn’t be kept. Make it again.");
  assert.equal((f.raw.prepare("SELECT outcome FROM usage_events").get() as { outcome: string }).outcome, "found");
  /* The shot is still a ghost, and the film page is told why. */
  const { now } = await f.state();
  assert.equal(pictureNeed(blockAt(now.film, S31)), "empty");
  assert.deepEqual(now.drawFailed.map((x) => [x.ref, x.why]), [[S31, "The picture was made, and couldn’t be kept. Make it again."]]);
});

test("what one would take, said before anything is made: who makes it, whether it can be, and the price", async () => {
  const f = await film();
  const env = f.env as Env;
  /* No paid plan and no key: the two ways to get one. */
  assert.deepEqual(await pictureOffer(env, "u1", "free"), { can: false, says: NO_MAKER, price: "", eachUsd: 0, leftUsd: 0 });
  /* A paid plan: ours, at what the limit counts — its running cost times three — and where the limit stands. */
  const ours = await pictureOffer(env, "u1", "creator");
  const each = cloudflareCost() * CHARGE_MULTIPLE;
  assert.deepEqual(ours, { can: true, says: "FLUX.2 [dev], which comes with your plan. $0.00 of your $50.00 limit this month.", price: `$${each.toFixed(2)} each`, eachUsd: each, leftUsd: 50 });
  assert.equal(ours.price, "$0.07 each");
  /* At the limit: the limit's own sentence, and none can be made. */
  f.raw.prepare("UPDATE v2_users SET gen_limit_usd = 0 WHERE id = 'u1'").run();
  const full = await pictureOffer(env, "u1", "creator");
  assert.deepEqual([full.can, full.price], [false, ""]);
  assert.match(full.says, /^Your monthly limit is set to nothing/);
});

// ── a picture is for the shot it was made for ──────────────────────────

test("a picture made while a shot was generated is not its drawing once the shot is put back, and the other way round", async () => {
  const f = await film();
  await run(f, [S31], { makerFor: async () => OURS, make: async () => made("cloudflare", 0.01) });
  let s = await f.state();
  assert.equal(pictureNeed(blockAt(s.now.film, S31)), "waiting");
  /* Put back as planned: a drawing again, and the picture isn't one. */
  await shotBack(f.db, f.id, S31, "all", s.plan.acts.length);
  s = await f.state();
  const b = blockAt(s.now.film, S31);
  assert.deepEqual([b.picture.kind, pictureNeed(b)], ["sketch", "empty"]);
  const sh = shotsNow(s.now).find((x) => x.section === "s3" && x.shot === 2)!;
  assert.deepEqual([sh.bare, sh.image], [true, null]);
  /* And a drawing is never a generated shot's picture. */
  const drawing: FilmDrawing = { id: "d1", ref: S31, state: "done", drawing: { design: "quote", words: { text: "t", who: "w" } }, why: null, at: 5 };
  assert.equal(pictureOf([drawing], S31), null);
  /* Nor is the picture on a row that didn't finish, or another shot's. */
  const pic = { key: "u/u1/films/p/pictures/x.jpg", mime: "image/jpeg", maker: "cloudflare", model: "m" };
  assert.equal(pictureOf([{ ...drawing, drawing: null, picture: pic, state: "failed" }], S31), null);
  assert.equal(pictureOf([{ ...drawing, drawing: null, picture: pic, ref: { section: "s3", i: 2 } }], S31), null);
  assert.deepEqual(pictureOf([{ ...drawing, drawing: null, picture: pic }], S31), pic);
  const g = await film();
  const gs = await g.state();
  const withDrawing = filmFrom(gs.plan, { rules: gs.now.rules, drawings: [{ ...drawing, at: Date.now() + 1000 }] });
  assert.equal(pictureNeed(blockAt(withDrawing, S31)), "empty", "a drawing doesn't fill a generated shot");
});

// ── the label ──────────────────────────────────────────────────────────

test("ACCEPTANCE: over a line marked as a claim it is a depiction and says so, wherever the film's shots are asked for", async () => {
  const f = await film([S31, { section: "s5", i: 1 }]);
  await run(f, [S31, { section: "s5", i: 1 }], { makerFor: async () => OURS, make: async () => made("cloudflare", 0.01) });
  let s = await f.state();
  const label = (now: typeof s.now, section: string, i: number) => shotsNow(now).find((x) => x.section === section && x.shot === i + 1)!.label;
  assert.equal(label(s.now, "s3", 1), "Made with AI");
  await setClaim(f.db, f.id, s.plan, S31, { claim: true, receipt: null });
  s = await f.state();
  assert.equal(label(s.now, "s3", 1), "Depiction · made with AI");
  assert.equal(DEPICTION_LABEL, "Depiction · made with AI");
  /* Marked as a claim is marked, whether or not the film is checking its facts just now. */
  assert.equal(s.now.wide.facts, false);
  /* A shot with no words makes no claim: s5:1 is under a breath, and stays plain even if something names it as one. */
  assert.equal(label(s.now, "s5", 1), "Made with AI");
  assert.equal(playerShots(s.now.film, { drawings: s.now.drawings, claimed: new Set(["s5:1", "s3:1"]) }).find((x) => x.section === "s5" && x.shot === 2)!.label, "Made with AI");
  assert.equal(playerShots(s.now.film, { drawings: s.now.drawings, claimed: new Set(["s5:1", "s3:1"]) }).find((x) => x.section === "s3" && x.shot === 2)!.label, "Depiction · made with AI");
  /* Asked for without the claims, the plain label is what comes back — which is why pages ask through shotsNow. */
  assert.equal(playerShots(s.now.film, { drawings: s.now.drawings }).find((x) => x.section === "s3" && x.shot === 2)!.label, "Made with AI");
  for (const file of ["index.ts", "film-render.ts", "film-receipts.ts", "ui/pages/film.ts"]) {
    const src = readFileSync(join(import.meta.dirname, "..", "src", file), "utf8");
    assert.ok(!/playerShots\(/.test(src), `${file} asks for the film's shots through shotsNow`);
    assert.ok(/shotsNow\(/.test(src), file);
  }
});

// ── the camera on the still ────────────────────────────────────────────

test("the camera on a still: the canvas's slow push — a tenth closer by the shot's end, at an even pace", () => {
  /* The canvas's `moveTf`, for its default move "in". Its other moves are in test/film-camera.test.ts. */
  assert.ok(studio.includes('u = Math.max(0, Math.min(1, lt / Math.max(1, dur)))'));
  assert.ok(studio.includes('"scale(" + (1 + 0.1 * u).toFixed(3) + ")"'));
  const k = (lt: number, d: number) => stillMove("in", 0.5, 0.5, lt, d);
  assert.deepEqual(k(0, 6), { k: 1, x: 0, y: 0 });
  assert.ok(Math.abs(k(6, 6).k - 1.1) < 1e-9);
  assert.ok(Math.abs(k(3, 6).k - 1.05) < 1e-9, "even: halfway in at halfway through");
  assert.equal(k(-2, 6).k, 1);
  assert.ok(Math.abs(k(99, 6).k - 1.1) < 1e-9, "it stops at the shot's end");
  /* A shot under a second is treated as a second, as the canvas does. */
  assert.ok(Math.abs(k(0.5, 0.5).k - 1.05) < 1e-9);
  /* The page is sent the function itself, and moves the picture by it. */
  const script = playerScript();
  assert.ok(script.includes(`const stillMove = ${stillMove.toString()};`));
  assert.ok(script.includes('m = stillMove(c.move, c.x, c.y, lt, sh.dur);'));
  assert.ok(script.includes('el.img.style.transform = sh.kinetic ? "" : "translate(" + (m.x * 100).toFixed(3) + "%," + (m.y * 100).toFixed(3) + "%) scale(" + m.k.toFixed(4) + ")";'));
});

const PIC: PlayShot = {
  section: "s3", sceneTitle: "One", sceneN: 3, shot: 2, shots: 3, startS: 20, dur: 6, look: "picture", what: "A lighthouse at dusk", label: MADE_LABEL, faint: false, drawing: null,
  image: "/media/u/u1/films/p/pictures/x.jpg", made: { maker: "cloudflare", model: "@cf/black-forest-labs/flux-2-dev" }, camera: { move: "in", x: 0.5, y: 0.5 }, find: null, tin: "cut", credit: null, by: null, captions: false, kinetic: false,
  sound: { mode: "vo", says: "Your voice, not recorded yet", text: "A line.", take: null },
};
const URI = "data:image/jpeg;base64,/9j/4AAQ";
const PICS = { [PIC.image!]: URI };

test("the player: the picture is on the page from the media route, under its label on a dark plate", () => {
  const html = renderNow("p1", [PIC], 6);
  assert.match(html, /<img class="now-img" alt="" src="\/media\/u\/u1\/films\/p\/pictures\/x\.jpg"/);
  assert.match(html, /class="now-label"[^>]*background:rgba\(0,0,0,0\.6\)[^>]*>Made with AI</);
  /* A shot that isn't one has the element, hidden, with nothing to fetch. */
  assert.match(renderNow("p1", [{ ...PIC, look: "framed", image: null }], 6), /<img class="now-img" alt="" hidden/);
});

test("ACCEPTANCE: the render draws the picture itself, moves it as the player does, and keeps the label still on top", () => {
  const parts = frameParts(PIC, PICS);
  assert.equal(parts.push, true);
  /* The frame comes in two halves around the picture's transform: where the camera has it. */
  assert.ok(parts.prefix.endsWith(`<image href="${URI}" x="0" y="0" width="960" height="540" preserveAspectRatio="xMidYMid slice" transform="`));
  assert.ok(parts.suffix.startsWith("\"/>"));
  /* The label is after the picture, outside what moves, on its plate. */
  assert.match(parts.suffix, /<rect x="24" y="22" width="\d+" height="32" rx="6" fill="rgba\(0,0,0,0\.6\)"\/><text x="36" y="44"[^>]*fill="#ECECF1">Made with AI<\/text>/);
  assert.ok(!parts.prefix.includes(">Made with AI<"));
  /* Held still, it is the picture as the shot opens on it. */
  assert.equal(pushText(PIC.camera!, 0, 6), "translate(480.000 270.000) scale(1.0000) translate(-480 -270)");
  assert.equal(shotFrame(PIC, PICS), parts.prefix + pushText(PIC.camera!, 0, 6) + parts.suffix);

  const plan = filmRenderPlan([PIC, { ...PIC, shot: 3, startS: 26, look: "framed", image: null, made: null, label: "Wanted, 6 seconds" }], PICS);
  assert.deepEqual(plan.cuts[0].push, { prefix: parts.prefix, suffix: parts.suffix, dur: 6, move: "in", x: 0.5, y: 0.5 });
  assert.equal(plan.cuts[1].push, undefined, "only a generated picture is pushed");
  assert.equal(plan.cuts[0].motion, undefined);
  assert.equal(plan.pushFps, PUSH_FPS);
  assert.equal(PUSH_FPS, 30, "every frame of the file");
  /* The camera's source runs with nothing in scope but the bundler's pass-through, and answers as the player's does. */
  const fn = new Function("__name", `return (${plan.push})`)((x: unknown) => x) as (m: { dur: number }, lt: number) => string;
  for (const lt of [0, 1.5, 3, 6]) assert.equal(fn(plan.cuts[0].push!, lt), pushText(PIC.camera!, lt, 6));
  assert.equal(fn(plan.cuts[0].push!, 6), "translate(480.000 270.000) scale(1.1000) translate(-480 -270)");
  /* The encoder takes it the way it is sent: called with the cut and the moment, its answer set between the halves. */
  const enc = readFileSync(join(import.meta.dirname, "..", "container", "render.mjs"), "utf8");
  assert.ok(enc.includes('pushFn = new Function("__name", "return (" + plan.push + ")")((f) => f);'));
  assert.ok(enc.includes("(lt) => String(pushFn(m, lt))"));
  assert.ok(enc.includes("m.prefix + between(k / fps) + m.suffix"));
  /* A film with none sends no camera. */
  assert.equal("push" in filmRenderPlan([{ ...PIC, look: "framed", image: null }]), false);
  /* Words that move push the whole picture themselves: the still is held under them. */
  assert.equal(filmRenderPlan([{ ...PIC, kinetic: true }], PICS).cuts[0].push, undefined);
  /* A depiction says so in the file. */
  assert.match(shotFrame({ ...PIC, label: DEPICTION_LABEL }, PICS), />Depiction · made with AI<\/text>/);
  /* Without its bytes there is no picture to draw, and nothing pretends there is: what it shows, in words, still under its label. */
  const bare = frameParts(PIC, {});
  assert.deepEqual([bare.push, bare.prefix.includes("<image"), bare.prefix.includes("A lighthouse at dusk"), bare.prefix.includes("Made with AI")], [false, false, true, true]);
});

test("the render reads a picture from storage as a data URI, and says when it can't", async () => {
  const M = media();
  await M.put("u/u1/films/p/pictures/x.jpg", JPEG, { httpMetadata: { contentType: "image/jpeg" } });
  await M.put("u/u1/films/p/pictures/y.bin", JPEG, { httpMetadata: { contentType: "application/octet-stream" } });
  const env = { MEDIA: M } as unknown as Pick<Env, "MEDIA">;
  assert.equal(await pictureUri(env, "/media/u/u1/films/p/pictures/x.jpg"), `data:image/jpeg;base64,${Buffer.from(JPEG).toString("base64")}`);
  assert.equal(await pictureUri(env, "/media/u/u1/films/p/pictures/gone.jpg"), null);
  assert.equal(await pictureUri(env, "/media/u/u1/films/p/pictures/y.bin"), null, "only a picture is set into a frame");
  /* The job stops rather than render a film without its picture. */
  const src = readFileSync(join(import.meta.dirname, "..", "src", "film-render.ts"), "utf8");
  assert.match(src, /if \(!uri\) return \{ problem: "Couldn't read one of the film's pictures\." \};/);
});

// ── going out ──────────────────────────────────────────────────────────

test("before it goes out: generated pictures are counted, a depiction is named, and each is a row of the cue sheet", () => {
  const plan = { claims: [], wide: WIDE_DEFAULT };
  const f = filmFrom(sampleFilmPlan());
  const one: PlayShot = { ...PIC, what: "A lighthouse, at \"dusk\"", startS: 0 };
  const line = (shots: PlayShot[]) => filmChecks(f, { ...plan, shots }).find((c) => c.name === "Generated pictures")!;
  assert.deepEqual([line([one]).state, line([one]).line], ["ok", "1 generated, each labelled on screen and in the cue sheet."]);
  assert.equal(line([one, { ...one, label: DEPICTION_LABEL }]).line, "2 generated, each labelled on screen and in the cue sheet. 1 sits over a claim, labelled “Depiction”. A depiction backs nothing: the claim still stands on its own receipt.");
  assert.equal(line([{ ...one, look: "ghost", image: null }]).line, "Nothing generated, so nothing to label.");
  /* It is the canvas's fifth line of eight, after other people's footage. */
  const names = filmChecks(f, { ...plan, shots: [one] }).map((c) => c.name);
  assert.equal(names[names.indexOf("Generated pictures") - 1], "Other people’s footage");

  const files = filmPackage("T", "c", f, { ...plan, shots: [one, { ...one, shot: 3, startS: 65, label: DEPICTION_LABEL, made: { maker: "bfl", model: "flux-2-pro" } }] }, new Date(0));
  const cue = files.find((x) => x.name === "cue-sheet.csv")!;
  assert.equal(cue.what, "2 generated pictures: what, how and when.");
  assert.equal(cue.data, ['at,length,what,made with,label on screen', '0:00,6s,"A lighthouse, at ""dusk""","still image, FLUX.2 [dev]",Made with AI', '1:05,6s,"A lighthouse, at ""dusk""","still image, FLUX.2 [pro]",Depiction · made with AI', ""].join("\n"));
  assert.ok(studio.includes('[["at", "length", "what", "made with", "label on screen"]'), "the canvas's columns");
  /* The record says which shots are generated, and under what label. */
  const manifest = JSON.parse(files.find((x) => x.name === "manifest.json")!.data) as { shots: Array<{ generated: unknown }> };
  /* s3's second shot is the sixth of the film: one in s1, three in s2, then it. */
  assert.deepEqual(manifest.shots[5].generated, { madeWith: "still image, FLUX.2 [dev]", label: "Made with AI" });
  assert.equal(manifest.shots.filter((x) => x.generated).length, 2, "the two that are, and no other");
  /* With none, the file is there and says so. */
  const none = filmPackage("T", "c", f, { ...plan, shots: [] }, new Date(0)).find((x) => x.name === "cue-sheet.csv")!;
  assert.deepEqual([none.what, none.data], ["Generated pictures — none in this film.", "at,length,what,made with,label on screen\n"]);
});

// ── the pages ──────────────────────────────────────────────────────────

test("the shot's page: the way is offered, what one would take is said with one button, and the picture is shown under its label", async () => {
  const f = await film();
  let s = await f.state();
  const page = (extra: Partial<Parameters<typeof renderShot>[0]> = {}) =>
    renderShot({ projectId: f.id, film: s.now.film, section: s.now.film.sections.find((x) => x.id === "s3")!, i: 1, drawings: s.now.drawings, edited: true, oldTake: false, ...extra });
  /* Not made: the offer, the price on the button, and the form that makes it. */
  let html = page({ gen: { can: true, says: "FLUX.2 [dev], which comes with your plan. $0.00 of your $50.00 limit this month.", price: "$0.07", busy: false } });
  assert.match(html, /<input type="radio" name="kind" value="gen" checked/);
  assert.match(html, /<form id="gen" method="post" action="\/p\/[^"]+\/film\/shot\/make"/);
  assert.match(html, />Generate it <span data-content>· \$0\.07<\/span><\/button>/);
  assert.ok(html.includes("FLUX.2 [dev], which comes with your plan."));
  /* None can be made: the sentence, and no button. */
  html = page({ gen: { can: false, says: NO_MAKER, price: "", busy: false } });
  assert.ok(html.includes(NO_MAKER) && !html.includes(">Generate it"));
  /* The last try didn't work: why, and the button to try again. */
  html = page({ gen: { can: true, says: "x", price: "", busy: false, why: "OpenAI wouldn’t make that picture." } });
  assert.ok(html.includes("OpenAI wouldn’t make that picture.") && html.includes(">Generate it</button>"));
  /* Being made: the canvas's sentence, and nothing to press. */
  html = page({ gen: { can: true, says: "x", price: "$0.07", busy: true } });
  /* The style it names is the look it is being made in (test/picture-look.test.ts): Drawn, here. */
  assert.match(html, /Generating in <span data-content>drawn<\/span> style, <span data-content>30<\/span> seconds\. It will be labelled as generated wherever it plays\./);
  assert.ok(!html.includes("film/shot/make"));
  assert.ok(studio.includes('"Generating in drawn style, " + dur + " seconds. It will be labelled as generated wherever it plays."'));

  /* Made: the picture, under its label; over a claim, the depiction's label and the canvas's note. */
  const { ids } = await run(f, [S31], { makerFor: async () => OURS, make: async () => made("cloudflare", 0.01) });
  s = await f.state();
  html = page();
  assert.ok(html.includes(`<img class="shot-made" src="/media/u/u1/films/${f.id}/pictures/${ids[0]}.jpg"`));
  assert.match(html, /border-radius:0\.8cqw">Made with AI<\/div>/);
  assert.ok(!html.includes("Over a claim, a generated picture is a depiction"));
  html = page({ claimed: true });
  assert.match(html, /border-radius:0\.8cqw">Depiction · made with AI<\/div>/);
  assert.ok(html.includes("Over a claim, a generated picture is a depiction: it says “Depiction” on screen, and the claim keeps its receipt."));
  assert.ok(studio.includes('a generated picture is a depiction: it says “Depiction” on screen, and the claim keeps its receipt.'));
});

test("Fill: generated stills are a row of their own with who makes them and the price, on the button too; when none can be made they are not sent", async () => {
  const f = await film([S31, { section: "s4", i: 2 }]);
  const s = await f.state();
  const P = planFill(s.now.film, "s3", s.now.busy);
  const base = { projectId: f.id, scene: { id: "s3", title: "One" }, plan: P, busy: 0, total: 3, ceilingUsd: 2 };
  const each = cloudflareCost() * CHARGE_MULTIPLE;
  /* Only generated shots to send here would be a different film; s3 has cards too, which are free. */
  let html = renderFill({ ...base, gen: { can: true, says: "FLUX.2 [dev], which comes with your plan. $0.00 of your $50.00 limit this month.", price: "$0.07 each", eachUsd: each, leftUsd: 50 } });
  assert.match(html, /<div data-content[^>]*>1 generated still<\/div>/);
  assert.match(html, /<div data-content[^>]*>FLUX\.2 \[dev\], which comes with your plan\. \$0\.00 of your \$50\.00 limit this month\.<\/div>/);
  assert.match(html, />\$0\.07 each<\/span>/);
  assert.match(html, />Fill them <span data-content>· \$0\.07<\/span><\/button>/);
  assert.ok(!html.includes("Nothing here costs anything."), "it costs something, so it doesn't say otherwise");
  /* On the person's own key: said, and nothing of ours on the button. */
  html = renderFill({ ...base, gen: { can: true, says: "OpenAI GPT Image 2.6, on your key.", price: "on your key", eachUsd: 0, leftUsd: null } });
  assert.match(html, />Fill them<\/button>/);
  assert.ok(html.includes("on your key") && html.includes("Drawings are chosen by Claude on your own key"));
  /* None can be made: the sentence in its row, and the button counts only what will be sent. */
  const only = { ...P, draw: [], moods: [], scout: [] };
  html = renderFill({ ...base, plan: only, gen: { can: false, says: NO_MAKER, price: "", eachUsd: 0, leftUsd: 0 } });
  assert.ok(html.includes(NO_MAKER) && !html.includes("<button"), "nothing to send, so nothing to press");
  /* The whole film counts both. */
  assert.equal(planFill(s.now.film, null, s.now.busy).gen.length, 2);
  assert.ok(studio.includes('["still", "Generated stills"'), "the canvas's name for them");
});

test("the walk-through and the scene card: shown as the picture, in the canvas's words, with Generate another", async () => {
  const f = await film();
  let s = await f.state();
  /* Not made: the scene card's one button and why. */
  const row = () => sceneView(s.now.film, "s3", { touched: new Set(), watched: new Set(), busy: s.now.busy, unbacked: new Set(), facts: false })!.shots[1];
  assert.deepEqual([row().acts.map((a) => a.label), row().why], [["Generate it"], "Drawn style, never photoreal, and labelled as generated wherever it plays."]);
  /* Being made. */
  const ids = await startDrawings(f.db, f.id, [S31]);
  s = await f.state();
  assert.equal(row().busy, "Generating");
  await runFilmDraw(f.env, "u1", f.id, ids, s.now.film, async () => { throw new Error("no"); }, { makerFor: async () => OURS, make: async () => made("cloudflare", 0.01) });
  s = await f.state();
  assert.deepEqual(row().acts.map((a) => a.label), ["Use it", "Generate another"]);

  const html = renderLook({ projectId: f.id, film: s.now.film, state: readLook({ scene: "s3" }), undo: null, drawings: s.now.drawings, claimed: new Set(["s3:1"]) });
  assert.ok(html.includes(`<img class="look-made" src="${pictureSrc(pictureOf(s.now.drawings, S31)!)}"`));
  assert.match(html, />Depiction · made with AI<\/div>/);
  assert.match(html, /Generated for <span data-content>“[^<]+”<\/span>\. It’s labelled as made with AI wherever it plays\./);
  assert.match(html, /<button type="submit" name="do" value="again"[^>]*>Generate another<\/button>/);
  assert.ok(html.includes(">FLUX.2 [dev]</span>"), "and what made it");
  assert.ok(studio.includes('againLabel: found ? "Find another" : gen ? "Generate another" : "Draw another"'));
  assert.ok(studio.includes("It’s labelled as made with AI wherever it plays."));
});
