/**
 * ONE BALANCE, ADDED TO BEFORE ANYTHING RUNS (src/balance.ts, decision 178).
 *
 * In the person's terms: I add money, what a film uses comes out of it, my
 * own Claude takes nothing from it, and at nothing it stops and says so. In
 * the owner's: nobody can cost him anything before they have paid, and with
 * the switch off nothing is any different.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { ADDS, addMoney, balanceOf, canPay, chargeKeeping, CLAUDE_TIMES, EXPORT_USD_A_MINUTE, exportCredits, isAdd, lately, MACHINE_TIMES, moneySeen, NOTHING_LEFT, NOTHING_YET, payFirst, wentOn } from "../src/balance.ts";
import { addMoneyUrl, applyEvent, STRIPE_VERSION } from "../src/billing.ts";
import { checkCap, isPaid, PAID } from "../src/plans.ts";
import { FREE_CAP_USD, freeTogether, underAsk, underCap, underLimit } from "../src/spend.ts";
import { checkStorage } from "../src/storage.ts";
import { BALANCE_SAYS, balanceBlock, creditsSay, dollars, GIVEN_BACK, LATELY_HEAD, usedSay, TRY_PAY, TRY_SAYS, tryPayBlock } from "../src/ui/pages/balance.ts";
import { renderSettings } from "../src/ui/pages/settings.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const NOW = Date.UTC(2027, 0, 20), DAY = 86_400_000, src = (f: string): string => readFileSync(f, "utf8");
function setup() {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const add = raw.prepare("INSERT INTO v2_users (id, email, plan, is_owner, created_at) VALUES (?, ?, ?, ?, 1)");
  add.run("ann", "ann@example.invalid", "free", 0); add.run("sub", "sub@example.invalid", "creator", 0); add.run("owner", "o@example.invalid", "studio", 1);
  let n = 0;
  const ran = (who: string, type: string, usd: number, at = NOW) => raw.prepare("INSERT INTO usage_events (id, user_id, job_type, unit_prices, cost_usd, created_at) VALUES (?, ?, ?, '{}', ?, ?)").run(`e${++n}`, who, type, usd, at);
  const called = (who: string, usd: number, by: "us" | "user", provider = "anthropic", at = NOW) => raw.prepare("INSERT INTO model_calls (id, user_id, work, model, provider, paid_by, unit_prices, cost_usd, at) VALUES (?, ?, 'x', 'm', ?, ?, '{}', ?, ?)").run(`c${++n}`, who, provider, by, usd, at);
  const plan = (who: string) => (raw.prepare("SELECT plan FROM v2_users WHERE id = ?").get(who) as { plan: string }).plan;
  return { raw, db: fakeD1(raw) as unknown as D1Database, ran, called, plan };
}
const cents = (n: number): number => Math.round(n * 100);

test("ACCEPTANCE: what a film uses comes out of what was added, and at nothing it stops and says what to do", async () => {
  const { db, ran, called, plan } = setup();
  /* Tried on Free before any of this: not taken from money added later. */
  ran("ann", "render", 0.4, NOW - DAY); called("ann", 0.1, "us", "anthropic", NOW - DAY);
  assert.equal(await addMoney(db, { userId: "ann", usd: 15, ref: "stripe:cs_1", at: NOW - 1000 }), true);
  assert.equal(plan("ann"), "balance");
  assert.deepEqual(await balanceOf(db, "ann"), { addedUsd: 15, usedUsd: 0, leftUsd: 15 });
  ran("ann", "render", 0.5); ran("ann", "transcribe", 0.1); called("ann", 3, "us"); called("ann", 0.2, "us", "workers-ai");
  const b = await balanceOf(db, "ann");
  assert.equal(cents(b.usedUsd), cents(0.6 * MACHINE_TIMES + 3 * CLAUDE_TIMES + 0.2 * MACHINE_TIMES));
  assert.equal(cents(b.leftUsd), 1500 - cents(b.usedUsd));
  /* Far past a free account's dollar, and still running. */
  assert.ok(3.8 > FREE_CAP_USD);
  for (const v of [await underCap(db, "ann", NOW), await underAsk(db, "ann", NOW), await underLimit(db, "ann", NOW)]) assert.equal(v.allowed, true);
  called("ann", 4, "us");
  for (const v of [await underCap(db, "ann", NOW), await underAsk(db, "ann", NOW), await underLimit(db, "ann", NOW)]) assert.deepEqual([v.allowed, v.says], [false, NOTHING_LEFT]);
  assert.equal((await balanceOf(db, "ann")).leftUsd, 0, "the job that was running when it ran out is not owed");
  /* And adding again starts it again, less what went over. */
  await addMoney(db, { userId: "ann", usd: 15, ref: "stripe:cs_2", at: NOW });
  assert.equal((await underCap(db, "ann", NOW)).allowed, true);
});

