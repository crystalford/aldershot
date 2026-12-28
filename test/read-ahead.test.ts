/**
 * READ AHEAD (src/read-ahead.ts).
 *
 * Acceptance in the person's terms: the film page opens sooner, and shows
 * exactly what it would have: a page that writes something and reads it back
 * sees it written.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { ahead, behind, readAhead, went } from "../src/read-ahead.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { clipsArriving, queueFinds } from "../src/home-arriving.ts";
import { FETCHED_TERMS, wantedOf } from "../src/home-fetch.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

function made() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("CREATE TABLE films (id TEXT, name TEXT); CREATE TABLE notes (film TEXT, says TEXT); INSERT INTO films VALUES ('a', 'One'), ('b', 'Two')");
  const asked: string[] = [], d = fakeD1(raw) as unknown as D1Database;
  const real = { ...d, prepare: (sql: string) => { const st = d.prepare(sql), note = (x: D1PreparedStatement): D1PreparedStatement => new Proxy(x, { get: (t, k) => (k === "bind" ? (...a: unknown[]) => note(t.bind(...a)) : ["all", "first", "run"].includes(String(k)) ? (...a: unknown[]) => { asked.push(sql); return (Reflect.get(t, k) as (...a: unknown[]) => unknown).apply(t, a); } : Reflect.get(t, k)) }); return note(st); }, batch: (x: D1PreparedStatement[]) => d.batch(x) } as unknown as D1Database;
  return { raw, real, db: readAhead(real), asked, name: async (db: D1Database, id: string) => (await db.prepare("SELECT name FROM films WHERE id = ?").bind(id).first<{ name: string }>())?.name };
}

test("ACCEPTANCE: what was asked for ahead isn't asked for again, and each question gets its own answer", async () => {
  const { db, asked, name } = made();
  ahead(() => name(db, "a"), () => name(db, "b"));
  assert.deepEqual([await name(db, "a"), await name(db, "b"), await name(db, "a")], ["One", "Two", "One"]);
  assert.equal(asked.length, 2);
  assert.equal((await db.prepare("SELECT name FROM films WHERE id = ?").bind("a").all()).results.length, 1, "asked for as a list it is a list");
});

test("ACCEPTANCE: what is written is seen, whichever way it was written, and only what it was written to is asked again", async () => {
  const { db, asked, name } = made(), notes = async () => (await db.prepare("SELECT says FROM notes").all()).results.length;
  assert.deepEqual([await name(db, "a"), await notes()], ["One", 0]);
  await db.prepare("UPDATE films SET name = ? WHERE id = ?").bind("Uno", "a").run();
  assert.equal(await name(db, "a"), "Uno");
  const n = asked.length;
  assert.equal(await notes(), 0);
  assert.equal(asked.length, n, "the notes weren't touched");
  await db.prepare("INSERT OR IGNORE INTO notes (film, says) VALUES ('a', 'x')").run();
  assert.equal(await notes(), 1);
  await db.batch([db.prepare("DELETE FROM notes WHERE film = ?").bind("a"), db.prepare("UPDATE films SET name = 'Ein' WHERE id = 'a'")]);
  assert.deepEqual([await name(db, "a"), await notes()], ["Ein", 0]);
});

test("ACCEPTANCE: what is asked for in the same moment is one trip, and one that can't be answered doesn't take the others with it", async () => {
  const { db, asked, name } = made();
  assert.deepEqual(await Promise.all([name(db, "a"), name(db, "b"), name(db, "nobody"), db.prepare("SELECT name, id FROM films WHERE id = 'b'").first("name"), db.prepare("SELECT id FROM films ORDER BY id").all().then((r) => r.results.map((x) => x.id))]), ["One", "Two", undefined, "Two", ["a", "b"]]);
  assert.deepEqual(went(db), { trips: 1, asked: 5, from: "TEST" });
  const bad = db.prepare("SELECT nothing FROM nowhere").all(), again = db.prepare("SELECT COUNT(*) AS n FROM films").first("n");
  await assert.rejects(async () => bad);
  assert.equal(await again, 2);
  /* What was asked for before something is written goes first, and sees what was there. */
  const n = asked.length, before = db.prepare("SELECT name AS was FROM films WHERE id = 'a'").first("was"), write = db.batch([db.prepare("UPDATE films SET name = 'Uno' WHERE id = 'a'")]);
  assert.deepEqual([await before, (await write).length, await name(db, "a")], ["One", 1, "Uno"]);
  assert.match(asked[n], /AS was/);
  const m = asked.length, then = db.prepare("SELECT name AS now FROM films WHERE id = 'a'").first("now"), run = db.prepare("UPDATE films SET name = 'Eins' WHERE id = 'a'").run();
  await run;
  assert.equal(await then, "Uno");
  assert.match(asked[m], /AS now/);
});

