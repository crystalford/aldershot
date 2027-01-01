/**
 * FROM CLAUDE (src/film-cues.ts): what to paste into the chat where a film was
 * worked out, so it comes back in the form a script is read in here. Shut, on
 * the two pages a script is pasted into.
 */
import { HANDOFF } from "../../film-cues.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";

export const HANDOFF_HEAD = "Worked it out with Claude?";
export const HANDOFF_SAYS = "Copy this into that chat. It gives you back the whole video, with every clip, its link and its times, ready to paste into the box. Each clip lands on the line it was found for.";
export const HANDOFF_COPY = "Copy the instructions", HANDOFF_COPIED = "Copied";
export const CUE_SAYS = "What is seen goes in square brackets under the words it goes with, like this:";
export const CUE_LIKE = "[clip: what is seen | https://link | 1:02-1:20 | who owns it]";

export const LOOSE_SAYS = (n: number): string => `This has ${n} ${n === 1 ? "thing" : "things"} in it that ${n === 1 ? "isn’t" : "aren’t"} words to say: links or rows of a table. Laid out as it is, ${n === 1 ? "it" : "they"} would be read out.`;
export const LOOSE_SORT = "Sort it for me", LOOSE_SORT_SAYS = "Claude keeps your words and puts each clip on the line it goes with. You see what it costs first.";
/** A paste that isn't a script yet: what is wrong with it, and the two things to do. The buttons belong to the page's own form, so what was pasted goes with them. */
export const loose = (n: number, form: string, asIs: string, more = ""): string => `<div class="loose" role="alert" style="margin-top:14px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div data-content style="font-size:${SIZE.body};line-height:1.55">${esc(LOOSE_SAYS(n))}</div>
    <div style="margin-top:4px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${LOOSE_SORT_SAYS}</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">${more}
      <button type="submit" form="${form}" formaction="/pile" formenctype="multipart/form-data" style="font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};cursor:pointer">${LOOSE_SORT}</button>
      <button type="submit" form="${form}" name="asis" value="1" style="font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};border:none;background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px ${C.ink32};cursor:pointer">${asIs}</button>
    </div>
  </div>`;

export const handoff = (): string => `<details class="handoff" style="margin-top:14px;padding:0 16px 1px;border-radius:${RADIUS.card};background:${C.surface}">
    <summary style="cursor:pointer;padding:13px 0;font-size:${SIZE.secondary};font-weight:600">${HANDOFF_HEAD}</summary>
    <div style="font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${HANDOFF_SAYS}</div>
    <button type="button" id="handoff-copy" style="margin:12px 0;font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};cursor:pointer">${HANDOFF_COPY}</button>
    <pre id="handoff-text" data-content style="margin:0 0 16px;padding:12px 14px;border-radius:${RADIUS.button};background:${C.canvas};color:${C.ink70};font-family:inherit;font-size:12.5px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere">${esc(HANDOFF)}</pre>
  </details><script>(() => { const b = document.getElementById("handoff-copy"), t = document.getElementById("handoff-text"); b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(t.textContent); b.textContent = "${HANDOFF_COPIED}"; setTimeout(() => { b.textContent = "${HANDOFF_COPY}"; }, 2500); } catch { const r = document.createRange(); r.selectNodeContents(t); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } }); })();</script>`;