test("ACCEPTANCE: Claude on the person's own account takes nothing from it", async () => {
  const { db, called } = setup();
  await addMoney(db, { userId: "ann", usd: 15, ref: "a", at: NOW - 1 });
  called("ann", 500, "user");
  assert.equal((await balanceOf(db, "ann")).leftUsd, 15);
  assert.deepEqual(await wentOn(db, "ann", 0), []);
});

test("ACCEPTANCE: where films are paid for first, nobody who hasn't paid can cost anything; with the switch off, Free is as it was", async () => {
  const { db } = setup();
  assert.deepEqual([payFirst({}), payFirst({ PAY_FIRST: "off" }), payFirst({ PAY_FIRST: "on" })], [false, false, true]);
  assert.equal((await underCap(db, "ann", NOW)).allowed, true);
  for (const v of [await underCap(db, "ann", NOW, true), await underAsk(db, "ann", NOW, true)]) assert.deepEqual([v.allowed, v.says], [false, NOTHING_YET]);
  for (const who of ["sub", "owner"]) assert.equal((await underCap(db, who, NOW, true)).allowed, true, `${who} is not stopped by it`);
  assert.ok(!/PAY_FIRST|PRETEND_MONEY/.test(src("wrangler.jsonc")), "nothing turns it on by being merged");
});

test("one payment is one row however often it is told to us; only the amounts sold count; a plan somebody pays for is left alone", async () => {
  const { db, plan, raw } = setup();
  assert.deepEqual([await addMoney(db, { userId: "ann", usd: 40, ref: "x" }), await addMoney(db, { userId: "ann", usd: 40, ref: "x" })], [true, false]);
  assert.equal((await balanceOf(db, "ann")).addedUsd, 40);
  for (const usd of [0, -15, Number.NaN]) assert.equal(await addMoney(db, { userId: "ann", usd, ref: `bad${usd}` }), false);
  await addMoney(db, { userId: "sub", usd: 15, ref: "y" });
  assert.equal(plan("sub"), "creator");
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM money_in").get()!.n, 2);
  assert.deepEqual([...ADDS].map(isAdd).concat([isAdd(14), isAdd("15")]), [true, true, true, false, false]);
  assert.ok(!(PAID as readonly string[]).includes("balance") && !isPaid("balance"), "it is not a plan on the shelf");
});

test("ACCEPTANCE: Stripe's word is what adds it: paid, an amount we sell, once; and it never puts anybody on a monthly plan", async () => {
  const { db, plan } = setup(), env = { DB: db };
  const event = (o: object = {}, type = "checkout.session.completed") => ({ type, created: 1, data: { object: { id: "cs_9", mode: "payment", payment_status: "paid", client_reference_id: "ann", metadata: { balance_usd: "40" }, ...o } } });
  assert.match(await applyEvent(env, event({ payment_status: "unpaid" })), /not paid yet/);
  assert.match(await applyEvent(env, event({ metadata: { balance_usd: "4000" } })), /not an amount/);
  assert.match(await applyEvent(env, event({}, "checkout.session.expired")), /^ignored/);
  assert.deepEqual([plan("ann"), (await balanceOf(db, "ann")).addedUsd], ["free", 0]);
  assert.match(await applyEvent(env, event({}, "checkout.session.async_payment_succeeded")), /added \$40/);
  assert.match(await applyEvent(env, event()), /already added/);
  assert.deepEqual([plan("ann"), (await balanceOf(db, "ann")).addedUsd], ["balance", 40]);
  /* A subscription's checkout is what it always was. */
  await applyEvent(env, { type: "checkout.session.completed", created: 2, data: { object: { id: "cs_10", mode: "subscription", client_reference_id: "ann", metadata: { plan: "creator" } } } });
  assert.equal(plan("ann"), "creator");
});

