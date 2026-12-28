/**
 * READ AHEAD (the film page took three seconds; the owner, 26 Dec: "the film
 * page is slow"). A page that asks the database twenty-eight things one after
 * another waits for twenty-eight trips there and back, and nearly all of them
 * don't depend on each other. This is the database with a short memory: ask
 * for what the page is going to want, all at once and without waiting, and
 * when the page's own code asks for it, in its own order, the answer is
 * already on its way.
 *
 * FOR ONE PAGE AND NO LONGER. It is made for a request and thrown away with
 * it. Anything written through it forgets what was read of the tables
 * written to, so a page that writes and reads back sees what it wrote. What
 * somebody else writes in the meantime is seen by the next page, as it always
 * was for whatever had been read already.
 */
type Kept = { sql: string; answer: Promise<unknown> };
const READS = /^\s*select\b/i, WRITTEN = /\b(?:insert\s+(?:or\s+\w+\s+)?into|replace\s+into|update(?:\s+or\s+\w+)?|delete\s+from)\s+["`[]?(\w+)/gi;
const ASKS = new Set(["all", "first", "run", "raw"]);
const TRUE = Symbol("the statement itself"), BEHIND = Symbol("the database itself");
/** The database behind one of these, for a job a page starts: a job outlives the page and what the page remembers. Any other is itself. */
export const behind = (db: D1Database): D1Database => (db as unknown as Record<symbol, D1Database | undefined>)?.[BEHIND] ?? db;

export function readAhead(real: D1Database): D1Database {
  const kept = new Map<string, Kept>();
  const forget = (sql: string): void => {
    const tables = [...sql.matchAll(WRITTEN)].map((m) => m[1]);
    /* A write nobody can read the tables of forgets everything. */
    if (!tables.length) return kept.clear();
    for (const [k, v] of kept) if (tables.some((t) => new RegExp(`\\b${t}\\b`, "i").test(v.sql))) kept.delete(k);
  };
  const statement = (st: D1PreparedStatement, sql: string, bound: string): D1PreparedStatement =>
    new Proxy(st, {
      get(t, k) {
        if (k === TRUE) return { st: t, sql };
        const f = Reflect.get(t, k) as unknown;
        if (typeof f !== "function") return f;
        if (k === "bind") return (...a: unknown[]) => statement(t.bind(...a), sql, a.every((x) => x === null || ["string", "number", "boolean"].includes(typeof x)) ? JSON.stringify(a.map((x) => [typeof x, x])) : `${bound}#${Math.random()}`);
        if (!ASKS.has(String(k))) return f.bind(t);
        return (...a: unknown[]) => {
          const go = () => (f as (...a: unknown[]) => Promise<unknown>).apply(t, a);
          if (!READS.test(sql)) { forget(sql); return go().finally(() => forget(sql)); }
          const key = `${String(k)} ${JSON.stringify(a)} ${bound} ${sql}`, had = kept.get(key);
          if (had) return had.answer;
          const answer = go();
          kept.set(key, { sql, answer });
          /* One that failed is asked again. */
          answer.catch(() => kept.delete(key));
          return answer;
        };
      },
    });
  return new Proxy(real, {
    get(t, k) {
      if (k === BEHIND) return t;
      if (k === "prepare") return (sql: string) => statement(t.prepare(sql), sql, "");
      if (k === "batch")
        return (list: D1PreparedStatement[]) => {
          const all = list.map((x) => (x as unknown as Record<symbol, { st: D1PreparedStatement; sql: string } | undefined>)[TRUE] ?? { st: x, sql: "" }), over = () => all.forEach((x) => { if (!READS.test(x.sql)) forget(x.sql); });
          over();
          return t.batch(all.map((x) => x.st)).finally(over);
        };
      const f = Reflect.get(t, k) as unknown;
      return typeof f === "function" ? (...a: unknown[]) => { kept.clear(); return (f as (...a: unknown[]) => unknown).apply(t, a); } : f;
    },
  });
}

/** Ask for all of these now, and wait for none of them. One that fails, fails where the page asks for it. */
export const ahead = (...asks: Array<() => Promise<unknown>>): void => { for (const f of asks) void Promise.resolve().then(f).catch(() => undefined); };
