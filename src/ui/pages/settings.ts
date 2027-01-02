/**
 * Settings — account, plan, and what the thing actually costs to run.
 *
 * "Every job writes what it burned — machine time, model tokens, storage,
 * delivery. Real spend, not a plan allowance, so pricing gets set from numbers
 * instead of guesses" (05-INFRA-AND-COSTS.md §Metering).
 *
 * The cost panel is OWNER ONLY and its numbers come from usage_events, which
 * every job writes a row to. Nothing on this surface is estimated: a category
 * with no events shows $0.00 rather than a plausible-looking figure.
 */

import type { Service } from "../../service-keys.ts";
import { balanceBlock, creditsSay, TRY_PAY, tryPayBlock, type TryPay, type BalanceView } from "./balance.ts";
import { isMaterialJob } from "../../material.ts";
import { LIBRARIES, LIBRARIES_HEAD, LIBRARIES_SAYS, LIBRARY_IDS, OWN_KEY_HEAD, SCOUT_LOOKS, SCOUT_LOOKS_HEAD, type LibraryId } from "../../libraries.ts";
import { claudeBlock, type ClaudeData } from "./connect.ts";
import { AGENT_DROP, AGENT_HEAD, AGENT_MAKE, AGENT_ONCE, AGENT_REMAKE, AGENT_SAYS, type AgentKey } from "../../agent.ts";
import { KEYED, MAKER_TEXT, type KeyedMaker, type Maker } from "../../picture-makers.ts";
import { iconFold, iconRoom, type ROOM_MARKS } from "../icons.ts";
import { C, ACCENT, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { agoWords, MAX_TRIES, online, type FetcherStatus, waitingSays, whyOf } from "../../home-fetch.ts";
import { paceSays, restSays } from "../../home-pace.ts";
import { lessSays, refusals, troubleIn } from "../../home-trouble.ts";
import type { ComputerNow } from "../../home-now.ts";
import type { Speed } from "../../home-one.ts";
import { oneInstallLine } from "../../home-one-agent.ts";
import type { TrashRow } from "../../library-ops.ts";
import { isPlan, PAID, PLANS, type Plan } from "../../plans.ts";
import { ASK_MODES, MODE_DOES, type AskMode } from "../../decide.ts";
import type { OutsidePref } from "../../outside.ts";
import { dial } from "./home.ts";
import { OWN_HEAD, ownBlock, type OwnData, ownState } from "./own-style.ts";
import { scoutRow } from "./room.ts";
import type { KeptError } from "../../site-errors.ts";

/** A free account's use of our machines, on the plan's card (src/spend.ts, FREE_CAP_USD; decision 57). */
export const FREE_METER = { label: "Our machines", note: "What your work has cost to run this month: reading footage, exporting, shorts and sound. Free stops at a dollar, or when everybody on Free has used what they share, and starts again on the 1st." } as const;

export interface Meter {
  label: string;
  used: number;
  cap: number;
  unit: string;
  note: string;
  color: string;
  /** Metered but never blocked — the cap is not enforced, so it is not shown. */
  uncapped?: boolean;
  /** How the figure is said, when it isn't "used / cap": the canvas's "1 h 20 min of 3 hours". */
  text?: string;
}

/** Minutes of footage as the canvas says them: "1 h 20 min", "45 min". */
export const hoursOf = (minutes: number): string => {
  const m = Math.round(minutes);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
};

export interface CostLine {
  label: string;
  amount: number;
  color: string;
  note: string;
}

export interface SettingsData {
  /** The libraries switched off (src/libraries.ts). Absent: the list isn't drawn. */
  librariesOff?: ReadonlySet<LibraryId>;
  /** How much the assistant decides by itself, and whether Scout looks outside your footage. They were on the screen for starting something; they are defaults, so they are here. Absent: the block isn't shown. */
  prefs?: { askMode: AskMode; outsidePref: OutsidePref };
  /** How they like their videos (src/own-style.ts). */
  own?: OwnData;
  /** The home downloader (src/home-fetch.ts), the owner's alone for now: where it is, and the site's address for the line that removes it. Absent: the block isn't drawn. */
  fetcher?: { status: FetcherStatus; now?: ComputerNow | null; site: string; removed?: boolean };
  /** The person's key for an agent (src/agent.ts): its last four characters and when it was last used, or null for none. Absent: the block isn't drawn. */
  agent?: { key: AgentKey | null; removed?: boolean };
  /** Claude connected to this account (src/connect-auth.ts): the address, what is connected and what it has done. Absent: the block isn't drawn. */
  claude?: ClaudeData;
  /** The person's webhook (src/webhook.ts), what saving one answered, and the secret when they asked to see it. Absent: the block isn't drawn. */
  webhook?: { row: { url: string; on: boolean; lastAt: number | null; lastOk: boolean | null; lastSays: string | null } | null; said?: string | null; secret?: string | null };
  /** Emailed when newly read footage fits a film (src/arrival-mail.ts): whether it is on, and whether this deployment can send at all. */
  arrivals?: { on: boolean; canSend: boolean };
  name: string | null;
  /** Which account this is. It was never shown anywhere. */
  email: string;
  plan: string;
  isOwner: boolean;
  /** Letters nobody has opened. The owner's alone. */
  mailNew?: number;
  /**
   * Generated pictures: who makes them for this account now, the picture
   * keys it has connected, and what the last save or removal said.
   */
  pictures?: {
    maker: Maker | null;
    says: string;
    keys: Array<{ maker: KeyedMaker; tail: string; unreadable: boolean }>;
    said?: { maker: KeyedMaker; ok: boolean; says: string } | null;
  };
  /** This account's own model key, as src/own-key.ts shows it, or null. */
  ownKey?: { tail: string; perMinute: number | null; unreadable: boolean } | null;
  /** Pixabay's key, as src/service-keys.ts shows it, and what the last save or removal said. */
  /** The person's own ElevenLabs key (src/voice-makers.ts). */
  elevenlabs?: { key: { tail: string; unreadable: boolean } | null; said: { ok: boolean; says: string } | null };
  pixabay?: { key: { tail: string; unreadable: boolean } | null; said: { ok: boolean; says: string } | null };
  /** Buckets this account has connected. Empty is the normal case. */
  connections?: Array<{ id: string; bucket: string; last_import_at: number | null }>;
  /**
   * WHETHER THIS PRODUCT IS WORKING. Owner-only, null for everyone else.
   *
   * Four readings and the pool rows behind one of them — see src/slo.ts for
   * why four and which four. Each carries a SENTENCE rather than only a
   * number, because the breaker's state is useless if nobody can see why: a
   * job that quietly finished on the free model is a job whose receipts are
   * tagged with a different model. Invariant 3 — the reason, not a score.
   */
  slo?: {
    canary: Reading;
    jobs: Reading;
    items: Reading;
    pools: Reading;
    poolRows: Array<{ pool: string; verdict: string; failures: number; lastSays: string | null }>;
  } | null;
  /** What went wrong in the last week, grouped (src/site-errors.ts). Owner-only, null for everyone else. */
  errors?: KeptError[] | null;
  meters: Meter[];
  /** The monthly limit and what it has been charged this month. src/spend.ts. */
  limit: { usd: number; chargedUsd: number; /** A free account: nothing is generated on our account, and there is nothing to set (decision 57). */ free?: boolean };
  /** Where making a film starts with adding money (src/balance.ts): in place of the plan and the limit. */
  balance?: BalanceView | null;
  /** Whether Stripe is configured. A button that cannot charge is not shown. */
  billingReady: boolean;
  /** The monthly plans can be bought. Absent: they can't, and aren't offered. */
  plansOnSale?: boolean;
  /** The owner, trying a payment before anybody else can (src/ui/pages/balance.ts). */
  tryPay?: TryPay | null;
  /** What is in the bin, so the "deleted pile" the subtitle promises exists. */
  trash: TrashRow[];
  /** Null for anyone but the owner — the panel is not rendered at all. */
  cost: {
    lines: CostLine[];
    total: number;
    finished: number;
    dayOfMonth: number;
    /**
     * What the call cache has saved: answers kept, and times one was reused.
     *
     * Invariant 5 says footage is read and charged once, and a cached answer
     * is a call nobody paid for twice. A saving nobody can see is a saving
     * nobody believes, so the number goes beside the bill rather than in a
     * log — and it is a COUNT, not a dollar figure, because what a reused
     * answer would have cost depends on a token count we never spent.
     */
    cache: { rows: number; hits: number };
    /**
     * What the month paid for and got nothing from.
     *
     * Decision 38 is "charge for what drives cost; absorb the failed
     * attempts" — so every failure is on the business, and until
     * `monthUsage` read `usage_events.outcome` there was no way to see how
     * much it was absorbing. One number, beside the bill, in the same place
     * the cache saving is: a figure nobody can see is a figure nobody acts
     * on.
     */
    wasted: { cost: number; count: number };
  } | null;
}

const usd = (n: number) => `$${n.toFixed(2)}`;

/** Beside what only the owner is shown: the design's own words for it (design/canvas/Settings.dc.html), where a gold badge in capitals was. */
export const ONLY_YOU = "Only you see this";
/** How many of the deleted pile are listed before the rest are behind one press. */
export const TRASH_SHOWS = 6;
export const trashRestSays = (n: number): string => `Show the other ${n}`;
/** What a part was headed with when the page was one long scroll. Its line names it now (`line`), so a part heads itself with nothing. */
const sectionLabel = (_text: string): string => "";

/**
 * FIVE ROWS (decision 195). The page was seven thousand pixels and a hundred
 * and seven buttons: every key, switch and form, open at once. Now it is five
 * rows that say how things stand before anything is opened, and in each, a
 * line for each thing with its own state. A link to a part (`/settings#computer`)
 * opens the rows it is in: a browser does that for a fold by itself, and the
 * script at the foot does it in one that doesn't.
 */
type Tone = "good" | "bad" | "quiet";
const TONE: Record<Tone, string> = { good: ACCENT.green, bad: ACCENT.red, quiet: C.ink70 };
interface Line { name: string; state: string; tone?: Tone; body: string; open?: boolean }
export type Room = keyof typeof ROOM_MARKS;
export const ROOMS: Record<Room, string> = { balance: "Balance", storage: "Storage", connections: "Connections", you: "You", developers: "For developers" };

const line = (l: Line): string => `<details class="set-line"${l.open ? " open" : ""}><summary><span class="set-line-name" data-content>${esc(l.name)}</span><span data-content class="set-line-state" style="color:${TONE[l.tone ?? "quiet"]}">${esc(l.state)}</span>${iconFold()}</summary><div class="set-in">${l.body}</div></details>`;

/** Open when it is the first, or when a line in it was opened for something just done there. */
function room(id: Room, state: string, inside: string, first = false): string {
  const open = first || inside.includes('<details class="set-line" open>');
  return `<details class="set-room" id="set-${id}"${open ? " open" : ""}><summary>${iconRoom(id)}<span style="flex:1;min-width:0"><span class="set-room-name">${ROOMS[id]}</span><span data-content class="set-room-state">${esc(state)}</span></span>${iconFold()}</summary><div class="set-room-in">${inside}</div></details>`;
}

/** Opens what an address points at, where the browser doesn't, and brings it into view. */
const OPENS = `<script>(() => { const show = () => { let id = ""; try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; } const at = id && document.getElementById(id); if (!at) return; for (let e = at; e; e = e.parentElement) if (e.tagName === "DETAILS") e.open = true; const inside = at.querySelector && at.closest(".set-line"); if (!inside && at.classList.contains("set-room") === false) { const one = at.querySelector("details.set-line"); if (one) one.open = true; } at.scrollIntoView({ block: "start" }); }; addEventListener("hashchange", show); show(); })();</script>`;

function account(name: string | null, email: string): string {
  const initial = (name ?? email ?? "You").trim().charAt(0).toUpperCase() || "Y";
  /*
   * The EMAIL is shown, and the name can be set.
   *
   * Neither was true: this displayed a name the account might not have and
   * never said which account you were signed into. And the greeting on Home
   * reads "Good morning." with no name precisely because an address with no
   * separator yields no usable first name — with nowhere to type one, that
   * was permanent.
   */
  return `${sectionLabel("Account")}
  <div style="margin-top:16px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface};display:flex;align-items:center;gap:14px;flex-wrap:wrap">
    <span style="width:38px;height:38px;border-radius:50%;background:#2A2A31;display:flex;align-items:center;justify-content:center;font-size:${SIZE.body};color:${C.ink70};flex:none">${esc(initial)}</span>
    <div style="flex:1 1 160px;min-width:min(160px,100%)">
      <input id="acctName" value="${esc(name ?? "")}" placeholder="Your name" maxlength="60"
        style="width:100%;box-sizing:border-box;background:transparent;border:none;outline:none;font-size:${SIZE.body};font-weight:500;color:${C.ink};padding:0;font-family:${FONT.ui}"/>
      <div data-content style="font-size:${SIZE.secondary};color:rgba(236,236,241,0.6);margin-top:3px;font-family:${FONT.mono}">${esc(email)}</div>
    </div>
    <a href="/landing" style="font-size:${SIZE.secondary};font-weight:500;padding:7px 14px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink70};flex:none;white-space:nowrap">Signed-out site</a>
    <!-- There was no way to sign out. Anywhere. A form post rather than a
         link, because signing out is a state change and a GET that ends your
         session can be triggered by anything that prefetches a URL. -->
    <form method="POST" action="/auth/signout" style="flex:none">
      <button type="submit" style="font-size:${SIZE.secondary};font-weight:500;padding:7px 14px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink70};white-space:nowrap;border:none;cursor:pointer;font-family:${FONT.ui}">Sign out</button>
    </form>
  </div>
  <!-- Closing an account had to exist: you cannot sell a subscription to one
       nobody can close, and the right to erasure is not optional for anyone
       selling into the EU or UK. It asks for the address rather than a click,
       because unlike every other delete here it takes everything and there is
       no bin behind it. -->
  <div style="margin-top:8px;padding:14px 18px;border-radius:${RADIUS.card};background:${C.surface};display:flex;align-items:center;gap:12px;flex-wrap:wrap">
    <div style="flex:1 1 240px;min-width:min(240px,100%)">
      <div style="font-size:${SIZE.secondary};color:${C.ink70}">Close this account</div>
      <div style="font-size:${SIZE.meta};color:${C.ink32};margin-top:3px;line-height:1.55">Removes every video, edit and export, and the storage they hold. There is no bin behind this one.</div>
    </div>
    <button id="closeAccount" data-danger data-email="${esc(email)}" style="flex:none;font-size:${SIZE.meta};font-weight:500;padding:7px 13px;border-radius:${RADIUS.button};background:transparent;color:${ACCENT.red};border:none;cursor:pointer;font-family:${FONT.ui}">Close account</button>
  </div>`;
}

/*
 * WHAT THE PLAN BUYS, from PLANS rather than from memory.
 *
 * Both hints were written by hand and both were wrong. They named an
 * overnight queue, which nothing in the codebase ever queues to — no caller
 * sets a job's overnight flag and editor-intake.ts deliberately omits the
 * button because the queue is not provisioned. And they hardcoded 300 and
 * 1,200, so the page a paying account reads about its own limits could
 * disagree with the meter that enforces them.
 *
 * Found by the `claims` fidelity rule, which was written for the landing
 * page and reached this one the moment Settings was added to its list: the
 * landing page had been cleaned up and this surface was making the same
 * promise to people who had already paid.
 */
function planBlock(plan: string, meters: Meter[], billingReady: boolean, usedMinutes = 0, owner = false, onSale = false): string {
  const mine: Plan = isPlan(plan) ? (plan === "pro" ? "creator" : plan) : "free";
  const spec = PLANS[mine];
  const paying = mine !== "free";
  /*
   * THE CANVAS'S PLANS (design/canvas/Settings.dc.html): your plan, then
   * "Change plan", which opens the four — and Free, which the canvas doesn't
   * have and this build keeps (src/plans.ts). Each is tagged as the canvas
   * tags it: "Your plan", "Switch to this", or "Too few hours for this
   * month's footage" when what you have read this month is already past it.
   * A <details>, so it opens with no script.
   *
   * A switch is a real button only when billing is on: an unbuyable plan
   * should not offer to sell. The owner's plan is granted by who they are,
   * so theirs has nothing to switch.
   */
  const card = (p: Plan) => {
    const s = PLANS[p];
    const here = p === mine;
    const tooFew = !here && usedMinutes > s.sourceMinutes;
    const tag = here
      ? `<span style="font-size:11.5px;font-weight:600;color:${ACCENT.green}">Your plan</span>`
      : tooFew
        ? `<span style="font-size:11.5px;font-weight:600;color:rgba(236,236,241,0.6)">Too few hours for this month’s footage</span>`
        : billingReady && !owner && (onSale || (p === "free" && paying))
          ? `<button type="button" class="plan-pick" data-plan="${p}" style="font-family:inherit;font-size:11.5px;font-weight:600;color:#B9C6FF;background:none;border:none;padding:0;cursor:pointer">${p === "free" && paying ? "Cancel in billing" : "Switch to this"}</button>`
          : "";
    return `<div style="padding:12px 14px;border-radius:10px;background:${here ? "rgba(94,201,143,0.07)" : "#1A1A1F"};box-shadow:${here ? "inset 0 0 0 1px rgba(94,201,143,0.4)" : "inset 0 0 0 1px rgba(255,255,255,0.06)"}">
      <div style="display:flex;gap:8px;align-items:baseline;flex-wrap:wrap"><span style="font-size:13.5px;font-weight:600">${s.label}</span><span style="font-size:12.5px;color:rgba(236,236,241,0.6)">$${s.price}</span><span style="margin-left:auto">${tag}</span></div>
      <div data-content style="margin-top:4px;font-size:12px;line-height:1.45;color:rgba(236,236,241,0.6)">${s.what.map(esc).join(" · ")}</div>
    </div>`;
  };
  const choose = `<details class="plan-list" style="margin-top:12px">
      <summary style="list-style:none;cursor:pointer;display:inline-block;font-size:${SIZE.meta};font-weight:600;padding:6px 12px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink}">Change plan</summary>
      <div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px">${[...PAID, "free" as const].map(card).join("")}</div>
    </details>`;
  const name = owner ? "Everything is on" : spec.label;
  /* Free's name is already its price. */
  const price = spec.price && !owner ? `$${spec.price} a month` : "";
  const hint = owner ? "You run the site, so there is no plan and no limit on you. What you use is still counted." : spec.what.join(" · ");
  const btn = "Manage billing";
  const meterRow = (m: Meter) => {
    /*
     * An uncapped account is METERED, not unmeasured.
     *
     * The owner is never blocked, so showing "0 / 1200" against a limit that
     * will not be enforced is a number that means nothing. What it does mean
     * — what has actually been used — is the whole point: real consumption on
     * the account this product is built on is the only honest evidence of what
     * a plan should cost. So the figure stays and the ceiling goes, and the
     * bar with it, because there is nothing to be a fraction of.
     */
    const pct = m.cap && !m.uncapped ? Math.min(100, Math.round((m.used / m.cap) * 100)) : 0;
    const hot = !m.uncapped && pct > 85;
    return `<div>
      <div style="display:flex;align-items:baseline;gap:10px">
        <span data-content style="flex:1;font-size:${SIZE.secondary};color:${C.ink70}">${m.label}</span>
        <span data-content style="font-size:${SIZE.secondary};color:${hot ? ACCENT.red : "rgba(236,236,241,0.4)"};font-family:${FONT.mono};flex:none;white-space:nowrap">${
          m.text ?? (m.uncapped ? `${m.used}${m.unit ? ` ${m.unit}` : ""} used` : `${m.used} / ${m.cap}${m.unit ? ` ${m.unit}` : ""}`)
        }</span>
      </div>
      ${
        m.uncapped
          ? ""
          : `<div style="margin-top:16px;height:5px;border-radius:99px;background:${C.pill};overflow:hidden">
        <div style="height:100%;width:${pct}%;background:${hot ? ACCENT.red : m.color};border-radius:99px"></div>
      </div>`
      }
      <div data-content style="font-size:${SIZE.meta};color:${C.ink32};margin-top:6px;line-height:1.5">${m.note}</div>
    </div>`;
  };

  return `${sectionLabel("Plan &amp; usage")}
  <div style="margin-top:16px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap">
      <div style="flex:1 1 200px;min-width:min(200px,100%)">
        <div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap"><span data-content style="font-size:${SIZE.body};font-weight:500">${name}</span>${price ? `<span data-content style="font-size:${SIZE.secondary};color:rgba(236,236,241,0.6)">${price}</span>` : ""}</div>
        <div data-content style="font-size:${SIZE.secondary};color:rgba(236,236,241,0.6);margin-top:3px;line-height:1.5">${esc(hint)}</div>
      </div>
      ${
        /*
         * A real button, or nothing. Billing (card, receipts, cancelling) is
         * Stripe's own portal, for an account that pays.
         */
        billingReady && paying && !owner
          ? `<button type="button" id="planAction" data-mode="portal" style="font-size:${SIZE.secondary};font-weight:600;padding:7px 14px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};flex:none;white-space:nowrap;border:none;cursor:pointer;font-family:${FONT.ui}">${btn}</button>`
          : ""
      }
    </div>
    ${owner || !onSale ? "" : choose}
    <div style="margin-top:16px;display:flex;flex-direction:column;gap:14px">${meters.map(meterRow).join("")}</div>
  </div>`;
}

/**
 * What it costs to run. Owner only.
 *
 * The bars are scaled to the LARGEST line, not to the total — the question the
 * panel answers is "which of these is the expensive one", and a share-of-total
 * bar makes every line look small.
 */
function costPanel(cost: NonNullable<SettingsData["cost"]>): string {
  /*
   * The cache line, and it says nothing when there is nothing to say.
   *
   * "0 answers reused" on a new account reads as a feature that does not
   * work; the line appears when it has a number, which is the same rule as
   * a clean-up chip that shows no count when it has nothing to count.
   */
  const cacheNote = cost.cache.hits
    ? `<div data-content style="font-size:${SIZE.secondary};color:${C.ink45};margin-top:10px;line-height:1.55">${cost.cache.hits} judgement${
        cost.cache.hits === 1 ? "" : "s"
      } came back from ${cost.cache.rows} kept answer${
        cost.cache.rows === 1 ? "" : "s"
      } instead of being asked again — re-cutting the same footage does not pay for the same reading twice.</div>`
    : "";
  /*
   * AND WHAT THE MONTH BOUGHT NOTHING WITH.
   *
   * Same rule as the cache line above: it appears when it has a number, and
   * says nothing when there is nothing to say — "$0.00 wasted" on a clean
   * month reads as a warning rather than as the good news it is.
   *
   * The number it reports is the one decision 38 commits the business to
   * eating. Nothing showed it before, and 9,702 of 9,703 rows in the
   * development database could not have answered the question if asked.
   */
  /*
   * THE NUMBERS ARE MARKED AND THE WORDS ARE NOT, which is why this is four
   * spans rather than one sentence.
   *
   * `data-content` exempts a whole element from the copy check. Putting it on
   * the sentence — which is what the cache line beside this does — would hide
   * the WORDING from every check in the gate, and the wording is copy. But
   * splitting it so the words come after a closing tag hides them too: the
   * extractor reads the text immediately following an OPENING tag, so a run
   * sitting between </span> and <span> is seen by nothing.
   *
   * So each static run gets its own span and each figure gets a marked one.
   * The two sentences below are signed off in check-fidelity.cjs with the
   * rest of this owner-only panel, which no design draws.
   */
  /* Under a cent is nothing to watch. */
  const wastedNote = cost.wasted.count && cost.wasted.cost >= 0.005
    ? `<div style="font-size:${SIZE.secondary};color:${ACCENT.red};margin-top:10px;line-height:1.55"><span data-content>${usd(
        cost.wasted.cost,
      )}</span><span> of that bought nothing &mdash; </span><span data-content>${
        cost.wasted.count
      } attempt${cost.wasted.count === 1 ? "" : "s"}</span><span> that failed. You pay for those too, so watch this number.</span></div>`
    : "";
  const max = Math.max(...cost.lines.map((l) => l.amount), 0.01);
  const perVideo = cost.finished ? cost.total / cost.finished : 0;
  const pace = cost.dayOfMonth ? (cost.total / cost.dayOfMonth) * 30 : 0;

  const heads = [
    { label: "This month", value: usd(cost.total), color: C.ink, note: `${cost.dayOfMonth} days in` },
    {
      label: "Per finished video",
      value: cost.finished ? usd(perVideo) : "—",
      color: C.ink,
      note: cost.finished ? `${cost.finished} rendered` : "nothing rendered yet",
    },
    { label: "At this pace", value: `$${pace.toFixed(0)}/mo`, color: C.ink, note: "before storage compounds" },
  ];

  const line = (l: CostLine) => `<div>
    <div style="display:flex;align-items:baseline;gap:10px">
      <span data-content style="flex:1;font-size:${SIZE.secondary};color:${C.ink70};min-width:0">${l.label}</span>
      <span data-content style="font-size:${SIZE.secondary};font-family:${FONT.mono};color:rgba(236,236,241,0.6);flex:none;white-space:nowrap">${usd(l.amount)}</span>
    </div>
    <div style="margin-top:5px;height:4px;border-radius:99px;background:${C.pill};overflow:hidden">
      <div style="height:100%;width:${Math.round((l.amount / max) * 100)}%;background:${l.color};border-radius:99px"></div>
    </div>
    <div data-content style="font-size:${SIZE.meta};color:rgba(236,236,241,0.5);margin-top:4px;line-height:1.45">${l.note}</div>
  </div>`;

  return `<div style="margin-top:40px;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">
    <span style="font-size:${SIZE.body};font-weight:600;color:${C.ink45};white-space:nowrap">What it costs to run</span>
    <span style="font-size:${SIZE.meta};color:${C.ink32};white-space:nowrap">${ONLY_YOU}</span>
  </div>
  <div style="margin-top:6px;font-size:${SIZE.secondary};color:rgba(236,236,241,0.6);line-height:1.55;max-width:620px">Every job writes what it burned — machine time, model tokens, storage, delivery. Real spend, not a plan allowance, so pricing gets set from numbers instead of guesses.</div>
  <div style="margin-top:16px;padding:18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="display:flex;gap:20px;flex-wrap:wrap">
      ${heads
        .map(
          (h) => `<div style="flex:1 1 150px;min-width:min(150px,100%)">
            <div data-content style="font-size:${SIZE.meta};color:${C.ink32};white-space:nowrap">${h.label}</div>
            <div data-content style="font-size:22px;font-weight:600;letter-spacing:-0.02em;margin-top:4px;font-family:${FONT.mono};color:${h.color}">${h.value}</div>
            <div data-content style="font-size:${SIZE.meta};color:${C.ink32};margin-top:4px;line-height:1.45">${h.note}</div>
          </div>`,
        )
        .join("")}
    </div>
    <div style="margin-top:20px;padding-top:16px;border-top:1px solid ${C.hairline};display:flex;flex-direction:column;gap:11px">
      ${cost.lines.map(line).join("")}
    </div>
    ${wastedNote}
    ${cacheNote}
    <div style="margin-top:18px;padding-top:16px;border-top:1px solid ${C.hairline};display:flex;align-items:baseline;gap:12px;flex-wrap:wrap">
      <span style="flex:1 1 220px;min-width:min(220px,100%);font-size:12px;color:rgba(236,236,241,0.6);line-height:1.5">Priced per source minute — the only unit that moves spend.</span>
      <a href="/api/usage/month" style="font-size:${SIZE.secondary};font-weight:500;padding:7px 14px;border-radius:${RADIUS.button};background:${C.pill};color:rgba(236,236,241,0.8);flex:none;white-space:nowrap">Export the month</a>
    </div>
  </div>`;
}

export interface Reading {
  label: string;
  /** Null means nothing happened, which is not nothing going wrong. */
  value: number | null;
  of: number;
  says: string;
  attention: boolean;
}

/**
 * WHETHER THIS PRODUCT IS WORKING, in four lines and the pools behind one.
 *
 * Phase 8's SLO dashboard. The hard part is what is left out: a dashboard of
 * everything measurable is one nobody reads, and the thing somebody needs at
 * 2am is "is it broken, and which part" rather than a percentile.
 *
 * A READING WITH NO DATA IS NOT A GREEN ONE. "Nothing has run today" and
 * "everything ran" look alike as a number and are not, so the sentence
 * carries the difference and a null value renders as a dash rather than a
 * zero. The same discipline as a reachable "nothing backs this".
 *
 * Colour encodes exactly one thing: whether somebody should look. Not
 * severity and not a grade — `attention`, which each reading decides for
 * itself because the threshold differs. Any silent partial failure is a P1;
 * one failed job in a day is Tuesday.
 */
function sloPanel(d: NonNullable<SettingsData["slo"]>): string {
  const line = (r: Reading) => `<div style="display:flex;gap:12px;align-items:baseline;padding:12px 14px;border-radius:${RADIUS.card};background:${C.surface}">
    <span style="flex:none;width:9px;height:9px;border-radius:50%;background:${r.attention ? ACCENT.red : ACCENT.green}"></span>
    <div style="flex:1;min-width:0">
      <div style="font-size:${SIZE.body};font-weight:500">${esc(r.label)}</div>
      <div data-content style="font-size:${SIZE.secondary};color:${C.ink45};margin-top:3px;line-height:1.5">${esc(r.says)}</div>
    </div>
    <span style="flex:none;font-size:${SIZE.body};font-variant-numeric:tabular-nums;font-family:${FONT.mono};color:${
      r.attention ? ACCENT.red : C.ink70
    }">${r.value === null ? "&mdash;" : `${r.value}/${r.of}`}</span>
  </div>`;

  /* The pools get their own rows under their reading, because "one is shut"
     is a summary and "which, and why" is what somebody acts on. */
  const pools = d.poolRows
    .map(
      (p) => `<div style="display:flex;gap:10px;align-items:baseline;padding:8px 14px 8px 36px;font-size:${SIZE.secondary}">
      <span style="flex:none;font-family:${FONT.mono};color:${p.verdict === "closed" ? C.ink45 : ACCENT.red}">${esc(p.pool)}</span>
      <span data-content style="flex:1;min-width:0;color:${C.ink32};line-height:1.5">${
        p.lastSays ? esc(p.lastSays) : "Answering normally."
      }</span>
    </div>`,
    )
    .join("");

  return `<div style="margin-top:48px;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">
    <span style="font-size:${SIZE.body};font-weight:600;color:${C.ink45};white-space:nowrap">Whether it is working</span>
    <span style="font-size:${SIZE.meta};color:${C.ink32};white-space:nowrap">${ONLY_YOU}</span>
  </div>
  <div style="margin-top:6px;font-size:${SIZE.secondary};color:${C.ink45};line-height:1.55;max-width:640px">The last day, from rows the product already writes. A dash means nothing happened, which is not the same as nothing going wrong.</div>
  <div style="margin-top:16px;display:flex;flex-direction:column;gap:6px">
    ${line(d.canary)}${line(d.jobs)}${line(d.items)}${line(d.pools)}${pools}
  </div>`;
}

/** Under "Whether it is working": what went wrong, the last week, as the site's own log kept it. */
export const ERRORS_HEAD = "What went wrong";
export const ERRORS_SAYS = "The last week of errors that reached the site: requests that failed, jobs that failed, and pages that threw in someone’s browser. One mistake made many times is one row, with how many times.";
export const ERRORS_NONE = "Nothing has gone wrong in the last week that reached the site’s log.";

function errorsPanel(rows: KeptError[], now: number): string {
  const ago = (ms: number) => {
    const m = Math.max(0, Math.round((now - ms) / 60_000));
    return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
  };
  const row = (r: KeptError) => `<details data-error style="padding:10px 14px;border-radius:${RADIUS.card};background:${C.surface}">
      <summary style="display:flex;gap:12px;align-items:baseline;cursor:pointer;list-style:none">
        <span data-content style="flex:none;font-family:${FONT.mono};font-size:${SIZE.meta};color:${C.ink45}">${esc(r.where)}</span>
        <span data-content style="flex:1;min-width:0;font-size:${SIZE.secondary};color:${C.ink};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.message)}</span>
        <span data-content style="flex:none;font-size:${SIZE.meta};color:${r.count > 1 ? ACCENT.red : C.ink45};font-variant-numeric:tabular-nums">${r.count === 1 ? "once" : `${r.count} times`}, ${esc(ago(r.lastAt))}</span>
      </summary>
      <div data-content style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70};white-space:pre-wrap;word-break:break-word">${esc(r.message)}${r.path ? `\n${esc(r.path)}` : ""}${r.count > 1 ? `\nFirst seen ${esc(ago(r.firstAt))}.` : ""}</div>
      ${r.stack ? `<pre data-content style="margin:8px 0 0;font-size:11.5px;line-height:1.5;color:${C.ink45};white-space:pre-wrap;word-break:break-word;font-family:${FONT.mono}">${esc(r.stack)}</pre>` : ""}
    </details>`;
  return `<div style="margin-top:28px;font-size:${SIZE.body};font-weight:600;color:${C.ink45}">${ERRORS_HEAD}</div>
  <div style="margin-top:6px;font-size:${SIZE.secondary};color:${C.ink45};line-height:1.55;max-width:640px">${ERRORS_SAYS}</div>
  <div data-errors style="margin-top:12px;display:flex;flex-direction:column;gap:6px">${rows.length ? rows.map(row).join("") : `<div style="padding:12px 14px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.secondary};color:${C.ink45}">${ERRORS_NONE}</div>`}</div>`;
}

/**
 * The deleted pile.
 *
 * This page's own subtitle has always said "Defaults, storage, and the deleted
 * pile", and there was no deleted pile — the trash table sat in the schema
 * unwritten and unread. Now that things can be deleted, the promise has to be
 * kept, or deleting means losing.
 */
function trashBlock(rows: TrashRow[]): string {
  const when = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  const row = (t: TrashRow) => `<div data-item-row style="display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px;padding:11px 14px;border-radius:${RADIUS.card};background:${C.surface}">
    <span data-content style="flex:1 1 160px;min-width:0;font-size:${SIZE.secondary};color:${C.ink};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.label)}</span>
    <span data-content style="flex:none;font-size:${SIZE.meta};color:${C.ink45};font-family:${FONT.mono}">${esc(t.entity === "source" ? "video" : "edit")} · ${esc(when(t.deleted_at))}</span>
    <button class="trash-restore" data-kind="${t.entity === "source" ? "sources" : "projects"}" data-id="${esc(t.entity_id)}" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:6px 12px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none;cursor:pointer;font-family:${FONT.ui}">Put it back</button>
    <!-- The only control in this product that removes a byte from R2. It asks
         first, because unlike every other delete here this one cannot be
         undone — and it is only reachable for something already deleted, so
         it takes two decisions rather than one. -->
    <button class="trash-purge" data-kind="${t.entity === "source" ? "sources" : "projects"}" data-id="${esc(t.entity_id)}" data-label="${esc(t.label)}" style="flex:none;font-size:${SIZE.meta};font-weight:500;padding:6px 12px;border-radius:${RADIUS.button};background:transparent;color:${C.ink45};border:none;cursor:pointer;font-family:${FONT.ui}">Delete for good</button>
  </div>`;

  return `<div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap">
    <div style="flex:1">${sectionLabel("Deleted")}</div>
    ${
      rows.length
        ? `<button id="empty-bin" style="flex:none;font-size:${SIZE.meta};font-weight:500;padding:6px 12px;border-radius:${RADIUS.button};background:transparent;color:${C.ink45};border:none;cursor:pointer;font-family:${FONT.ui}">Empty the bin</button>`
        : ""
    }
  </div>
  <div style="margin-top:16px;display:flex;flex-direction:column;gap:6px">${
    rows.length
      ? rows.slice(0, TRASH_SHOWS).map(row).join("") +
        (rows.length > TRASH_SHOWS
          ? `<details style="margin-top:2px"><summary data-content style="cursor:pointer;padding:8px 2px;font-size:${SIZE.secondary};font-weight:600;color:${C.ink70}">${trashRestSays(rows.length - TRASH_SHOWS)}</summary><div style="margin-top:6px;display:flex;flex-direction:column;gap:6px">${rows.slice(TRASH_SHOWS).map(row).join("")}</div></details>`
          : "")
      : `<div style="padding:14px 16px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.secondary};color:${C.ink45}">Nothing deleted</div>`
  }</div>
  <div style="font-size:${SIZE.meta};color:${C.ink32};margin-top:10px;line-height:1.55">Deleting is reversible until you delete for good — that removes the video and every render made from it, and gives the storage back.</div>`;
}

/**
 * CONNECTED SERVICES — your own storage.
 *
 * "Point sources at a bucket you own" is on the landing page, in the pricing
 * table and in this page's own design, and nothing implemented it until now.
 *
 * READ-ONLY, AND SAID SO WHERE THE KEY IS TYPED. Somebody is handing over
 * access to their whole archive; the sentence that promises Aldershot never
 * writes to it belongs beside the box, not in a help page nobody opens.
 *
 * Nothing is copied: an import creates a row per video pointing at the object
 * where it already lives, and reading one is metered and happens the first
 * time you cut with it. That is why it is instant however large the archive
 * is, and why the copy says "brings them in without reading them".
 */
export const STORAGE_SAYS = { looking: "Checking it…", silent: "The check didn’t get an answer. Try again in a minute." } as const;
/* Each connected storage is opened and looked in when its line is, so what it says is how it is now and not how it was the day it was connected. */
const STORAGE_SCRIPT = `<script type="module">
const good = "${ACCENT.green}", bad = "${ACCENT.red}";
const check = async (el) => {
  const form = document.querySelector('.bucket-rekey[data-conn="' + el.dataset.conn + '"]');
  el.textContent = ${JSON.stringify("Checking it…")}; el.style.color = "";
  try {
    const out = await (await fetch("/api/connections/" + el.dataset.conn + "/check")).json();
    el.textContent = out.says; el.style.color = out.ok ? good : bad;
    if (form) form.hidden = out.ok || !out.key, form.style.display = form.hidden ? "none" : "flex";
  } catch { el.textContent = ${JSON.stringify("The check didn’t get an answer. Try again in a minute.")}; el.style.color = bad; }
};
document.querySelectorAll(".bucket-rekey").forEach((f) => {
  f.style.display = "none";
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const says = document.querySelector('.bucket-says[data-conn="' + f.dataset.conn + '"]'), d = new FormData(f);
    says.textContent = ${JSON.stringify("Checking it…")}; says.style.color = "";
    const r = await fetch("/api/connections/" + f.dataset.conn + "/key", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ accessKeyId: d.get("id"), secretAccessKey: d.get("secret") }) }).then((x) => x.json()).catch(() => null);
    says.textContent = r ? r.says : ${JSON.stringify("The check didn’t get an answer. Try again in a minute.")}; says.style.color = r && r.ok ? good : bad;
    if (r && r.ok) { f.reset(); f.style.display = "none"; }
  });
});
const line = document.querySelector("#storage details.set-line");
const look = () => { if (line.open && !line.dataset.seen) { line.dataset.seen = "1"; document.querySelectorAll(".bucket-says").forEach(check); } };
if (line) { line.addEventListener("toggle", look); look(); }
</script>`;

function connectionsBlock(list: SettingsData["connections"]): string {
  const rows = (list ?? [])
    .map(
      (c) => `<div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;padding:11px 13px;border-radius:${RADIUS.card};background:${C.pill}">
        <span data-content style="flex:1 1 180px;min-width:0;font-size:${SIZE.secondary};font-weight:500">${esc(c.bucket)}</span>
        <span data-content class="bucket-says" role="status" data-conn="${esc(c.id)}" style="flex:1 1 220px;min-width:0;font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}">${STORAGE_SAYS.looking}</span>
        <button class="bucket-import" type="button" data-conn="${esc(c.id)}"
          style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:6px 13px;border-radius:${RADIUS.button};background:${C.active};color:${C.ink};border:none;cursor:pointer;font-family:${FONT.ui}">Bring the footage in</button>
        <form class="bucket-rekey" data-conn="${esc(c.id)}" hidden style="flex:1 1 100%;margin:0;display:flex;gap:8px;flex-wrap:wrap">
          <input name="id" autocomplete="off" required placeholder="Access key ID" aria-label="New access key ID" style="flex:1 1 180px;min-width:0;font-size:${SIZE.secondary};font-family:${FONT.mono};padding:7px 10px;border-radius:${RADIUS.button};background:${C.canvas};color:${C.ink};border:none" />
          <input name="secret" type="password" autocomplete="off" required placeholder="Secret access key" aria-label="New secret access key" style="flex:1 1 180px;min-width:0;font-size:${SIZE.secondary};font-family:${FONT.mono};padding:7px 10px;border-radius:${RADIUS.button};background:${C.canvas};color:${C.ink};border:none" />
          <button type="submit" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:7px 14px;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};border:none;cursor:pointer;font-family:${FONT.ui}">Use this key</button>
        </form>
      </div>`,
    )
    .join("");

  return `${sectionLabel("Your own storage")}
  <div style="margin-top:16px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};text-wrap:pretty;max-width:620px">Your videos stay where they are — Aldershot reads them in place and keeps only the read (transcripts, moments, the index) and small preview copies.</div>
    ${rows ? `<div style="margin-top:12px;display:flex;flex-direction:column;gap:6px">${rows}</div>` : ""}
    <form class="bucket-form" style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <input class="bucket-endpoint" placeholder="https://your-account.r2.cloudflarestorage.com" aria-label="Storage endpoint"
        style="flex:1 1 260px;min-width:min(240px,100%);font-size:${SIZE.secondary};font-family:${FONT.mono};padding:7px 10px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none" />
      <input class="bucket-name" placeholder="neolog-videos" aria-label="Bucket name"
        style="flex:0 1 160px;min-width:min(140px,100%);font-size:${SIZE.secondary};font-family:${FONT.mono};padding:7px 10px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none" />
      <input class="bucket-key" placeholder="Access key ID" aria-label="Access key ID"
        style="flex:0 1 180px;min-width:min(160px,100%);font-size:${SIZE.secondary};font-family:${FONT.mono};padding:7px 10px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none" />
      <input class="bucket-secret" type="password" placeholder="Secret access key" aria-label="Secret access key"
        style="flex:0 1 200px;min-width:min(180px,100%);font-size:${SIZE.secondary};font-family:${FONT.mono};padding:7px 10px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none" />
      <button type="submit" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:7px 14px;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};border:none;cursor:pointer;font-family:${FONT.ui}">Connect</button>
    </form>
    <div style="margin-top:8px;font-size:${SIZE.meta};color:${C.ink32};text-wrap:pretty">Bucket name. On another account, add a read-only R2 access key in the next step. Nothing is written to your bucket.</div>
    <div style="margin-top:6px;font-size:${SIZE.meta};color:${C.ink32};text-wrap:pretty">Connecting brings the footage in without reading it &mdash; a video is read the first time you cut with it.</div>
  </div>${rows ? STORAGE_SCRIPT : ""}`;
}

/**
 * YOUR OWN MODEL KEY — the canvas's Connected row (design/canvas
 * Settings.dc.html, SERVICES "byok"): a name, a status, one line on what it
 * does, and a switch. Switched on with no key, it opens a box: "Paste your
 * key", "Check and save", and the note that only the last four characters
 * are ever shown. Connected, the status says which key by its last four;
 * switched off, the key is taken off.
 *
 * Two departures from the canvas, both because the copy must be true. It
 * names Anthropic and not "Anthropic or Bedrock": Bedrock isn't wired. And it
 * says "directing and checking" and not "reading and directing": reading
 * footage stays on the 1M-window model (src/own-key.ts says why).
 */
export const OWN_KEY_WHAT =
  "Your key pays for the writing, the drawings, Scout’s searches, checking claims, and talking to your video. Working out what you meant and reading long footage stay on the models measured best for them, and rendering stays on ours. A key that fails never falls back to our bill.";

/**
 * GENERATED PICTURES — who makes them, and the keys for the makers that run
 * on your own account (src/picture-makers.ts, src/maker-keys.ts). One row a
 * maker: its name and model, whether a key is on, and the box to check and
 * save one or the button to take it off. Plain forms: nothing here needs
 * the page's script.
 *
 * The line at the top is the answer to "who would make a picture if I asked
 * for one now", worked out by the same function the job uses, so the page
 * and the job can't disagree.
 */
export const PICTURES_WHAT =
  "A generated picture can be drawn, painted or photoreal, and is always labelled. Your key is used for those pictures only, at the maker’s own rates. A key that fails never falls back to our bill.";

function picturesBlock(p: SettingsData["pictures"]): string {
  if (!p) return "";
  const field = `flex:1 1 220px;min-width:0;font-size:${SIZE.secondary};font-family:${FONT.mono};padding:8px 10px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none`;
  const btn = `flex:none;font-size:${SIZE.meta};font-weight:600;padding:8px 13px;border-radius:${RADIUS.button};border:none;cursor:pointer;font-family:${FONT.ui}`;
  const row = (maker: KeyedMaker) => {
    const k = p.keys.find((x) => x.maker === maker);
    const t = MAKER_TEXT[maker];
    const said = p.said && p.said.maker === maker ? `<div data-content role="status" style="margin-top:8px;font-size:${SIZE.meta};line-height:1.5;color:${p.said.ok ? C.ink70 : ACCENT.red}">${esc(p.said.says)}</div>` : "";
    const status = !k
      ? `<span style="font-size:${SIZE.meta};font-weight:600;color:${C.ink45}">Off</span>`
      : k.unreadable
        ? `<span style="font-size:${SIZE.meta};font-weight:600;color:${ACCENT.red}">Can’t be read any more. Save it again</span>`
        : `<span style="font-size:${SIZE.meta};font-weight:600;color:${ACCENT.green}">Connected &middot; ends ${esc(k.tail)}</span>`;
    const form =
      k && !k.unreadable
        ? `<div style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center">${testButton(maker)}<form method="post" action="/settings/picture-key/off" style="margin:0"><input type="hidden" name="maker" value="${maker}"><button type="submit" style="${btn};background:${C.pill};color:${C.ink70}">Take it off</button></form></div>`
        : `<form method="post" action="/settings/picture-key" style="margin:10px 0 0;display:flex;gap:6px;flex-wrap:wrap">
            <input type="hidden" name="maker" value="${maker}">
            <input name="key" type="password" autocomplete="off" required placeholder="Paste your key" aria-label="Your ${esc(t.name)} key" style="${field}">
            <button type="submit" style="${btn};background:${C.ink};color:${C.canvas}">Check and save</button>
          </form>`;
    return `<div class="picture-key" id="pk-${maker}" data-on="${k && !k.unreadable ? "1" : "0"}" style="margin-top:8px;padding:14px 18px;border-radius:${RADIUS.card};background:${C.surface}">
      <div style="display:flex;gap:8px;align-items:baseline;flex-wrap:wrap"><span style="font-size:${SIZE.body};font-weight:600">${esc(t.name)}</span><span style="font-size:${SIZE.meta};color:${C.ink45}">${esc(t.modelName)}</span>${status}</div>
      ${form}${said}
    </div>`;
  };
  return `<div id="pictures" style="scroll-margin-top:calc(96px + var(--way-back,0px))">${sectionLabel("Generated pictures")}</div>
  <div data-content style="margin-top:6px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70};max-width:620px">${p.maker ? `Made by ${esc(p.says)}` : esc(p.says.replace(/ Add a key in Settings\.$/, " Add one below."))}</div>
  <div style="margin-top:6px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45};max-width:620px">${PICTURES_WHAT} With more than one key on, the one you connected last makes them.</div>
  ${KEYED.map(row).join("")}`;
}

/**
 * INTEGRATIONS (the upgrade list's tenth swing): every outside service a
 * person connects, on their own account, in one place. Claude's key first,
 * because it changes the most; then the picture makers; then the libraries;
 * then what can't be connected yet, and why. Every key that is on has "Test
 * it", which asks the provider again without saving anything
 * (src/service-keys.ts, testKey).
 */
export const INTEGRATIONS_WHAT = "Each of these runs on your own account, at its own rates, with nothing added. Aldershot pays for none of them, and a key that fails never falls back to ours.";
export const PIXABAY_WHAT = "Free photos and videos for your shots, beside NASA’s and the Internet Archive’s, under Pixabay’s own licence. Your key is used for searching only.";
export const ELEVENLABS_WHAT = "A video’s lines read in a voice from your ElevenLabs account, your own cloned voice among them. ElevenLabs charges your account for what it reads. When you make the key there, allow it Text to Speech and to read Voices.";
export const EPIDEMIC_SAYS = "Epidemic Sound gives its API to approved partners only, so a personal key can’t connect here. A track you’ve downloaded from your Epidemic account goes on a video as your own music file.";
export const LATER: Array<[string, string]> = [
  ["YouTube, Twitch and Vimeo", "Your own channels, to bring your videos in and send finished ones out. Coming later."],
  ["Picture to video", "One provider that turns a still into a few seconds of motion, on your own key. Coming later."],
];

export const testButton = (which: string) =>
  `<button type="button" class="key-test" data-which="${esc(which)}" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:6px 12px;border-radius:${RADIUS.button};border:none;cursor:pointer;font-family:${FONT.ui};background:${C.pill};color:${C.ink70}">Test it</button><span class="key-test-said" data-content role="status" style="font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}"></span>`;

/* The one script the section needs: Test it asks the provider again (POST /api/key-test) and says what came back beside the button. */
const TEST_SCRIPT = `<script type="module">
document.querySelectorAll(".key-test").forEach((b) => b.addEventListener("click", async () => {
  const said = b.nextElementSibling;
  b.disabled = true; said.textContent = "Asking…"; said.style.color = "";
  try {
    const r = await fetch("/api/key-test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ which: b.dataset.which }) });
    const out = await r.json();
    said.textContent = out.says || "It didn’t answer.";
    said.style.color = out.ok ? "${ACCENT.green}" : "${ACCENT.red}";
  } catch { said.textContent = "That didn’t send. Try again."; said.style.color = "${ACCENT.red}"; }
  b.disabled = false;
}));
</script>`;

const SERVICE_NAMES: Record<Service, [string, string]> = { pixabay: ["Pixabay", PIXABAY_WHAT], elevenlabs: ["ElevenLabs", ELEVENLABS_WHAT] };
/** A service on the person's own key: what it is for, and the key put on, tested or taken off. */
function serviceBlock(s: Service, p: SettingsData["pixabay"]): string {
  const [name, what] = SERVICE_NAMES[s];
  const k = p?.key ?? null;
  const field = `flex:1 1 220px;min-width:0;font-size:${SIZE.secondary};font-family:${FONT.mono};padding:8px 10px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none`;
  const btn = `flex:none;font-size:${SIZE.meta};font-weight:600;padding:8px 13px;border-radius:${RADIUS.button};border:none;cursor:pointer;font-family:${FONT.ui}`;
  const status = !k
    ? `<span style="font-size:${SIZE.meta};font-weight:600;color:${C.ink45}">Off</span>`
    : k.unreadable
      ? `<span style="font-size:${SIZE.meta};font-weight:600;color:${ACCENT.red}">Can’t be read any more. Save it again</span>`
      : `<span style="font-size:${SIZE.meta};font-weight:600;color:${ACCENT.green}">Connected &middot; ends ${esc(k.tail)}</span>`;
  const said = p?.said ? `<div data-content role="status" style="margin-top:8px;font-size:${SIZE.meta};line-height:1.5;color:${p.said.ok ? C.ink70 : ACCENT.red}">${esc(p.said.says)}</div>` : "";
  const form =
    k && !k.unreadable
      ? `<div style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center">${testButton(s)}<form method="post" action="/settings/service-key/off" style="margin:0"><input type="hidden" name="service" value="${s}"><button type="submit" style="${btn};background:${C.pill};color:${C.ink70}">Take it off</button></form></div>`
      : `<form method="post" action="/settings/service-key" style="margin:10px 0 0;display:flex;gap:6px;flex-wrap:wrap">
          <input type="hidden" name="service" value="${s}">
          <input name="key" type="password" autocomplete="off" required placeholder="Paste your key" aria-label="Your ${name} key" style="${field}">
          <button type="submit" style="${btn};background:${C.ink};color:${C.canvas}">Check and save</button>
        </form>`;
  return `<div class="service-key" id="sk-${s}" data-on="${k && !k.unreadable ? "1" : "0"}" style="margin-top:8px;padding:14px 18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="display:flex;gap:8px;align-items:baseline;flex-wrap:wrap"><span style="font-size:${SIZE.body};font-weight:600">${name}</span>${status}</div>
    <div style="margin-top:3px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70};max-width:620px">${esc(what)}</div>
    ${form}${said}
  </div>`;
}

function laterRow(name: string, says: string): string {
  return `<div style="margin-top:8px;padding:12px 18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="display:flex;gap:8px;align-items:baseline;flex-wrap:wrap"><span style="font-size:${SIZE.body};font-weight:600;color:${C.ink70}">${esc(name)}</span></div>
    <div style="margin-top:3px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink45};max-width:620px">${esc(says)}</div>
  </div>`;
}

/** Every library, what it has and on what terms, with its switch; then where Scout looks, which has none: he links and never copies. */
function librariesBlock(off: ReadonlySet<LibraryId> | undefined): string {
  const head = `<div id="libraries" style="margin-top:22px;font-size:${SIZE.meta};font-weight:600;color:${C.ink45};scroll-margin-top:calc(96px + var(--way-back,0px))">${LIBRARIES_HEAD}</div>`;
  if (!off) return head;
  const row = (id: LibraryId): string => {
    const on = !off.has(id), l = LIBRARIES[id];
    return `<div class="library" data-library="${id}" data-on="${on ? "1" : "0"}" style="margin-top:8px;padding:14px 18px;border-radius:${RADIUS.card};background:${C.surface};display:flex;gap:14px;align-items:flex-start">
      <div style="flex:1;min-width:0">
        <div style="font-size:${SIZE.body};font-weight:600;color:${on ? C.ink : C.ink45}">${esc(l.name)}</div>
        <div style="margin-top:3px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70};max-width:620px">${esc(l.has)}</div>
        <div style="margin-top:2px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45};max-width:620px">${esc(l.terms)}</div>
      </div>
      <form method="post" action="/settings/library" style="flex:none;margin:0"><input type="hidden" name="library" value="${id}"><input type="hidden" name="on" value="${on ? "0" : "1"}">
        <button type="submit" role="switch" aria-checked="${on}" aria-label="${esc(l.name)}" title="${on ? "On — switch off" : "Off — switch on"}" style="display:block;width:36px;height:21px;border-radius:99px;border:none;padding:0;background:${on ? ACCENT.green : "rgba(236,236,241,0.18)"};position:relative;cursor:pointer"><span style="position:absolute;top:2.5px;left:${on ? "17.5px" : "2.5px"};width:16px;height:16px;border-radius:50%;background:#FFFFFF"></span></button></form>
    </div>`;
  };
  return `${head}
  <div style="margin-top:4px;font-size:${SIZE.meta};color:${C.ink45};max-width:620px">${LIBRARIES_SAYS}</div>
  ${LIBRARY_IDS.map(row).join("")}
  <div style="margin-top:22px;font-size:${SIZE.meta};font-weight:600;color:${C.ink45}">${SCOUT_LOOKS_HEAD}</div>
  ${SCOUT_LOOKS.map(([n, s]) => laterRow(n, s)).join("")}
  <div style="margin-top:22px;font-size:${SIZE.meta};font-weight:600;color:${C.ink45}">${OWN_KEY_HEAD}</div>`;
}

function ownKeyBlock(k: SettingsData["ownKey"]): string {
  const on = !!k;
  const status = !k
    ? `<span class="own-key-status" style="font-size:${SIZE.meta};font-weight:600;color:${C.ink45}">Off</span>`
    : k.unreadable
      ? `<span class="own-key-status" style="font-size:${SIZE.meta};font-weight:600;color:${ACCENT.red}">Can’t be read any more. Save it again</span>`
      : `<span class="own-key-status" style="font-size:${SIZE.meta};font-weight:600;color:${ACCENT.green}">Connected &middot; ends ${esc(k.tail)}</span>`;
  const carries = k && !k.unreadable && k.perMinute
    ? `<div style="margin-top:6px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">Anthropic lets it send about ${esc(k.perMinute.toLocaleString("en-US"))} tokens a minute.</div>`
    : "";
  return `<div class="own-key" id="claude-key" data-on="${on && !k?.unreadable ? "1" : "0"}" style="margin-top:12px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface};display:flex;gap:14px;align-items:flex-start">
    <div style="flex:1;min-width:0">
      <div style="display:flex;gap:8px;align-items:baseline;flex-wrap:wrap"><span style="font-size:${SIZE.body};font-weight:600">Your own Claude key</span>${status}</div>
      <div style="margin-top:3px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70};max-width:620px">${OWN_KEY_WHAT}</div>
      ${carries}
      ${on && !k?.unreadable ? `<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">${testButton("anthropic")}</div>` : ""}
      <form class="own-key-form" style="display:none;margin-top:10px;gap:6px;flex-wrap:wrap">
        <input class="own-key-in" type="password" autocomplete="off" placeholder="Paste your key" aria-label="Your Anthropic key"
          style="flex:1 1 220px;min-width:0;font-size:${SIZE.secondary};font-family:${FONT.mono};padding:8px 10px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none" />
        <button type="submit" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:8px 13px;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};border:none;cursor:pointer;font-family:${FONT.ui}">Check and save</button>
        <div class="own-key-note" style="flex-basis:100%;margin-top:2px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">Shown here only as its last four characters once saved.</div>
      </form>
    </div>
    <button type="button" class="own-key-switch" role="switch" aria-checked="${on && !k?.unreadable ? "true" : "false"}" aria-label="Your own Claude key"
      style="flex:none;margin-top:2px;width:38px;height:22px;border-radius:11px;border:none;padding:0;cursor:pointer;position:relative;background:${on && !k?.unreadable ? ACCENT.green : C.active}">
      <span style="position:absolute;top:3px;left:${on && !k?.unreadable ? "19px" : "3px"};width:16px;height:16px;border-radius:50%;background:#FFFFFF"></span>
    </button>
  </div>`;
}

/**
 * YOUR MONTHLY LIMIT — the one money setting (doc 22, row 4).
 *
 * The canvas's card, design/canvas/Settings.dc.html: the figure large, what
 * is left beside it, five amounts and a box for any other, and one sentence
 * saying what it covers. A chip saves when pressed, like the canvas; there is
 * no Save button to forget.
 *
 * What it does not say, on purpose: the brake behind it. src/spend.ts keeps a
 * cap over all running costs that rises with this number, and it is not a
 * second setting (the owner's choice, 22 Nov). Its refusal points here.
 */
export const LIMIT_CHOICES = [0, 25, 50, 100, 250];
export const LIMIT_LINE = "Your monthly limit on generated pictures and voices";
const limitSays = (l: SettingsData["limit"]): string => (l.free ? LIMIT_FREE.value : l.usd ? `$${Number.isInteger(l.usd) ? l.usd : l.usd.toFixed(2)} a month` : "Nothing is generated");

/** What the limit's card says on a free account, where there is no limit to set. */
export const LIMIT_FREE = { value: "Not on Free", line: "Voices and pictures generated on our account come with a paid plan. Pictures can be made on a key of your own, under Generated pictures below. Drawings, archives and your own footage are always there." } as const;

function limitBlock(lim: SettingsData["limit"]): string {
  if (lim.free)
    return `${sectionLabel("Your monthly limit")}
  <div style="margin-top:16px;padding:20px 18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div data-content style="font-size:22px;font-weight:600;letter-spacing:-0.02em">${LIMIT_FREE.value}</div>
    <div style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};max-width:620px">${LIMIT_FREE.line}</div>
  </div>`;
  const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
  const left = Math.max(0, lim.usd - lim.chargedUsd);
  const value = lim.usd ? money(lim.usd) : "Nothing";
  const sub = lim.usd
    ? `a month, for generated pictures and voices &middot; ${money(Math.round(left * 100) / 100)} left`
    : "Nothing will be generated. Drawings, archives and your own footage only.";
  const chip = (n: number) => {
    const on = n === lim.usd;
    return `<button type="button" class="limit-chip" data-usd="${n}" style="font-size:${SIZE.secondary};font-weight:600;padding:7px 13px;border-radius:${RADIUS.button};border:none;cursor:pointer;font-family:${FONT.ui};font-variant-numeric:tabular-nums;background:${on ? C.ink : C.pill};color:${on ? "#101013" : C.ink70}">${n ? `$${n}` : "None"}</button>`;
  };
  const custom = LIMIT_CHOICES.includes(lim.usd) ? "" : String(lim.usd);
  return `${sectionLabel("Your monthly limit")}
  <div class="limit-card" data-charged="${Math.round(lim.chargedUsd * 100) / 100}" style="margin-top:16px;padding:20px 18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="display:flex;gap:14px;align-items:baseline;flex-wrap:wrap">
      <span class="limit-value" data-content style="font-size:34px;font-weight:600;letter-spacing:-0.02em;font-variant-numeric:tabular-nums">${value}</span>
      <span class="limit-sub" data-content style="font-size:${SIZE.secondary};color:${C.ink70}">${sub}</span>
    </div>
    <div style="margin-top:12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">
      ${LIMIT_CHOICES.map(chip).join("")}
      <span style="display:inline-flex;align-items:center;gap:6px;margin-left:4px">
        <span style="font-size:${SIZE.meta};color:${C.ink45}">or</span>
        <span style="font-size:${SIZE.secondary};color:${C.ink45}">$</span>
        <input class="limit-usd" type="number" min="0" step="5" value="${custom}" aria-label="Monthly limit in dollars"
          style="width:84px;font-size:${SIZE.secondary};font-family:${FONT.mono};padding:6px 9px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none" />
      </span>
    </div>
    <div style="margin-top:14px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};max-width:620px">One limit, everywhere. It covers what is generated for you, pictures and voices; reading footage and editing are never counted against it. Nothing generates past it until you raise it.</div>
  </div>`;
}