test("ACCEPTANCE: money that goes back comes off the balance, once, and only as much as went back", async () => {
  const { db, raw } = setup(), env = { DB: db }, left = async () => cents((await balanceOf(db, "ann")).addedUsd);
  await applyEvent(env, { type: "checkout.session.completed", created: 1, data: { object: { id: "cs_1", mode: "payment", payment_status: "paid", client_reference_id: "ann", metadata: { balance_usd: "40" }, payment_intent: "pi_1" } } });
  await addMoney(db, { userId: "ann", usd: 15, ref: "stripe:cs_2", payment: "pi_2", at: NOW });
  /* In another currency and with tax on it: a quarter of it is a quarter of the forty. */
  const back = (part: number, pi: string | null = "pi_1") => applyEvent(env, { type: "charge.refunded", created: 2, data: { object: { id: "ch_1", payment_intent: pi, amount: 6780, amount_refunded: part, customer: "cus_x" } } });
  assert.match(await back(1695), /taken off/);
  assert.match(await back(1695), /already taken/);
  assert.equal(await left(), 4500);
  await back(6780);
  assert.equal(await left(), 1500, "all of it, less the quarter that had gone");
  await back(1695);
  assert.equal(await left(), 1500, "the first one, told again late, gives nothing back and takes nothing more");
  assert.match(await back(100, "pi_other"), /nothing of ours/);
  assert.match(await back(100, null), /^ignored/);
  const row = (type: string) => applyEvent(env, { type, created: 3, data: { object: { id: "dp_1", payment_intent: "pi_2", status: "x" } } });
  await row("charge.dispute.funds_withdrawn"); await row("charge.dispute.funds_withdrawn");
  assert.equal(await left(), 0);
  await row("charge.dispute.funds_reinstated"); await row("charge.dispute.funds_reinstated");
  assert.equal(await left(), 1500);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM money_in WHERE usd > 0 AND ref LIKE 'stripe:%'").get()!.n, 2, "what came in is still written down");
});

test("what is sent to Stripe is one payment of the amount pressed, with whose it is on it", async () => {
  const { db } = setup(), was = globalThis.fetch, sent: Array<[string, URLSearchParams]> = [], heads: Array<Record<string, string>> = [];
  globalThis.fetch = (async (u: string, i: RequestInit) => { heads.push(i.headers as Record<string, string>); sent.push([String(u), new URLSearchParams(String(i.body))]); return new Response(JSON.stringify({ id: "cus_1", url: "https://pay.example/1" })); }) as typeof fetch;
  try { assert.equal(await addMoneyUrl({ DB: db, STRIPE_SECRET_KEY: "k" }, { id: "ann", email: "ann@example.invalid" } as never, "https://a.example", 40), "https://pay.example/1"); } finally { globalThis.fetch = was; }
  const [url, p] = sent.at(-1)!;
  assert.match(url, /\/checkout\/sessions$/);
  assert.deepEqual(["mode", "line_items[0][price_data][unit_amount]", "line_items[0][price_data][currency]", "metadata[balance_usd]", "client_reference_id"].map((k) => p.get(k)), ["payment", "4000", "usd", "40", "ann"]);
  assert.ok(![...p.keys()].some((k) => /recurring|subscription/.test(k)));
  /* Stripe is the seller and does the tax: it refuses a session that says any of that for itself. */
  assert.deepEqual(["managed_payments[enabled]", "line_items[0][price_data][product_data][tax_code]", "line_items[0][price_data][tax_behavior]"].map((k) => p.get(k)), ["true", "txcd_10103000", "exclusive"]);
  assert.ok(![...p.keys()].some((k) => /automatic_tax|customer_update|payment_method/.test(k)));
  assert.equal(heads.at(-1)!["stripe-version"], STRIPE_VERSION);
});

test("hours of footage and storage don't stop somebody with a balance, and they are not counted among the free", async () => {
  const { db, raw, ran } = setup();
  await addMoney(db, { userId: "ann", usd: 100, ref: "z", at: NOW - 1 });
  raw.prepare("INSERT INTO usage_events (id, user_id, job_type, source_minutes, unit_prices, cost_usd, created_at) VALUES ('m', 'ann', 'transcribe', 600, '{}', 0, ?)").run(Date.now());
  assert.equal((await checkCap(db, "ann", "balance", 300)).ok, true);
  assert.equal((await checkStorage(db, "ann", "balance", 200e9)).ok, true);
  ran("ann", "render", 30);
  assert.equal(await freeTogether(db, NOW), 0);
});

