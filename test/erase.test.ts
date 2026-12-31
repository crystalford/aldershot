/**
 * DELETED FOR GOOD MEANS ALL OF IT, AND THE DATABASE AGREES (src/erase.ts).
 *
 * Run on the real schema, with its references enforced as D1 enforces them.
 * A row is put in EVERY table that can hold something of a person's, worked
 * out from the schema and never listed here: so a table added tomorrow is in
 * this test the day it is added, and fails it until src/erase.ts reaches it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { closeAccount, purge } from "../src/library-ops.ts";
import { createFilmFromScript } from "../src/film-store.ts";
import { fakeD1, fakeR2 } from "./helpers/fake-d1.ts";

const SQL = readFileSync(join(import.meta.dirname, "../migrations/schema.sql"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*--.*$/gm, "");
type Col = { name: string; type: string; notnull: number; pk: number };
type Fk = { t: string; to: string; from: string; col: string };

/** A column that names another table's row without the schema saying so. */
const NAMED: Record<string, string> = { user_id: "v2_users", project_id: "v2_projects", source_id: "sources", only_source_id: "sources", a_source: "sources", b_source: "sources", plan_id: "plans", new_plan_id: "plans", clip_id: "v2_clips", job_id: "jobs", run_id: "scout_runs", last_run_id: "scout_runs" };
/** Nobody's: the site's own books, shared indexes of the public web, and SQLite's own. */
const NOBODYS = new Set(["rate_limits", /* which version of the tables is here */ "schema_now", "call_cache", "canary_runs", "pool_health", "quote_pointers", "quote_index", /* the site's own mailbox: letters from anybody, tied to an address and never to an account; deleted on the Mail page (src/mail.ts) */ "mail_threads", "mail_messages", "mail_files", "mail_drafts", "mail_settings", /* an app's own name and addresses, as it gave them: no person's */ "oauth_clients"]);
/** Kept when an account closes, with the person taken off the row. */
const KEPT = new Set(["model_calls", "site_errors"]);

