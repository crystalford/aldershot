/**
 * HOW YOU LIKE YOUR VIDEOS, on a page (src/own-style.ts, decision 227). Two
 * places. What was noticed is asked on a video's Style page, where the change
 * was made, and in Settings; everything kept is in Settings, each with its
 * switch, and the box for writing one.
 */
import type { Offer, OwnRule } from "../../own-style.ts";
import { ownSays, SAY_LETTERS } from "../../own-style.ts";
import { esc } from "../shell.ts";
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";

export const OWN_HEAD = "How you like your videos";
export const OWN_LINE = "Every new video starts this way, and Claude reads these before it writes or changes one for you. The videos you have already made stay as they are.";
export const OWN_ASK = "Start every new video this way?", OWN_YES = "Yes, every new one", OWN_NO = "No", OWN_ASK_MOVE = "Should Claude go by this from now on?", OWN_YES_MOVE = "Yes, go by it";
export const OWN_LABEL = "Write a rule in your own words", OWN_HINT = "Never use a whip pan. Keep a clip silent unless somebody is speaking.", OWN_ADD = "Add it", OWN_DROP = "Remove";
export const OWN_SAID = { move: "Claude will read that before it cuts anything for you. It’s in Settings, where you can switch it off.", yes: "Every new video will start that way. It’s in Settings, where you can switch it off.", no: "All right. It will only be asked again if you do the same in two newer videos.", full: "That is as many as there is room for. Remove one first.", empty: "Write the rule first, then add it." } as const;
export const isOwnSaid = (v: unknown): v is keyof typeof OWN_SAID => typeof v === "string" && Object.hasOwn(OWN_SAID, v);

const PRESS = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 14px;border-radius:${RADIUS.button};border:none;cursor:pointer`;
/** “A”, “B” and two more. */
export const inVideos = (t: string[]): string => {
  const q = t.slice(-2).map((x) => `“${x}”`), more = t.length - q.length;
  return more > 0 ? `${q.join(", ")} and ${more} more` : q.join(" and ");
};

/** What was noticed, asked. `back` is the video whose page it is on; none in Settings. */
export function offerRows(offers: Offer[], back = ""): string {
  return offers.map((o) => `<form method="post" action="/settings/own-style" data-offer style="margin:0 0 10px;padding:14px 16px;border-radius:${RADIUS.card};background:${C.surface}"><input type="hidden" name="do" value="answer"><input type="hidden" name="key" value="${esc(o.key)}"><input type="hidden" name="value" value="${esc(o.value)}">${back ? `<input type="hidden" name="back" value="${esc(back)}">` : ""}
    <div data-content style="font-size:${SIZE.body};font-weight:600;line-height:1.45;color:${C.ink}">${esc(o.says)}</div>
    <div data-content style="margin-top:3px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${o.why ? `${esc(o.why)} In ${esc(inVideos(o.seen))}.` : `You chose this in ${esc(inVideos(o.seen))}.`}</div>
    <div style="margin-top:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="flex:1 1 100%;font-size:${SIZE.secondary};color:${C.ink}">${o.why ? OWN_ASK_MOVE : OWN_ASK}</span><button type="submit" name="yes" value="1" style="${PRESS};background:${C.ink};color:${C.canvas}">${o.why ? OWN_YES_MOVE : OWN_YES}</button><button type="submit" name="yes" value="0" style="${PRESS};background:${C.pill};color:${C.ink}">${OWN_NO}</button></div></form>`).join("");
}
export const ownSaid = (said: keyof typeof OWN_SAID | undefined): string => (said ? `<div role="status" style="margin:0 0 12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}">${OWN_SAID[said]}</div>` : "");

const ruleRow = (r: OwnRule): string => {
  const says = ownSays(r.key, r.value), on = r.on;
  return `<div class="own-rule" data-own="${esc(r.id)}" style="display:flex;gap:14px;align-items:flex-start;padding:12px 0;border-top:1px solid ${C.hairline}"><div style="flex:1;min-width:0"><div data-content style="font-size:${SIZE.body};line-height:1.5;overflow-wrap:anywhere;color:${on ? C.ink : C.ink45}">${esc(says)}</div><div style="margin-top:2px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}"><span data-content>${esc(r.key === "say" ? "In your own words" : `From ${inVideos(r.seen)}`)}</span></div></div>
    <form method="post" action="/settings/own-style" style="flex:none;margin:0;display:flex;gap:14px;align-items:center"><input type="hidden" name="do" value="set"><input type="hidden" name="id" value="${esc(r.id)}"><button type="submit" name="to" value="no" style="font-family:inherit;font-size:${SIZE.secondary};padding:3px 0;border:none;background:none;color:${C.ink70};cursor:pointer">${OWN_DROP}</button><button type="submit" name="to" value="${on ? "off" : "on"}" role="switch" aria-checked="${on}" aria-label="${esc(says)}" style="display:block;width:36px;height:21px;border-radius:99px;border:none;padding:0;background:${on ? ACCENT.green : C.pill};position:relative;cursor:pointer"><span style="position:absolute;top:2.5px;left:${on ? "17.5px" : "2.5px"};width:16px;height:16px;border-radius:50%;background:${C.ink}"></span></button></form></div>`;
};

export interface OwnData { rules: OwnRule[]; offers: Offer[]; said?: keyof typeof OWN_SAID }
export const ownState = (d: OwnData): string => {
  const on = d.rules.filter((r) => r.on).length;
  return d.offers.length ? `${d.offers.length === 1 ? "One thing" : `${d.offers.length} things`} to ask you` : on ? `${on} ${on === 1 ? "rule" : "rules"} on` : "No rules yet";
};
export function ownBlock(d: OwnData): string {
  return `<div id="own-style" style="scroll-margin-top:calc(96px + var(--way-back,0px))"><div style="margin:0 0 14px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};max-width:620px">${OWN_LINE}</div>${ownSaid(d.said)}${offerRows(d.offers)}${d.rules.map(ruleRow).join("")}
    <form method="post" action="/settings/own-style" style="margin:14px 0 0;display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end"><input type="hidden" name="do" value="say"><label style="flex:1 1 280px;min-width:0;font-size:${SIZE.secondary};color:${C.ink70}">${OWN_LABEL}<input name="text" required maxlength="${SAY_LETTERS}" placeholder="${OWN_HINT}" style="display:block;width:100%;box-sizing:border-box;margin-top:6px;font-family:inherit;font-size:16px;padding:9px 12px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.canvas};color:${C.ink}"></label><button type="submit" style="flex:none;${PRESS};background:${C.ink};color:${C.canvas}">${OWN_ADD}</button></form></div>`;
}