test("keeping the files is taken a day at a time, once a day, from the month after they came, and only while something is left", async () => {
  const { db, raw } = setup();
  await addMoney(db, { userId: "ann", usd: 15, ref: "k", at: NOW - 60 * DAY });
  const file = (id: string, who: string, gb: number, at: number) => raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, bytes, created_at) VALUES (?, ?, 't', 'upload', 'k', ?, ?)").run(id, who, gb * 1e9, at);
  file("old", "ann", 100, NOW - 31 * DAY); file("new", "ann", 500, NOW - 2 * DAY); file("theirs", "sub", 100, NOW - 90 * DAY);
  assert.equal(await chargeKeeping(db, NOW), 1);
  assert.equal(await chargeKeeping(db, NOW + 3_600_000), 0, "the next hour's sweep finds the day done");
  /* Somebody who added money and then took a plan has storage in the plan. */
  await addMoney(db, { userId: "sub", usd: 15, ref: "k2", at: NOW - 60 * DAY });
  assert.equal(await chargeKeeping(db, NOW + 60_000), 0);
  const rows = raw.prepare("SELECT user_id, cost_usd FROM usage_events WHERE job_type = 'keeping'").all() as Array<{ user_id: string; cost_usd: number }>;
  assert.deepEqual(rows.map((r) => r.user_id), ["ann"]);
  assert.equal(Math.round(rows[0].cost_usd * 30 * 1000) / 1000, 1.5, "a hundred gigabytes is a dollar and a half a month");
  assert.equal(await chargeKeeping(db, NOW + DAY), 1);
  raw.prepare("INSERT INTO usage_events (id, user_id, job_type, unit_prices, cost_usd, created_at) VALUES ('big', 'ann', 'render', '{}', 50, ?)").run(NOW);
  assert.equal(await chargeKeeping(db, NOW + 2 * DAY), 0);
  assert.match(src("src/index.ts"), /await chargeKeeping\(env\.DB\);/);
});

test("Settings shows what is left, the three amounts and what it went on, in place of the plans and the limit", async () => {
  const { db, ran, called } = setup();
  await addMoney(db, { userId: "ann", usd: 15, ref: "s", at: NOW - 1 });
  called("ann", 2, "us"); ran("ann", "transcribe", 0.1); ran("ann", "render", 0.02);
  const went = await wentOn(db, "ann", NOW - DAY);
  assert.deepEqual(went.map((w) => [w.on, cents(w.usd)]), [["claude", 400], ["reading", 30], ["making", 6]]);
  const view = { ...(await balanceOf(db, "ann")), went, canAdd: true, pretend: false, added: false }, base = { name: "A", email: "ann@example.invalid", plan: "balance", isOwner: false, meters: [], billingReady: true, trash: [], connections: [], ownKey: null, limit: { usd: 0, chargedUsd: 0, free: true } };
  const html = renderSettings({ ...base, balance: view } as never), without = renderSettings({ ...base, plan: "free", balance: null } as never);
  assert.ok(html.includes("1,064 credits left") && html.includes(BALANCE_SAYS.left));
  for (const n of ADDS) assert.ok(html.includes(`<button name="usd" value="${n}"`) && html.includes(`>Add ${(n * 100).toLocaleString("en-US")} for $${n}</button>`));
  assert.ok(html.includes(BALANCE_SAYS.tax) && !html.includes(BALANCE_SAYS.shut));
  assert.ok(renderSettings({ ...base, balance: { ...view, shut: true } } as never).includes(BALANCE_SAYS.shut), "a press that got nowhere says so");
  assert.ok(!html.includes("Change plan") && !html.includes("Your monthly limit") && !without.includes('id="balance"'));
  const block = (o: object) => balanceBlock({ ...view, ...o }, (t) => t);
  assert.ok(block({ canAdd: false }).includes(BALANCE_SAYS.off) && !block({ canAdd: false }).includes("<button"));
  assert.ok(block({ addedUsd: 15, leftUsd: 0 }).includes(BALANCE_SAYS.gone) && block({ addedUsd: 0, leftUsd: 0 }).includes(BALANCE_SAYS.new));
  assert.deepEqual([dollars(0), dollars(0.004), dollars(10.649), dollars(15)], ["$0.00", "under 1¢", "$10.64", "$15.00"], "never rounded up: it can't say there is more than there is");
  const index = src("src/index.ts");
  assert.match(index, /const pretends = \(env: Env\): boolean => env\.PRETEND_MONEY === "on" && Boolean\(env\.DEV_LOGIN_EMAIL\);/, "money that isn't can't be added where people really sign in");
});

