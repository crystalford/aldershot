/**
 * YOUR BEST LINES (src/line-bank.ts, decision 234): under the idea each is
 * about, with what hasn't been used yet and what is about you a press away.
 * Tick some and they are a new video. Not in the canvas.
 */
import { type BankView, byIdea, type BankLine } from "../../line-bank.ts";
import { fmt } from "../../rules.ts";
import { pageHeading } from "./empty.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const BANK_HEAD = "Your best lines", BANK_SAYS = "Sentences from your own videos that stand by themselves, under the idea each is about. Tick some to start a video with them.",
  BANK_SHOW = { all: "All", unused: "Not used yet", used: "Used" } as const, BANK_ABOUT = { all: "All of them", noticed: "What you noticed", you: "About you" } as const,
  BANK_GO = "New video from these", BANK_NONE = "There are none yet. They come from your own videos, once those have been read.", BANK_NO = "None like that.", BANK_USED = "Used", BANK_PICK = "Tick a line first.", BANK_LOST = "Those words couldn’t be found in the recording, so nothing was made.";

const chip = (href: string, label: string, on: boolean): string => `<a href="${esc(href)}"${on ? ' aria-current="true"' : ""} style="font-size:${SIZE.secondary};font-weight:600;padding:8px 13px;border-radius:${RADIUS.button};text-decoration:none;background:${on ? C.ink : C.pill};color:${on ? C.canvas : C.ink}">${label}</a>`;
export function renderBank(lines: readonly BankLine[], v: BankView, why: "none" | "lost" | null = null): string {
  const groups = byIdea(lines, v), to = (show: string, about: string): string => `/footage/lines?show=${show}&about=${about}`, small = `font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}`;
  const row = (l: BankLine): string => `<label style="display:flex;gap:14px;align-items:flex-start;padding:12px 16px;margin-bottom:6px;border-radius:${RADIUS.card};background:${C.surface};cursor:pointer"><input type="checkbox" name="line" value="${esc(l.id)}" style="flex:none;width:18px;height:18px;margin:2px 0 0;accent-color:${C.ink}"><span style="flex:1;min-width:0"><span data-content style="display:block;font-size:${SIZE.body};line-height:1.55;overflow-wrap:anywhere">${esc(l.text)}</span><span style="display:block;margin-top:3px;${small}"><a data-content href="/sources/${esc(l.sourceId)}?t=${l.atS}" style="color:${C.ink70};text-decoration:underline;text-underline-offset:3px">${esc(l.from)}, ${fmt(l.atS)}</a></span></span>${l.used ? `<span style="flex:none;${small}">${BANK_USED}</span>` : ""}</label>`;
  return `<a href="/footage" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ <span>Footage</span></a><div style="height:12px"></div>${pageHeading(BANK_HEAD, BANK_SAYS)}
  ${why ? `<div role="alert" style="margin-top:14px;font-size:${SIZE.body}">${why === "none" ? BANK_PICK : BANK_LOST}</div>` : ""}
  ${lines.length ? `<div style="margin-top:18px;display:flex;gap:8px 28px;flex-wrap:wrap"><div style="display:flex;gap:8px;flex-wrap:wrap">${(Object.keys(BANK_SHOW) as Array<keyof typeof BANK_SHOW>).map((k) => chip(to(k, v.about), BANK_SHOW[k], v.show === k)).join("")}</div><div style="display:flex;gap:8px;flex-wrap:wrap">${(Object.keys(BANK_ABOUT) as Array<keyof typeof BANK_ABOUT>).map((k) => chip(to(v.show, k), BANK_ABOUT[k], v.about === k)).join("")}</div></div>
  ${groups.length ? `<form method="post" action="/footage/lines" style="margin:0"><div style="position:sticky;top:calc(52px + var(--way-back,0px));z-index:2;margin-top:10px;padding:12px 0;background:${C.canvas}"><button type="submit" style="font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.ink};color:${C.canvas}">${BANK_GO}</button></div>
    ${groups.map((g) => `<h2 data-content style="margin:18px 0 8px;font-size:${SIZE.body};font-weight:600">${esc(g.idea)}</h2>${g.lines.map(row).join("")}`).join("")}</form>` : `<p style="margin-top:22px;font-size:${SIZE.body};color:${C.ink70}">${BANK_NO}</p>`}` : `<p style="margin-top:22px;max-width:620px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${BANK_NONE}</p>`}`;
}
