/**
 * CONNECTING CLAUDE (src/connect-auth.ts, decision 80): the page that asks,
 * the page that stops, and the part of Settings where a connection is made
 * and switched off.
 *
 * Not in the canvas, which has no outside app in it. Laid out as Settings'
 * own blocks are: flat cards, one thing to press.
 */
import { C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { agoWords } from "../../home-fetch.ts";
import { SCOUT_CEILING } from "../../scout-stop.ts";
import { SCOUT_LEAVES } from "../../connect-reach.ts";
import { MCP_PATH, type Connection, type Did } from "../../connect-auth.ts";

export const ALLOW = {
  wants: "wants to connect to your Aldershot",
  back: "Whichever you choose, you go back to",
  can: "It will be able to",
  cans: ["See your videos and where each one stands.", "Start a video from a script, and add sections to one.", "Change a video’s script. The script before is kept, and you can put it back.", "Leave notes and links for a video.", "See what you’ve collected for a video and what Scout found, and save clips, quotes and notes to it. If your home downloader is on, it fetches those clips."],
  cant: "It won’t be able to delete anything, export, or spend on your Claude key. Scout is the one exception, and only if you let it in Settings. You can disconnect it in Settings at any time.",
  yes: "Allow",
  no: "Don’t allow",
  local: "This app is running on your own computer. Only allow it if you started connecting from an app you trust a moment ago.",
  stopHead: "Nothing was connected",
  stopBack: "Back to your projects",
  late: "That page was open too long, so nothing was connected. Go back to the app and connect again.",
} as const;
export const CLAUDE = {
  head: "Claude",
  says: "Connect Claude to your Aldershot, and any Claude chat can start a video from a script you worked out there, add to it, or change its script. It can read what you’ve collected and what Scout found, and save clips, quotes and notes to it. It can’t delete, export, or spend on your Claude key, except to send Scout, and only if you let it here.",
  scout: "Let a connected chat send Scout", scoutSays: `It asks him a question and he looks for footage and for people on record. Each time is up to ${SCOUT_CEILING} on your Claude key.`, scoutNo: "No", scoutSave: "Save",
  address: "The address to give Claude",
  copy: "Copy",
  copied: "Copied",
  steps: ["In Claude, open Customize, then Connectors.", "Press Add, then Add custom connector.", "Paste the address above and press Continue. If it asks how to sign in, choose OAuth. Then press Add.", "Press Connect. Aldershot opens and asks whether to allow it."],
  none: "Nothing is connected.",
  off: "Disconnect",
  wentOff: "Disconnected. Its keys no longer work.",
  did: "What it has done",
} as const;

const strong = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:10px 20px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};cursor:pointer`;
const quiet = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};border:none;background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px ${C.ink32};cursor:pointer`;
const say = `font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}`;

export interface AllowData { name: string; /** Where the person is sent after. */ redirect: string; query: string; until: number; mark: string }
/** The page that asks. The app's name is its own word for itself, so where it sends the person is said beside it. */
export function renderAllow(d: AllowData): string {
  const to = new URL(d.redirect), local = to.protocol === "http:";
  return `<div style="max-width:560px;margin:0 auto">
    <h1 style="margin:0;font-size:${SIZE.pageTitle};line-height:1.3;font-weight:600;letter-spacing:-0.022em"><span data-content>${esc(d.name)}</span> ${ALLOW.wants}</h1>
    <div style="margin-top:8px;${say}">${ALLOW.back} <span data-content style="color:${C.ink}">${esc(to.host)}</span>.</div>
    ${local ? `<div role="alert" style="margin-top:14px;padding:12px 16px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.secondary};line-height:1.6">${ALLOW.local}</div>` : ""}
    <div style="margin-top:22px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface}">
      <div style="font-size:${SIZE.body};font-weight:600">${ALLOW.can}</div>
      <ul style="margin:10px 0 0;padding-left:18px;font-size:${SIZE.body};line-height:1.7">${ALLOW.cans.map((x) => `<li>${x}</li>`).join("")}</ul>
      <div style="margin-top:12px;${say}">${ALLOW.cant}</div>
    </div>
    <form method="post" action="/oauth/authorize" style="margin:22px 0 0;display:flex;gap:10px;flex-wrap:wrap">
      <input type="hidden" name="q" value="${esc(d.query)}"><input type="hidden" name="until" value="${d.until}"><input type="hidden" name="mark" value="${esc(d.mark)}">
      <button type="submit" name="choice" value="allow" style="${strong}">${ALLOW.yes}</button>
      <button type="submit" name="choice" value="deny" style="${quiet}">${ALLOW.no}</button>
    </form>
  </div>`;
}
export const renderConnectStop = (why: string): string => `<div style="max-width:560px;margin:0 auto">
    <h1 style="margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${ALLOW.stopHead}</h1>
    <div data-content role="alert" style="margin-top:10px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${esc(why)}</div>
    <a href="/" style="display:inline-block;margin-top:20px;font-size:${SIZE.secondary};color:${C.ink}">${ALLOW.stopBack}</a>
  </div>`;

