/**
 * FOOTAGE THAT FITS AN EMPTY SHOT, BY MEANING (src/film-fits.ts).
 *
 * In the person's terms: a moment that says what a shot says in other words
 * is offered for it; a moment that is merely the nearest thing in the
 * library is not; and opening To do again doesn't ask the machines again
 * unless the shot's words changed or footage arrived.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { addFilmClip } from "../src/film-clips.ts";
import { allFits, CHECKED_FILMS, checkFilms, clearArrived, MEANT_NEAR, MEANT_SHOTS, meantFits, openShots, type MeantDeps } from "../src/film-fits.ts";
import { markFitsSeen } from "../src/film-clips.ts";
import { switcher } from "../src/ui/switcher.ts";
import { editShot, filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import type { Env } from "../src/env.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const env = { DB: db } as unknown as Env;
  const id = await openSampleFilm(db, "u1");
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  raw.prepare("INSERT INTO sources (id, user_id, title) VALUES ('src1','u1','Niagara, October')").run();
  const moment = (mid: string, quote: string, at: number, o: { user?: string; deleted?: number | null } = {}) =>
    raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, kept, origin, created_at, deleted_at) VALUES (?,?,?,?,?,?,1,'read',?,?)").run(mid, o.user ?? "u1", "src1", 72_000, 80_000, quote, at, o.deleted ?? null);
  /* The machines, faked: every text is embedded as a vector that names it, and `near` says which moment is nearest to which shot and how near. */
  const asked: string[][] = [];
  const near = new Map<string, { id: string; score: number }>();
  let down = false;
  const deps: MeantDeps = {
    embed: async (_e, texts) => { if (down) return null; asked.push(texts); return texts.map((_, i) => [asked.length, i]); },
    nearest: async (_e, userId, v) => { assert.equal(userId, "u1"); return near.get(asked[v[0] - 1][v[1]]) ?? null; },
  };
  const first = await now();
  const shots = openShots(first.film, first.clips);
  return { raw, db, env, id, now, moment, asked, near, deps, shots, setDown: (d: boolean) => { down = d; } };
};
const T = 1_800_000_000_000;

test("ACCEPTANCE: a moment near enough in meaning is offered for the shot; the nearest thing that isn't near enough is not", async () => {
  const w = await open();
  assert.ok(w.shots.length >= 3, "the sample video was meant to have several empty shots a clip could fill");
  const [a, b, c] = w.shots;
  w.moment("m-near", "We watched it go over the falls just after ten", T);
  w.moment("m-far", "The dog would not get in the car", T);
  w.near.set(a.said, { id: "m-near", score: MEANT_NEAR + 0.05 });
  w.near.set(b.said, { id: "m-far", score: MEANT_NEAR - 0.01 });
  /* c: the library has nothing at all near it. */
  const n = await w.now();
  const fits = await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 1000, w.deps);
  assert.deepEqual([...fits.keys()], [a.at]);
  assert.deepEqual(fits.get(a.at), { id: "m-near", source_id: "src1", source_title: "Niagara, October", start_ms: 72_000, end_ms: 80_000, quote: "We watched it go over the falls just after ten", created_at: T });
  /* Exactly near enough counts. */
  assert.ok(MEANT_NEAR > 0.5 && MEANT_NEAR < 0.9);
  /* Every open shot was asked about, in one call, with what it shows and says. */
  assert.equal(w.asked.length, 1);
  assert.deepEqual(w.asked[0], w.shots.map((s) => s.said));
  assert.ok(a.said.length > 10 && !/\s{2,}/.test(a.said));
  void c;
});

