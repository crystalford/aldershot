/**
 * A NEW SCRIPT IN A FILM THAT IS ALREADY THERE (src/film-swap.ts, src/film-swap-store.ts).
 *
 * Acceptance in the person's terms: paste the script as it now is, see what
 * stays, what is new and what has no place, press once; every line that is
 * still in it has its clip, its picture and its recording, wherever it now
 * is; a reworded one keeps its picture and is read again; nothing is lost,
 * and one press puts the old script back with everything on it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scriptToPlan, ScriptError } from "../src/film-script.ts";
import { swapScript, type Swap } from "../src/film-swap.ts";
import { putBack, scriptsBefore, seeSwap, setAside, swapIn, useAside } from "../src/film-swap-store.ts";
import { addFilmRule, addToFilm, createFilmFromScript, editShot, filmNow, getFilmPlan, getPlannedFilm, openSampleScene, pasteLink, pick, saveFilmPlan, saveFilmScene, setClaim } from "../src/film-store.ts";
import { filmScript } from "../src/film-write.ts";
import { filmsTouched } from "../src/film-touched.ts";
import { addFilmClip, clipOf } from "../src/film-clips.ts";
import { addFilmTake } from "../src/film-takes.ts";
import { crewFinds } from "../src/film-crew.ts";
import { versionsOf } from "../src/film-versions.ts";
import { BACK_GO, renderSwap, swapCounts, swapSame, SWAP_READ, SWAP_SAME, SWAP_USE } from "../src/ui/pages/film-swap.ts";
import { renderFilm, SCRIPT_CHANGE } from "../src/ui/pages/film.ts";
import type { FilmPlan } from "../src/film-plan.ts";
import { fakeD1 } from "./helpers/fake-d1.ts";

const SQL = readFileSync(join(import.meta.dirname, "../migrations/schema.sql"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*--.*$/gm, "");
function whole(): DatabaseSync {
  const raw = new DatabaseSync(":memory:", { enableForeignKeyConstraints: false } as never);
  for (const q of SQL.split(";")) if (q.trim()) try { raw.exec(q); } catch (e) { if (!/duplicate column/.test(String(e))) throw e; }
  return raw;
}
const A = "The grass held the soil for ten thousand years.", B = "Then the ploughs came, and the price of wheat went up.", C = "Nobody asked what the roots had been doing.", D = "In April the sky over Boise City went black.", E = "A man could not see his own hand at noon.", N = "The banks knew before the farmers did.";
const para = (...p: string[]) => p.join("\n\n");
const flat = (p: FilmPlan) => p.sections.flatMap((s) => s.blocks.map((b) => b.sound.text));
const swap = (was: FilmPlan, script: string, now = was): Swap => swapScript(was, now, script, "Dust", Math.max(...was.sections.map((s) => Number(s.id.slice(1)))));
const from = (s: Swap) => Object.fromEntries(s.moves.map((m) => [m.to, `${m.from} ${m.how}`]));

test("ACCEPTANCE: the same script again changes nothing at all", () => {
  for (const script of [para(A, B, C, D, E), para("# One", A, B, "# Two", C, D, E), para("# Act", "## One", A, "# Two", "## Three", B, C)]) {
    const was = scriptToPlan({ title: "Dust", script }), s = swap(was, script);
    assert.deepEqual(s.plan, was);
    assert.deepEqual([s.whole, s.aside, s.lines], [was.sections.map((x) => x.id), [], []]);
  }
});

test("a section that is whole keeps its number wherever it moves; one that gained or lost a line is a new one, its lines knowing where they were", () => {
  const was = scriptToPlan({ title: "Dust", script: para("# One", A, B, "# Two", C, D, "# Three", E) });
  const s = swap(was, para("# Three", E, "# One", A, N, B, "# Two, renamed", C, D));
  assert.deepEqual(s.plan.sections.map((x) => [x.id, x.title]), [["s3", "Three"], ["s4", "One"], ["s2", "Two, renamed"]]);
  assert.deepEqual(from(s), { "s3:0": "s3:0 same", "s4:0": "s1:0 same", "s4:2": "s1:1 same", "s2:0": "s2:0 same", "s2:1": "s2:1 same" });
  assert.deepEqual(flat(s.plan), [E, A, N, B, C, D]);
  assert.deepEqual([s.whole, s.aside], [["s3", "s2"], []]);
});

test("a line is found inside a longer paragraph and cut where it was cut; capitals, quotes and commas don't make it another line", () => {
  const was = scriptToPlan({ title: "Dust", script: para("# One", A, B) });
  const s = swap(was, para("# One", `${N} The Grass held the soil, for ten thousand years. ${C}`, B));
  assert.deepEqual(flat(s.plan), [`${N}`, "The Grass held the soil, for ten thousand years.", C, B]);
  assert.equal(from(s)["s2:1"], "s1:0 same");
  /* In a section that is whole, the comma is put right in place. */
  const put = swap(was, para("# One", A.replace("soil", "soil,"), B));
  assert.deepEqual([put.whole, put.lines, flat(put.plan)[0]], [["s1"], [], A.replace("soil", "soil,")]);
});