test("ACCEPTANCE: until it is switched on only the owner can try a payment; it shows him what came in and went back, and leaves his plan alone", async () => {
  const { db, plan, raw } = setup(), owner = { is_owner: 1 }, ann = { is_owner: 0 };
  /* On no plan that would be left alone anyway: it is being the owner that keeps it. */
  raw.exec("UPDATE v2_users SET plan = 'free' WHERE id = 'owner'");
  assert.deepEqual([canPay({}, owner), canPay({}, ann), canPay({}, {}), canPay({ PAY_FIRST: "on" }, ann)], [true, false, false, true]);
  await addMoney(db, { userId: "owner", usd: 15, ref: "stripe:cs_o", payment: "pi_o", at: 1 });
  assert.equal(plan("owner"), "free", "a balance would start to stop him");
  await applyEvent({ DB: db }, { type: "charge.refunded", created: 2, data: { object: { id: "ch_o", payment_intent: "pi_o", amount: 1695, amount_refunded: 1695 } } });
  const seen = await moneySeen(db, "owner");
  assert.deepEqual(seen.map((m) => m.usd), [-15, 15]);
  assert.deepEqual(await moneySeen(db, "ann"), []);
  const t = { seen, hears: true, added: false, shut: false }, block = (o: object) => tryPayBlock({ ...t, ...o }, (x) => x);
  assert.match(block({}), /\$15\.00 went back, [\s\S]*\$15\.00 came in, /);
  assert.equal(block({}).match(/<button/g)!.length, 1);
  assert.ok(block({ seen: [] }).includes(TRY_SAYS.none) && block({ shut: true }).includes(BALANCE_SAYS.shut));
  assert.ok(block({ hears: false }).includes(TRY_SAYS.deaf) && !block({ hears: false }).includes("<button"), "nothing to press while a payment would not be heard of");
  const base = { name: "O", email: "o@example.invalid", plan: "studio", isOwner: true, meters: [], billingReady: true, trash: [], connections: [], ownKey: null, balance: null, limit: { usd: 50, chargedUsd: 0, free: false } };
  assert.ok(renderSettings({ ...base, tryPay: t } as never).includes(TRY_PAY) && !renderSettings({ ...base, tryPay: null } as never).includes(TRY_PAY));
  const index = src("src/index.ts");
  assert.match(index, /if \(!canPay\(c\.env, user\) \|\| !isAdd\(usd\)\) return c\.redirect/);
  assert.match(index, /tryPay: user\.is_owner && user\.plan !== "balance" && !payFirst\(c\.env\) && billingReady\(c\.env\)/);
});

test("ACCEPTANCE: work that didn't finish is given back, and the list says so; what did finish is said in credits", async () => {
  const { db, raw, ran } = setup();
  await addMoney(db, { userId: "ann", usd: 15, ref: "s", at: NOW - 10 });
  ran("ann", "render", 0.05);
  const before = await balanceOf(db, "ann");
  raw.prepare("INSERT INTO usage_events (id, user_id, job_type, unit_prices, cost_usd, outcome, created_at) VALUES ('f1', 'ann', 'render', '{}', 2, 'failed', ?)").run(NOW + 1);
  assert.deepEqual(await balanceOf(db, "ann"), before, "nothing is taken for it");
  assert.deepEqual((await wentOn(db, "ann", NOW - DAY)).map((w) => cents(w.usd)), [cents(0.05 * MACHINE_TIMES)], "nor is it in the month");
  const list = await lately(db, "ann");
  assert.deepEqual(list.map((l) => [l.what, l.back, cents(l.usd)]), [["Exported", true, 0], ["Exported", false, cents(0.05 * MACHINE_TIMES)]], "newest first");
  const html = balanceBlock({ ...before, went: [], lately: list, canAdd: true, pretend: false, added: false } as never, (t) => t);
  assert.ok(html.includes(LATELY_HEAD) && html.includes(GIVEN_BACK) && html.includes(usedSay(0.05 * MACHINE_TIMES)));
  assert.deepEqual(await lately(db, "sub"), [], "and nobody who never added money has a list");
});

test("a credit is a cent: what is left is never rounded up, what was used never down, and an export says its credits before it is pressed", () => {
  assert.deepEqual([creditsSay(10.649), creditsSay(0.01), creditsSay(0.004), creditsSay(0)], ["1,064 credits", "1 credit", "under 1 credit", "0 credits"]);
  assert.deepEqual([usedSay(0.141), usedSay(0.15), usedSay(0.004)], ["15 credits", "15 credits", "under 1 credit"]);
  assert.equal(exportCredits(300), Math.ceil(5 * EXPORT_USD_A_MINUTE * MACHINE_TIMES * 100));
  assert.equal(exportCredits(1), 1);
  assert.match(src("src/index.ts"), /price: user\.plan === "balance" \? `about \$\{creditsSay\(exportCredits\(playTotal\(x\.parts\.shots\)\) \/ CREDITS_PER_USD\)\}` : null/, "only where it is taken from a balance");
});