test("looked up once: opening To do again asks nothing, until a shot's words change or footage arrives", async () => {
  const w = await open();
  const [a] = w.shots;
  w.moment("m1", "A moment that means it", T);
  w.near.set(a.said, { id: "m1", score: 0.9 });
  let n = await w.now();
  await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 1000, w.deps);
  assert.equal(w.asked.length, 1);
  /* Again: the kept answer, and no call — including for the shots that had nothing near. */
  const again = await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 2000, w.deps);
  assert.equal(w.asked.length, 1);
  assert.equal(again.get(a.at)!.id, "m1");
  /* One shot's words change: only that shot is asked about. */
  const [sec, i] = [a.at.split(":")[0], Number(a.at.split(":")[1])];
  const blk = n.film.sections.find((s) => s.id === sec)!.blocks[i];
  await editShot(w.db, w.id, (await getFilmPlan(w.db, w.id))!, { section: sec, i }, { kind: blk.picture.kind, what: "Something else entirely, over the gorge" });
  n = await w.now();
  const changed = openShots(n.film, n.clips).find((s) => s.at === a.at)!;
  assert.notEqual(changed.said, a.said);
  const after = await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 3000, w.deps);
  assert.equal(w.asked.length, 2);
  assert.deepEqual(w.asked[1], [changed.said]);
  /* Asked in new words, the old answer isn't the answer. */
  assert.equal(after.has(a.at), false);
  /* Footage arrives: every open shot is asked about again. */
  w.moment("m2", "Newer footage", T + 5000);
  w.near.set(changed.said, { id: "m2", score: 0.8 });
  const arrived = await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 6000, w.deps);
  assert.equal(w.asked.length, 3);
  assert.equal(w.asked[2].length, openShots(n.film, n.clips).length);
  assert.equal(arrived.get(a.at)!.id, "m2");
  /* Somebody else's footage arriving is nobody's reason to ask. */
  w.moment("theirs", "Not yours", T + 9000, { user: "u2" });
  await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 10_000, w.deps);
  assert.equal(w.asked.length, 3);
});

test("only shots that are still open: one with a clip isn't asked about or offered; a deleted moment isn't offered; an empty library asks nothing", async () => {
  const w = await open();
  let n = await w.now();
  /* No footage at all: nothing to be near. */
  assert.equal((await meantFits(w.env, "u1", w.id, n.film, n.clips, T, w.deps)).size, 0);
  assert.equal(w.asked.length, 0);
  const [a, b] = w.shots;
  w.moment("m1", "One", T);
  w.moment("m2", "Two", T);
  w.near.set(a.said, { id: "m1", score: 0.9 });
  w.near.set(b.said, { id: "m2", score: 0.9 });
  assert.deepEqual([...(await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 1, w.deps)).keys()].sort(), [a.at, b.at].sort());
  /* A clip goes on the first: it has its picture. */
  await addFilmClip(w.db, { projectId: w.id, ref: { section: a.at.split(":")[0], i: Number(a.at.split(":")[1]) }, key: "k.mp4", mime: "video/mp4", durMs: 1000 }, T + 2);
  n = await w.now();
  assert.equal(openShots(n.film, n.clips).some((s) => s.at === a.at), false);
  /* The second's moment goes to the bin. */
  w.raw.prepare("UPDATE v2_clips SET deleted_at = ? WHERE id = 'm2'").run(T + 3);
  const fits = await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 4, w.deps);
  assert.equal(fits.size, 0);
  /* No more than a set number of shots are asked about in one opening. */
  assert.equal(MEANT_SHOTS, 24);
  assert.match(readFileSync("src/film-fits.ts", "utf8"), /arrived > Number\(k\.at\); \}\)\.slice\(0, MEANT_SHOTS\);/);
});

