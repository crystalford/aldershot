import { test } from "node:test";
import assert from "node:assert/strict";

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isPaid, isPlan, PAID, PLANS, type Plan } from "../src/plans.ts";

/*
 * These numbers are what a customer reads on the pricing page before paying,
 * so they are asserted rather than left to drift — and asserted against the
 * canvas itself (design/canvas/Settings.dc.html, `PLANS`), which prices four
 * plans. Free is this build's (src/plans.ts says why).
 */
const canvas = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Settings.dc.html"), "utf8");
const landing = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Landing.dc.html"), "utf8");

test("the four paid plans are the canvas's, price and hours", () => {
  const rows = [...canvas.matchAll(/\["(starter|creator|studio|byok)", "([^"]+)", (\d+), (\d+), \d+, "/g)].map((m) => [m[1], m[2], Number(m[3]), Number(m[4])]);
  assert.equal(rows.length, 4, "the canvas's PLANS");
  assert.deepEqual(PAID, rows.map((r) => r[0]), "in the canvas's order");
  for (const [key, label, price, hours] of rows) {
    const p = PLANS[key as Plan];
    assert.deepEqual([p.label, p.price, p.footageHours, p.sourceMinutes], [label, price, hours, (hours as number) * 60], String(key));
  }
});

test("Free: one footage-hour a month, 1080p", () => {
  assert.deepEqual([PLANS.free.label, PLANS.free.price, PLANS.free.footageHours, PLANS.free.sourceMinutes, PLANS.free.fourK], ["Free", 0, 1, 60, false]);
});

test("4K is Creator's and Studio's, as the canvas lists it", () => {
  assert.deepEqual(Object.entries(PLANS).filter(([, p]) => p.fourK).map(([k]) => k).sort(), ["balance", "creator", "pro", "studio"]);
  assert.ok(landing.includes('["7 footage-hours a month", "20 generated seconds included", "4K"]'));
});

test("what each plan buys is the canvas's words, less what nothing does yet", () => {
  for (const k of PAID) for (const line of PLANS[k].what) assert.ok(landing.includes(`"${line.replace("Directing and checking on your own key", "Reading and directing on your own key")}"`) || canvas.includes(line), `${k}: ${line}`);
  for (const k of Object.keys(PLANS) as Plan[]) {
    const said = PLANS[k].what.join(" ");
    assert.doesNotMatch(said, /generated|queue|Scout|\$12/, `${k} promises what isn't built`);
  }
});

test("a legacy pro row is Creator, not Free", () => {
  assert.deepEqual(PLANS.pro, PLANS.creator);
  assert.equal(isPaid("pro"), false, "and it isn't sold");
  assert.equal(isPaid("free"), false);
  assert.ok(isPlan("byok") && !isPlan("platinum"));
});

test("every plan is a real plan with a positive allowance", () => {
  for (const key of Object.keys(PLANS) as Plan[]) {
    assert.ok(PLANS[key], `${key} is missing`);
    assert.ok(PLANS[key].sourceMinutes > 0, `${key} has no minutes`);
    assert.ok(PLANS[key].storageGb > 0, `${key} has no storage`);
  }
});

/* Nothing is unlimited on a variable-cost product (05-INFRA-AND-COSTS.md). */
test("no plan is unlimited", () => {
  for (const p of Object.values(PLANS)) {
    assert.ok(Number.isFinite(p.sourceMinutes));
    assert.ok(Number.isFinite(p.storageGb));
  }
});
