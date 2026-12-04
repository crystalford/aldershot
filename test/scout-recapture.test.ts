/**
 * THE STOPPING RULE'S CROSS-CHECK, FED REAL NUMBERS (src/scout-adapters.ts
 * `families`, src/scout-store.ts writeSourceFamilies and recaptureCounts,
 * src/scout-job.ts).
 *
 * Capture–recapture reads how much the direct and the crowd queries overlap.
 * A source both found was stored once, the second find dropped, and the
 * estimate was called with (0, 0, 0, 0) — written down as a deferral on 28
 * Oct. Held here: the search round says which family returned which source,
 * once per pair; that survives storing; the four numbers are counted in
 * verified moments from the rows; and the job passes them, not zeroes.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fakeD1 } from "./helpers/fake-d1.ts";
import { QuotaLedger, runSearches, type AdapterName, type Family, type Quota, type QuotaStore, type ScoutAdapter, type SourceCandidate } from "../src/scout-adapters.ts";
import { recaptureCounts, writeSourceFamilies } from "../src/scout-store.ts";
import { recapture } from "../src/scout-stop.ts";

const SCHEMA = readFileSync(join(import.meta.dirname, "../migrations/schema.sql"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
function db() {
  const d = new DatabaseSync(":memory:");
  /* The counts are what is under test; the project and the beats the rows point at are not built here. */
  d.exec("PRAGMA foreign_keys = OFF");
  for (const name of ["v2_users", "v2_projects", "scout_runs", "scout_beats", "plan_beats", "scout_sources", "scout_ledger", "scout_source_families"]) {
    const ddl = SCHEMA.split(";").find((s) => new RegExp(`create table if not exists ${name}\\s*\\(`, "i").test(s));
    assert.ok(ddl, `migrations/schema.sql has no ${name} — run \`npm run schema\``);
    d.exec(ddl + ";");
    for (const m of SCHEMA.matchAll(/ALTER TABLE (\w+) ADD COLUMN (\w+) .*?;/gi)) {
      if (m[1].toLowerCase() !== name) continue;
      if (!d.prepare(`PRAGMA table_info(${name})`).all().some((c) => c.name === m[2])) d.exec(m[0]);
    }
  }
  return d;
}

const store = (): QuotaStore => {
  const rows = new Map<string, number>();
  return { async spent(a, day) { return rows.get(a + day) ?? 0; }, async add(a, day, u) { rows.set(a + day, (rows.get(a + day) ?? 0) + u); } };
};
const FREE: Quota = { daily: 0, scope: "none", perSearch: 0, perMetadata: 0, unit: "call" };
/** An adapter whose answer depends on the query: the ids after the colon. "direct: a,b" returns sources a and b. */
const adapter = (name: AdapterName): ScoutAdapter => ({
  name,
  quota: FREE,
  async search(query: string, _f: Family): Promise<SourceCandidate[]> {
    return query.split(":")[1].split(",").map((id) => ({ adapter: name, externalId: id.trim(), url: `https://example.test/${id.trim()}`, title: id.trim() }));
  },
});
const ask = (family: Family, query: string, a: AdapterName = "youtube") => ({ adapter: a, beatId: "B1", family, query });

test("a search round says which family returned which source, once per pair — and a source two families found is two pairs", async () => {
  const out = await runSearches(
    [ask("direct", "one: a,b"), ask("crowd", "two: b,c"), ask("direct", "three: a"), ask("vocab", "four: c"), ask("crowd", "five: z", "websearch")],
    new Map<AdapterName, ScoutAdapter>([["youtube", adapter("youtube")], ["websearch", adapter("websearch")]]),
    new QuotaLedger(store()),
  );
  const pairs = out.families.map((f) => `${f.adapter}/${f.externalId}/${f.family}`).sort();
  assert.deepEqual(pairs, ["websearch/z/crowd", "youtube/a/direct", "youtube/b/crowd", "youtube/b/direct", "youtube/c/crowd", "youtube/c/vocab"]);
  /* The flat list still has every return, as it always did; the store keeps one of each. */
  assert.equal(out.candidates.length, 7);
});

