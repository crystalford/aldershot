/**
 * Taking money.
 *
 * Plans and caps already existed and were already enforced — checkCap refuses
 * before work starts, and PLANS is the single source of both the numbers and
 * the price. What did not exist was any way for a customer to pay: Settings
 * showed "Upgrade to Studio" and the button did nothing at all.
 *
 * Stripe Checkout rather than card fields on our own page. Hosted checkout
 * keeps card numbers off this origin entirely — no PCI surface to reason
 * about, no card form to get subtly wrong — and it handles 3DS, wallets, tax
 * and receipts. The customer portal handles cancel, resume and card updates,
 * which is a whole surface we do not have to build or keep correct.
 *
 * The Stripe SDK is not used. It assumes Node, and this runs on Workers; the
 * three calls needed here are form-encoded POSTs to a REST API, which is less
 * code than the shim would be.
 *
 * WHAT MAKES A SUBSCRIPTION REAL IS THE WEBHOOK, NOT THE REDIRECT.
 * A customer returning to the success URL proves only that they reached a URL,
 * which anyone can do by typing it. The plan is written when Stripe tells us
 * out-of-band that money moved, and that message is verified by signature
 * before it is believed.
 */

import { safeEqual } from "./auth.ts";
import { isPaid, PLANS, type PAID, type Plan } from "./plans.ts";
import { addMoney, giveBack, isAdd, takeBack, type Add } from "./balance.ts";
import type { User } from "./user.ts";

export interface BillingEnv {
  DB: D1Database;
  STRIPE_SECRET_KEY?: string;
  /**
   * No longer read. There used to be one plan and one price made by hand in
   * Stripe; there are four plans now, and each is priced inline from PLANS
   * (`priceParams`), so the number a person reads and the number they are
   * charged are one number, and there is nothing to set up in Stripe.
   */
  STRIPE_PRICE_ID?: string;
  /** Signing secret for the webhook endpoint. Without it, nothing is believed. */
  STRIPE_WEBHOOK_SECRET?: string;
  APP_ORIGIN?: string;
}

/** Is billing switched on? Every surface asks before offering to charge. */
export function billingReady(env: BillingEnv): boolean {
  return Boolean(env.STRIPE_SECRET_KEY);
}

/**
 * THE MONTHLY PLANS ARE NOT FOR SALE (decision 180). What is sold is money on
 * a balance (src/balance.ts), and they were what a key alone switched on:
 * the day one was added, four plans nobody had agreed to would have been in
 * Settings with a button under each. An account that has one keeps it, and
 * can still open Stripe's page to cancel.
 */
export const PLANS_ON_SALE: boolean = false;

type PaidPlan = (typeof PAID)[number];

/**
 * THE PRODUCT A PLAN IS SOLD AS, made once with a fixed id. Stripe lets a
 * product be created with an id of our choosing, so "aldershot_creator" is
 * the same product every time without a lookup; a second create says it
 * exists, which is the answer wanted.
 */
async function productFor(env: BillingEnv, plan: PaidPlan): Promise<string> {
  const id = `aldershot_${plan}`;
  try {
    await stripe(env, "/products", { id, name: `Aldershot ${PLANS[plan].label}`, "metadata[plan]": plan });
  } catch (e) {
    if (!/already exists/i.test(String((e as Error).message))) throw e;
  }
  return id;
}

/** A plan's monthly price, inline, under `prefix` ("line_items[0][price_data]", "items[0][price_data]"). */
export function priceParams(prefix: string, plan: PaidPlan, product: string): Record<string, string> {
  return {
    [`${prefix}[currency]`]: "usd",
    [`${prefix}[product]`]: product,
    [`${prefix}[unit_amount]`]: String(PLANS[plan].price * 100),
    [`${prefix}[recurring][interval]`]: "month",
  };
}

const API = "https://api.stripe.com/v1";
/** Said with every call, so what Stripe answers is what this was written against and not whatever the account is set to. */
export const STRIPE_VERSION = "2026-12-16.endive";

/**
 * A form-encoded POST to Stripe.
 *
 * Nested keys use Stripe's bracket syntax ("subscription_data[metadata][x]"),
 * which is why the params are a flat map of already-shaped keys rather than an
 * object we would have to walk.
 */
