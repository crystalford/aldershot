/**
 * A KEPT COPY OF THE FILM EACH WEEK (src/film-keep.ts).
 *
 * In the person's terms: switch it on for a film and the film is rendered
 * by itself once a week, if it changed; off, or untouched, it never is.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { filmsToKeep, KEEP_EVERY_MS, KEEP_PER_SWEEP, keepsWeekly, setKeepWeekly } from "../src/film-keep.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { openSampleFilm } from "../src/film-store.ts";
import { KEEP_NAME, KEEP_SAYS, renderFilmExport } from "../src/ui/pages/film-export.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const DAY = 86_400_000;
const T = 1_800_000_000_000;
const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  /* The film as it was made: long before any of this. */
  raw.prepare("UPDATE film_plans SET updated_at = 1").run();
  const render = (rid: string, at: number, o: { project?: string; state?: string; kind?: string } = {}) =>
    raw.prepare("INSERT INTO renders (id, project_id, user_id, kind, format, aspect, r2_key, state, created_at) VALUES (?,?,?,?,?,?,?,?,?)").run(rid, o.project ?? id, "u1", o.kind ?? "film", "mp4_1080", "16:9", "k", o.state ?? "ready", at);
  const touch = (at: number) => addFilmClip(db, { projectId: id, ref: { section: "s1", i: 0 }, key: `k${at}`, mime: "video/mp4", durMs: 1 }, at);
  const due = async (now: number, limit?: number) => (await filmsToKeep(db, now, limit)).map((f) => f.projectId);
  return { raw, db, id, render, touch, due };
};

test("ACCEPTANCE: off unless switched on; on, a film never rendered is kept, and then not again until a week has passed AND it has changed", async () => {
  const w = await open();
  assert.equal(await keepsWeekly(w.db, w.id), false);
  assert.deepEqual(await w.due(T), []);
  await setKeepWeekly(w.db, w.id, true, T);
  assert.equal(await keepsWeekly(w.db, w.id), true);
  /* Never rendered: due now. */
  assert.deepEqual(await w.due(T), [w.id]);
  assert.deepEqual(await filmsToKeep(w.db, T), [{ projectId: w.id, userId: "u1" }]);
  /* It is rendered. For a week nothing is due, whatever changes. */
  w.render("r1", T);
  await w.touch(T + DAY);
  assert.deepEqual(await w.due(T + 6 * DAY), []);
  assert.deepEqual(await w.due(T + KEEP_EVERY_MS - 1), []);
  /* A week on, and it changed since: due. */
  assert.deepEqual(await w.due(T + KEEP_EVERY_MS), [w.id]);
  /* Rendered again; a month passes with nobody touching it: never due. */
  w.render("r2", T + 8 * DAY);
  assert.deepEqual(await w.due(T + 40 * DAY), []);
  /* Switched off: not due even when it changes. */
  await w.touch(T + 41 * DAY);
  assert.deepEqual(await w.due(T + 60 * DAY), [w.id]);
  await setKeepWeekly(w.db, w.id, false, T + 60 * DAY);
  assert.equal(await keepsWeekly(w.db, w.id), false);
  assert.deepEqual(await w.due(T + 60 * DAY), []);
  /* The switch is one row, moved. */
  assert.equal((w.raw.prepare("SELECT COUNT(*) AS n FROM film_keep").get() as { n: number }).n, 1);
  assert.equal(KEEP_EVERY_MS, 7 * DAY);
});

test("a render that failed or is still running counts as this week's: it isn't tried again every hour; a cut's render doesn't count", async () => {
  const w = await open();
  await setKeepWeekly(w.db, w.id, true, T);
  w.render("bad", T, { state: "failed" });
  await w.touch(T + 1000);
  assert.deepEqual(await w.due(T + 3 * 3600_000), []);
  assert.deepEqual(await w.due(T + KEEP_EVERY_MS + 1), [w.id]);
  /* A render of something else in the same project is not the film's. */
  const v = await open();
  await setKeepWeekly(v.db, v.id, true, T);
  v.render("cut", T, { kind: "cut" });
  assert.deepEqual(await v.due(T + 1), [v.id]);
});

