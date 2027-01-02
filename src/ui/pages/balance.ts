/**
 * THE BALANCE, IN SETTINGS (src/balance.ts, decision 178): what is left, the
 * three amounts that can be added, and what this month's went on. It is where
 * the plan and the limit are for everybody else: one figure is enough.
 */
import { ADDS, CREDITS_PER_USD, type Lately, type Balance, type Went } from "../../balance.ts";
import { esc } from "../shell.ts";
import { ACCENT, C, HUE, RADIUS, SIZE } from "../tokens.ts";

export const BALANCE = "Your balance";
export const BALANCE_SAYS = {
  new: "Making a video starts here. Add some credits, and everything a video uses comes out of them.",
  left: "One credit is one cent. Everything a video uses comes out of these, and it stops when they’re gone, so there is never a bill.",
  gone: "They’re used up, so nothing new will run. Everything you’ve made is still here.",
  claude: "Connect your own Claude, under Connections, and they last far longer: the writing and directing cost the most.",
  added: "Paid. It shows here as soon as the payment is confirmed, usually in a few seconds.",
  tax: "Stripe takes the payment, and adds sales tax where there is any.",
  shut: "The payment page couldn’t be opened, and nothing was taken. Try again in a minute.",
  off: "Adding money isn’t switched on yet.",
} as const;
export const WENT: Record<Went, string> = { claude: "Claude", reading: "Reading footage", making: "Exports and shorts", keeping: "Keeping your files", rest: "Everything else" };

/** Dollars and cents, and what is under a cent said as that. */
export const dollars = (n: number): string => (n > 0 && n < 0.01 ? "under 1¢" : `$${(Math.floor(n * 100 + 1e-6) / 100).toFixed(2)}`);

/** What is left, in credits: whole ones, and never rounded up. */
export const creditsOf = (usd: number): number => Math.floor(usd * CREDITS_PER_USD + 1e-6);
/** "1,240 credits", "1 credit", "under 1 credit". */
export const creditsSay = (usd: number): string => { const n = creditsOf(usd); return n < 1 && usd > 0 ? "under 1 credit" : `${n.toLocaleString("en-US")} ${n === 1 ? "credit" : "credits"}`; };
/** What one thing used, up to the next whole credit, so a list of them never comes to less than went. */
export const usedSay = (usd: number): string => { const n = Math.ceil(usd * CREDITS_PER_USD - 1e-6); return usd > 0 && usd * CREDITS_PER_USD < 1 ? "under 1 credit" : `${n.toLocaleString("en-US")} ${n === 1 ? "credit" : "credits"}`; };
export const GIVEN_BACK = "Didn’t finish, so it was given back", LATELY_HEAD = "What used them";

export interface BalanceView extends Balance {
  went: Array<{ on: Went; usd: number }>;
  /** The last few things that ran, newest first. */
  lately?: Lately[];
  /** Whether a press on an amount leads anywhere. */
  canAdd: boolean;
  /** The amounts aren't real money: this is somebody trying it on their own machine. */
  pretend: boolean;
  added: boolean;
  /** The press didn't reach Stripe's page. */
  shut?: boolean;
}