async function stripe<T>(
  env: BillingEnv,
  path: string,
  params: Record<string, string>,
): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      "content-type": "application/x-www-form-urlencoded",
      "stripe-version": STRIPE_VERSION,
    },
    body: new URLSearchParams(params).toString(),
  });

  const text = await res.text();
  if (!res.ok) {
    /* Stripe's own message is far more use than a status code — "No such
       price" tells you exactly what is misconfigured. It is logged rather
       than shown, since it can name internal ids. */
    let detail = text.slice(0, 300);
    try {
      detail = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? detail;
    } catch {
      /* not JSON; the raw text is the best we have */
    }
    console.log(`[billing] stripe ${path} failed: ${res.status} ${detail}`);
    throw new Error(detail);
  }
  return JSON.parse(text) as T;
}

/** The customer for this account, created on first need and remembered. */
async function customerFor(env: BillingEnv, user: User): Promise<string> {
  if (user.stripe_customer_id) return user.stripe_customer_id;

  const made = await stripe<{ id: string }>(env, "/customers", {
    email: user.email,
    "metadata[user_id]": user.id,
  });
  await env.DB
    .prepare(`UPDATE v2_users SET stripe_customer_id=? WHERE id=?`)
    .bind(made.id, user.id)
    .run();
  return made.id;
}

/**
 * Where to send someone who wants to subscribe.
 *
 * client_reference_id AND the customer's own metadata both carry the user id,
 * because the webhook has to map a payment back to an account and the two
 * events that matter carry different shapes. Belt and braces on the one join
 * that must never be wrong.
 */
export async function checkoutUrl(env: BillingEnv, user: User, origin: string, plan: PaidPlan = "creator"): Promise<string> {
  const customer = await customerFor(env, user);
  const session = await stripe<{ url: string }>(env, "/checkout/sessions", {
    mode: "subscription",
    customer,
    ...priceParams("line_items[0][price_data]", plan, await productFor(env, plan)),
    "line_items[0][quantity]": "1",
    client_reference_id: user.id,
    /* Which plan was bought rides on the session and on the subscription,
       which is where the webhook reads it (`planOf`). */
    "metadata[plan]": plan,
    "subscription_data[metadata][user_id]": user.id,
    "subscription_data[metadata][plan]": plan,
    /* Stripe collects and remits VAT/sales tax where it is owed. Getting this
       wrong is a liability rather than a bug, and it cannot be added
       retroactively to subscriptions already sold. */
    "automatic_tax[enabled]": "true",
    "customer_update[address]": "auto",
    allow_promotion_codes: "true",
    success_url: `${origin}/settings?paid=1`,
    cancel_url: `${origin}/settings`,
  });
  return session.url;
}

/** "Software as a service, personal use", from Stripe's own list: what a sale of this is taxed as. */
const TAX_CODE = "txcd_10103000";
/**
 * Where to send someone who is adding money to their balance (decision 178).
 *
 * STRIPE IS THE SELLER (its Managed Payments, decision 180). One person can't
 * register for sales tax in eighty countries, so Stripe works it out, adds it
 * at its checkout, collects it and pays it over, and answers disputes. It has
 * to be switched on in the Stripe account first; until it is, Stripe refuses
 * this, and nobody is sold something with the tax missing.
 */
export async function addMoneyUrl(env: BillingEnv, user: User, origin: string, usd: Add): Promise<string> {
  const customer = await customerFor(env, user);
  const session = await stripe<{ url: string }>(env, "/checkout/sessions", {
    mode: "payment",
    customer,
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][product_data][name]": "Aldershot balance",
    "line_items[0][price_data][product_data][tax_code]": TAX_CODE,
    /* $15 is $15 on the balance, wherever they are. Tax is on top, and shown there. */
    "line_items[0][price_data][tax_behavior]": "exclusive",
    "line_items[0][price_data][unit_amount]": String(usd * 100),
    "line_items[0][quantity]": "1",
    client_reference_id: user.id,
    "metadata[user_id]": user.id,
    "metadata[balance_usd]": String(usd),
    "managed_payments[enabled]": "true",
    success_url: `${origin}/settings?added=1#balance`,
    cancel_url: `${origin}/settings#balance`,
  });
  return session.url;
}

/** Stripe's GET, for the one list the switch needs. */
async function stripeGet<T>(env: BillingEnv, path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, "stripe-version": STRIPE_VERSION } });
  const text = await res.text();
  if (!res.ok) {
    console.log(`[billing] stripe GET ${path} failed: ${res.status} ${text.slice(0, 300)}`);
    throw new Error(text.slice(0, 300));
  }
  return JSON.parse(text) as T;
}

