import test from "node:test";
import assert from "node:assert/strict";
import { LEGAL, renderLegal, SUPPORT, type LegalPage } from "../src/ui/pages/legal.ts";
import { renderLanding } from "../src/ui/pages/landing.ts";

const all = Object.keys(LEGAL) as LegalPage[];
test("ACCEPTANCE: terms, privacy, refunds and contact are reached from the front page and from each other", () => {
  assert.deepEqual(all, ["terms", "privacy", "refunds", "contact"]);
  const front = String((renderLanding as (...a: unknown[]) => unknown)({}));
  for (const k of all) {
    assert.ok(front.includes(`href="/${k}"`), `${k} from the front page`);
    const page = renderLegal(k);
    for (const to of all) assert.ok(page.includes(`href="/${to}"`), `${to} from ${k}`);
    assert.ok(page.includes(`mailto:${SUPPORT}`), `${k} says how to reach somebody`);
    /* The one address a stranger is given: never a person's own. */
    assert.deepEqual([...new Set(page.match(/[\w.+-]+@[\w-]+\.[a-z]+/g))], ["support@aldershot.io"]);
    assert.doesNotMatch(page, /downloader|undefined|\$\{/i);
  }
});
test("what they say about money is one thing said the same way", () => {
  assert.match(renderLegal("refunds"), /60 days/);
  assert.match(renderLegal("terms"), /US dollars[\s\S]*can’t be taken out as cash/);
  assert.match(renderLegal("privacy"), /YouTube API Services[\s\S]*policies\.google\.com\/privacy/, "YouTube's own rule for anybody who uses its search");
});