export function balanceBlock(b: BalanceView, label: (t: string) => string): string {
  const says = !b.addedUsd ? BALANCE_SAYS.new : b.leftUsd > 0 ? BALANCE_SAYS.left : BALANCE_SAYS.gone, quiet = `font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}`;
  return `<div id="balance" style="scroll-margin-top:calc(96px + var(--way-back,0px))">${label(BALANCE)}
  <div style="margin-top:16px;padding:20px 18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div data-content style="font-size:34px;font-weight:600;letter-spacing:-0.02em;font-variant-numeric:tabular-nums;color:${b.addedUsd && b.leftUsd <= 0 ? HUE.red : C.ink}">${creditsOf(b.leftUsd).toLocaleString("en-US")}<span style="font-size:${SIZE.body};font-weight:500;letter-spacing:0;color:${C.ink70}"> ${creditsOf(b.leftUsd) === 1 ? "credit" : "credits"}</span></div>
    <div style="margin-top:6px;max-width:560px;${quiet}">${says}</div>
    ${b.added ? `<div role="status" style="margin-top:12px;font-size:${SIZE.secondary};font-weight:600">${BALANCE_SAYS.added}</div>` : b.shut ? `<div role="status" style="margin-top:12px;font-size:${SIZE.secondary};font-weight:600">${BALANCE_SAYS.shut}</div>` : ""}
    ${b.canAdd ? `<form method="POST" action="/api/balance/add" style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">${ADDS.map((n) => `<button name="usd" value="${n}" style="font-family:inherit;font-size:${SIZE.body};font-weight:600;padding:10px 18px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${n === ADDS[0] ? C.ink : C.pill};color:${n === ADDS[0] ? C.canvas : C.ink}">Add ${(n * CREDITS_PER_USD).toLocaleString("en-US")} for $${n}</button>`).join("")}</form><div style="margin-top:8px;font-size:${SIZE.meta};color:${C.ink45}">${BALANCE_SAYS.tax}</div>` : `<div style="margin-top:14px;${quiet}">${BALANCE_SAYS.off}</div>`}
    ${b.pretend ? `<div style="margin-top:10px;font-size:${SIZE.meta};color:${C.ink45}">Pretend money, on this machine only.</div>` : ""}
    <div style="margin-top:14px;max-width:560px;${quiet}">${BALANCE_SAYS.claude}</div>
    ${b.lately?.length ? `<div style="margin-top:20px;border-top:1px solid ${C.hairline}"><div style="padding:16px 0 4px;font-size:${SIZE.secondary};font-weight:600">${LATELY_HEAD}</div>${b.lately.map((l) => `<div class="went" style="display:flex;gap:14px;align-items:baseline;padding:9px 0;border-top:1px solid ${C.hairline};font-size:${SIZE.secondary}"><span data-content style="flex:1;min-width:0">${esc(l.what)}${l.of ? ` “${esc(l.of)}”` : ""}</span><span data-content style="flex:0 1 auto;max-width:55%;text-align:right;font-variant-numeric:tabular-nums;color:${l.back ? ACCENT.green : C.ink}">${l.back ? GIVEN_BACK : usedSay(l.usd)}</span></div>`).join("")}</div>` : ""}
    ${b.went.length ? `<div style="margin-top:20px;display:grid;gap:8px"><div style="font-size:${SIZE.secondary};font-weight:600">This month</div>${b.went.map((w) => `<div style="display:flex;gap:14px;font-size:${SIZE.secondary}"><span style="flex:1;color:${C.ink70}">${WENT[w.on]}</span><span data-content style="font-variant-numeric:tabular-nums">${usedSay(w.usd)}</span></div>`).join("")}</div>` : ""}
  </div></div>`;
}

/**
 * THE OWNER, TRYING A PAYMENT BEFORE ANYBODY ELSE IS OFFERED ONE (decision
 * 182). Real money through the real checkout, and what came in and went back
 * is listed under it, because that is the whole of what is being tried.
 */
export interface TryPay { seen: Array<{ usd: number; at: number }>; hears: boolean; added: boolean; shut: boolean }
export const TRY_PAY = "Try a payment";
export const TRY_SAYS = {
  what: "Only you see this, and nobody else can pay yet. It is a real payment on a real card, through the page a customer would see. Refund it in Stripe afterwards, and the refund shows here too.",
  deaf: "Stripe’s signing secret isn’t in yet, so a payment would go through and never show here. Add it first.",
  none: "Nothing has come in yet.",
} as const;
const day = (at: number): string => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "America/Toronto" });
export function tryPayBlock(t: TryPay, label: (t: string) => string): string {
  const quiet = `font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}`;
  const said = t.added ? BALANCE_SAYS.added : t.shut ? BALANCE_SAYS.shut : "";
  return `<div id="balance" style="margin-top:36px;scroll-margin-top:calc(96px + var(--way-back,0px))">${label(TRY_PAY)}
  <div style="margin-top:16px;padding:20px 18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="max-width:560px;${quiet}">${t.hears ? TRY_SAYS.what : TRY_SAYS.deaf}</div>
    ${said ? `<div role="status" style="margin-top:12px;font-size:${SIZE.secondary};font-weight:600">${said}</div>` : ""}
    ${t.hears ? `<form method="POST" action="/api/balance/add" style="margin-top:16px"><button name="usd" value="${ADDS[0]}" style="font-family:inherit;font-size:${SIZE.body};font-weight:600;padding:10px 18px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.ink};color:${C.canvas}">Add $${ADDS[0]}</button></form>` : ""}
    <div data-content style="margin-top:16px;display:grid;gap:6px;${quiet}">${t.seen.length ? t.seen.map((m) => `<div>${dollars(Math.abs(m.usd))} ${m.usd < 0 ? "went back" : "came in"}, ${day(m.at)}</div>`).join("") : TRY_SAYS.none}</div>
  </div></div>`;
}
