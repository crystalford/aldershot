/**
 * HOW WELL EACH MODEL READS A SENTENCE INTO THE CUT'S RULES — measured from
 * CI against the live models (the sandbox can't reach them; GitHub's runners
 * can).
 *
 * eval/cut-route.jsonl: sentences the patterns don't catch (a test holds the
 * set to that), each with the rules it means — or none, for a question, a
 * remark or a stray word. Each goes through the product's own call
 * (src/breaker.ts callRouted, with src/cut-route.ts's prompt and schema) and
 * is read by the product's own reader, so what is measured is what ships.
 *
 * Scored strictly: RIGHT is the whole set of rules, no more and no fewer.
 * WRONG RULE is the number that matters most — a rule nobody asked for is a
 * cut that changed under somebody — and is counted on its own. MISSED is a
 * sentence that asked for something and got nothing, which only costs the
 * person a retype.
 *
 * Run with .github/workflows/probe-cut-route.yml (a probe-cut-route/**
 * branch, or by hand). Prints nothing from production: the set is the repo's.
 */
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { callRouted } from "../src/breaker.ts";
import { resolveFor, type Effort, type Resolved } from "../src/models.ts";
import { CUT_ROUTE_SCHEMA, CUT_ROUTE_VERSION, cutRouteSystem, cutRouteUser, readChoices, rulesFrom, type Choice } from "../src/cut-route.ts";
import { fakeD1 } from "../test/helpers/fake-d1.ts";

const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID, TOKEN = process.env.CLOUDFLARE_API_TOKEN;
if (!ACCOUNT || !TOKEN) { console.log("no Cloudflare credentials in this run"); process.exit(1); }

const AI = {
  run: async (m: string, input: unknown) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai/run/${m}`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(input) });
      if (res.status === 429) { await new Promise((r) => setTimeout(r, 5000 * 2 ** attempt)); continue; }
      const j = (await res.json()) as { result?: unknown; errors?: unknown };
      if (!res.ok) throw new Error(`HTTP ${res.status} ${JSON.stringify(j.errors).slice(0, 200)}`);
      return j.result;
    }
    throw new Error("HTTP 429, five times");
  },
};
/* A fresh store per model: an answer from the cache measures nothing. */
const freshDb = () => {
  const d = new DatabaseSync(":memory:");
  const sql = readFileSync(new URL("../migrations/schema.sql", import.meta.url), "utf8");
  for (const t of ["pool_health", "call_cache"]) d.exec(sql.split(";").find((x) => new RegExp(`create table if not exists ${t}\\s*\\(`, "i").test(x))! + ";");
  return fakeD1(d);
};

type Row = { said: string; rules: Choice[] };
const SET: Row[] = readFileSync(new URL("../eval/cut-route.jsonl", import.meta.url), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));

/* A rule as one comparable string, after the product's own clean-up. */
const keyOf = (r: { kind: string; tag?: string; order?: string; secs?: number }) => `${r.kind}:${r.tag ?? r.order ?? r.secs ?? ""}`;
const want = (row: Row) => rulesFrom(row.rules).map(keyOf).sort().join(" ");

const shipping = resolveFor("route", {});
const SETTINGS = (process.env.PROBE_MODELS ?? `${shipping.id}:low,@cf/zai-org/glm-5.3:low`).split(",");

for (const setting of SETTINGS) {
  const [id, effort] = setting.split(":");
  const model: Resolved = { ...shipping, id, ...(effort && effort !== "default" ? { effort: effort as Effort } : { effort: undefined }) };
  const env = { AI, DB: freshDb() } as never;
  let right = 0, extra = 0, missed = 0, outside = 0;
  const secs: number[] = [];
  const wrong: string[] = [];
  for (const row of SET) {
    const t0 = Date.now();
    let got: string | null = null;
    try {
      const out = await callRouted(env, "route", model, { system: cutRouteSystem(), user: cutRouteUser(row.said), maxTokens: 2000, schema: CUT_ROUTE_SCHEMA as unknown as Record<string, unknown> }, { promptVersion: CUT_ROUTE_VERSION, where: "probe-cut-route" });
      const choices = readChoices(out.raw);
      if (choices) got = rulesFrom(choices).map(keyOf).sort().join(" ");
    } catch (e) {
      wrong.push(`${row.said} → failed: ${String(e).slice(0, 120)}`);
    }
    secs.push((Date.now() - t0) / 1000);
    const w = want(row);
    if (got === null) { outside += 1; if (!wrong.some((x) => x.startsWith(row.said))) wrong.push(`${row.said} → (no answer in the schema)`); continue; }
    if (got === w) { right += 1; continue; }
    const g = new Set(got.split(" ").filter(Boolean)), e = new Set(w.split(" ").filter(Boolean));
    if ([...g].some((k) => !e.has(k))) extra += 1;
    if ([...e].some((k) => !g.has(k))) missed += 1;
    wrong.push(`${row.said} → [${got || "nothing"}] (meant [${w || "nothing"}])`);
  }
  secs.sort((a, b) => a - b);
  console.log(`\n== ${setting}: RIGHT ${right} of ${SET.length} · WRONG RULE ${extra} · missed ${missed} · outside the schema ${outside} · median ${secs[Math.floor(secs.length / 2)]?.toFixed(1)}s · 90th ${secs[Math.floor(secs.length * 0.9)]?.toFixed(1)}s`);
  for (const w of wrong) console.log(`     ${w}`);
}
