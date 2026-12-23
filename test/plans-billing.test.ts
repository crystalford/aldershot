/**
 * THE FOUR PLANS, SOLD — what goes to Stripe, how a subscriber moves between
 * them, and how Settings offers them (src/billing.ts, src/ui/pages/settings.ts).
 *
 * The prices are inline from PLANS, so the number on the page and the number
 * charged are one number and nothing has to be set up in Stripe by hand.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { billingReady, checkoutUrl, priceParams, switchPlan } from "../src/billing.ts";
import { renderSettings } from "../src/ui/pages/settings.ts";
import { FAQ_HEAD, PRICE_CREDITS, PRICE_FREE, PRICE_HEAD, PRICE_LINE, renderLanding } from "../src/ui/pages/landing.ts";
import { FREE_CAP_USD } from "../src/spend.ts";
import { PLANS } from "../src/plans.ts";

const canvas = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Settings.dc.html"), "utf8");

/** Stripe, as a list of the calls made and a fixed answer for each path. */
function fakeStripe(answers: Record<string, { status?: number; body: unknown }>) {
  const calls: Array<{ method: string; path: string; params: URLSearchParams }> = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const path = u.pathname.replace("/v1", "");
    calls.push({ method: init?.method ?? "GET", path: path + (u.search || ""), params: new URLSearchParams(String(init?.body ?? "")) });
    const key = Object.keys(answers).find((k) => (path + u.search).startsWith(k)) ?? "";
    const a = answers[key] ?? { body: {} };
    return new Response(JSON.stringify(a.body), { status: a.status ?? 200 });
  }) as never;
  return { calls, restore: () => (globalThis.fetch = real) };
}
const env = { DB: null as never, STRIPE_SECRET_KEY: "sk_test" };
const user = { id: "u1", email: "a@b.c", stripe_customer_id: "cus_1", plan: "free" } as never;

test("billing is on with a secret key alone: there is no price to make by hand", () => {
  assert.equal(billingReady({ DB: null as never }), false);
  assert.equal(billingReady({ DB: null as never, STRIPE_SECRET_KEY: "sk" }), true);
});

test("a plan's price is PLANS', monthly, in cents", () => {
  assert.deepEqual(priceParams("p", "creator", "aldershot_creator"), {
    "p[currency]": "usd",
    "p[product]": "aldershot_creator",
    "p[unit_amount]": "9900",
    "p[recurring][interval]": "month",
  });
  assert.equal(priceParams("p", "byok", "x")["p[unit_amount]"], String(PLANS.byok.price * 100));
});

test("checkout for a plan: its product made once by id, its price inline, and the plan on the session and the subscription", async () => {
  const s = fakeStripe({
    "/products": { status: 400, body: { error: { message: "Product already exists." } } },
    "/checkout/sessions": { body: { url: "https://checkout.stripe.com/x" } },
  });
  try {
    assert.equal(await checkoutUrl(env, user, "https://app", "studio"), "https://checkout.stripe.com/x");
  } finally {
    s.restore();
  }
  const product = s.calls.find((c) => c.path === "/products")!;
  assert.deepEqual([product.params.get("id"), product.params.get("name")], ["aldershot_studio", "Aldershot Studio"]);
  const sess = s.calls.find((c) => c.path === "/checkout/sessions")!.params;
  assert.equal(sess.get("line_items[0][price_data][unit_amount]"), "24900");
  assert.equal(sess.get("line_items[0][price_data][product]"), "aldershot_studio");
  assert.equal(sess.get("line_items[0][price_data][recurring][interval]"), "month");
  assert.equal(sess.get("metadata[plan]"), "studio");
  assert.equal(sess.get("subscription_data[metadata][plan]"), "studio");
  assert.equal(sess.get("line_items[0][price]"), null, "no hand-made price");
  /* Any other refusal making the product is a refusal. */
  const t = fakeStripe({ "/products": { status: 401, body: { error: { message: "Invalid API Key" } } } });
  try {
    await assert.rejects(checkoutUrl(env, user, "https://app", "starter"), /Invalid API Key/);
  } finally {
    t.restore();
  }
});

test("a subscriber is moved in place, prorated, the plan in its metadata; with nothing to move, it is a checkout", async () => {
  const s = fakeStripe({
    "/subscriptions?": { body: { data: [{ id: "sub_old", status: "canceled", items: { data: [{ id: "si_0" }] } }, { id: "sub_1", status: "active", items: { data: [{ id: "si_1" }] } }] } },
    "/products": { body: { id: "aldershot_byok" } },
    "/subscriptions/sub_1": { body: { id: "sub_1" } },
  });
  try {
    assert.equal(await switchPlan(env, { ...(user as object), plan: "creator" } as never, "byok"), "switched");
  } finally {
    s.restore();
  }
  const up = s.calls.find((c) => c.path === "/subscriptions/sub_1")!.params;
  assert.equal(up.get("items[0][id]"), "si_1", "the active one, not the cancelled one");
  assert.equal(up.get("items[0][price_data][unit_amount]"), "2900");
  assert.equal(up.get("proration_behavior"), "create_prorations");
  assert.equal(up.get("metadata[plan]"), "byok");
  /* No customer, or no live subscription: nothing to move. */
  assert.equal(await switchPlan(env, { ...(user as object), stripe_customer_id: null } as never, "studio"), null);
  const t = fakeStripe({ "/subscriptions?": { body: { data: [{ id: "sub_old", status: "canceled", items: { data: [{ id: "si_0" }] } }] } } });
  try {
    assert.equal(await switchPlan(env, user, "studio"), null);
    assert.ok(!t.calls.some((c) => c.method === "POST"), "nothing was changed");
  } finally {
    t.restore();
  }
});