export const WEBHOOK_NAME = "Webhook";
export const WEBHOOK_LINE = "When a render of yours finishes, Aldershot sends a short signed message to an address you choose, so something of yours can pick it up: Zapier, Make, n8n, or your own server. It says what finished and where its page is. It doesn’t carry the file.";
export const WEBHOOK_SIGNED = "Each message is signed with your secret: the header x-aldershot-signature is sha256= and the HMAC-SHA256 of the timestamp header, a full stop, and the body.";
export const WEBHOOK_NEVER = "Nothing has been sent yet.";

/** The webhook, as Settings has it: the address, and once there is one its switch, a test, the last thing that happened, and the secret on request. */
function webhookBlock(w: NonNullable<SettingsData["webhook"]>, now = Date.now()): string {
  const row = w.row;
  const field = `flex:1 1 260px;min-width:0;font-family:${FONT.mono};font-size:${SIZE.secondary};padding:8px 10px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:transparent;color:${C.ink}`;
  const quiet = `font-size:${SIZE.secondary};font-weight:600;padding:7px 13px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none;cursor:pointer;font-family:${FONT.ui};white-space:nowrap`;
  const ago = (t: number) => { const m = Math.max(0, Math.round((now - t) / 60000)); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  return `${sectionLabel(WEBHOOK_NAME)}
  <div id="webhook" style="margin-top:16px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface};scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};max-width:620px">${WEBHOOK_LINE}</div>
    <form method="post" action="/settings/webhook" style="margin:12px 0 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <input data-content name="url" type="url" inputmode="url" required maxlength="400" placeholder="https://" aria-label="The address to send to" value="${esc(row?.url ?? "")}" autocomplete="off" style="${field}">
      <button type="submit" style="${quiet}">Save</button>
    </form>
    ${w.said ? `<div data-content class="webhook-said" style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.5;color:${ACCENT.red}">${esc(w.said)}</div>` : ""}
    ${
      row
        ? `<div style="margin-top:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <form method="post" action="/settings/webhook/on" style="margin:0;display:flex;gap:9px;align-items:center">
              <input type="hidden" name="on" value="${row.on ? "0" : "1"}">
              <button type="submit" role="switch" aria-checked="${row.on}" aria-label="${WEBHOOK_NAME}" title="${row.on ? "On. Switch off" : "Off. Switch on"}" style="display:block;width:36px;height:21px;border-radius:99px;border:none;padding:0;background:${row.on ? ACCENT.green : "rgba(236,236,241,0.18)"};position:relative;cursor:pointer"><span style="position:absolute;top:2.5px;left:${row.on ? "17.5px" : "2.5px"};width:16px;height:16px;border-radius:50%;background:#fff"></span></button>
              <span style="font-size:${SIZE.secondary};color:${row.on ? C.ink : C.ink45}">${row.on ? "On" : "Off"}</span>
            </form>
            <form method="post" action="/settings/webhook/test" style="margin:0"><button type="submit" style="${quiet}">Send a test</button></form>
            <span data-content class="webhook-last" style="flex:1 1 200px;min-width:0;font-size:${SIZE.meta};line-height:1.5;color:${row.lastOk === false ? ACCENT.red : C.ink45}">${esc(row.lastAt === null ? WEBHOOK_NEVER : `${row.lastSays ?? ""} ${ago(row.lastAt)}`.trim())}</span>
          </div>
          <div style="margin-top:12px;font-size:${SIZE.meta};line-height:1.6;color:${C.ink45};max-width:620px">${WEBHOOK_SIGNED}</div>
          <div style="margin-top:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            ${
              w.secret
                ? `<code data-content class="webhook-secret" style="flex:1 1 260px;min-width:0;font-family:${FONT.mono};font-size:${SIZE.meta};padding:7px 9px;border-radius:${RADIUS.button};background:${C.canvas};color:${C.ink70};overflow-wrap:anywhere">${esc(w.secret)}</code>`
                : `<a href="/settings?secret=show#webhook" style="font-size:${SIZE.secondary};color:${C.ink70}">Show the secret</a>`
            }
            <form method="post" action="/settings/webhook/secret" style="margin:0"><button type="submit" style="font-size:${SIZE.secondary};color:${C.ink45};background:none;border:none;padding:0;cursor:pointer;font-family:${FONT.ui}">Make a new secret</button></form>
          </div>`
        : ""
    }
  </div>`;
}

export const FETCHER_NAME = "Your computer";
export const FETCHER_LINE = "Scout finds moments on YouTube and other sites, and a shot with one of his finds plays a placeholder until the footage is here. Sites like YouTube refuse downloads from a server, and let an ordinary home connection through. With this on, a small program on your Windows computer fetches the stretch each shot needs and sends it here, and the shot plays it.";
export const FETCHER_YOURS = "Only you have this. What it fetches is for your own use: it is credited to its channel and linked, and it isn't cleared for publishing.";
export const FETCHER_MAKE = "Make a key and the line to install it";
export const FETCHER_NEW = "Make a new key";
export const FETCHER_REMOVE = "Turn it off";

/* The one program for this site and Canopticon (src/home-one-agent.ts, decision 174). */
export const ONE_NAME = "One downloader for Aldershot and Canopticon",
  ONE_SAYS = "One program that asks both sites for work, at one pace, instead of two that don’t know about each other. It uses the keys already on your computer.",
  ONE_STEPS = ["On your Windows computer, open the Start menu, type PowerShell, and open Windows PowerShell. You don’t need to run it as administrator.", "Copy the line below, paste it in (right-click pastes in PowerShell) and press Enter.", "It says when it’s installed, and which keys it found. You can close the window."],
  ONE_BESIDE = "Both older downloaders are still on your computer and are given nothing while this one runs. They are turned off once it has sent a file to each site.",
  ONE_ALONE = "It has sent files to both sites, and the two older downloaders are turned off.",
  ONE_KEY_SAYS = "It fetches for Canopticon too, with that site’s own key.";
function oneBlock(st: FetcherStatus, site: string): string {
  const box = `margin-top:16px;padding:14px 16px;border-radius:${RADIUS.button};background:${C.canvas}`, line = `font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}`;
  if (st.one) return `<div id="one" style="${box}"><div style="font-size:${SIZE.body};font-weight:600">${ONE_NAME}</div><div style="margin-top:4px;${line}">${st.one.alone ? ONE_ALONE : ONE_BESIDE}</div></div>`;
  return `<details id="one" style="${box}"><summary style="cursor:pointer;font-size:${SIZE.body};font-weight:600">${ONE_NAME}</summary><div style="margin-top:6px;${line}">${ONE_SAYS}</div><ol style="margin:10px 0 0;padding-left:20px;${line}">${ONE_STEPS.map((s) => `<li style="margin:0 0 6px">${s}</li>`).join("")}</ol>
      <code data-content style="display:block;margin-top:8px;padding:12px 14px;border-radius:${RADIUS.button};background:${C.surface};font-family:${FONT.mono};font-size:${SIZE.secondary};user-select:all;overflow-wrap:anywhere">${esc(oneInstallLine(site))}</code></details>`;
}

/*
 * WHAT THE DOWNLOADER IS DOING TO THE CONNECTION, AND HOW TO HOLD IT BACK
 * (decision 179; the owner, 29 Dec: "i think i need to know about the home
 * downloader.. like what its doing at all times"). The words are kept up to
 * date by the bar's own question (src/ui/client.ts), and the buttons work
 * without it.
 */
export const NET_PAUSE = "Pause the downloader", NET_GO = "Carry on", NET_SPEED = "How fast it may go",
  SPEED_SAYS: Record<Speed, { name: string; line: string }> = {
    gentle: { name: "Gentle", line: "Leaves room for everyone else on your internet: up to 8 megabits a second in, and 2 out." },
    medium: { name: "Medium", line: "Up to 24 megabits a second in, and 6 out. Others may notice on a slow connection." },
    full: { name: "No limit", line: "As fast as your internet goes. It can slow everyone down, so it is best when nobody else is on." },
  };
function netBlock(c: ComputerNow): string {
  const n = c.net, box = `margin-top:16px;padding:16px;border-radius:${RADIUS.button};background:${C.canvas}`;
  const pill = `font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};border:none;cursor:pointer;font-family:${FONT.ui};white-space:nowrap`;
  return `<div id="computer-net" style="${box}">
      <div data-content data-pc="says" role="status" style="font-size:${SIZE.body};font-weight:600;line-height:1.45">${esc(n.says)}</div>
      <div data-content data-pc="today" style="margin-top:4px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${esc(n.today)}</div>
      <form method="post" action="/settings/computer" data-computer style="margin:12px 0 0"><button type="submit" name="do" data-pc="pause" value="${n.paused ? "go" : "pause"}" style="${pill};background:${C.pill};color:${C.ink}">${n.paused ? NET_GO : NET_PAUSE}</button></form>
      <form method="post" action="/settings/computer" data-computer style="margin:18px 0 0">
        <div style="font-size:${SIZE.secondary};color:${C.ink70}">${NET_SPEED}</div>
        <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">${(Object.keys(SPEED_SAYS) as Speed[]).map((k) => `<button type="submit" name="speed" value="${k}" class="pc-speed" aria-pressed="${n.speed === k}" data-line="${esc(SPEED_SAYS[k].line)}" style="${pill}">${SPEED_SAYS[k].name}</button>`).join("")}</div>
        <div data-content data-pc="speed" style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink45};max-width:560px">${SPEED_SAYS[n.speed].line}</div>
      </form>
    </div>`;
}

/** What YouTube refused, in its own words, and what had just come through (src/home-trouble.ts, decision 183). */
export const REFUSED_HEAD = "What YouTube refused";
function refusedBlock(trouble: string | null | undefined, now: number): string {
  const t = troubleIn(trouble), all = refusals(t, now), less = lessSays(t, now), when = (at: number): string => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "America/Toronto" });
  return `${less.map((l) => `<div data-content style="margin-top:4px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70};max-width:620px">${esc(l)}</div>`).join("")}${
    all.length
      ? `<details style="margin-top:10px"><summary style="cursor:pointer;font-size:${SIZE.secondary};font-weight:600;color:${C.ink70}">${REFUSED_HEAD}</summary><div style="margin-top:8px;display:grid;gap:10px">${all
          .map((r) => `<div style="font-size:${SIZE.secondary};line-height:1.55;max-width:620px;overflow-wrap:anywhere"><div data-content style="color:${C.ink45}">${when(r.at)}</div><div data-content style="color:${C.ink70}">${esc(r.what)} It said “${esc(r.says)}”.${r.before ? ` ${esc(r.before)}` : ""}</div></div>`)
          .join("")}</div></details>`
      : ""
  }${t?.ytdlp ? `<div data-content style="margin-top:8px;font-size:${SIZE.meta};color:${C.ink45}">It downloads with yt-dlp ${esc(t.ytdlp)}, and looks for a newer one every day.</div>` : ""}`;
}

const STATE_SAYS: Record<string, string> = { queued: "Waiting", claimed: "Getting it now", done: "On its shot", failed: "Couldn't get it" };

/** "Your computer": whether the program is there and asking, what it did this week, and the last few it was asked for. */
function fetcherBlock(f: NonNullable<SettingsData["fetcher"]>, now = Date.now()): string {
  const st = f.status;
  const quiet = `font-size:${SIZE.secondary};font-weight:600;padding:7px 13px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none;cursor:pointer;font-family:${FONT.ui};white-space:nowrap`;
  const up = online(st.seenAt, now);
  const head = !st.on
    ? ""
    : `<div style="margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <span aria-hidden="true" style="width:8px;height:8px;border-radius:50%;background:${up ? ACCENT.green : st.seenAt ? ACCENT.red : "rgba(236,236,241,0.3)"}"></span>
        <span data-content class="fetcher-seen" style="flex:0 1 auto;max-width:calc(100% - 18px);font-size:${SIZE.body};font-weight:600;line-height:1.45">${st.seenAt === null ? "Your computer hasn't asked for work yet." : up ? (f.now?.net.paused ? "Your computer is on, and the downloader is paused." : st.rest ? esc(restSays(st.rest, now)) : "Your computer is on and asking for work.") : st.partway ? waitingSays(st.seenAt, now, true) : `Your computer last asked for work ${agoWords(st.seenAt, now)}.`}</span>
        <span data-content style="font-size:${SIZE.meta};color:${C.ink45}">Key ending ${esc(st.tail ?? "")}${st.version ? ` · ${st.one ? "one downloader, version" : "program version"} ${esc(st.version.replace(/^one-/, ""))}` : ""}</span>
      </div>
      <div data-content class="fetcher-week" style="margin-top:6px;font-size:${SIZE.secondary};color:${C.ink70}">This week: ${st.done} fetched, ${st.waiting} waiting, ${st.failed} couldn't be fetched (each is tried ${MAX_TRIES} times).</div>
      <div data-content class="fetcher-pace" style="margin-top:4px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70};max-width:620px">${paceSays(st.pace, (at) => agoWords(at, now), now)}</div>
      ${refusedBlock(st.pace?.trouble, now)}
      ${
        st.recent.length
          ? `<div style="margin-top:12px;display:flex;flex-direction:column;gap:1px;border-radius:${RADIUS.button};overflow:hidden">${st.recent
              .map(
                (r) => `<a href="${isMaterialJob(r.section) ? `/p/${esc(r.project_id)}/material?piece=${esc(r.section.slice(9))}` : r.section === "mission" ? `/p/${esc(r.project_id)}/cut?view=footage#outside` : `/p/${esc(r.project_id)}/film/shot?at=${encodeURIComponent(`${r.section}:${r.block}`)}${r.status === "done" ? "" : "#fetch"}`}" style="display:flex;gap:12px;align-items:baseline;padding:8px 12px;background:${C.canvas};text-decoration:none;color:${C.ink}">
                  <span style="flex:none;width:118px;font-size:${SIZE.meta};color:${r.status === "failed" ? ACCENT.red : r.status === "done" ? ACCENT.green : C.ink70}">${r.status === "claimed" && !up ? "Stopped partway" : STATE_SAYS[r.status] ?? esc(r.status)}</span>
                  <span data-content style="flex:1;min-width:0;font-size:${SIZE.secondary};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc([r.channel, r.title].filter(Boolean).join(" · ") || r.url)}${r.status === "failed" && r.error ? ` <span style="color:${C.ink45}">${esc(whyOf(r.error))}</span>` : ""}</span>
                  <span data-content style="flex:none;font-size:${SIZE.meta};color:${C.ink45}">${agoWords(r.created_at, now)}</span>
                </a>`,
              )
              .join("")}</div>`
          : `<div style="margin-top:10px;font-size:${SIZE.secondary};color:${C.ink45}">Nothing asked for yet. Open a video whose shots have Scout's finds, or a cut with ghosts in it, and they go on its list.</div>`
      }`;
  return `${sectionLabel(FETCHER_NAME)}
  <div id="computer" style="margin-top:16px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface};scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};max-width:620px">${FETCHER_LINE}</div>
    <div style="margin-top:6px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink45};max-width:620px">${FETCHER_YOURS}</div>
    ${f.removed ? `<div role="status" style="margin-top:10px;font-size:${SIZE.secondary};color:${C.ink}">Turned off. Its key no longer works. To take the program off your computer too, paste this into PowerShell:<br><code data-content style="display:inline-block;margin-top:6px;font-family:${FONT.mono};font-size:${SIZE.meta};user-select:all;overflow-wrap:anywhere">irm '${esc(f.site)}/fetcher/uninstall.ps1' | iex</code></div>` : ""}
    ${st.on && st.one && f.now ? netBlock(f.now) : ""}
    ${head}
    <div style="margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      <form method="post" action="/settings/fetcher" style="margin:0"><button type="submit" style="${quiet}">${st.on ? FETCHER_NEW : FETCHER_MAKE}</button></form>
      ${st.on ? `<form method="post" action="/settings/fetcher" style="margin:0"><input type="hidden" name="do" value="remove"><button type="submit" style="font-size:${SIZE.secondary};color:${C.ink45};background:none;border:none;padding:0;cursor:pointer;font-family:${FONT.ui}">${FETCHER_REMOVE}</button></form>` : ""}
    </div>
    ${st.on ? oneBlock(st, f.site) : ""}
    ${st.on ? `<div style="margin-top:8px;font-size:${SIZE.meta};color:${C.ink45}">A new key turns the old one off. Paste its line again and the program carries on with the new one.</div>` : ""}
  </div>`;
}

/**
 * The page a new key is shown on, once: the line, and every step to use it.
 * The key isn't kept, so a reload of this page doesn't have it.
 */
export function fetcherKeyPage(line: string, one = false): string {
  const step = `margin:0 0 10px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}`;
  return `<div style="max-width:720px">
  <div style="font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">Install it on your computer</div>
  <div style="font-size:${SIZE.body};color:${C.ink45};margin-top:6px">This line has your new key in it. It's shown once: copy it now.</div>
  <code data-content id="fetcher-line" style="display:block;margin-top:18px;padding:14px 16px;border-radius:${RADIUS.card};background:${C.surface};font-family:${FONT.mono};font-size:${SIZE.secondary};line-height:1.5;color:${C.ink};user-select:all;overflow-wrap:anywhere">${esc(line)}</code>
  <ol style="margin:22px 0 0;padding-left:20px">
    <li style="${step}">Select the whole line above and copy it. One click on it selects it all.</li>
    <li style="${step}">On your Windows computer, open the Start menu, type <b>PowerShell</b>, and open <b>Windows PowerShell</b>. You don't need to run it as administrator.</li>
    <li style="${step}">Paste the line (right-click pastes in PowerShell) and press Enter. It says when it's installed. The first run downloads yt-dlp, ffmpeg and Deno into its own folder, about 200 MB, so the first clip takes a few minutes.</li>
    <li style="${step}">That's all. It starts by itself whenever you sign in to Windows, runs hidden, and asks for work once a minute. ${one ? ONE_KEY_SAYS : "It runs beside Canopticon's downloader without either getting in the other's way."}</li>
  </ol>
  <div style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink45}">If Windows asks whether to allow PowerShell through the firewall or SmartScreen warns about the download, allow it: the program only talks to this site and to GitHub, where its tools come from.</div>
  <a href="/settings#computer" style="display:inline-block;margin-top:20px;font-size:${SIZE.secondary};color:${C.ink}">Back to Settings</a>