test("a line worded differently is that line, reworded; one that only shares a few words is new, and the old one set aside", () => {
  const was = scriptToPlan({ title: "Dust", script: para("# One", A, B, "# Two", D) });
  const re = "In April the sky over Boise City, Oklahoma, turned black.";
  const s = swap(was, para("# One", A, B, "# Two", re));
  assert.deepEqual([s.whole, s.lines, s.aside], [["s1", "s2"], [{ at: "s2:0", line: re }], []]);
  const moved = swap(was, para("# One", A, re, N));
  assert.deepEqual([moved.plan.sections[0].id, from(moved)["s3:1"], moved.aside], ["s3", "s2:0 reworded", ["s1:1"]]);
  assert.equal(moved.plan.sections[0].blocks[1].sound.text, re);
  const other = swap(was, para("# One", A, B, "# Two", "The sky was a colour in April that nobody had a word for."));
  assert.deepEqual([from(other)["s3:0"], other.aside], [undefined, ["s2:0"]]);
});

test("a shot with nothing said goes with the line before it, or after it at the start; and when neither is left it is set aside", () => {
  const base = scriptToPlan({ title: "Dust", script: para("# One", A, B, C) }), quiet = (what: string) => ({ dur: 5, picture: { kind: "found" as const, what, status: "have" as const }, sound: { mode: "breathe" as const, text: what, status: "" as const } });
  const [a, b, c] = base.sections[0].blocks, was = { ...base, sections: [{ ...base.sections[0], blocks: [quiet("opens"), a, quiet("after a"), b, quiet("after b"), c] }] };
  assert.deepEqual(swap(was, para("# One", A, B, C)).plan, was, "and unchanged, it is all where it was");
  const s = swap(was, para("# One", N, A, C));
  assert.deepEqual(flat(s.plan), [N, "opens", A, "after a", "after b", C].filter((x) => x !== "after b" || true));
  assert.deepEqual(from(s), { "s2:1": "s1:0 beside", "s2:2": "s1:1 same", "s2:3": "s1:2 beside", "s2:4": "s1:4 beside", "s2:5": "s1:5 same" });
  assert.deepEqual(s.aside, ["s1:3"]);
  const gone = swap(was, para("# One", N, C));
  assert.deepEqual(gone.aside, ["s1:0", "s1:1", "s1:2", "s1:3"]);
});

test("a line said twice is matched twice, in order; the acts stay unless the script names its own; what can't be laid out is refused", () => {
  const was = scriptToPlan({ title: "Dust", script: para("Act 1: Before", A, B, "Act 2: After", C, A) });
  const s = swap(was, para(A, B, N, C, A));
  assert.deepEqual(s.moves.map((m) => m.from), ["s1:0", "s1:1", "s2:0", "s2:1"]);
  assert.deepEqual([s.plan.acts, s.plan.sections.map((x) => x.act)], [["Before", "After"], [0, 1]]);
  assert.deepEqual(swap(was, para("Act 1: Only", A)).plan.acts, ["Only"]);
  assert.throws(() => swap(was, "It cost [check: how much]."), ScriptError);
});

test("one line is one shot: said twice where it was once, the second is new; of two like it only the nearer is it; a longer shot is not taken for the shorter one it begins with; and a line said in two places is the one that comes next", () => {
  const once = scriptToPlan({ title: "Dust", script: para("# One", A, B) });
  assert.deepEqual(from(swap(once, para("# One", A, B, A))), { "s2:0": "s1:0 same", "s2:1": "s1:1 same" });
  assert.deepEqual(from(swap(scriptToPlan({ title: "Dust", script: para("# One", D) }), para("# One", "In April the sky over Boise City went dark and black at once.", N, "In April the sky over Boise City went very black."))), { "s2:2": "s1:0 reworded" });
  const two = scriptToPlan({ title: "Dust", script: para("# One", C, `${C} ${E}`) });
  assert.deepEqual(from(swap(two, para("# One", `${C} ${E}`, N))), { "s2:0": "s1:1 same" });
  const twice = scriptToPlan({ title: "Dust", script: para("# One", A, B, "# Two", C, A) });
  assert.deepEqual(swap(twice, para("# Two", C, A, N)).moves.map((m) => m.from), ["s2:0", "s2:1"]);
});

