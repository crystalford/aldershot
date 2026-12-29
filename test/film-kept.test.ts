/**
 * THE FILM SO FAR (src/film-render.ts, `filmRenders`; the export page).
 *
 * In the person's terms: a film made over months is rendered many times;
 * every finished render is kept and listed with its day, its length and
 * what the film was then, so they can watch it fill in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { filmRenders, filmStands, type KeptRender } from "../src/film-render.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { KEPT_SAYS, keptDay, keptStood, renderFilmExport } from "../src/ui/pages/film-export.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const add = (rid: string, o: Partial<{ project: string; kind: string; state: string; key: string | null; at: number; dur: number; made: number | null; shots: number | null; recorded: number | null; lines: number | null }> = {}) =>
    raw
      .prepare("INSERT INTO renders (id, project_id, user_id, kind, format, aspect, r2_key, duration_s, state, made, shots, recorded, lines, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .run(rid, o.project ?? id, "u1", o.kind ?? "film", "mp4_1080", "16:9", o.key === undefined ? `u/u1/renders/${rid}.mp4` : o.key, o.dur ?? 120, o.state ?? "ready", o.made ?? null, o.shots ?? null, o.recorded ?? null, o.lines ?? null, o.at ?? 1);
  return { raw, db, id, add };
};
const DAY = 86_400_000;
const T = Date.UTC(2026, 11, 9, 15, 0, 0);

test("ACCEPTANCE: every finished render of the film, newest first, with what the film was at each", async () => {
  const w = await open();
  assert.deepEqual(await filmRenders(w.db, w.id), []);
  w.add("r1", { at: T - 30 * DAY, dur: 95, made: 12, shots: 60, recorded: 0, lines: 30 });
  w.add("r2", { at: T - 7 * DAY, dur: 180, made: 41, shots: 64, recorded: 12, lines: 30 });
  w.add("r3", { at: T, dur: 241, made: 64, shots: 64, recorded: 30, lines: 30 });
  /* Not the film's finished renders: one that failed, one still running, one with no file, a cut's, another film's. */
  w.add("bad", { at: T + 1, state: "failed" });
  w.add("run", { at: T + 2, state: "running" });
  w.add("nofile", { at: T + 3, key: null });
  w.add("cut", { at: T + 4, kind: "cut" });
  w.add("other", { at: T + 5, project: "someone-else" });
  const kept = await filmRenders(w.db, w.id);
  assert.deepEqual(kept.map((k) => k.id), ["r3", "r2", "r1"]);
  assert.deepEqual(kept[1], { id: "r2", r2Key: "u/u1/renders/r2.mp4", durationS: 180, createdAt: T - 7 * DAY, stood: { made: 41, shots: 64, recorded: 12, lines: 30 } });
  /* A render from before this was counted says nothing about what the film was, and isn't given a zero. */
  w.add("old", { at: T - 60 * DAY });
  const old = (await filmRenders(w.db, w.id)).find((k) => k.id === "old")!;
  assert.equal(old.stood, null);
  assert.equal(keptStood(old), "");
  /* No more than asked for, and the newest ones. */
  assert.deepEqual((await filmRenders(w.db, w.id, 2)).map((k) => k.id), ["r3", "r2"]);
});