</div>`;
}

/** "Agents": a key for an agent the person runs (src/agent.ts), made, replaced or removed here. */
function agentBlock(a: NonNullable<SettingsData["agent"]>, now = Date.now()): string {
  const quiet = `font-size:${SIZE.secondary};font-weight:600;padding:7px 13px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none;cursor:pointer;font-family:${FONT.ui};white-space:nowrap`;
  return `${sectionLabel(AGENT_HEAD)}
  <div id="agents" style="margin-top:16px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface};scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};max-width:620px">${AGENT_SAYS}</div>
    ${a.removed ? `<div role="status" style="margin-top:10px;font-size:${SIZE.secondary};color:${C.ink}">Removed. The key no longer works.</div>` : ""}
    ${a.key ? `<div data-content class="agent-key" style="margin-top:12px;font-size:${SIZE.meta};color:${C.ink45}">Key ending ${esc(a.key.tail)} · ${a.key.seenAt === null ? "not used yet" : `last used ${agoWords(a.key.seenAt, now)}`}</div>` : ""}
    <div style="margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      <form method="post" action="/settings/agent" style="margin:0"><button type="submit" style="${quiet}">${a.key ? AGENT_REMAKE : AGENT_MAKE}</button></form>
      ${a.key ? `<form method="post" action="/settings/agent" style="margin:0"><input type="hidden" name="do" value="remove"><button type="submit" style="font-size:${SIZE.secondary};color:${C.ink45};background:none;border:none;padding:0;cursor:pointer;font-family:${FONT.ui}">${AGENT_DROP}</button></form>` : ""}
    </div>
  </div>`;
}

/** The page a new agent key is shown on, once, with how an agent uses it. */
export function agentKeyPage(key: string, site: string): string {
  const step = `margin:0 0 10px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}`;
  const code = `display:block;margin-top:8px;padding:12px 14px;border-radius:${RADIUS.card};background:${C.surface};font-family:${FONT.mono};font-size:${SIZE.secondary};line-height:1.5;color:${C.ink};word-break:break-all;user-select:all`;
  return `<div style="max-width:720px">
  <div style="font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">Your agent's key</div>
  <div style="font-size:${SIZE.body};color:${C.ink45};margin-top:6px">${AGENT_ONCE}</div>
  <code data-content id="agent-key" style="${code};margin-top:18px">${esc(key)}</code>
  <ol style="margin:22px 0 0;padding-left:20px">
    <li style="${step}">Give it to your agent as a header on every request: <code style="font-family:${FONT.mono}">Authorization: Bearer</code> and the key.</li>
    <li style="${step}">Start it at the list of what it can ask, which says each tool in a sentence:<code data-content style="${code}">${esc(site)}/agent/v1</code></li>
    <li style="${step}">A new key turns this one off, and removing it in Settings turns it off at once.</li>
  </ol>
  <a href="/settings#agents" style="display:inline-block;margin-top:20px;font-size:${SIZE.secondary};color:${C.ink}">Back to Settings</a>