test("without its headings a long section is still that section, by its name; the acts never go back; and a reworded line is as long as its new words", () => {
  const long = Array.from({ length: 12 }, (_, i) => `Paragraph ${i} says a good deal about the year ${1930 + i}, and about the wheat, the rain that didn't come, the bank in the next town, the neighbours who had already gone, and what each of them owed.`);
  const was = scriptToPlan({ title: "Dust", script: para("# The long one", ...long, "# After", A) }), s = swap(was, para(...long, A));
  assert.ok(was.sections[0].blocks.reduce((n, b) => n + b.dur, 0) > 120);
  assert.deepEqual(s.plan.sections, was.sections);
  const acts = scriptToPlan({ title: "Dust", script: para("Act 1: Before", A, "Act 2: After", B) });
  const back = swap(acts, para("# Two", B, "# One", A));
  assert.deepEqual([back.plan.acts, back.plan.sections.map((x) => x.act)], [["After"], [0, 0]]);
  const re = "In April the sky over Boise City went black, and stayed black for the whole of that long afternoon.", b = swap(scriptToPlan({ title: "Dust", script: para("# One", D) }), para("# One", N, re)).plan.sections[0].blocks[1];
  assert.ok(b.dur >= 6, String(b.dur));
});

/* ── on a real film ─────────────────────────────────────────────────────── */

const JPG = { mime: "image/jpeg", durMs: null };
async function film(script = para("# One", A, B, "# Two", C, D, E)) {
  const raw = whole(), db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "Dust", script });
  const plan = async () => (await getFilmPlan(db, id))!, now = async () => filmNow(db, id, await plan());
  const clip = (section: string, i: number, key: string) => addFilmClip(db, { projectId: id, ref: { section, i }, key, ...JPG } as never);
  const all = (q: string) => (raw.prepare(q).all() as any[]).map((r) => ({ ...r }));
  return { raw, db, id, plan, now, clip, all };
}
const onShot = async (f: Awaited<ReturnType<typeof film>>, words: string) => {
  const n = await f.now(), s = n.film.sections.find((x) => x.blocks.some((b) => b.sound.text === words))!, i = s.blocks.findIndex((b) => b.sound.text === words), ref = { section: s.id, i };
  return { ref, block: s.blocks[i], clip: clipOf(n.clips, ref)?.key ?? null, takes: n.takes.filter((t) => t.ref.section === s.id && t.ref.i === i).length, find: n.finds.find((x) => x.ref.section === s.id && x.ref.i === i)?.url ?? null, rules: n.rules.filter((r) => r.on && r.section === s.id && r.block === i) };
};

test("ACCEPTANCE: a line keeps its clip, its recording, its claim, its link and how it was set, wherever it goes; a reworded one keeps its picture and is read again; and the old script comes back with all of it", async () => {
  const f = await film(), p = await f.plan();
  await editShot(f.db, f.id, p, { section: "s2", i: 1 }, { kind: "wanted", what: "Black Sunday" });
  await editShot(f.db, f.id, p, { section: "s2", i: 0 }, { kind: "wanted", what: "Roots" });
  await f.clip("s2", 1, "sky.jpg"); await f.clip("s2", 0, "roots.jpg");
  for (const [section, i] of [["s2", 1], ["s2", 0], ["s1", 0]] as const) await addFilmTake(f.db, { projectId: f.id, ref: { section, i }, r2Key: `take-${section}-${i}`, durMs: 4000, mime: "audio/webm" } as never);
  await setClaim(f.db, f.id, await f.plan(), { section: "s2", i: 1 }, { claim: true, receipt: { url: "https://example.org/1", says: "It went black", from: "A paper" } });
  await pasteLink(f.db, f.id, await f.plan(), { section: "s2", i: 0 }, { url: "https://example.org/roots", atS: 12 });
  const was = await f.now(), re = "Nobody ever asked what the roots had been doing.";
  const said = await swapIn(f.db, f.id, para("# Two, now first", D, N, re, "# One", A, B), "Dust");
  assert.deepEqual(said!.swap.whole, ["s1"]);
  assert.deepEqual(said!.sections.flatMap((s) => s.lines).filter((l) => l.again).map((l) => l.words), [re]);
  const sky = await onShot(f, D);
  assert.deepEqual([sky.ref, sky.clip, sky.takes, sky.block.picture.what, sky.rules.filter((r) => r.kind === "claim").length], [{ section: "s3", i: 0 }, "sky.jpg", 1, "Black Sunday", 1]);
  assert.ok(sky.rules.every((r) => r.text!.startsWith("“Two, now first”, shot 1")), sky.rules.map((r) => r.text).join(" | "));
  const roots = await onShot(f, re);
  assert.deepEqual([roots.clip, roots.takes, roots.find, roots.block.picture.what, roots.block.sound.status], ["roots.jpg", 0, "https://example.org/roots", "Roots", "draft"]);
  assert.deepEqual([(await onShot(f, A)).takes, (await onShot(f, N)).clip], [1, null]);
  const n = await f.now();
  assert.deepEqual([n.film.problems, n.film.sections.map((s) => s.title)], [[], ["Two, now first", "One"]]);
  assert.ok(n.clips.every((c) => n.film.sections.some((s) => s.id === c.ref.section)));
  assert.deepEqual(said!.aside.map((x) => x.words), [E]);
  /* Back: to the letter, but for the marks of when. */
  const [newest] = await scriptsBefore(f.db, f.id);
  assert.equal(await putBack(f.db, f.id, newest.id), true);
  const back = await f.now();
  assert.deepEqual([back.film, back.rules.filter((r) => r.on), back.clips, back.takes, back.finds], [was.film, was.rules, was.clips, was.takes, was.finds]);
  assert.equal(await putBack(f.db, f.id, newest.id), false, "a second press does nothing");
  /* And the new one again, with what was on it. */
  assert.equal(await putBack(f.db, f.id, (await scriptsBefore(f.db, f.id))[0].id), true);
  assert.deepEqual((await f.now()).film, n.film);
  assert.equal(f.all("SELECT COUNT(*) AS n FROM film_clips WHERE off = 1")[0].n, 0, "and nothing was taken away to do it");
});