test("a read still under way when something is written isn't kept", async () => {
  const { db, name } = made(), early = name(db, "a");
  await db.prepare("UPDATE films SET name = 'Uno' WHERE id = 'a'").run();
  await early;
  assert.equal(await name(db, "a"), "Uno");
});

test("one read while a write is on its way, before it lands or as it does, isn't kept either", async () => {
  /* A database that takes a moment to write, as a real one does. */
  const { raw, real } = made(), slow = { ...real, prepare: (sql: string) => { const st = real.prepare(sql); return /^update/i.test(sql) ? ({ bind: () => st, run: async () => { await new Promise((r) => setTimeout(r, 10)); return st.run(); } } as unknown as D1PreparedStatement) : st; }, batch: async (x: D1PreparedStatement[]) => { await new Promise((r) => setTimeout(r, 10)); return real.batch(x); } } as unknown as D1Database;
  const db = readAhead(slow), name = async () => (await db.prepare("SELECT name FROM films WHERE id = 'a'").first<{ name: string }>())!.name;
  await name();
  let write: Promise<unknown> = db.prepare("UPDATE films SET name = 'Uno' WHERE id = 'a'").run();
  assert.equal(await name(), "One");
  await write;
  assert.equal(await name(), "Uno");
  write = db.batch([db.prepare("DELETE FROM films WHERE id = 'b'"), db.prepare("INSERT INTO films VALUES ('c', 'x')")]);
  const count = async () => (await db.prepare("SELECT COUNT(*) AS n FROM films").first<{ n: number }>())!.n;
  raw.exec("INSERT INTO films VALUES ('d', 'y')");
  assert.equal(await count(), 3);
  await write;
  assert.equal(await count(), 3);
  assert.ok((await db.prepare("SELECT id FROM films WHERE id = 'c'").all()).results.length === 1);
  raw.exec("UPDATE films SET name = 'Zwei' WHERE id = 'd'");
});

test("asked again after it failed, it can work", async () => {
  const { raw, db } = made(), ask = async () => db.prepare("SELECT n FROM later").all();
  await assert.rejects(ask);
  raw.exec("CREATE TABLE later (n INTEGER)");
  assert.equal((await ask()).results.length, 0);
});

test("one that fails ahead fails where it is asked for, and not before", async () => {
  const { db } = made(), bad = async () => db.prepare("SELECT nothing FROM nowhere").all();
  ahead(bad);
  await new Promise((r) => setTimeout(r, 5));
  await assert.rejects(async () => bad());
});