function world() {
  const raw = new DatabaseSync(":memory:");
  for (const q of SQL.split(";")) if (q.trim()) try { raw.exec(q); } catch (e) { if (!/duplicate column/.test(String(e))) throw e; }
  raw.exec("PRAGMA foreign_keys = ON");
  const every = (raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>).map((r) => r.name).filter((t) => t !== "sqlite_sequence"), tables = every.filter((t) => !NOBODYS.has(t));
  const cols = (t: string) => raw.prepare(`PRAGMA table_info(${t})`).all() as Col[];
  const fks: Fk[] = every.flatMap((t) => (raw.prepare(`PRAGMA foreign_key_list(${t})`).all() as Array<{ table: string; from: string; to: string | null }>).map((f) => ({ t, to: f.table, from: f.from, col: f.to ?? "id" })));
  /* What each column points at: the schema's word first, then its name. */
  const points = (t: string, c: string): string | null => fks.find((f) => f.t === t && f.from === c)?.to ?? (NAMED[c] && NAMED[c] !== t ? NAMED[c] : null);
  /* Parents before children. */
  const order: string[] = [], seen = new Set<string>();
  const visit = (t: string) => { if (seen.has(t)) return; seen.add(t); for (const c of cols(t)) { const p = points(t, c.name); if (p && p !== t && every.includes(p)) visit(p); } order.push(t); };
  ["v2_users", ...every].forEach(visit);

  /** One row in every table, all of it one person's. Returns what was put where. */
  const seed = (who: string) => {
    const rows: Record<string, Record<string, unknown>> = {};
    for (const t of order) {
      const row: Record<string, unknown> = {};
      for (const c of cols(t)) {
        const p = points(t, c.name);
        if (p === t) continue;
        if (p && rows[p]) row[c.name] = rows[p][fks.find((f) => f.t === t && f.from === c.name)?.col ?? "id"];
        else if (c.name === "email") row[c.name] = `${who}@example.com`;
        else if (!c.notnull && /^(deleted|removed|archived|away|off|revoked)_at$/.test(c.name)) continue;
        else if (c.name === "entity") row[c.name] = "project";
        else if (c.name === "entity_id") row[c.name] = rows.v2_projects.id;
        else if (/INT|REAL|NUM/i.test(c.type)) row[c.name] = who === "me" ? 1 : 2;
        else row[c.name] = `${t}.${c.name}.${who}`;
      }
      const names = Object.keys(row);
      try { raw.prepare(`INSERT INTO ${t} (${names.join(",")}) VALUES (${names.map(() => "?").join(",")})`).run(...(Object.values(row) as never[])); } catch (e) { throw new Error(`a row for ${t} couldn't be made: ${String(e)} ${JSON.stringify(row)}`); }
      rows[t] = row;
    }
    return rows;
  };
  const count = (t: string, where = "1", ...v: unknown[]) => Number((raw.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE ${where}`).get(...(v as never[])) as { n: number }).n);
  /* Every table with a row of this person's still in it: by any column that holds one of the ids they were given. */
  const left = (mine: Record<string, Record<string, unknown>>, ids: string[]) => tables.filter((t) => cols(t).some((c) => ids.some((id) => count(t, `${c.name} = ?`, id) > 0))).sort();
  const R2 = fakeR2();
  return { raw, tables, seed, count, left, R2, env: { DB: fakeD1(raw), MEDIA: R2 } as never };
}

test("the schema is what this test thinks it is: every table is somebody's, or is named here as nobody's", () => {
  const w = world(), me = w.seed("me");
  assert.ok(w.tables.length > 90, `${w.tables.length} tables`);
  const unowned = w.tables.filter((t) => !w.left(me, [String(me.v2_users.id), String(me.v2_projects.id), String(me.sources.id), String(me.plans.id), String(me.v2_clips.id), String(me.jobs.id), String(me.scout_runs.id), "me@example.com", ...Object.values(me).map((r) => String(r.id ?? ""))].filter(Boolean)).includes(t));
  assert.deepEqual(unowned, [], "a table nothing ties to a person: tie it by a column this test knows, or name it in NOBODYS with why");
});

test("ACCEPTANCE: closing an account takes every row that was theirs, from every table, and nothing of anybody else's", async () => {
  const w = world(), me = w.seed("me"), them = w.seed("them");
  for (const k of ["u/x/a", `u/${me.v2_users.id}/films/f/clips/a.mp4`, `u/${me.v2_users.id}/films/f/pictures/b.jpg`, `u/${me.v2_users.id}/documents/d`, `u/${me.v2_users.id}/sources/s/original.mp4`, `u/${me.v2_users.id}/renders/r.mp4`, `u/${them.v2_users.id}/films/f/clips/a.mp4`]) await w.R2.put(k, { byteLength: 10 });
  const before = Object.fromEntries(w.tables.map((t) => [t, w.count(t)]));
  assert.ok(w.tables.every((t) => before[t] === 2), "two people, a row each, in every table");
  assert.deepEqual(await closeAccount(w.env, String(me.v2_users.id), "ME@example.com "), { ok: true });
  const mine = [String(me.v2_users.id), "me@example.com", ...Object.values(me).map((r) => String(r.id ?? "")).filter(Boolean)];
  assert.deepEqual(w.left(me, mine).filter((t) => !KEPT.has(t)), [], "tables with something of theirs still in them");
  for (const t of KEPT) assert.deepEqual([w.count(t), w.count(t, "user_id = ?", me.v2_users.id)], [2, 0], `${t} keeps its row without the person`);
  for (const t of w.tables) if (!KEPT.has(t)) assert.equal(w.count(t), 1, `${t}: the other person's row is the one left`);
  assert.deepEqual([...w.R2.objects.keys()].sort(), [`u/${them.v2_users.id}/films/f/clips/a.mp4`, "u/x/a"], "every file under their folder, across pages, and no other");
});

test("ACCEPTANCE: a project deleted for good takes everything under it; the person, their videos, their notes and everybody else's are as they were", async () => {
  const w = world(), me = w.seed("me"), them = w.seed("them"), user = String(me.v2_users.id), id = String(me.v2_projects.id);
  for (const k of [`u/${user}/films/${id}/clips/a.mp4`, `u/${user}/films/${id}/music/b.mp3`, `u/${user}/films/${id}/voices/c.m4a`, `u/${user}/films/other/clips/a.mp4`, `u/${user}/sources/s/original.mp4`]) await w.R2.put(k, { byteLength: 7 });
  assert.deepEqual(await purge(w.env, "project", id, user), { ok: false, freedBytes: 0 }, "only from the bin");
  w.raw.prepare("UPDATE v2_projects SET deleted_at = 1 WHERE id = ?").run(id);
  assert.deepEqual(await purge(w.env, "project", id, "somebody-else"), { ok: false, freedBytes: 0 });
  const out = await purge(w.env, "project", id, user);
  assert.deepEqual([out.ok, out.freedBytes >= 21], [true, true]);
  assert.deepEqual(w.tables.filter((t) => w.raw.prepare(`PRAGMA table_info(${t})`).all().some((c) => (c as Col).name === "project_id") && w.count(t, "project_id = ?", id)), [], "nothing says it is this project's");
  assert.equal(w.count("v2_projects"), 1);
  assert.equal(w.count("trash", "entity_id = ?", id), 0, "and it is out of the bin");
  for (const t of ["film_plans", "film_clips", "film_takes", "scout_runs", "scout_ledger", "scout_missions", "beats", "takes", "plans", "plan_beats", "renders", "receipt_pages", "home_fetch_jobs"]) assert.equal(w.count(t), 1, `${t}: only the other person's`);
  assert.deepEqual([w.count("piles"), w.count("piles", "project_id IS NULL")], [2, 1], "the pile stays, without its film");
  for (const t of ["v2_users", "sources", "segments", "v2_clips", "documents", "jobs", "usage_events", "own_keys"]) assert.equal(w.count(t), 2, `${t} is not a project's`);
  assert.deepEqual([...w.R2.objects.keys()].sort(), [`u/${user}/films/other/clips/a.mp4`, `u/${user}/sources/s/original.mp4`]);
  void them;
});

test("ACCEPTANCE: a video deleted for good takes its transcript, its moments, the cuts of it and a clip of it on a film's shot; other films stay", async () => {
  const w = world(), me = w.seed("me"), user = String(me.v2_users.id), id = String(me.sources.id);
  w.seed("them");
  /* A film of their own that is not a cut of this video, with a clip of it placed on a shot. */
  const film = await createFilmFromScript((w.env as { DB: D1Database }).DB, user, { title: "Mine", script: "One line. Another line." });
  w.raw.prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, off, created_at, source_id, start_ms, own_sound) VALUES ('fc9', ?, 's1', 0, 'k', 'video/mp4', 0, 1, ?, 0, 0)").run(film, id);
  await w.R2.put(`u/${user}/sources/${id}/original.mp4`, { byteLength: 5 });
  await w.R2.put(`u/${user}/sources/${id}/frames/1.jpg`, { byteLength: 5 });
  w.raw.prepare("UPDATE sources SET deleted_at = 1 WHERE id = ?").run(id);
  assert.equal((await purge(w.env, "source", id, user)).ok, true);
  for (const t of ["sources", "segments", "v2_clips", "moment_sound", "upload_parts", "same_sound", "v2_clip_threads", "eval_labels"]) assert.equal(w.count(t), 1, `${t}: only the other person's`);
  assert.deepEqual([w.count("v2_projects", "id = ?", film), w.count("film_plans", "project_id = ?", film), w.count("film_clips", "id = 'fc9'")], [1, 1, 0]);
  assert.equal(w.count("v2_projects", "id = ?", me.v2_projects.id), 0, "the cut of that one video went with it");
  assert.equal(w.count("v2_users"), 2);
  assert.equal([...w.R2.objects.keys()].length, 0);
});