test("a picked take is still the picked one; a take of words since rewritten stays behind; so does a clip taken off", async () => {
  const f = await film(), ref = { section: "s2", i: 1 };
  for (const k of ["old", "new"]) await addFilmTake(f.db, { projectId: f.id, ref, r2Key: k, durMs: 4000, mime: "audio/webm" } as never);
  f.raw.prepare("UPDATE film_takes SET created_at = CASE r2_key WHEN 'old' THEN 1 ELSE 2 END").run();
  const old = f.all("SELECT id FROM film_takes WHERE r2_key = 'old'")[0].id;
  assert.equal(await pick(f.db, f.id, await f.plan(), ref, { take: old }), 1);
  await addFilmTake(f.db, { projectId: f.id, ref: { section: "s2", i: 0 }, r2Key: "of the old words", durMs: 4000, mime: "audio/webm" } as never);
  f.raw.prepare("UPDATE film_takes SET created_at = 3 WHERE r2_key = 'of the old words'").run();
  const re = "Nobody thought about the roots until it was over.";
  await editShot(f.db, f.id, await f.plan(), { section: "s2", i: 0 }, { line: re });
  await f.clip("s2", 2, "gone.jpg"); f.raw.prepare("UPDATE film_clips SET off = 1").run();
  await swapIn(f.db, f.id, para("# Two", re, N, D, E), "Dust");
  const n = await f.now(), d = await onShot(f, D);
  assert.equal(n.takes.filter((t) => t.ref.section === d.ref.section && t.ref.i === d.ref.i).at(-1)!.r2Key, "old");
  assert.deepEqual([(await onShot(f, re)).takes, n.clips.length], [0, 0], "it reads as the line the person wrote, and no old reading of it comes back");
});

test("reworded in a section that stays: the words are the new ones over any edit, its recording waits, and putting the script back puts the words back; what was said since about a section that goes says nothing", async () => {
  const f = await film(), ref = { section: "s2", i: 1 }, re = "In April the sky over Boise City, Oklahoma, turned black.";
  await editShot(f.db, f.id, await f.plan(), ref, { line: `${D} At once.` });
  await addFilmTake(f.db, { projectId: f.id, ref, r2Key: "t", durMs: 4000, mime: "audio/webm" } as never);
  await addFilmTake(f.db, { projectId: f.id, ref, r2Key: "t2", durMs: 4000, mime: "audio/webm" } as never, Date.now() + 2);
  await pick(f.db, f.id, await f.plan(), ref, { take: f.all("SELECT id FROM film_takes WHERE r2_key = 't'")[0].id }, Date.now() + 3);
  await addFilmRule(f.db, f.id, { kind: "sound", ...{ section: "s2", block: 1 }, sound: "rec" }, 1, Date.now() + 4);
  await editShot(f.db, f.id, await f.plan(), ref, { kind: "wanted", what: "Dropped again" });
  f.raw.prepare("UPDATE film_rules SET active = 0 WHERE rule LIKE '%Dropped again%'").run();
  await swapIn(f.db, f.id, para("# One", A, B, "# Two", C, re, E), "Dust", Date.now() + 10);
  const here = await onShot(f, re);
  assert.deepEqual([here.ref, here.takes], [ref, 0]);
  await putBack(f.db, f.id, (await scriptsBefore(f.db, f.id))[0].id, Date.now() + 20);
  assert.deepEqual([(await onShot(f, `${D} At once.`)).takes, (await f.now()).film.problems], [2, []]);
  /* Moved as well: an edit of the old words doesn't come with it, nor a choice of a take that stayed, nor a rule that was off. */
  await swapIn(f.db, f.id, para("# Two", N, re), "Dust", Date.now() + 30);
  const there = await onShot(f, re);
  assert.deepEqual([there.ref.section, there.block.sound.text, there.block.sound.status, there.rules.map((r) => r.kind)], ["s3", re, "draft", []]);
  assert.equal(f.all("SELECT id FROM film_rules WHERE rule LIKE '%Dropped again%'").length, 1);
  await editShot(f.db, f.id, await f.plan(), there.ref, { line: "Said since." }, Date.now() + 40);
  await putBack(f.db, f.id, (await scriptsBefore(f.db, f.id))[0].id, Date.now() + 50);
  assert.deepEqual((await f.now()).film.problems, []);
  assert.ok((await f.now()).rules.filter((r) => r.on).every((r) => ["s1", "s2"].includes(r.section)), "a rule about a section that isn't in the film isn't on");
});

