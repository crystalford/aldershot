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
const shots: ShotBrief[] = plan.sections.flatMap((s) => s.blocks.filter((b) => b.picture.kind === "sketch").map((b) => ({ what: b.picture.what, line: b.sound.text, scene: s.title }))).slice(0, 3);

const cases: Array<{ name: string; model: string; room: number; effort?: string }> = [
  { name: "glm-5.3, as it was (800, no effort)", model: REASON_UPGRADE.id, room: 800 },
  { name: `glm-5.3, as it is now (${DRAW_ROOM}, low)`, model: REASON_UPGRADE.id, room: DRAW_ROOM, effort: "low" },
  { name: `deepseek-v4.1-flash (${DRAW_ROOM}, low)`, model: REASON.id, room: DRAW_ROOM, effort: "low" },
  { name: `inkling-2-small (${DRAW_ROOM}, low)`, model: "@cf/thinkingmachines/inkling-2-small", room: DRAW_ROOM, effort: "low" },
  { name: "glm-5.3-flash, retired (expect 410)", model: "@cf/zai-org/glm-5.3-flash", room: 800 },
];

for (const c of cases) {
  console.log(`\n== ${c.name}`);
  for (const [i, s] of shots.entries()) {
    const t0 = Date.now();
    const res = await run(c.model, {
      messages: [{ role: "system", content: drawSystem() }, { role: "user", content: drawUser(s) }],
      response_format: { type: "json_schema", json_schema: DRAW_SCHEMA },
      max_tokens: c.room,
      ...(c.effort ? { reasoning_effort: c.effort } : {}),
    });
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    const j = (await res.json().catch(() => null)) as { result?: Record<string, unknown>; errors?: unknown } | null;
    if (!res.ok || !j?.result) {
      console.log(`  shot ${i + 1}: HTTP ${res.status} ${JSON.stringify(j?.errors ?? j).slice(0, 200)}`);
      if (res.status === 410 || res.status === 404) break;
      continue;
    }
    const r = j.result as { choices?: Array<{ finish_reason?: string; message?: { content?: unknown; reasoning_content?: unknown } }>; response?: unknown; usage?: Record<string, unknown> };
    const m = r.choices?.[0]?.message;
    const read = readDrawing(r, s);
    console.log(
      `  shot ${i + 1}: ${secs}s keys=${Object.keys(r).join(",")} finish=${r.choices?.[0]?.finish_reason ?? "-"} content=${typeof m?.content}:${String(m?.content ?? "").length} thinking=${String(m?.reasoning_content ?? "").length} response=${typeof r.response} usage=${JSON.stringify(r.usage ?? {})}`,
    );
    console.log(`          reader: ${"drawing" in read ? `DRAWS ${read.drawing.design}` : `FAILS — ${read.why}`}`);
    if (!("drawing" in read)) console.log(`          raw: ${JSON.stringify(m?.content ?? r.response ?? r).slice(0, 300)}`);
  }
}

console.log(`\n== the voice, ${TTS.id}`);
{
  const res = await run(TTS.id, { text: "Before NASA, there was Disney.", speaker: "luna", encoding: "linear16", container: "wav" });
  const buf = new Uint8Array(await res.arrayBuffer());
  console.log(`  HTTP ${res.status} type=${res.headers.get("content-type")} bytes=${buf.length} starts=${Buffer.from(buf.slice(0, 12)).toString("latin1").replace(/[^\x20-\x7e]/g, ".")}`);
  if (!res.ok) console.log(`  ${Buffer.from(buf.slice(0, 300)).toString("utf8")}`);
}