test("what counts as changed: a rule, a clip, a take, a drawing, the music or the plan — and nothing of another film's", async () => {
  for (const change of ["rule", "clip", "take", "drawing", "music", "plan", "theirs", "nothing"] as const) {
    const w = await open();
    await setKeepWeekly(w.db, w.id, true, T);
    w.render("r1", T);
    const at = T + DAY;
    if (change === "rule") w.raw.prepare("INSERT INTO film_rules (id, project_id, rule, created_at) VALUES ('x', ?, '{}', ?)").run(w.id, at);
    if (change === "clip") await w.touch(at);
    if (change === "take") w.raw.prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at) VALUES ('x', ?, 's1', 0, 'k', 1, ?)").run(w.id, at);
    if (change === "drawing") w.raw.prepare("INSERT INTO film_drawings (id, project_id, section, block, state, created_at) VALUES ('x', ?, 's1', 0, 'done', ?)").run(w.id, at);
    if (change === "music") w.raw.prepare("INSERT INTO film_music (id, project_id, r2_key, mime, created_at) VALUES ('x', ?, 'k', 'audio/mpeg', ?)").run(w.id, at);
    if (change === "plan") w.raw.prepare("UPDATE film_plans SET updated_at = ? WHERE project_id = ?").run(at, w.id);
    if (change === "theirs") w.raw.prepare("INSERT INTO film_rules (id, project_id, rule, created_at) VALUES ('x', 'another-film', '{}', ?)").run(at);
    assert.deepEqual(await w.due(T + 8 * DAY), change === "theirs" || change === "nothing" ? [] : [w.id], change);
  }
});

test("one film a sweep, the longest-waiting first; a deleted film and one that isn't a film are never due", async () => {
  const w = await open();
  const second = await openSampleFilm(w.db, "u3");
  const third = await openSampleFilm(w.db, "u2");
  w.raw.prepare("UPDATE film_plans SET updated_at = 1").run();
  for (const id of [w.id, second, third]) await setKeepWeekly(w.db, id, true, T);
  w.render("a", T - 20 * DAY);
  w.render("b", T - 30 * DAY, { project: second });
  w.render("c", T - 10 * DAY, { project: third });
  for (const id of [w.id, second, third]) w.raw.prepare("INSERT INTO film_rules (id, project_id, rule, created_at) VALUES (?, ?, '{}', ?)").run(`r-${id}`, id, T - DAY);
  assert.equal(KEEP_PER_SWEEP, 1);
  assert.deepEqual(await w.due(T), [second]);
  assert.deepEqual(await w.due(T, 3), [second, w.id, third]);
  assert.deepEqual((await filmsToKeep(w.db, T, 3)).find((f) => f.projectId === third), { projectId: third, userId: "u2" });
  w.raw.prepare("UPDATE v2_projects SET deleted_at = ? WHERE id = ?").run(T, second);
  assert.deepEqual(await w.due(T), [w.id]);
  /* A project with the switch on and no film in it. */
  w.raw.prepare("INSERT INTO v2_projects (id,user_id,title,kind,created_at,updated_at) VALUES ('nofilm','u1','A cut','cut',1,1)").run();
  await setKeepWeekly(w.db, "nofilm", true, T);
  assert.equal((await w.due(T, 9)).includes("nofilm"), false);
});

test("the export page has the switch, off by default, saying what it does; the route is the person's own film's; the sweep renders what is due and can't break the sweep", () => {
  const page = (keeps?: boolean) => renderFilmExport({ projectId: "p1", title: "t", length: "1:00", checks: [], files: [], zipName: "t.zip", keeps });
  for (const [html, on] of [[page(), false], [page(false), false], [page(true), true]] as const) {
    assert.ok(html.includes(KEEP_NAME) && html.includes(KEEP_SAYS));
    assert.match(html, new RegExp(`<form method="post" action="/p/p1/film/keep"[^>]*>\\s*<input type="hidden" name="on" value="${on ? "0" : "1"}">\\s*<button type="submit" role="switch" aria-checked="${on}"`));
  }
  assert.match(KEEP_SAYS, /if the video has changed/);
  const src = readFileSync("src/index.ts", "utf8");
  const route = src.slice(src.indexOf('app.post("/p/:id/film/keep"'));
  const body = route.slice(0, route.indexOf("\n});"));
  assert.match(body, /const project = await getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\);\s+if \(!project\) return c\.notFound\(\);/);
  assert.match(body, /await setKeepWeekly\(c\.env\.DB, project\.id, f\.on === "1"\);/);
  const sweep = src.slice(src.indexOf("async function scheduled("));
  assert.match(sweep, /try \{\s+for \(const f of await filmsToKeep\(env\.DB\)\) \{\s+\/\* A film held until its lines are read is not rendered by anything, this included\. \*\/\s+const kp = await getFilmPlan\(env\.DB, f\.projectId\);\s+if \(kp && \(await heldBy\(env\.DB, f\.projectId, await filmNow\(env\.DB, f\.projectId, kp\)\)\)\) continue;\s+const render = await createRender\(env\.DB, \{ user_id: f\.userId, project_id: f\.projectId, format: "mp4_1080", aspect: "16:9", kind: "film" \}\);\s+const job = await createJob\(env\.DB, \{ user_id: f\.userId, type: "render", ref_id: render\.id \}\);\s+await dispatch\(env, ctx, \{ type: "film-render", jobId: job\.id, userId: f\.userId, projectId: f\.projectId, renderId: render\.id \}\);/);
  assert.match(sweep, /\} catch \(err\) \{\s+console\.log\(`\[sweep\] weekly copies:/);
  assert.match(src, /keeps: await keepsWeekly\(c\.env\.DB, x\.project\.id\),/);
});