test("stored once per pair, however often it is written; the counts are verified moments by the family that found their source", async () => {
  const d = db();
  const D = fakeD1(d) as unknown as D1Database;
  d.exec(`INSERT INTO scout_runs (id, project_id, trigger, created_at) VALUES ('r1','p','ask',1), ('r2','p','ask',1)`);
  const src = (id: string, run: string, ext: string) => d.prepare("INSERT INTO scout_sources (id, run_id, adapter, external_id, url, title, fetched_at) VALUES (?,?,?,?,?,?,1)").run(id, run, "youtube", ext, "u", ext);
  const moment = (id: string, run: string, source: string, verify = "verified") =>
    d.prepare("INSERT INTO scout_ledger (id, run_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,1)").run(id, run, "subject", source, "q", "q", "[]", 0, 1, verify);
  /* a: direct only. b: both. c: crowd only. s: snowballed, neither. */
  for (const ext of ["a", "b", "c", "s"]) src(`S${ext}`, "r1", ext);
  const pairs = [
    { adapter: "youtube", externalId: "a", family: "direct" }, { adapter: "youtube", externalId: "b", family: "direct" },
    { adapter: "youtube", externalId: "b", family: "crowd" }, { adapter: "youtube", externalId: "c", family: "crowd" },
    { adapter: "youtube", externalId: "s", family: "seed" }, { adapter: "youtube", externalId: "c", family: "vocab" },
  ];
  await writeSourceFamilies(D, "r1", pairs, 10);
  await writeSourceFamilies(D, "r1", pairs, 20);
  assert.equal((d.prepare("SELECT COUNT(*) AS n FROM scout_source_families").get() as { n: number }).n, 6, "a second write of the same pairs adds nothing");
  assert.equal((d.prepare("SELECT MIN(first_at) AS t, MAX(first_at) AS u FROM scout_source_families").get() as { t: number; u: number }).u, 10, "and keeps when it was first found");
  assert.deepEqual(await recaptureCounts(D, "r1"), { n1: 0, n2: 0, m: 0, found: 0 }, "no moments yet");

  /* Moments: 2 in a, 3 in b, 1 in c, 1 in s — and things that must not count. */
  moment("m1", "r1", "Sa"); moment("m2", "r1", "Sa");
  moment("m3", "r1", "Sb"); moment("m4", "r1", "Sb"); moment("m5", "r1", "Sb");
  moment("m6", "r1", "Sc");
  moment("m7", "r1", "Ss");
  moment("x1", "r1", "Sb", "rejected");
  moment("x2", "r1", "Sa", "paraphrase");
  /* Another run with the same source ids from the platform: its families and moments are its own. */
  src("T", "r2", "a");
  await writeSourceFamilies(D, "r2", [{ adapter: "youtube", externalId: "a", family: "crowd" }], 30);
  moment("y1", "r2", "T");

  assert.deepEqual(await recaptureCounts(D, "r1"), { n1: 5, n2: 4, m: 3, found: 7 });
  assert.deepEqual(await recaptureCounts(D, "r2"), { n1: 0, n2: 1, m: 0, found: 1 });

  /* What the stop makes of them: 5·4/3 ≈ 6.67 against 7 found is close to all of it; nothing to compare says so. */
  const r1 = await recaptureCounts(D, "r1");
  const est = recapture(r1.n1, r1.n2, r1.m, r1.found);
  assert.deepEqual([est.estimate, est.moreOutThere], [6.67, false]);
  assert.equal(recapture(0, 1, 0, 1).moreOutThere, false);
  /* Two families that found plenty and share little: there is more out there. */
  assert.equal(recapture(10, 10, 2, 18).moreOutThere, true);
});

test("the job writes the pairs beside the sources and passes the counts, not zeroes", () => {
  const job = readFileSync("src/scout-job.ts", "utf8");
  assert.match(job, /await writeSources\(env\.DB, job\.runId, out\.candidates\);\s*await writeSourceFamilies\(env\.DB, job\.runId, out\.families\);/);
  assert.match(job, /const \[counters, seen\] = await Promise\.all\(\[runCounters\(env\.DB, job\.runId\), recaptureCounts\(env\.DB, job\.runId\)\]\);/);
  assert.match(job, /recapture: recapture\(seen\.n1, seen\.n2, seen\.m, seen\.found\),/);
  assert.doesNotMatch(job.replace(/\/\*[\s\S]*?\*\//g, ""), /recapture\(0, 0, 0, 0\)/);
});