test("a find of Scout's goes with its shot, checked as it was", async () => {
  const f = await film();
  await editShot(f.db, f.id, await f.plan(), { section: "s2", i: 1 }, { kind: "wanted", what: "Black Sunday" });
  f.raw.exec(`INSERT INTO scout_runs (id, project_id, trigger, status, created_at) VALUES ('r1','${f.id}','fill','done',${Date.now()});
    INSERT INTO scout_beats (id, run_id, project_id, idx, role, name, behaviour) VALUES ('r1:f:s2:1','r1','${f.id}',0,'outside','Two','Black Sunday');
    INSERT INTO scout_sources (id, run_id, adapter, external_id, url, title, fetched_at) VALUES ('src','r1','loc','1','https://example.org/sky','Sky',1);
    INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, verified_at, created_at) VALUES ('l1','r1','r1:f:s2:1','outside','src','It went black','it went black','{}',61,64,'verified',5,${Date.now() + 5});`);
  await setClaim(f.db, f.id, await f.plan(), { section: "s2", i: 1 }, { claim: true, receipt: { url: "https://example.org/sky", says: "It went black", from: "Sky", find: "l1" } });
  await swapIn(f.db, f.id, para("# Two", N, D), "Dust", Date.now() + 10);
  const d = await onShot(f, D), its = (await f.now()).finds.find((x) => x.ref.section === d.ref.section)!.ledgerId;
  assert.deepEqual([its !== "l1", d.rules.find((r) => r.kind === "claim")!.receipt!.find], [true, its], "and what a claim rests on is still the find it rests on");
  assert.deepEqual([d.find, d.block.picture.status], ["https://example.org/sky", "found"]);
  assert.equal((await crewFinds(f.db, f.id)).length, 2, "and the one it came from is where it was");
});

test("what was left out, moved and added by a rule is the script's to say now; a rule about a section that is gone is off, and nothing says it can't be followed", async () => {
  const f = await film(para("# One", A, B, "# Two", C, D, "# Three", E));
  const extra = { ...(await getPlannedFilm(f.db, f.id))!.sections[2], id: "s9", title: "Extra", blocks: [{ dur: 5, picture: { kind: "sketch", what: "x", status: "have" }, sound: { mode: "vo", text: N, status: "draft" } }] };
  await addFilmRule(f.db, f.id, { kind: "drop", section: "s2" }, 1);
  await addFilmRule(f.db, f.id, { kind: "order", section: "s3", first: true }, 1);
  await addFilmRule(f.db, f.id, { kind: "declare", section: "s9", after: "s1", declared: extra as never }, 1);
  await addFilmRule(f.db, f.id, { kind: "len", section: "s1", secs: 9 }, 1);
  await swapIn(f.db, f.id, para("# One", A, "# Two", C, D, "# Extra", N), "Dust");
  const n = await f.now();
  assert.deepEqual([n.film.problems, n.film.sections.map((s) => [s.id, s.title])], [[], [["s10", "One"], ["s2", "Two"], ["s11", "Extra"]]]);
  await putBack(f.db, f.id, (await scriptsBefore(f.db, f.id))[0].id);
  assert.deepEqual((await f.now()).film.sections.map((s) => s.id), ["s3", "s1", "s9"]);
  assert.deepEqual(await addToFilm(f.db, f.id, "# More\n\nWords."), ["s12"], "and a part added later never takes a number that has something on it");
});

