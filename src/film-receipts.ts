/**
 * A FILM'S RECEIPTS, FOR THE PERSON WATCHING — the canvas's "a receipts page
 * viewers can open" (design/canvas/Studio.dc.html, Before it goes out).
 *
 * The cut's page (src/receipts.ts) lists the clips a cut quoted. A film's is
 * the same page with what a film has: every shot in it that is somebody
 * else's, with the words Scout checked were there or, for a link the maker
 * pasted, that nobody checked it; and, when the film checks its facts, every
 * claim with what stands behind it or "Nothing backs this."
 *
 * Built from the film as it stands each time it is read, like the cut's, so
 * a source the maker adds after publishing is on the page without
 * publishing again. It carries nothing else: not the script, not the maker's
 * own shots, not what was left out.
 */

import { verifiedSays, type ClaimReceipt, type Receipt, type ReceiptsPage } from "./receipts.ts";
import { claimsOf, type Claim } from "./film-claims.ts";
import { filmNow, getFilmPlan } from "./film-store.ts";
import { playerShots, type PlayShot } from "./film-player.ts";
import type { Find } from "./film-crew.ts";

const clock = (s: number): string => {
  const n = Math.max(0, Math.round(s));
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(n % 60).padStart(2, "0")}`;
};

/** Scout's finds are checked word for word against the source; a pasted link is checked by nobody. */
const verifyOf = (yours: boolean): string | null => (yours ? null : "verified");

/**
 * The page, from the film's shots as the player has them (so a find is on it
 * only while it is the shot's picture), the finds behind them, and its
 * claims. `claims` is empty when the film doesn't check its facts.
 */
export function filmReceipts(o: { title: string; claim: string | null; shots: PlayShot[]; finds: Find[]; claims: Claim[] }): ReceiptsPage {
  const findAt = new Map(o.finds.map((f) => [`${f.ref.section}:${f.ref.i}`, f]));
  const receipts: Receipt[] = [];
  for (const s of o.shots) {
    if (!s.find) continue;
    const f = findAt.get(`${s.section}:${s.shot - 1}`);
    const yours = !f || Boolean(f.yours);
    const verify = verifyOf(yours);
    receipts.push({
      who: f?.channel ?? f?.title ?? s.find.source ?? "An unnamed source",
      quote: f && !f.yours ? f.quote : "",
      at: clock(f?.startS ?? s.find.atS),
      url: s.find.url,
      verify,
      says: verifiedSays(verify),
    });
  }
  const claims: ClaimReceipt[] = o.claims.map((c) => {
    const verify = c.receipt ? verifyOf(!c.receipt.find) : null;
    return {
      line: c.line,
      at: clock(c.startS),
      scene: c.scene,
      backing: c.receipt
        ? { who: c.receipt.from || "An unnamed source", quote: c.receipt.says, at: "", url: c.receipt.url, verify, says: verifiedSays(verify) }
        : null,
    };
  });
  return {
    title: o.title,
    claim: o.claim,
    receipts,
    pictures: [],
    checked: receipts.filter((r) => r.verify === "verified").length,
    ...(claims.length ? { claims } : {}),
  };
}

/** A project's film receipts as it stands, or null when the project has no film. */
export async function filmReceiptFor(db: D1Database, projectId: string, title: string): Promise<ReceiptsPage | null> {
  const plan = await getFilmPlan(db, projectId);
  if (!plan) return null;
  const now = await filmNow(db, projectId, plan);
  return filmReceipts({
    title,
    claim: plan.claim && plan.claim !== title ? plan.claim : null,
    /* Credits on, whatever the rule: who each shot is credited to is the point here. */
    shots: playerShots(now.film, { drawings: now.drawings, finds: now.finds, takes: now.takes }, { ...now.wide, credits: true }),
    finds: now.finds,
    claims: now.wide.facts ? claimsOf(now.film, now.rules) : [],
  });
}