</div>`;
}

export const ARRIVALS_NAME = "Email me when new footage fits a video";
export const ARRIVALS_LINE = "When a video you add has a moment that fits an empty shot, you get one email naming the video. At most one a day, and only when something is new.";
export const ARRIVALS_CANT = "This copy of Aldershot isn’t set up to send email, so nothing will arrive yet.";

/** The one email this product sends unasked-for by a press: off until switched on here. */
export const PREFS_HEAD = "How it works with you";
export const PREFS_DECIDES = "When there’s a choice to make in a cut";

/** The two defaults that used to be controls beside the box (src/ui/pages/room.ts): each is the same control it was there, so the page's script works it unchanged. */
function prefsBlock(p: NonNullable<SettingsData["prefs"]>): string {
  return `${sectionLabel(PREFS_HEAD)}
  <div style="margin-top:16px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap">
      <div style="flex:1 1 280px;min-width:0">
        <div style="font-size:${SIZE.secondary};font-weight:600">${PREFS_DECIDES}</div>
        <ul style="margin:6px 0 0;padding:0;list-style:none;font-size:${SIZE.meta};line-height:1.7;color:${C.ink45}">${ASK_MODES.map((m) => `<li>${esc(MODE_DOES[m])}</li>`).join("")}</ul>
      </div>
      ${dial(p.askMode)}
    </div>
    ${scoutRow(p.outsidePref)}
  </div>`;
}

function arrivalsBlock(a: NonNullable<SettingsData["arrivals"]>, email: string): string {
  return `${sectionLabel("Email")}
  <div id="arrivals" style="margin-top:16px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface};display:flex;gap:14px;align-items:flex-start;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="flex:1;min-width:0">
      <div style="font-size:${SIZE.body};font-weight:600;color:${a.on ? C.ink : C.ink70}">${ARRIVALS_NAME}</div>
      <div style="margin-top:4px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};max-width:620px">${ARRIVALS_LINE}</div>
      <div style="margin-top:2px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">It goes to <span data-content>${esc(email)}</span>.</div>
      ${a.canSend ? "" : `<div style="margin-top:6px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink45};max-width:620px">${ARRIVALS_CANT}</div>`}
    </div>
    <form method="post" action="/settings/arrivals" style="flex:none;margin:0">
      <input type="hidden" name="on" value="${a.on ? "0" : "1"}">
      <button type="submit" role="switch" aria-checked="${a.on}" aria-label="${ARRIVALS_NAME}" title="${a.on ? "On. Switch off" : "Off. Switch on"}" style="display:block;width:36px;height:21px;border-radius:99px;border:none;padding:0;background:${a.on ? ACCENT.green : "rgba(236,236,241,0.18)"};position:relative;cursor:pointer"><span style="position:absolute;top:2.5px;left:${a.on ? "17.5px" : "2.5px"};width:16px;height:16px;border-radius:50%;background:#fff"></span></button>
    </form>
  </div>`;
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
export const SETTINGS_SAYS = "Nothing here changes work you’ve already made.";
export const DOWNLOADER = "Home downloader";
export const HOUSE_LINK = "Running the site";

export function renderSettings(d: SettingsData): string {
  const meter = (label: string) => d.meters.find((m) => m.label === label), kept = meter("Storage");
  const mine: Plan = isPlan(d.plan) ? (d.plan === "pro" ? "creator" : d.plan) : "free";
  /* BALANCE. What is left, or the plan where there isn't one. The payment the owner is trying is here too: Stripe sends a person back to #balance. */
  const ours = meter(FREE_METER.label);
  const balance = d.balance
    ? balanceBlock(d.balance, sectionLabel) + (d.limit.free ? "" : line({ name: LIMIT_LINE, state: limitSays(d.limit), body: limitBlock(d.limit) }))
    : `${planBlock(d.plan, d.meters.filter((m) => m.label !== "Storage"), d.billingReady, meter("Footage read")?.used ?? 0, d.isOwner, d.plansOnSale)}${line({ name: LIMIT_LINE, state: limitSays(d.limit), body: limitBlock(d.limit) })}${d.tryPay ? line({ name: TRY_PAY, state: ONLY_YOU, body: tryPayBlock(d.tryPay, sectionLabel), open: d.tryPay.added || d.tryPay.shut }) : ""}`;
  const balanceSays = d.balance ? `${creditsSay(d.balance.leftUsd)} left` : d.isOwner ? "Your own account, so nothing is charged" : `${PLANS[mine].label}${ours?.text ? `, ${ours.text} used` : ""}`;

  /* STORAGE. */
  const own = d.connections ?? [];
  const storage = [
    line({ name: "Kept here", state: kept ? (kept.uncapped ? `${kept.used} GB` : `${kept.used} of ${kept.cap} GB`) : "Nothing yet", body: `<div data-content style="font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};max-width:620px">${kept?.note ?? ""}</div>` }),
    `<div id="storage" style="scroll-margin-top:calc(96px + var(--way-back,0px))">${line({ name: "Your own storage", state: own.length ? `${own.length} connected` : "None connected", body: connectionsBlock(d.connections) })}</div>`,
    line({ name: "Deleted", state: d.trash.length ? `${plural(d.trash.length, "thing")}, each kept 30 days` : "Nothing", body: trashBlock(d.trash) }),
  ].join("");
  const storageSays = [kept ? `${kept.used} GB here` : "", own.length ? `${own.length} connected` : "", d.trash.length ? `${d.trash.length} deleted` : ""].filter(Boolean).join(", ") || "Nothing kept yet";

  /* CONNECTIONS. What pays for the thinking first, because it changes the most. */
  const keyLine = (k: { tail: string; unreadable: boolean } | null | undefined): Pick<Line, "state" | "tone"> => (!k ? { state: "Off" } : k.unreadable ? { state: "Can’t be read any more. Add it again", tone: "bad" } : { state: `Connected, ends ${k.tail}`, tone: "good" });
  const makers = (d.pictures?.keys ?? []).filter((k) => !k.unreadable), broken = (d.pictures?.keys ?? []).some((k) => k.unreadable);
  const libsOn = d.librariesOff ? LIBRARY_IDS.filter((x) => !d.librariesOff!.has(x)).length : 0;
  const up = d.fetcher ? online(d.fetcher.status.seenAt) : false;
  const connections = [
    line({ name: "Your own Claude key", ...keyLine(d.ownKey), body: ownKeyBlock(d.ownKey) }),
    ...(d.claude ? [line({ name: "Claude chats that can use Aldershot", state: d.claude.connections.length ? plural(d.claude.connections.length, "connected", "connected") : "None", tone: d.claude.connections.length ? "good" : "quiet", body: claudeBlock(d.claude, sectionLabel), open: d.claude.wentOff })] : []),
    ...(d.pictures ? [line({ name: "Generated pictures", state: broken ? "A key can’t be read any more" : makers.length ? `${plural(makers.length, "key")} on` : d.pictures.maker ? "On" : "Off", tone: broken ? "bad" : makers.length || d.pictures.maker ? "good" : "quiet", body: picturesBlock(d.pictures), open: Boolean(d.pictures.said) })] : []),
    `<div id="integrations" style="scroll-margin-top:calc(96px + var(--way-back,0px))">${line({ name: "Footage libraries", state: d.librariesOff ? `${libsOn} of ${LIBRARY_IDS.length} on` : "", body: librariesBlock(d.librariesOff) + serviceBlock("pixabay", d.pixabay) + laterRow("Epidemic Sound", EPIDEMIC_SAYS), open: Boolean(d.pixabay?.said) })}</div>`,
    line({ name: "Voices", ...keyLine(d.elevenlabs?.key), ...(d.elevenlabs?.key ? {} : { state: "Aldershot’s own" }), body: serviceBlock("elevenlabs", d.elevenlabs), open: Boolean(d.elevenlabs?.said) }),
    ...(d.fetcher ? [line({ name: DOWNLOADER, state: !d.fetcher.status.on ? "Not set up" : up ? (d.fetcher.now?.net.paused ? "Paused" : "Your computer is on") : "Your computer is off", tone: up ? "good" : "quiet", body: fetcherBlock(d.fetcher), open: d.fetcher.removed })] : []),
    line({ name: "Not yet", state: LATER.map(([n]) => n).join(", "), body: LATER.map(([n, x]) => laterRow(n, x)).join("") }),
  ].join("") + `<div data-content style="padding:14px 0 2px;font-size:${SIZE.meta};line-height:1.55;color:${C.ink70};max-width:620px">${esc(INTEGRATIONS_WHAT)}</div>${TEST_SCRIPT}`;
  const connectionsSays = [`Claude ${!d.ownKey ? "off" : d.ownKey.unreadable ? "needs its key again" : "on"}`, d.librariesOff ? `${plural(libsOn, "library", "libraries")} on` : "", d.fetcher?.status.on ? `downloader ${up ? "on" : "off"}` : ""].filter(Boolean).join(", ");

  const you = [
    line({ name: "Your account", state: d.email, body: account(d.name, d.email) }),
    ...(d.prefs ? [line({ name: PREFS_HEAD, state: "What it decides by itself, and where it looks", body: prefsBlock(d.prefs) })] : []),
    ...(d.own ? [line({ name: OWN_HEAD, state: ownState(d.own), body: ownBlock(d.own), open: Boolean(d.own.said) })] : []),
    ...(d.arrivals ? [line({ name: "Email", state: d.arrivals.on ? "On" : "Off", tone: d.arrivals.on ? "good" : "quiet", body: arrivalsBlock(d.arrivals, d.email) })] : []),
  ].join("");
  const developers = [
    ...(d.webhook ? [line({ name: WEBHOOK_NAME, state: d.webhook.row ? (d.webhook.row.on ? (d.webhook.row.lastOk === false ? "The last one didn’t get through" : "On") : "Off") : "Not set up", tone: d.webhook.row?.on ? (d.webhook.row.lastOk === false ? "bad" : "good") : "quiet", body: webhookBlock(d.webhook), open: Boolean(d.webhook.said || d.webhook.secret) })] : []),
    ...(d.agent ? [line({ name: AGENT_HEAD, state: d.agent.key ? `Key ending ${d.agent.key.tail}` : "No key", tone: d.agent.key ? "good" : "quiet", body: agentBlock(d.agent), open: d.agent.removed })] : []),
  ].join("");
  return `<div class="set-page"><h1 style="margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">Settings</h1>