test("what the film is, counted: shots that have their picture, and lines of yours recorded", async () => {
  const w = await open();
  const now = await filmNow(w.db, w.id, (await getFilmPlan(w.db, w.id))!);
  const blocks = now.film.sections.flatMap((s) => s.blocks);
  const stood = filmStands(now.film);
  assert.equal(stood.shots, blocks.length);
  assert.equal(stood.made, blocks.filter((b) => pictureNeed(b) === "done").length);
  assert.equal(stood.lines, blocks.filter((b) => b.sound.mode === "vo").length);
  assert.equal(stood.recorded, blocks.filter((b) => b.sound.mode === "vo" && b.sound.status === "rec").length);
  /* The sample film is part made, so these are four different numbers that could be told apart if swapped. */
  assert.ok(stood.made > 0 && stood.made < stood.shots && stood.lines > 0 && stood.lines < stood.shots && stood.recorded < stood.lines);
  /* And the render job writes them onto its row before anything can fail it. */
  const job = readFileSync("src/film-render.ts", "utf8");
  assert.match(job, /const stood = filmStands\(now\.film\);\s+await env\.DB\.prepare\(`UPDATE renders SET made=\?, shots=\?, recorded=\?, lines=\? WHERE id=\?`\)\.bind\(stood\.made, stood\.shots, stood\.recorded, stood\.lines, renderId\)\.run\(\);/);
  assert.ok(job.indexOf("const stood = filmStands(now.film);") < job.indexOf("const made = await filmForEncoder("));
  /* And what stops a copy being sent is said on the render, in its own words. */
  assert.match(job, /const made = await filmForEncoder\(env, opts\.projectId, now, shots\);\s+if \("problem" in made\) return void \(await fail\(made\.problem\)\);/);
});

test("the export page: the list once there is more than one, each with its day, length, what it was, and the file", async () => {
  const k = (id: string, at: number, dur: number, stood: KeptRender["stood"]): KeptRender => ({ id, r2Key: `u/u1/renders/${id}.mp4`, durationS: dur, createdAt: at, stood });
  const page = (kept: KeptRender[]) => renderFilmExport({ projectId: "p1", title: "t", length: "4:01", checks: [], files: [], zipName: "t.zip", kept });
  const three = [k("r3", T, 241, { made: 64, shots: 64, recorded: 30, lines: 30 }), k("r2", T - 7 * DAY, 180, { made: 41, shots: 64, recorded: 12, lines: 30 }), k("r1", T - 30 * DAY, 95, null)];
  /* One render is the card above it: no list of one. */
  assert.doesNotMatch(page([three[0]]), /The film so far/);
  assert.doesNotMatch(page([]), /The film so far/);
  const html = page(three);
  assert.ok(html.includes("The film so far") && html.includes(KEPT_SAYS));
  const rows = [...html.matchAll(/<span data-content style="flex:none;min-width:92px[^>]*>([^<]*)<\/span>\s*<span data-content[^>]*>([^<]*)<\/span>\s*<span data-content[^>]*>([^<]*)<\/span>\s*<a href="([^"]*)"[^>]*>Watch<\/a>\s*<a href="([^"]*)"[^>]*>Download<\/a>/g)].map((m) => m.slice(1));
  assert.deepEqual(rows, [
    ["9 Dec 2026", "4:01", "64 of 64 shots made, 30 of 30 lines recorded · the newest", "/media/u/u1/renders/r3.mp4", "/media/u/u1/renders/r3.mp4?download=1"],
    ["2 Dec 2026", "3:00", "41 of 64 shots made, 12 of 30 lines recorded", "/media/u/u1/renders/r2.mp4", "/media/u/u1/renders/r2.mp4?download=1"],
    ["9 Nov 2026", "1:35", "", "/media/u/u1/renders/r1.mp4", "/media/u/u1/renders/r1.mp4?download=1"],
  ]);
  /* One shot, one line, and a film with no lines of yours. */
  assert.equal(keptStood(k("x", 1, 1, { made: 1, shots: 1, recorded: 0, lines: 1 })), "1 of 1 shot made, 0 of 1 line recorded");
  assert.equal(keptStood(k("x", 1, 1, { made: 2, shots: 5, recorded: 0, lines: 0 })), "2 of 5 shots made");
  assert.equal(keptDay(Date.UTC(2027, 0, 1)), "1 Jan 2027");
  /* The route gives the page the list. */
  assert.match(readFileSync("src/index.ts", "utf8"), /render, pieces, picked: c\.req\.query\("section"\) \?\? null, kept: await filmRenders\(c\.env\.DB, x\.project\.id\), keeps: await keepsWeekly\(c\.env\.DB, x\.project\.id\), renderLength:/);
});