/**
 * MOVE A SUBSCRIBER TO ANOTHER PAID PLAN, IN PLACE — the canvas's "Switch to
 * this". The subscription's one item gets the new plan's price, with the
 * difference prorated, and its metadata says the new plan; the plan column
 * changes when Stripe's webhook says it did, like every other change of plan.
 * Null when this account has no subscription to move: then it is a checkout.
 */
export async function switchPlan(env: BillingEnv, user: User, plan: PaidPlan): Promise<"switched" | null> {
  if (!user.stripe_customer_id) return null;
  const subs = await stripeGet<{ data: Array<{ id: string; status: string; items: { data: Array<{ id: string }> } }> }>(
    env,
    `/subscriptions?customer=${encodeURIComponent(user.stripe_customer_id)}&status=all&limit=10`,
  );
  const sub = subs.data.find((s) => ENTITLED.has(s.status));
  const item = sub?.items.data[0];
  if (!sub || !item) return null;
  await stripe(env, `/subscriptions/${sub.id}`, {
    "items[0][id]": item.id,
    ...priceParams("items[0][price_data]", plan, await productFor(env, plan)),
    proration_behavior: "create_prorations",
    "metadata[plan]": plan,
    "metadata[user_id]": user.id,
  });
  return "switched";
}

/** Where to send an existing subscriber to cancel or change their card. */
export async function portalUrl(env: BillingEnv, user: User, origin: string): Promise<string> {
  const customer = await customerFor(env, user);
  const session = await stripe<{ url: string }>(env, "/billing_portal/sessions", {
    customer,
    return_url: `${origin}/settings`,
  });
  return session.url;
}

/**
 * Verifies a webhook signature.
 *
 * The header is `t=<unix>,v1=<hex>,v1=<hex>…` — more than one v1 during a
 * secret rotation, so every one is checked rather than only the first. The
 * signed payload is the timestamp, a dot, and the RAW body: re-serialising
 * parsed JSON changes bytes and every signature then fails.
 *
 * The timestamp is checked too. Without it a valid old event can be replayed
 * for ever, which for a downgrade event means an account that cannot stay
 * upgraded.
 */
const TOLERANCE_S = 300;