test("when the machines don't answer nothing is kept and nothing breaks: the last answers stand, and the next opening asks again", async () => {
  const w = await open();
  const [a] = w.shots;
  w.moment("m1", "One", T);
  w.near.set(a.said, { id: "m1", score: 0.9 });
  const n = await w.now();
  /* Down from the start: no answers, no rows. */
  w.setDown(true);
  assert.equal((await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 1, w.deps)).size, 0);
  assert.equal((w.raw.prepare("SELECT COUNT(*) AS n FROM film_fits_meant").get() as { n: number }).n, 0);
  /* Up: asked, kept. */
  w.setDown(false);
  assert.equal((await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 2, w.deps)).get(a.at)!.id, "m1");
  /* Footage arrives while they are down: what was kept is still offered. */
  w.moment("m9", "Later", T + 50);
  w.setDown(true);
  assert.equal((await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 60, w.deps)).get(a.at)!.id, "m1");
  /* A lookup that throws is the same, and is logged. */
  const logged: string[] = [];
  const was = console.log;
  console.log = (...x: unknown[]) => void logged.push(x.join(" "));
  try {
    const boom: MeantDeps = { embed: w.deps.embed, nearest: async () => { throw new Error("index unreachable"); } };
    w.setDown(false);
    assert.equal((await meantFits(w.env, "u1", w.id, n.film, n.clips, T + 70, boom)).get(a.at)!.id, "m1");
  } finally { console.log = was; }
  assert.ok(logged.some((l) => l.startsWith("[fits] ") && l.includes("index unreachable")));
  /* With no index on this machine at all, the real lookup is one of those. */
  const real = await meantFits({ DB: w.db, AI: { run: async () => ({ data: w.shots.map(() => [0]) }) } } as unknown as Env, "u1", w.id, n.film, n.clips, T + 80);
  assert.equal(real.get(a.at)!.id, "m1");
});

test("both kinds of fit as one: meaning wins the shot it has, words keep the rest; and the film page asks for both", () => {
  const m = (id: string) => ({ id, source_id: "s", source_title: "T", start_ms: 0, end_ms: 1, quote: id });
  const out = allFits(new Map([["s1:0", m("meant")]]), new Map([["s1:0", m("worded")], ["s2:1", m("only-words")]]));
  assert.deepEqual([...out.entries()].map(([k, v]) => [k, v.id]).sort(), [["s1:0", "meant"], ["s2:1", "only-words"]]);
  assert.equal(allFits(new Map(), new Map()).size, 0);
  assert.match(readFileSync("src/index.ts", "utf8"), /const choices = looks \? fitChoices\(await meantChoices\(c\.env, user\.id, project\.id, now\.film, now\.clips\), footageChoices\(now\.film, now\.clips, await listMoments\(c\.env\.DB, user\.id, CLIP_POOL\), no\), no\) : undefined;/);
});

// ── when footage is read ─────────────────────────────────────────────────

test("ACCEPTANCE: footage is read, every film is looked at, and a film it fits says so on its row until its To do is opened", async () => {
  const w = await open();
  const line = () => (w.raw.prepare("SELECT next_action AS n FROM v2_projects WHERE id = ?").get(w.id) as { n: string | null }).n;
  const made = (w.raw.prepare("SELECT created_at AS t FROM v2_projects WHERE id = ?").get(w.id) as { t: number }).t;
  /* Nothing has arrived: nothing is said. */
  assert.equal(await checkFilms(w.env, "u1", made + 1, w.deps), 0);
  assert.equal(line(), null);
  /* Footage older than the film isn't news, whatever it fits. */
  const [a, b] = w.shots;
  w.moment("old", "Something from before", made - 5000);
  w.near.set(a.said, { id: "old", score: 0.9 });
  assert.equal(await checkFilms(w.env, "u1", made + 2, w.deps), 0);
  assert.equal(line(), null);
  /* A video is read after the film was made, and two of its moments fit two shots. */
  w.moment("n1", "New, and it fits the first", made + 5000);
  w.moment("n2", "New, and it fits the second", made + 5000);
  w.near.set(a.said, { id: "n1", score: 0.9 });
  w.near.set(b.said, { id: "n2", score: 0.9 });
  assert.equal(await checkFilms(w.env, "u1", made + 6000, w.deps), 1);
  assert.equal(line(), "New footage fits 2 empty shots.");
  /* Its row in the projects menu says it, as text. */
  const menu = switcher("Your footage", [{ id: w.id, title: "The film", runtime_s: null, poster_r2_key: null, updated_at: made, next_action: line() }, { id: "p2", title: "Another", runtime_s: 60, poster_r2_key: null, updated_at: made }], null);
  assert.equal((menu.match(/New footage fits 2 empty shots\./g) || []).length, 1);
  assert.doesNotMatch(switcher("x", [{ id: "p", title: "t", runtime_s: null, poster_r2_key: null, updated_at: 1, next_action: "<b>hi</b>" }], null), /<b>hi<\/b>/);
  /* To do is opened: the mark moves and the row stops saying it; the next read with nothing new leaves it quiet. */
  await markFitsSeen(w.db, w.id, made + 7000);
  await clearArrived(w.db, w.id);
  assert.equal(line(), null);
  assert.equal(await checkFilms(w.env, "u1", made + 8000, w.deps), 0);
  assert.equal(line(), null);
});

