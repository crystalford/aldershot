/**
 * THE SHIPPING JUDGE, MEASURED ON THE LIVE MODELS — from CI, which can reach
 * Workers AI (the sandbox the code is written in cannot).
 *
 * It runs `judge()` itself — the same prompts, schema, re-ask and structural
 * downgrade — over eval/adversarial.jsonl, overriding only which model
 * answers and how hard it thinks, as scripts/eval-model.cjs does through
 * /api/eval/score. Scored the way that script scores: FALSE SUPPORT (said
 * "backs" when it doesn't) is the number that matters, because it is
 * invariant 4 failing; MISSED SUPPORT is the other direction, a judge that
 * says no to everything. Plus how long each claim took and what it spent.
 *
 * One setting per run (PROBE_JUDGE), so .github/workflows/probe-judge.yml
 * runs the settings side by side. Each run starts with an empty call cache:
 * a measurement answered from storage measures nothing.
 */
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { judge, type Candidate } from "../src/judge.ts";
import { resolveFor, type Effort, type Resolved } from "../src/models.ts";
import { fakeD1 } from "../test/helpers/fake-d1.ts";

const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID, TOKEN = process.env.CLOUDFLARE_API_TOKEN;
if (!ACCOUNT || !TOKEN) { console.log("no Cloudflare credentials in this run"); process.exit(1); }
const [modelId, effortRaw] = (process.env.PROBE_JUDGE ?? "@cf/zai-org/glm-5.3:default").split(":") as [string, string];
const RUNS = Number(process.env.PROBE_RUNS ?? 2);
const WORKERS = Number(process.env.PROBE_WORKERS ?? 1);

const shipping = resolveFor("judge", {});
const model: Resolved = { ...shipping, id: modelId, ...(effortRaw === "default" ? { effort: undefined } : { effort: effortRaw as Effort }) };

/* Workers AI over its REST API, shaped as env.AI. */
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
const freshDb = () => {
  const d = new DatabaseSync(":memory:");
  const sql = readFileSync(new URL("../migrations/schema.sql", import.meta.url), "utf8");
  for (const t of ["pool_health", "call_cache"]) d.exec(sql.split(";").find((x) => new RegExp(`create table if not exists ${t}\\s*\\(`, "i").test(x))! + ";");
  return fakeD1(d);
};

type Row = { claimId: string; claim: string; category: string; judgements: Array<{ clipId: string; verdict: string; quote: string }> };
const set: Row[] = readFileSync(new URL("../eval/adversarial.jsonl", import.meta.url), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));

console.log(`== ${modelId} @ ${effortRaw} — ${set.length} claims, ${RUNS} runs`);
const rates: number[] = [];
for (let run = 1; run <= RUNS; run++) {
  const env = { AI, DB: freshDb() } as never;
  let said = 0, wrong = 0, real = 0, missed = 0, failed = 0, tokensOut = 0;
  const secs: number[] = [];
  const bad: string[] = [];
  /* One claim at a time by default: five settings side by side at three each
     ran the account into its rate limit on 1 Dec and measured the limit. */
  const queue = [...set];
  const work = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const cands: Candidate[] = c.judgements.map((j) => ({ id: j.clipId, quote: j.quote }));
      const t0 = Date.now();
      try {
        const out = await judge(env, c.claim, cands, { model });
        secs.push((Date.now() - t0) / 1000);
        tokensOut += out.tokensOut;
        for (const j of out.judgements) {
          const truth = c.judgements.find((x) => x.clipId === j.id)?.verdict;
          if (!truth) continue;
          if (j.said === "backs") { said += 1; if (truth !== "backs") { wrong += 1; bad.push(`false support · ${c.category} · "${c.claim}"`); } }
          if (truth === "backs") { real += 1; if (j.said !== "backs") { missed += 1; bad.push(`missed · ${c.category} · "${c.claim}" (said ${j.said})`); } }
        }
      } catch (e) {
        failed += 1;
        bad.push(`failed · "${c.claim}" — ${String(e).slice(0, 140)}`);
      }
    }
  };
  await Promise.all(Array.from({ length: WORKERS }, work));
  secs.sort((a, b) => a - b);
  const rate = said ? wrong / said : 0;
  rates.push(rate);
  console.log(`  run ${run}: FALSE SUPPORT ${(rate * 100).toFixed(1)}% (${wrong} of ${said}) · missed ${missed} of ${real} real · failed ${failed} · median ${secs[Math.floor(secs.length / 2)]?.toFixed(1)}s · 90th ${secs[Math.floor(secs.length * 0.9)]?.toFixed(1)}s · ${Math.round(tokensOut / set.length)} tokens out a claim`);
  for (const b of bad) console.log(`     ${b}`);
}
console.log(`  RANGE false support ${(Math.min(...rates) * 100).toFixed(1)}% to ${(Math.max(...rates) * 100).toFixed(1)}%`);
