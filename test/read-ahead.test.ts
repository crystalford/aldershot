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
import { ahead, behind, readAhead } from "../src/read-ahead.ts";
import { fakeD1 } from "./helpers/fake-d1.ts";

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
