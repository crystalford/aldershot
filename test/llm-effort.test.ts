/**
 * THE MODELS, AFTER CLOUDFLARE RETIRED TWO OF THEM (notice of 5 Nov 2026,
 * effective 20 Nov) — and the setting nothing was sending.
 *
 * Read from Cloudflare's pages on 1 Dec 2026, not from a run of the eval set:
 *
 *   - glm-5.3-flash (titles) and MeloTTS (the read-aloud voice) are on the
 *     retirement list and answer 410.
 *   - glm-5.3, which carries nearly every other job, takes `reasoning_effort`
 *     and DEFAULTS TO `max`. Nothing sent it, so a job declared "low" thought
 *     at max — which is what cut Sketch's drawings off.
 *
 * Pinned here: nothing the product calls is on the retired list; a job that
 * isn't load-bearing sends the effort it declares; and a load-bearing job is
 * sent exactly what it was before, because changing how hard the judge thinks
 * is a swap the eval set gates.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CAPABILITIES, REASON, REASON_UPGRADE, resolveFor, TTS, workersEffort, type Capability } from "../src/models.ts";
import { callReason } from "../src/llm.ts";

/* Cloudflare, "Planned model deprecations on Workers AI", 5 Nov 2026. */
const RETIRED = [
  "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b", "@cf/nvidia/nemotron-3-120b-a12b", "@cf/deepseek-ai/deepseek-v4-pro-0813", "@cf/deepseek-ai/deepseek-v4-flash-0731",
  "@cf/qwen/qwq-32b", "@cf/qwen/qwen3-30b-a3b-fp8", "@cf/moonshotai/kimi-k2.6", "@cf/moonshotai/kimi-k2.7-code", "@cf/zai-org/glm-5.2", "@cf/zai-org/glm-5.3-flash",
  "@cf/meta/llama-3.1-8b-instruct-fp8", "@cf/meta/llama-3.2-1b-instruct", "@cf/meta/llama-3.2-3b-instruct", "@cf/myshell-ai/melotts", "@cf/openai/whisper-tiny-en", "@cf/google/embeddinggemma-300m",
];
const CAPS = Object.keys(CAPABILITIES) as Capability[];

test("nothing the product calls is a model Cloudflare has retired", () => {
  for (const m of [REASON.id, REASON_UPGRADE.id, TTS.id, ...CAPS.map((c) => resolveFor(c, {}).id)]) assert.ok(!RETIRED.includes(m), `${m} was retired on 20 Nov 2026`);
  /* Measured on 1 Dec 2026 (scripts/probe-models.ts): the model Cloudflare's notice names wrote 6000 tokens of blank lines into a schema'd answer; this one drew 3 of 3. */
  assert.equal(REASON.id, "@cf/thinkingmachines/inkling-2-small");
  assert.notEqual(REASON.id, "@cf/deepseek-ai/deepseek-v4.1-flash-1017");
  assert.equal(REASON.context, 1_048_576, "the same window as the model it replaces, so nothing sized to it changes");
  assert.equal(TTS.id, "@cf/deepgram/aura-2-en");
});

test("a job that isn't load-bearing sends the effort it declares; a load-bearing one is left as it was", () => {
  for (const cap of CAPS) {
    const spec = CAPABILITIES[cap], m = resolveFor(cap, {});
    if (m.provider !== "workers-ai") continue;
    if (spec.loadBearing || spec.longContext) assert.equal(m.effort, undefined, `${cap} is load-bearing: its thinking is the model's default until the eval set says otherwise`);
    else assert.equal(m.effort, spec.effort, `${cap} asks for ${spec.effort}`);
  }
  assert.deepEqual([resolveFor("draw", {}).id, resolveFor("draw", {}).effort], [REASON_UPGRADE.id, "low"], "Sketch: a choice among eleven designs");
  assert.deepEqual([resolveFor("name", {}).id, resolveFor("name", {}).effort], [REASON.id, "low"]);
  assert.equal(resolveFor("judge", {}).effort, undefined);
  /* Never less than asked: the steps between the three the models document map upward. */
  assert.deepEqual((["low", "medium", "high", "xhigh", "max"] as const).map(workersEffort), ["low", "high", "high", "max", "max"]);
});

test("the effort reaches the model as reasoning_effort, and is absent when the job carries none", async () => {
  const sent: Array<Record<string, unknown>> = [];
  const env = { AI: { run: async (_m: string, input: Record<string, unknown>) => { sent.push(input); return { response: "{}" }; } } } as never;
  const call = { system: "s", user: "u", maxTokens: 100 };
  await callReason(env, resolveFor("draw", {}), call);
  await callReason(env, resolveFor("judge", {}), call);
  assert.equal(sent[0].reasoning_effort, "low");
  assert.ok(!("reasoning_effort" in sent[1]), "the judge is sent what it was sent before");
  assert.equal(sent[0].max_tokens, 100);
});
