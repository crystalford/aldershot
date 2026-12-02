/**
 * THE LEDGER PRICES TEXT CALLS AT THE MODEL THAT RUNS THEM.
 *
 * Found on 1 Dec 2026: every Workers AI text token was priced at the rate of
 * glm-5.3-flash, a model that only named things and had been retired, while
 * nearly every call ran on glm-5.3 at about nine times the price. The spend
 * cap reads this ledger.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PRICES } from "../src/usage.ts";
import { CAPABILITIES, REASON_UPGRADE, resolveFor, type Capability } from "../src/models.ts";

/* Cloudflare's pricing page, 1 Dec 2026, dollars per million tokens. */
const LIST: Record<string, [number, number]> = {
  "@cf/zai-org/glm-5.3": [1.4, 4.4],
  "@cf/thinkingmachines/inkling-2-small": [0.3, 1.0],
};
const usd = (neurons: number) => (neurons / 1000) * PRICES.usd_per_1k_neurons;

test("a million tokens costs, in the ledger, what glm-5.3 charges for them", () => {
  assert.ok(Math.abs(usd(PRICES.neurons_per_m_tokens_in) - 1.4) < 0.001);
  assert.ok(Math.abs(usd(PRICES.neurons_per_m_tokens_out) - 4.4) < 0.001);
});

test("no text job on Workers AI costs more than the ledger says: the cap can brake early, never late", () => {
  for (const cap of Object.keys(CAPABILITIES) as Capability[]) {
    const m = resolveFor(cap, {});
    if (m.provider !== "workers-ai") continue;
    const list = LIST[m.id];
    assert.ok(list, `${cap} runs on ${m.id}, which has no list price here — add it, and check the ledger still covers it`);
    assert.ok(usd(PRICES.neurons_per_m_tokens_in) >= list[0] - 0.001, `${cap}: input`);
    assert.ok(usd(PRICES.neurons_per_m_tokens_out) >= list[1] - 0.001, `${cap}: output`);
  }
  assert.ok(LIST[REASON_UPGRADE.id]);
  assert.ok(LIST[resolveFor("route", {}).id], "the conversation's router is priced");
});
