/**
 * THE TABLES, CHECKED WITH ONE QUESTION (src/schema.ts, ensureV2Schema).
 *
 * Acceptance in the person's terms: the first page opened after a quiet spell
 * doesn't wait for a hundred checks that find nothing to do; and a new
 * version that needs a new table or column still makes it before anything
 * asks for it, whatever state the database was left in.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fakeD1 } from "./helpers/fake-d1.ts";

let n = 0;
/** What a new copy of the Worker is: the same code, and nothing remembered. */
const fresh = async (): Promise<typeof import("../src/schema.ts")> => import(`../src/schema.ts?copy=${++n}`);
function made() {
  const raw = new DatabaseSync(":memory:"), d = fakeD1(raw) as unknown as D1Database;
  let trips = 0;
  const db = { prepare: (sql: string) => { const wrap = (st: D1PreparedStatement): D1PreparedStatement => new Proxy(st, { get: (t, k) => (k === "bind" ? (...a: unknown[]) => wrap(t.bind(...a)) : k === "__raw" ? t : ["all", "first", "run"].includes(String(k)) ? (...a: unknown[]) => { trips++; return (Reflect.get(t, k) as (...a: unknown[]) => unknown).apply(t, a); } : Reflect.get(t, k)) }); return wrap(d.prepare(sql)); }, batch: (list: Array<D1PreparedStatement & { __raw?: D1PreparedStatement }>) => { trips++; return d.batch(list.map((x) => x.__raw ?? x)); } } as unknown as D1Database;
  return { raw, db, trips: () => { const t = trips; trips = 0; return t; } };
}
const has = (raw: DatabaseSync, table: string, column: string) => (raw.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).some((c) => c.name === column);

test("ACCEPTANCE: an empty database gets everything, and the next copy of the Worker asks one question", async () => {
  const { raw, db, trips } = made(), first = await fresh();
  await first.ensureV2Schema(db);
  assert.ok(has(raw, "film_clips", "light") && trips() > 50);
  await first.ensureV2Schema(db);
  assert.equal(trips(), 0);
  await (await fresh()).ensureV2Schema(db);
  assert.equal(trips(), 1);
});

test("ACCEPTANCE: a database another version left is brought up to this one", async () => {
  const { raw, db, trips } = made();
  await (await fresh()).ensureV2Schema(db);
  raw.exec("ALTER TABLE film_clips DROP COLUMN light");
  raw.exec("UPDATE schema_now SET mark = 'the one before'");
  trips();
  await (await fresh()).ensureV2Schema(db);
  assert.ok(has(raw, "film_clips", "light") && trips() > 50);
  await (await fresh()).ensureV2Schema(db);
  assert.equal(trips(), 1, "and the mark is this one's now");
});

test("one stopped halfway isn't marked as finished", async () => {
  const { db } = made(), s = await fresh(), broken = { prepare: (sql: string) => { if (/PRAGMA table_info\(film_clips\)/.test(sql)) throw new Error("gone away"); return db.prepare(sql); }, batch: db.batch } as unknown as D1Database;
  await assert.rejects(s.ensureV2Schema(broken));
  assert.equal(await db.prepare("SELECT mark FROM schema_now WHERE id = 1").first(), null);
  await s.ensureV2Schema(db);
  assert.equal((await db.prepare("SELECT mark FROM schema_now WHERE id = 1").first<{ mark: string }>())!.mark, s.schemaMark());
});