test("the film's page and a shot's page read ahead, and a job they start is handed the database itself", () => {
  const s = readFileSync("src/index.ts", "utf8"), { real, db } = made();
  for (const route of ['app.get("/p/:id/film", async', 'app.get("/p/:id/film/shot", async']) {
    const at = s.indexOf(route), body = s.slice(at, s.indexOf("\n});\n", at));
    assert.match(body, /c\.env = \{ \.\.\.c\.env, DB: readAhead\(c\.env\.DB\) \};/);
    assert.match(body, /ahead\(\.\.\.filmReads\(c\.env\.DB, id0\)\)/);
  }
  assert.equal(behind(db), real);
  assert.equal(behind(real), real, "one that remembers nothing is itself");
  const q = readFileSync("src/queue.ts", "utf8"), door = q.slice(q.indexOf("export async function dispatch("));
  assert.ok(door.indexOf("DB: behind(env.DB)") > 0 && door.indexOf("DB: behind(env.DB)") < door.indexOf("underCap(env.DB"), "before anything is asked of it");
});

test("ACCEPTANCE: a film of thirty clips asks about them in as many trips as a film of three, and opening it writes nothing when nothing is new", async () => {
  const owner = { id: "u1", is_owner: 1 }, tripsOf = async (n: number) => {
    const raw = new DatabaseSync(":memory:");
    schema(raw);
    const d = fakeD1(raw) as unknown as D1Database, url = (k: number) => `https://www.youtube.com/watch?v=spoken${String(k).padStart(5, "0")}`;
    const script = "# One\n\n" + Array.from({ length: n }, (_, k) => `"This is what he says, number ${k}."\n[clip: Him | ${url(k)} | 0:10-0:14 | A | public domain | own sound]\n\nAnd nobody answered him, ${k}.\n[clip: Nobody | ${url(k + 500)} | 0:10-0:14 | A | public domain]`).join("\n\n");
    const id = await createFilmFromScript(d, "u1", { title: "T", script }), plan = (await getFilmPlan(d, id))!;
    raw.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, made_at, seen_at) VALUES ('u1', 'h', 'abcd', 1, 2)").run();
    const first = await filmNow(d, id, plan);
    assert.equal(wantedOf(first.film, first.finds, first.clips).length, 2 * n);
    await queueFinds(d, owner, id, first);
    /* The ones who speak have come, and are heard; the others are still wanted. */
    raw.prepare("UPDATE home_fetch_jobs SET status = 'done', seconds = 14, r2_key = 'k' || block WHERE url IN (SELECT value FROM json_each(?))").run(JSON.stringify(Array.from({ length: n }, (_, k) => url(k))));
    raw.prepare(`INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, credit, from_url, licence) SELECT id, project_id, section, block, r2_key, 'video/mp4', 14000, 0, 5, 0, 1, 'A', url, '${FETCHED_TERMS}' FROM home_fetch_jobs WHERE status = 'done'`).run();
    const now = await filmNow(d, id, plan), asked: string[] = [];
    assert.equal(now.clips.filter((c) => c.ownSound).length, n);
    const seen = new Proxy(d, { get: (t, k) => (k === "prepare" ? (sql: string) => { asked.push(sql); return t.prepare(sql); } : Reflect.get(t, k)) }), page = readAhead(seen);
    await queueFinds(page, owner, id, now);
    assert.ok((await clipsArriving(page, owner, id, now))!.waiting === n);
    assert.deepEqual(asked.filter((x) => !/^\s*select/i.test(x)), [], "nothing is written");
    return went(page).trips;
  };
  const [few, many] = [await tripsOf(3), await tripsOf(30)];
  assert.equal(many, few);
  assert.ok(many <= 5, String(many));
});

test("every page about a film asks for it at once, and a press never does", () => {
  const s = readFileSync("src/index.ts", "utf8");
  for (const route of ["film/stamp", "film/export", "film/scenes", "film/fill", "film/look", "material"]) {
    const at = s.indexOf(`app.get("/p/:id/${route}", async (c) => {`), body = s.slice(at, s.indexOf("\n});\n", at));
    assert.ok(at > 0 && body.slice(0, 200).includes("readFilmAhead(c);"), route);
  }
  for (const [, body] of s.matchAll(/\napp\.post\("[^"]+", async \(c\) => \{([\s\S]*?)\n\}\);\n/g)) assert.doesNotMatch(body, /readFilmAhead\(|readAhead\(/);
});
