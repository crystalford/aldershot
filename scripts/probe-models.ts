/**
 * ASK THE LIVE MODELS, FROM CI — so a model change is checked before anyone
 * has to press a button on the site and report back.
 *
 * The sandbox the code is written in cannot reach Workers AI; GitHub's
 * runners can, with the deploy token. This sends the product's own drawing
 * request (the real system prompt, the real schema, three shots of the
 * sample film) to each model and setting, and prints what came back: the
 * shape, what was spent, whether it was cut off, and whether the product's
 * own reader (`readDrawing`) accepts it.
 *
 * It prints nothing from production and nothing secret: the sample film is
 * already in this repository. The owner approved running it (1 Dec 2026).
 *
 * Run by pushing a branch named probe/** (.github/workflows/probe.yml), or
 * by hand from the Actions tab. It spends a few cents.
 */
import { DRAW_ROOM, DRAW_SCHEMA, drawSystem, drawUser, readDrawing, type ShotBrief } from "../src/sketch-draw.ts";
import { sampleFilmPlan } from "../src/film-store.ts";
import { REASON, REASON_UPGRADE, TTS } from "../src/models.ts";

const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID, TOKEN = process.env.CLOUDFLARE_API_TOKEN;
if (!ACCOUNT || !TOKEN) { console.log("no Cloudflare credentials in this run"); process.exit(1); }
const run = (model: string, body: unknown) =>
  fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai/run/${model}`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(body) });

const plan = sampleFilmPlan();
/* Every drawn shot of the sample film, to each candidate at the settings the product sends. */
const all: ShotBrief[] = plan.sections.flatMap((s) => s.blocks.filter((b) => b.picture.kind === "sketch").map((b) => ({ what: b.picture.what, line: b.sound.text, scene: s.title }))).slice(0, 14);
const cases: Array<{ name: string; model: string; room: number; effort?: string }> = [
  { name: `glm-5.3 (${DRAW_ROOM}, low)`, model: REASON_UPGRADE.id, room: DRAW_ROOM, effort: "low" },
  { name: `deepseek-v4.1-flash (${DRAW_ROOM}, low)`, model: "@cf/deepseek-ai/deepseek-v4.1-flash-1017", room: DRAW_ROOM, effort: "low" },
  { name: `inkling-2-small (${DRAW_ROOM}, low)`, model: "@cf/thinkingmachines/inkling-2-small", room: DRAW_ROOM, effort: "low" },
  /* gemma-4-26b was measured on 1 Dec 2026 at 58.6s a shot and left out after: it ran the probe out of time. */
];

for (const c of cases) {
  let drew = 0, cut = 0, secs = 0, out = 0, neurons = 0;
  const why: string[] = [];
  for (const s of all) {
    const t0 = Date.now();
    const res = await run(c.model, {
      messages: [{ role: "system", content: drawSystem() }, { role: "user", content: drawUser(s) }],
      response_format: { type: "json_schema", json_schema: DRAW_SCHEMA },
      max_tokens: c.room,
      ...(c.effort ? { reasoning_effort: c.effort } : {}),
    });
    secs += (Date.now() - t0) / 1000;
    const j = (await res.json().catch(() => null)) as { result?: Record<string, unknown>; errors?: unknown } | null;
    if (!res.ok || !j?.result) { why.push(`HTTP ${res.status} ${JSON.stringify(j?.errors ?? j).slice(0, 120)}`); continue; }
    const r = j.result as { choices?: Array<{ finish_reason?: string }>; usage?: { completion_tokens?: number; neurons?: number } };
    out += r.usage?.completion_tokens ?? 0;
    neurons += r.usage?.neurons ?? 0;
    if (r.choices?.[0]?.finish_reason === "length") cut += 1;
    const read = readDrawing(r, s);
    if ("drawing" in read) drew += 1;
    else why.push(read.why);
  }
  console.log(`\n== ${c.name}: DREW ${drew} of ${all.length} · cut off ${cut} · ${(secs / all.length).toFixed(1)}s each · ${Math.round(out / all.length)} tokens out each · $${((neurons * 0.011) / 1000).toFixed(4)} for all`);
  for (const w of why) console.log(`     fails: ${w}`);
}

console.log(`\n== the voice, ${TTS.id}`);
{
  const res = await run(TTS.id, { text: "Before NASA, there was Disney.", speaker: "luna", encoding: "linear16", container: "wav" });
  const buf = new Uint8Array(await res.arrayBuffer());
  console.log(`  HTTP ${res.status} type=${res.headers.get("content-type")} bytes=${buf.length} starts=${Buffer.from(buf.slice(0, 12)).toString("latin1").replace(/[^\x20-\x7e]/g, ".")}`);
  if (!res.ok) console.log(`  ${Buffer.from(buf.slice(0, 300)).toString("utf8")}`);
}