export interface ClaudeData { site: string; connections: Connection[]; did: Did[]; wentOff?: boolean; /** How many times a day a chat may send Scout (src/connect-reach.ts). */ scouts?: number }
/** Settings: the address, how to add it in Claude, what is connected, and what it has done. */
export function claudeBlock(d: ClaudeData, label: (text: string) => string, now = Date.now()): string {
  const address = `${d.site}${MCP_PATH}`;
  return `${label(CLAUDE.head)}
  <div id="claude" style="margin-top:16px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface};scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="${say};max-width:620px">${CLAUDE.says}</div>
    ${d.wentOff ? `<div role="status" style="margin-top:10px;font-size:${SIZE.secondary};color:${C.ink}">${CLAUDE.wentOff}</div>` : ""}
    <div style="margin-top:16px;font-size:${SIZE.secondary};font-weight:600">${CLAUDE.address}</div>
    <div style="margin-top:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      <code data-content id="claude-address" style="flex:1 1 240px;min-width:0;padding:10px 12px;border-radius:${RADIUS.input};background:${C.canvas};font-family:${FONT.mono};font-size:${SIZE.secondary};color:${C.ink};user-select:all;overflow-wrap:anywhere">${esc(address)}</code>
      <button type="button" id="claude-copy" style="flex:none;font-family:${FONT.ui};font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};border:none;background:${C.pill};color:${C.ink};cursor:pointer">${CLAUDE.copy}</button>
    </div>
    <ol style="margin:14px 0 0;padding-left:20px;${say}">${CLAUDE.steps.map((x) => `<li style="margin-top:4px">${x}</li>`).join("")}</ol>
    <div style="margin-top:18px;border-top:1px solid ${C.hairline}">${
      d.connections.length
        ? d.connections
            .map(
              (x) => `<div style="display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid ${C.hairline}">
        <div style="min-width:0"><div data-content style="font-size:${SIZE.body};font-weight:600;overflow-wrap:anywhere">${esc(x.name)}</div><div data-content style="margin-top:2px;font-size:${SIZE.meta};color:${C.ink45}">Connected ${esc(agoWords(x.madeAt, now))}, ${x.usedAt === null ? "not used yet" : `last used ${esc(agoWords(x.usedAt, now))}`}</div></div>
        <form method="post" action="/settings/claude" style="margin:0"><input type="hidden" name="id" value="${esc(x.id)}"><button type="submit" style="${quiet}">${CLAUDE.off}</button></form>
      </div>`,
            )
            .join("")
        : `<div style="padding:12px 0;font-size:${SIZE.secondary};color:${C.ink45}">${CLAUDE.none}</div>`
    }</div>
    <form method="post" action="/settings/claude" style="margin:0;padding:14px 0;border-bottom:1px solid ${C.hairline};display:flex;gap:12px 20px;align-items:center;justify-content:space-between;flex-wrap:wrap"><input type="hidden" name="do" value="scouts">
      <div style="flex:1 1 260px;min-width:0"><label for="claude-scouts" style="font-size:${SIZE.body};font-weight:600">${CLAUDE.scout}</label><div data-content style="margin-top:2px;${say}">${CLAUDE.scoutSays}</div></div>
      <div style="display:flex;gap:10px"><select id="claude-scouts" name="n" style="font-family:inherit;font-size:${SIZE.secondary};padding:8px 12px;border:none;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink}">${SCOUT_LEAVES.map((n) => `<option value="${n}"${n === (d.scouts ?? 0) ? " selected" : ""}>${n ? `Up to ${n} a day` : CLAUDE.scoutNo}</option>`).join("")}</select><button type="submit" style="${quiet}">${CLAUDE.scoutSave}</button></div>
    </form>
    ${d.did.length ? `<div style="margin-top:14px;font-size:${SIZE.secondary};font-weight:600">${CLAUDE.did}</div><ul style="margin:8px 0 0;padding:0;list-style:none">${d.did.map((x) => `<li style="display:flex;gap:12px;justify-content:space-between;align-items:baseline;padding:5px 0;font-size:${SIZE.secondary};line-height:1.5"><span data-content style="min-width:0;overflow-wrap:anywhere">${x.projectId ? `<a href="/p/${esc(x.projectId)}/film" data-content style="color:${C.ink}">${esc(x.says)}</a>` : esc(x.says)}</span><span data-content style="flex:none;font-size:${SIZE.meta};color:${C.ink45}">${esc(agoWords(x.at, now))}</span></li>`).join("")}</ul>` : ""}
  </div><script>(() => { const b = document.getElementById("claude-copy"), t = document.getElementById("claude-address"); b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(t.textContent); b.textContent = "${CLAUDE.copied}"; setTimeout(() => { b.textContent = "${CLAUDE.copy}"; }, 2500); } catch { const r = document.createRange(); r.selectNodeContents(t); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } }); })();</script>`;
}