<div style="font-size:${SIZE.body};color:${C.ink70};margin:6px 0 20px">${SETTINGS_SAYS}</div>
${room("balance", balanceSays, balance, true)}
${room("storage", storageSays, storage)}
${room("connections", connectionsSays, connections)}
${room("you", d.name || d.email, you)}
${developers ? room("developers", "Sending work elsewhere, and keys for agents", developers) : ""}
${d.isOwner ? `${mailLink(d.mailNew ?? 0, 28)}<div class="set-site" style="margin-top:10px"><a href="/settings/site"><span class="set-room-name">${HOUSE_LINK}</span><span class="set-room-state">${ONLY_YOU}</span></a></div>` : ""}
</div>${OPENS}`;
}

/* The owner's own footage and sounds that every film can use (src/materials.ts, decision 82). */
const HOUSE_CARD = `<a href="/house" style="display:block;margin-top:28px;padding:12px 16px;border-radius:${RADIUS.card};background:${C.surface};box-shadow:inset 0 0 0 1px ${C.hairline};color:${C.ink};text-decoration:none"><span style="display:block;font-size:${SIZE.body};font-weight:600">Our own materials</span><span style="display:block;margin-top:2px;font-size:${SIZE.secondary};color:${C.ink70}">The logo, the Manual, the design canvas, and what we decided. Only you see this.</span></a>`;

/** The way to the site's mail (src/ui/pages/mail.ts), with how many nobody has opened. */
const mailLink = (n: number, top: number): string => `<div class="set-site" style="margin-top:${top}px"><a href="/mail"><span class="set-room-name">Mail</span><span class="set-room-state" data-content>${n ? `${n} new` : "Letters to support@aldershot.io"}</span></a></div>`;

/** WHAT IT COSTS TO RUN AND WHETHER IT IS WORKING, for whoever runs the site and nobody else: it was in the middle of a page everybody has. */
export function renderSite(d: Pick<SettingsData, "cost" | "slo" | "errors"> & { mail?: { unread: number } }): string {
  return `<div class="set-page"><a href="/settings" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Settings</a>
<h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${HOUSE_LINK}</h1>
<div style="font-size:${SIZE.body};color:${C.ink70};margin-top:6px">${ONLY_YOU}.</div>
${mailLink(d.mail?.unread ?? 0, 28)}
${HOUSE_CARD}
${d.cost ? costPanel(d.cost) : ""}${d.slo ? sloPanel(d.slo) : ""}${d.errors ? errorsPanel(d.errors, Date.now()) : ""}</div>`;
}
