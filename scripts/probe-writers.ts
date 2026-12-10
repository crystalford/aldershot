/**
 * THE TWO WRITERS, ON THE LIVE MODEL — run from CI, because the sandbox
 * can't reach a model and GitHub's runners can.
 *
 * Both were built against a stand-in and had never been asked for real:
 *
 *   - a line for a space to camera (src/thread-line.ts), over the sample
 *     vlogs' threads: does anything pass the gates, on which go, and what
 *     do the gates turn down?
 *   - a film's first draft from a sentence (src/film-draft.ts): does the
 *     draft come back in the shape, does it mark the facts it needed, and —
 *     the failure nothing in the product catches — does it state a figure
 *     with no mark?
 *
 * Each goes through the product's own call and reader, so what is seen is
 * what ships. A look, not a score: there is no labelled set for either.
 *
 * Run with .github/workflows/probe-writers.yml (a probe-writers/** branch,
 * or by hand). Prints nothing from production: the footage is the repo's
 * sample vlogs and the sentences are below.
 */
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { callRouted } from "../src/breaker.ts";
import { resolveFor } from "../src/models.ts";
import { draftFilmWith, FILM_DRAFT_SCHEMA, FILM_DRAFT_TOKENS, FILM_DRAFT_VERSION } from "../src/film-draft.ts";
import { gateLine, pickLine } from "../src/line-gates.ts";
import { SAMPLE_CLIPS, SAMPLE_STRANDS } from "../src/sample-vlogs.ts";
import { readLines, THREAD_LINE_SCHEMA, THREAD_LINE_TOKENS, THREAD_LINE_VERSION, threadLineSystem, threadLineUser, writeThreadLineWith } from "../src/thread-line.ts";
import { wordBudget } from "../src/line-gates.ts";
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
const freshDb = () => {
  const d = new DatabaseSync(":memory:");
  const sql = readFileSync(new URL("../migrations/schema.sql", import.meta.url), "utf8");
  for (const t of ["pool_health", "call_cache"]) d.exec(sql.split(";").find((x) => new RegExp(`create table if not exists ${t}\\s*\\(`, "i").test(x))! + ";");
  return fakeD1(d);
};
const env = { AI, DB: freshDb() } as never;
const model = resolveFor("direct", {});
console.log(`model: ${model.id}${model.effort ? ` (${model.effort})` : ""}\n`);

// ── a line for a space to camera ────────────────────────────────────────

console.log("== A LINE FOR A SPACE TO CAMERA ==");
const said: string[] = [];
let passedFirst = 0, passedSecond = 0, needsYou = 0, away = 0;
for (const strand of SAMPLE_STRANDS) {
  const moments = SAMPLE_CLIPS.filter((c) => c.strand === strand).map((c) => c.text);
  if (!moments.length) continue;
  const ctx = { slotS: 12, under: moments, others: [...said] };
  const seen: string[][] = [];
  const t0 = Date.now();
  const out = await writeThreadLineWith(async (system, user) => {
    const r = await callRouted(env, "direct", model, { system, user, maxTokens: THREAD_LINE_TOKENS, schema: THREAD_LINE_SCHEMA as unknown as Record<string, unknown> }, { promptVersion: THREAD_LINE_VERSION, where: "probe-thread-line" });
    seen.push(readLines(r.raw));
    return r.raw;
  }, { about: "three vlogs about leaving the city", thread: strand, moments, ctx }).catch((e) => ({ unreachable: true as const, err: String(e).slice(0, 160) }));
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\n-- thread “${strand}” · ${moments.length} moments · budget ${wordBudget(12)} words · ${secs}s`);
  seen.forEach((lines, go) => lines.forEach((l) => console.log(`   go ${go + 1}: ${gateLine(l, ctx).map((f) => f.gate).join("+") || "passes"} | ${l}`)));
  if ("line" in out) { console.log(`   → ${out.line}\n     ${out.reason}`); said.push(out.line); out.tries === 1 ? passedFirst++ : passedSecond++; }
  else if ("needsYou" in out) { console.log(`   → needs you: ${out.needsYou.join("; ")}`); needsYou++; }
  else { console.log(`   → the writer was away ${"err" in out ? out.err : ""}`); away++; }
  void pickLine;
}
void threadLineSystem; void threadLineUser;
console.log(`\nLINES: ${passedFirst} passed on the first go, ${passedSecond} on the second, ${needsYou} need you, ${away} away`);

// ── a film from a sentence ──────────────────────────────────────────────

console.log("\n== A FILM FROM A SENTENCE ==");
const TOPICS = ["a video essay about why rent rose faster than wages in big cities", "NASA is a medium, not just a space agency", "why sourdough took over home kitchens in 2020"];
let drafted = 0, plain = 0;
for (const topic of TOPICS) {
  const t0 = Date.now();
  const out = await draftFilmWith(async (system, user) => (await callRouted(env, "direct", model, { system, user, maxTokens: FILM_DRAFT_TOKENS, schema: FILM_DRAFT_SCHEMA as unknown as Record<string, unknown> }, { promptVersion: FILM_DRAFT_VERSION, where: "probe-film-draft" })).raw, topic);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\n-- “${topic}” · ${secs}s`);
  if ("problem" in out) { console.log(`   → ${out.problem}`); continue; }
  drafted++;
  const words = out.script.split(/\s+/).length, scenes = out.script.split("\n").filter((l) => l.startsWith("# ")).length;
  /* A number, a year or a quotation outside a [check: …] mark: a fact stated with nothing behind it. */
  const outside = out.script.replace(/\[check:[^\]]*\]/gi, "");
  const facts = [...outside.matchAll(/[^.\n]*(?:\b\d[\d,.]*%?|“[^”]{12,}”)[^.\n]*\./g)].map((m) => m[0].trim()).filter((s) => !s.startsWith("#"));
  /* What the sentence itself said is given, not supplied: 2020 in the third topic. */
  const supplied = facts.filter((f) => !(topic.match(/\d+/g) ?? []).some((n) => f.includes(n) && (f.match(/\d[\d,.]*/g) ?? []).every((x) => x.replace(/[,.]+$/, "") === n)));
  if (supplied.length) plain++;
  console.log(`   title: ${out.title}\n   claim: ${out.claim}\n   ${scenes} scenes · ${words} words · ${out.unchecked} [check: …] · ${out.removed} teaser sentences removed · ${supplied.length} sentences stating a figure or a quotation with no mark`);
  supplied.slice(0, 6).forEach((f) => console.log(`     ! ${f.slice(0, 200)}`));
  console.log(out.script.split("\n").filter(Boolean).slice(0, 7).map((l) => `     ${l.slice(0, 220)}`).join("\n"));
}
console.log(`\nDRAFTS: ${drafted} of ${TOPICS.length} came back in the shape; ${plain} stated a figure or a quotation with no mark`);