test("a section told as one scene stays one when it is whole, and the page is told of one that isn't; seeing it writes nothing; what is set aside can be found", async () => {
  const f = await film();
  await saveFilmScene(f.db, f.id, { section: "s1", scene: {}, pictures: {} }); await saveFilmScene(f.db, f.id, { section: "s2", scene: {}, pictures: {} });
  await editShot(f.db, f.id, await f.plan(), { section: "s2", i: 2 }, { kind: "wanted", what: "A hand at noon" });
  await f.clip("s2", 2, "hand.jpg");
  const tables = () => ["film_plans", "film_rules", "film_clips", "film_scenes", "film_scripts"].map((t) => f.all(`SELECT * FROM ${t}`));
  const was = tables(), script = para("# One", A, B, "# Two", C, D);
  const seen = (await seeSwap(f.db, f.id, script, "Dust"))!;
  assert.deepEqual(tables(), was);
  assert.deepEqual([seen.scenes, seen.aside.map((x) => [x.words, x.has.photo])], [["Two"], [[E, true]]]);
  await swapIn(f.db, f.id, script, "Dust");
  assert.deepEqual((await f.now()).scenes.map((s) => s.section), ["s1"]);
  const aside = await setAside(f.db, f.id);
  assert.deepEqual(aside.map((x) => [x.clip.key, x.words, x.what, x.section]), [["hand.jpg", E, "A hand at noon", "Two"]]);
  await f.clip("s1", 0, "hand.jpg");
  assert.deepEqual(await setAside(f.db, f.id), [], "used again, it isn't set aside");
  assert.equal(await seeSwap(f.db, "no such film", script, "x"), null);
});

test("a script from more acts than the one now in keeps its rules readable, and a long one is laid out in a moment", async () => {
  const f = await film(para("Act 1: One", A, "Act 2: Two", B, "Act 3: Three", C));
  const p = (await getPlannedFilm(f.db, f.id))!;
  await addFilmRule(f.db, f.id, { kind: "declare", section: "s8", declared: { ...p.sections[2], id: "s8" } as never }, 3);
  await swapIn(f.db, f.id, para("Act 1: One", A), "Dust");
  assert.equal((await f.now()).film.sections.length, 1);
  const line = (i: number) => `Line ${i} is about the thing numbered ${i * 7} and what it did to number ${i * 13}.`, long = Array.from({ length: 1500 }, (_, i) => line(i));
  const big = scriptToPlan({ title: "Long", script: long.join("\n\n") }), t = performance.now();
  const s = swap(big, long.map((l, i) => (i % 3 ? l : l.replace("what it did", "all that it did"))).reverse().join("\n\n"));
  assert.ok(performance.now() - t < 4000, `${Math.round(performance.now() - t)}ms`);
  assert.equal(s.moves.length, 1500);
});

test("the sample scene film: its own script again leaves it as it is, scene and quiet shots and all", async () => {
  const raw = whole(), db = fakeD1(raw) as unknown as D1Database, id = await openSampleScene(db, "u1"), plan = (await getFilmPlan(db, id))!, was = await filmNow(db, id, plan);
  const script = plan.sections.map((s) => `# ${s.title}\n\n${s.blocks.filter((b) => ["vo", "words", "sync"].includes(b.sound.mode) && b.sound.text).map((b) => b.sound.text).join("\n\n")}`).join("\n\n");
  const r = (await swapIn(db, id, script, "The moon child"))!;
  assert.deepEqual([r.swap.whole, r.aside], [plan.sections.map((s) => s.id), []]);
  assert.deepEqual((await filmNow(db, id, (await getFilmPlan(db, id))!)).film.sections, was.film.sections);
});

test("ACCEPTANCE: the box holds the script as it reads now, and sent back as it is it would change nothing, whatever has been done to the film; the page says so", async () => {
  for (const script of [para("# One", A, B, "# Two", C, D, E), para("# Act", "## One", A, "# Two", "## Three", B, C), para(A, B)]) {
    const f = await film(script), s0 = (await f.plan()).sections[0].id;
    await editShot(f.db, f.id, await f.plan(), { section: s0, i: 0 }, { line: N });
    const n = await f.now(), text = filmScript(n), seen = (await seeSwap(f.db, f.id, text, "Dust"))!;
    assert.ok(text.includes(N) && !text.includes(A));
    assert.ok(swapSame(seen), text);
    const html = renderSwap({ projectId: "p", title: "Dust", script: text, film: n.film, before: null, aside: [], seen });
    assert.ok(html.includes(SWAP_SAME) && !html.includes(SWAP_USE));
  }
  const f = await film(), moved = (await seeSwap(f.db, f.id, para("# Two", C, D, E, "# One", A, B), "Dust"))!;
  assert.equal(swapSame(moved), false, "the same lines in another order is another script");
});