test("Settings: your plan, then the canvas's Change plan — each tagged, and only a sellable plan offered", () => {
  const meters = [{ label: "Footage read", used: 200, cap: 180, unit: "", note: "", color: "#fff", text: "3 h 20 min of 3 hours" }];
  const base = { name: null, email: "a@b.c", isOwner: false, meters, limit: { usd: 50, chargedUsd: 0 }, trash: [], cost: null };
  const html = renderSettings({ ...base, plan: "starter", billingReady: true });
  assert.ok(html.includes(">Starter<") && html.includes("$39 a month"));
  assert.ok(html.includes("3 h 20 min of 3 hours"));
  assert.match(html, /<details class="plan-list"[^>]*>\s*<summary[^>]*>Change plan<\/summary>/);
  assert.ok(html.includes(">Your plan<"));
  /* 200 minutes read: Free's hour is too few this month; the bigger plans can be switched to. */
  assert.ok(html.includes("Too few hours for this month’s footage"));
  for (const p of ["creator", "studio", "byok"]) assert.match(html, new RegExp(`class="plan-pick" data-plan="${p}"[^>]*>Switch to this<`));
  assert.doesNotMatch(html, /data-plan="free"/, "Free is too few hours for what was read");
  assert.match(html, /id="planAction" data-mode="portal"[^>]*>Manage billing</);
  for (const s of ["Change plan", "Your plan", "Switch to this", "Too few hours for this month’s footage", " a month"]) assert.ok(canvas.includes(s), s);
  /* Billing off: nothing offered for sale. */
  const off = renderSettings({ ...base, plan: "free", billingReady: false, meters: [{ ...meters[0], used: 0 }] });
  assert.doesNotMatch(off, /plan-pick|planAction/);
  assert.ok(off.includes("Change plan"), "the plans are still there to read");
  assert.doesNotMatch(off, />Free<\/span><span[^>]*>Free</, "Free's name is its price, said once");
  /* A subscriber can go back to Free: that is cancelling, in billing. */
  const back = renderSettings({ ...base, plan: "creator", billingReady: true, meters: [{ ...meters[0], used: 10 }] });
  assert.match(back, /data-plan="free"[^>]*>Cancel in billing</);
  /* The owner's plan is who they are: nothing to buy or switch. */
  const owner = renderSettings({ ...base, plan: "studio", isOwner: true, billingReady: true });
  assert.doesNotMatch(owner, /plan-pick|planAction|Change plan/);
});

test("the landing page sells what can be had: free on your own keys, and credits named as planned; none of the four plans nobody can buy", () => {
  const html = renderLanding({ sentTo: null, devLink: null, error: null, google: false });
  /* Decision 58: billing was never switched on, and the page had a button for each of four plans. What a free account gets is read from what enforces it. */
  assert.ok(html.includes(PRICE_HEAD) && html.includes(PRICE_LINE) && !html.includes("You pay to process footage. Editing is free."));
  const pricing = html.slice(html.indexOf('id="pricing"'), html.indexOf(FAQ_HEAD));
  assert.ok(pricing.length > 500);
  for (const line of PRICE_FREE.what(PLANS.free.footageHours, FREE_CAP_USD)) assert.ok(pricing.includes(`<span>${line}</span>`), line);
  assert.deepEqual(PRICE_FREE.what(1, 1).slice(1, 3), ["1 hour of footage read each month", "About $1 of exporting each month on our machines"]);
  assert.equal(PRICE_FREE.what(3, 1)[1], "3 hours of footage read each month");
  assert.match(pricing, /href="#start"[^>]*>Start free</);
  assert.ok(pricing.includes(`>${PRICE_CREDITS.name}</span>`) && pricing.includes(`>${PRICE_CREDITS.tag}</span>`) && /^Planned, not on sale/.test(PRICE_CREDITS.tag));
  for (const line of PRICE_CREDITS.what) assert.ok(pricing.includes(`<span>${line}</span>`), line);
  assert.equal((pricing.match(/<a /g) ?? []).length, 1, "one button, for the one thing that can be had");
  assert.ok(!/\?plan=/.test(html) && !html.includes("Most people start here"));
  for (const k of ["starter", "creator", "studio", "byok"] as const) assert.ok(!pricing.includes(`$${PLANS[k].price}`), k);
  assert.doesNotMatch(html, /generated seconds|First in the queue|\$12 a footage-hour/, "nothing sold that isn't built");
});
