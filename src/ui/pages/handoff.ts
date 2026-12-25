/**
 * FROM CLAUDE (src/film-cues.ts): what to paste into the chat where a film was
 * worked out, so it comes back in the form a script is read in here. Shut, on
 * the two pages a script is pasted into.
 */
import { HANDOFF } from "../../film-cues.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";

export const HANDOFF_HEAD = "Worked it out with Claude?";
export const HANDOFF_SAYS = "Copy this into that chat. It gives you back the whole film, with every clip, its link and its times, ready to paste into the box. Each clip lands on the line it was found for.";
export const HANDOFF_COPY = "Copy the instructions", HANDOFF_COPIED = "Copied";
export const CUE_SAYS = "What is seen goes in square brackets under the words it goes with, like this:";
export const CUE_LIKE = "[clip: what is seen | https://link | 1:02-1:20 | who owns it]";

export const handoff = (): string => `<details class="handoff" style="margin-top:14px;padding:0 16px 1px;border-radius:${RADIUS.card};background:${C.surface}">
    <summary style="cursor:pointer;padding:13px 0;font-size:${SIZE.secondary};font-weight:600">${HANDOFF_HEAD}</summary>
    <div style="font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${HANDOFF_SAYS}</div>
    <button type="button" id="handoff-copy" style="margin:12px 0;font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};cursor:pointer">${HANDOFF_COPY}</button>
    <pre id="handoff-text" data-content style="margin:0 0 16px;padding:12px 14px;border-radius:${RADIUS.button};background:${C.canvas};color:${C.ink70};font-family:inherit;font-size:12.5px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere">${esc(HANDOFF)}</pre>
  </details><script>(() => { const b = document.getElementById("handoff-copy"), t = document.getElementById("handoff-text"); b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(t.textContent); b.textContent = "${HANDOFF_COPIED}"; setTimeout(() => { b.textContent = "${HANDOFF_COPY}"; }, 2500); } catch { const r = document.createRange(); r.selectNodeContents(t); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } }); })();</script>`;