test("ACCEPTANCE: the page says what stays, what is new, what is reworded and what has no place, and what each keeps, before anything is written; then the way back, and the clips left over with a shot to put each on", async () => {
  const f = await film();
  await editShot(f.db, f.id, await f.plan(), { section: "s2", i: 1 }, { kind: "wanted", what: "Black Sunday" });
  await f.clip("s2", 1, "sky.jpg");
  await editShot(f.db, f.id, await f.plan(), { section: "s2", i: 2 }, { kind: "wanted", what: "A <hand> at noon" });
  await f.clip("s2", 2, "hand.jpg");
  const script = para("# One", A, B, "# Two", "Nobody ever asked what the roots had been doing.", D, N), page = async (more: object) => renderSwap({ projectId: "p1", title: "Dust", script, film: (await f.now()).film, before: (await scriptsBefore(f.db, f.id))[0] ?? null, versions: await versionsOf(f.db, f.id), aside: await setAside(f.db, f.id), seen: null, ...more });
  const seen = (await seeSwap(f.db, f.id, script, "Dust"))!, html = await page({ seen });
  assert.ok(!html.includes(SWAP_READ), "nobody is told to record again what was never recorded");
  assert.deepEqual(swapCounts(seen), { stay: 3, reworded: 1, fresh: 1, clips: 0, aside: 1 });
  assert.ok(html.includes("3 lines stay as they are, 1 is reworded, 1 is new and 1 is no longer in it."), (/class="swap-says"[^>]*>([^<]*)/.exec(html) ?? [])[1]);
  assert.ok(html.includes("Keeps its photo") && html.indexOf('class="swap-aside"') < html.indexOf('class="swap-section"'));
  assert.equal(html.split('value="use"').length, 3, "the press is at the top and at the bottom");
  assert.deepEqual([...html.matchAll(/class="swap-section"( open)?/g)].map((m) => Boolean(m[1])), [false, true], "a section nothing happens to is shut");
  await swapIn(f.db, f.id, script, "Dust");
  const after = await page({});
  assert.ok(after.includes(BACK_GO) && after.includes('src="/media/hand.jpg"') && after.includes("A &lt;hand&gt; at noon") && !after.includes("<hand>"));
  /* Put on a shot: the shot is something real now, and plays it. */
  const [left] = await setAside(f.db, f.id), to = (await onShot(f, N)).ref;
  assert.equal(await useAside(f.db, f.id, "somebody else's", to), false);
  assert.equal(await useAside(f.db, f.id, left.clip.id, { section: "s99", i: 0 }), false);
  assert.equal(await useAside(f.db, f.id, left.clip.id, to), true);
  assert.deepEqual([(await onShot(f, N)).clip, (await onShot(f, N)).block.picture.kind, await setAside(f.db, f.id)], ["hand.jpg", "wanted", []]);
  assert.ok(renderFilm({ projectId: "p1", title: "t", plan: await f.plan(), rules: [] } as never).includes(`href="/p/p1/film/script"`) && SCRIPT_CHANGE);
});

test("a film is as new as the last thing done to it", async () => {
  const f = await film(), t0 = (await filmsTouched(f.db, "u1")).get(f.id)!;
  await editShot(f.db, f.id, await f.plan(), { section: "s1", i: 0 }, { line: N }, t0 + 5000);
  assert.equal((await filmsTouched(f.db, "u1")).get(f.id), t0 + 5000);
  await swapIn(f.db, f.id, para("# One", N), "Dust", t0 + 9000);
  assert.equal((await filmsTouched(f.db, "u1")).get(f.id), t0 + 9000);
  assert.equal((await filmsTouched(f.db, "u2")).size, 0);
});

test("the doors are the owner's of the film, and write only when told to", () => {
  const src = readFileSync(join(import.meta.dirname, "../src/index.ts"), "utf8"), a = src.indexOf('app.get("/p/:id/film/script"'), r = src.slice(a, src.indexOf("/** A section made a scene", a));
  assert.equal(r.split("await requireUser(c)").length, 3);
  assert.equal(r.split('getProject(c.env.DB, c.req.param("id"), user.id)').length, 3);
  assert.ok(r.indexOf('f.do === "use"') < r.indexOf("await swapIn("));
});
void saveFilmPlan;

test("a script that writes its own quiet shots says which there are: an old one it leaves out goes, and one that writes none keeps them all (decision 94)", async () => {
  const quiet = (...what: string[]) => what.map((w) => `[quiet: ${w} | 3 seconds]`), titles = async (f: Awaited<ReturnType<typeof film>>) => (await f.now()).film.sections.flatMap((s) => s.blocks).filter((b) => b.sound.mode === "breathe").map((b) => b.picture.what);
  const f = await film(para("# One", A, ...quiet("The old title"), "# Two", C));
  assert.deepEqual(await titles(f), ["The old title"]);
  await swapIn(f.db, f.id, para("# One", A, B, "# Two", C), "Dust");
  assert.deepEqual(await titles(f), ["The old title"], "the box doesn't show quiet shots, so a script without any isn't one that took them out");
  await swapIn(f.db, f.id, para("# One", A, B, ...quiet("The new title"), "# Two", C), "Dust");
  assert.deepEqual(await titles(f), ["The new title"], "one title, not two in a row");
});