export async function verifyWebhook(
  secret: string,
  rawBody: string,
  header: string | null,
  now = Date.now(),
): Promise<boolean> {
  if (!header) return false;

  let timestamp = "";
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const [k, v] = part.trim().split("=", 2);
    if (k === "t") timestamp = v ?? "";
    else if (k === "v1" && v) signatures.push(v);
  }
  if (!timestamp || !signatures.length) return false;

  const age = Math.abs(now / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > TOLERANCE_S) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}.${rawBody}`),
  );
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");

  return signatures.some((sig) => safeEqual(sig, expected));
}

/**
 * Which plan a paid session or subscription is for: the metadata we set when
 * it was bought or switched. One with none — made by hand in Stripe, or
 * before there were four plans — leaves a paying account on the plan it has,
 * and starts anyone else on the cheapest, Starter: a mistake that grants too
 * little is a mistake someone writes in about, and one that takes away what
 * was paid for is worse.
 */
export function planOf(obj: Record<string, unknown>, current: Plan = "free"): Plan {
  const p = (obj.metadata as Record<string, string> | undefined)?.plan;
  if (isPaid(p)) return p;
  if (current === "pro") return "creator";
  return isPaid(current) ? current : "starter";
}

/** Stripe subscription statuses that mean "this account has paid". */
const ENTITLED = new Set(["active", "trialing", "past_due"]);

interface StripeEvent {
  type: string;
  data: { object: Record<string, unknown> };
  /** Seconds since the epoch, from Stripe. The only ordering it gives. */
  created?: number;
}

/**
 * Applies a verified event.
 *
 * Only the plan column is touched, because the plan is the only thing the rest
 * of the product reads — checkCap and the Settings meters both key off it, so
 * a correct plan is a correct entitlement everywhere with nothing else to keep
 * in step.
 *
 * `past_due` still counts as entitled: a card that failed its renewal has not
 * cancelled, and Stripe retries for days. Cutting someone off mid-dunning is
 * how you turn a temporary card problem into a cancellation.
 */
export async function applyEvent(env: BillingEnv, event: StripeEvent): Promise<string> {
  const obj = event.data.object;

  /*
   * MONEY GOING BACK. A refund is Stripe's to give as well as ours (it can,
   * for sixty days), and a disputed payment is taken out of our account while
   * it is looked at. Either way what it put on the balance comes off. Neither
   * event names the account, so it is found by the payment.
   */
  const payment = typeof obj.payment_intent === "string" ? obj.payment_intent : null;
  if (event.type === "charge.refunded") {
    /* In shares: the charge has tax in it and may be in another currency, and the balance is in dollars without. */
    const all = Number(obj.amount), back = Number(obj.amount_refunded);
    if (!payment || !(all > 0) || !(back > 0)) return `ignored ${event.type}: nothing went back`;
    return `${event.type}: ${await takeBack(env.DB, payment, Math.min(1, back / all), "refund")}`;
  }
  if (event.type === "charge.dispute.funds_withdrawn" || event.type === "charge.dispute.funds_reinstated") {
    if (!payment) return `ignored ${event.type}: no payment`;
    return `${event.type}: ${event.type.endsWith("withdrawn") ? await takeBack(env.DB, payment, 1, "dispute") : await giveBack(env.DB, payment)}`;
  }

  const userId =
    (obj.client_reference_id as string | undefined) ??
    ((obj.metadata as Record<string, string> | undefined)?.user_id);

  const customerId = typeof obj.customer === "string" ? obj.customer : undefined;

  /* The account this event belongs to. Metadata is preferred because it is
     what we set; the customer id is the fallback for events that carry no
     metadata of their own. */
  const user = userId
    ? await env.DB.prepare(`SELECT * FROM v2_users WHERE id=?`).bind(userId).first<User>()
    : customerId
      ? await env.DB.prepare(`SELECT * FROM v2_users WHERE stripe_customer_id=?`).bind(customerId).first<User>()
      : null;

  if (!user) return `ignored ${event.type}: no account`;

  /*
   * MONEY ADDED, WHICH IS NOT A PLAN. It arrives as the same event a
   * subscription's checkout does, and read as one it would have put the
   * account on Starter for nothing a month. A bank's payment completes the
   * session first and is paid for later, so only "paid" counts, whichever of
   * the two events says it.
   */
  if (obj.mode === "payment") {
    if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return `ignored ${event.type}`;
    const usd = Number((obj.metadata as Record<string, string> | undefined)?.balance_usd);
    if (!isAdd(usd) || typeof obj.id !== "string") return `ignored ${event.type}: not an amount we sell`;
    if (obj.payment_status !== "paid") return `waiting on ${event.type}: not paid yet`;
    return (await addMoney(env.DB, { userId: user.id, usd, ref: `stripe:${obj.id}`, payment })) ? `${event.type}: ${user.id} added $${usd}` : `ignored ${event.type}: already added`;
  }

  let plan: Plan | null = null;

  if (event.type === "checkout.session.completed") {
    plan = planOf(obj, user.plan);
    if (customerId && !user.stripe_customer_id) {
      await env.DB.prepare(`UPDATE v2_users SET stripe_customer_id=? WHERE id=?`).bind(customerId, user.id).run();
    }
  } else if (
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.created"
  ) {
    plan = ENTITLED.has(String(obj.status)) ? planOf(obj, user.plan) : "free";
  } else if (event.type === "customer.subscription.deleted") {
    plan = "free";
  } else {
    return `ignored ${event.type}`;
  }

  /* The owner is never downgraded by a Stripe event. Their plan is granted by
     who they are, not by a subscription, and a stray test event must not lock
     them out of their own product. */
  if (user.is_owner) return `skipped ${event.type}: owner`;

  /*
   * OUT OF ORDER IS THE ONE THAT COSTS MONEY.
   *
   * Stripe does not guarantee delivery order. Cancel a subscription and it
   * sends `updated` (active) and then `deleted`; arriving the other way
   * round, the `updated` re-granted the plan and the account stayed on studio
   * for ever, paying nothing. Nothing here noticed, because each event is
   * correct on its own.
   *
   * `created` is the ordering Stripe does give. An event older than the last
   * one applied is ignored, and the comparison is strict: a retry of the same
   * event carries the same timestamp and must still land, because a retry
   * after a slow 200 is normal and the result is the same either way.
   *
   * AN EVENT WITH NO TIMESTAMP IS STILL APPLIED. Ordering is a refinement,
   * not a gate; the alternative is a paid account that never gets its plan
   * because a field was missing.
   */
  const at = typeof event.created === "number" ? event.created : null;
  const seen = (user as User & { billing_event_at?: number | null }).billing_event_at ?? null;
  if (at !== null && seen !== null && at < seen) {
    return `ignored ${event.type}: older than the last event applied`;
  }

  await env.DB.prepare(`UPDATE v2_users SET plan=?, billing_event_at=? WHERE id=?`)
    .bind(plan, at ?? seen, user.id)
    .run();
  return `${event.type}: ${user.id} → ${plan}`;
}