test("a line that is no longer true is taken back; someone else's films aren't touched; one film failing doesn't stop the rest", async () => {
  const w = await open();
  const made = (w.raw.prepare("SELECT created_at AS t FROM v2_projects WHERE id = ?").get(w.id) as { t: number }).t;
  const line = (id: string) => (w.raw.prepare("SELECT next_action AS n FROM v2_projects WHERE id = ?").get(id) as { n: string | null }).n;
  const [a] = w.shots;
  w.moment("n1", "New", made + 5000);
  w.near.set(a.said, { id: "n1", score: 0.9 });
  await checkFilms(w.env, "u1", made + 6000, w.deps);
  assert.equal(line(w.id), "New footage fits 1 empty shot.");
  /* The moment goes to the bin; the next read finds nothing new for the film. */
  w.raw.prepare("UPDATE v2_clips SET deleted_at = 1 WHERE id = 'n1'").run();
  w.moment("n3", "Unrelated", made + 9000);
  assert.equal(await checkFilms(w.env, "u1", made + 10_000, w.deps), 0);
  assert.equal(line(w.id), null);
  /* Another person's film, with a stale line of its own, is left as it is. */
  w.raw.prepare("INSERT INTO v2_projects (id,user_id,title,kind,created_at,updated_at,next_action) VALUES ('theirs','u2','Theirs','film',1,1,'Left alone')").run();
  w.raw.prepare("INSERT INTO film_plans (project_id, plan, updated_at) SELECT 'theirs', plan, 1 FROM film_plans WHERE project_id = ?").run(w.id);
  await checkFilms(w.env, "u1", made + 11_000, w.deps);
  assert.equal(line("theirs"), "Left alone");
  /* A film of this person's whose plan can't be read is logged and skipped; the good one is still done. */
  w.raw.prepare("INSERT INTO v2_projects (id,user_id,title,kind,created_at,updated_at) VALUES ('broken','u1','Broken','film',1,?)").run(made + 99_000);
  w.raw.prepare("INSERT INTO film_plans (project_id, plan, updated_at) VALUES ('broken', '{not json', 1)").run();
  w.raw.prepare("UPDATE v2_clips SET deleted_at = NULL WHERE id = 'n1'").run();
  const logged: string[] = [];
  const was = console.log;
  console.log = (...x: unknown[]) => void logged.push(x.join(" "));
  try { assert.equal(await checkFilms(w.env, "u1", made + 12_000, w.deps), 1); } finally { console.log = was; }
  assert.equal(line(w.id), "New footage fits 1 empty shot.");
  assert.ok(logged.some((l) => l.includes("film broken wasn't checked")));
  assert.equal(CHECKED_FILMS, 12);
  /* And it is the read that calls it, without being able to fail the read. */
  const ingest = readFileSync("src/ingest.ts", "utf8");
  assert.match(ingest, /await fillLibrary\(env\.DB, src\);\s+\/\*[^*]*\*\/\s+try \{\s+const \{ fresh \} = await checkFilmsNew\(env, src\.user_id\);[\s\S]{0,420}\} catch \(err\) \{\s+console\.log\(`\[ingest\] read \$\{src\.id\}: the videos were not checked/);
});