test("a clip's in and out are how long its shot is, reworded or moved to another stretch; and a shot that was a card is the clip the script now gives it (decision 95)", async () => {
  const clip = (t: string) => `[clip: The show | https://www.youtube.com/watch?v=abc | ${t} | DSPGaming | own sound]`, SAID = "\"No compromise and no agreeing to disagree. You are with me or you are against me. That is what politics is now.\"";
  const f = await film(para("# One", A, `${SAID}\n${clip("24:04-24:22")}`, B)), at = async (what: RegExp) => { const n = await f.now(); return n.film.sections.flatMap((s) => s.blocks.map((b, i) => ({ b, ref: { section: s.id, i }, find: n.finds.find((x) => x.ref.section === s.id && x.ref.i === i) }))).find((x) => what.test(x.b.sound.text))!; };
  assert.equal((await at(/No compromise/)).b.dur, 18);
  await swapIn(f.db, f.id, para("# One", A, `${SAID.replace("now.", "today.")}\n${clip("24:04-24:59")}`, B), "Dust");
  assert.equal((await at(/No compromise/)).b.dur, 55, "reworded, and as long as the script says, not as its words take to read");
  await swapIn(f.db, f.id, para("# One", A, `${SAID.replace("now.", "today.")}\n${clip("25:00-25:07")}`, B), "Dust");
  assert.deepEqual([(await at(/No compromise/)).b.dur, (await at(/No compromise/)).find?.startS], [7, 1500], "the same words, another stretch");
  /* Reworded in a section that isn't the one it was, with the clip it had: still its clip's length. */
  await swapIn(f.db, f.id, para("# One", A, `${SAID.replace("now.", "this week.")}\n${clip("25:00-25:07")}`, D, B), "Dust");
  assert.equal((await at(/No compromise/)).b.dur, 7);
  await swapIn(f.db, f.id, para("# One", A, `${SAID.replace("now.", "today.")}\n${clip("25:00-25:07")}`, B), "Dust");
  /* Made a card since, its old link still there: the script gives it the clip, and it is the clip. */
  const on = await at(/No compromise/);
  await editShot(f.db, f.id, await f.plan(), on.ref, { kind: "card", what: "29 October 2026" });
  assert.equal((await at(/No compromise/)).b.picture.kind, "card");
  await swapIn(f.db, f.id, para("# One", A, `${SAID.replace("now.", "today.")}\n${clip("25:00-25:07")}`, B, C), "Dust");
  const back = await at(/No compromise/);
  assert.deepEqual([back.b.picture.kind, back.b.picture.what, back.find?.startS], ["wanted", "The show", 1500]);
  /* The same script again changes nothing. */
  const same = (await seeSwap(f.db, f.id, para("# One", A, `${SAID.replace("now.", "today.")}\n${clip("25:00-25:07")}`, B, C), "Dust"))!;
  assert.ok(swapSame(same));
  /* And the footage arriving doesn't lengthen one that says where it ends. */
  const { saysWhereItEnds } = await import("../src/film-crew.ts");
  assert.equal(saysWhereItEnds((await f.now()).rules, back.ref), true);
  const open = [{ id: "a", on: true, kind: "link", section: "s1", block: 0, link: { url: "https://a.b", atS: 4 } }] as never;
  assert.deepEqual([saysWhereItEnds(open, { section: "s1", i: 0 }), saysWhereItEnds([], { section: "s1", i: 0 })], [false, false]);
  assert.match(readFileSync(join(import.meta.dirname, "../src/home-arriving.ts"), "utf8"), /b\?\.sound\.mode === "sync" && !saysWhereItEnds\(now!\.rules, ref\) \? wholeClipS\(j\) : null/);
});

test("what somebody says in a clip, written another way in the script, is what the film says they said, in a section that stays", async () => {
  const V = "https://www.youtube.com/watch?v=abcdefghijk", quote = (w: string) => `"All of you just sat there like ${w} lumps and did nothing."\n[clip: The night | ${V} | 0:10-0:20 | own sound]`;
  const f = await film(para("# One", A, quote("[bleep]")));
  await swapIn(f.db, f.id, para("# One", A, quote("[swears]")), "Dust", Date.now() + 50);
  const text = (await f.now()).film.sections[0].blocks.map((b) => b.sound.text).join(" ");
  assert.ok(text.includes("like [swears] lumps") && !text.includes("[bleep]"), text);
});
