/**
 * OVER THE PICTURE, on a shot's page (src/film-over.ts, decisions 120 to
 * 123): words on the screen, closer on one of the words being said, staying
 * on somebody after they finish, and running back what they said.
 */
import { CLOSER_MOST, ON_LETTERS, OVER_LETTERS, OVER_WORDS_MOST, type Over } from "../../film-over.ts";
import { esc } from "../shell.ts";
import { C, SIZE } from "../tokens.ts";

export const OVER_HEAD = "Over the picture";
export const OVER_ASK = "Words on the screen", OVER_ASK_SAYS = "A few of your own, over whatever is playing. Say which word they come up on, or leave it empty to have them from the start.";
export const OVER_PUT = "Put it on the screen", OVER_ON = "Comes up on the word", OVER_OFF = "Take it off", OVER_TEXT = "What it says", CLOSER_WORD = "The word";
export const CLOSER_ASK = "Closer on a word", CLOSER_SAYS = "The picture jumps in on that word and stays there until the next cut.", CLOSER_PUT = "Jump in on it";
export const HOLD_ON = "Hold on them", HOLD_OFF = "Don’t hold on them", HOLD_SAYS = "It stays on them after their last word, with nothing said and no music.";
export const BACK_PUT = "Run it back", BACK_SAYS = "The picture runs back and they say it again, closer. Leave the words empty to hear all of it.", BACK_WORDS = "The words to hear again", COLD_WORDS = "The words to open on";
export const COLD_PUT = "Open the film on it", COLD_SAYS = "The film starts on these words of theirs, and then its title comes up. Leave the words empty to use all of it.";
export const OVER_PROBLEMS: Record<string, string> = { words: "Those words aren’t in what is said on this shot.", long: `Keep it to ${OVER_LETTERS} letters: it has to be read while the shot is on.`, own: "This clip is a file with no link, and a script has no way to go back to one yet.", many: "That is as many as one shot can have. Take one off first." };

export interface OverOf { over: Over; /** Somebody is heard on it, and whether it holds on them. Null where nobody is. */ heard: { linger: boolean } | null; /** Whether anything is said on it for a word to be one of, and whether it is a clip, which is what can jump in. */ said: boolean; clip: boolean; /** The film has a cold open already. */ opens?: boolean; problem?: string }

export function overBlock(projectId: string, at: string, d: OverOf): string {
  const field = `min-width:0;font-family:inherit;font-size:13px;padding:7px 10px;border-radius:7px;border:1px solid ${C.hairline};background:transparent;color:${C.ink}`, press = `font-family:inherit;font-size:12.5px;font-weight:600;padding:7px 12px;border-radius:7px;border:none;background:rgba(236,236,241,0.09);color:${C.ink};cursor:pointer;white-space:nowrap`;
  const form = (does: string, inner: string, k?: number): string => `<form method="post" action="/p/${esc(projectId)}/film/shot/over" style="margin:0;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="do" value="${does}">${k === undefined ? "" : `<input type="hidden" name="k" value="${k}">`}${inner}</form>`;
  const part = (name: string, says: string, inner: string): string => `<div style="margin-top:16px"><div style="font-size:${SIZE.secondary};font-weight:600">${name}</div><div style="margin:3px 0 8px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${says}</div>${inner}</div>`;
  const row = (does: string, k: number, text: string, on?: string): string => `<div style="display:flex;gap:10px;align-items:center;margin-bottom:8px"><span data-content style="flex:1 1 auto;min-width:0;font-size:${SIZE.secondary};line-height:1.45;overflow-wrap:anywhere">${esc(text)}${on ? `<span style="color:${C.ink45}"> ${esc(`on “${on}”`)}</span>` : ""}</span>${form(does, `<button type="submit" style="${press}">${OVER_OFF}</button>`, k)}</div>`;
  const words = d.over.words ?? [], closer = d.over.closer ?? [];
  return `<section id="over" style="margin-top:0;scroll-margin-top:96px">${d.problem ? `<div data-content role="alert" style="margin-top:8px;font-size:${SIZE.secondary}">${esc(d.problem)}</div>` : ""}
    ${part(OVER_ASK, OVER_ASK_SAYS, words.map((w, k) => row("words-off", k, w.text, w.on)).join("") + (words.length < OVER_WORDS_MOST ? form("words", `<input name="text" required maxlength="${OVER_LETTERS}" aria-label="${OVER_ASK}" placeholder="${OVER_TEXT}" autocomplete="off" style="${field};flex:2 1 220px">${d.said ? `<input name="on" maxlength="${ON_LETTERS}" aria-label="${OVER_ON}" placeholder="${OVER_ON}" autocomplete="off" style="${field};flex:1 1 150px">` : ""}<button type="submit" style="${press}">${OVER_PUT}</button>`) : ""))}
    ${d.said && d.clip ? part(CLOSER_ASK, CLOSER_SAYS, closer.map((w, k) => row("closer-off", k, `“${w}”`)).join("") + (closer.length < CLOSER_MOST ? form("closer", `<input name="on" required maxlength="${ON_LETTERS}" aria-label="${CLOSER_ASK}" placeholder="${CLOSER_WORD}" autocomplete="off" style="${field};flex:0 1 220px"><button type="submit" style="${press}">${CLOSER_PUT}</button>`) : "")) : ""}
    ${d.heard ? part(HOLD_ON, HOLD_SAYS, form(d.heard.linger ? "hold-off" : "hold", `<button type="submit" style="${press}">${d.heard.linger ? HOLD_OFF : HOLD_ON}</button>`)) + part(BACK_PUT, BACK_SAYS, form("back", `<input name="on" maxlength="200" aria-label="${BACK_WORDS}" placeholder="${BACK_WORDS}" autocomplete="off" style="${field};flex:1 1 260px"><button type="submit" style="${press}">${BACK_PUT}</button>`)) + (d.opens ? "" : part(COLD_PUT, COLD_SAYS, form("cold", `<input name="on" maxlength="200" aria-label="${COLD_WORDS}" placeholder="${COLD_WORDS}" autocomplete="off" style="${field};flex:1 1 260px"><button type="submit" style="${press}">${COLD_PUT}</button>`))) : ""}
  </section>`;
}
