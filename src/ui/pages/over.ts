/**
 * OVER THE PICTURE, on a shot's page (src/film-over.ts, decisions 120 to
 * 123): words on the screen, closer on one of the words being said, staying
 * on somebody after they finish, and running back what they said.
 */
import { CROSS_SAYS, CROSS_WHY, type CrossKind, type CrossWhy } from "../../film-cross.ts";
import { CLOSER_MOST, ON_LETTERS, OVER_LETTERS, OVER_WORDS_MOST, type Over, type Them } from "../../film-over.ts";
import { BEHIND_LETTERS, type CutoutWhy } from "../../film-cutout.ts";
import { MARK_LETTERS, markSays, MARKS_MOST, RING_WIDE } from "../../film-mark.ts";
import { reelView } from "../../film-player.ts";
import type { Tone } from "../../film-tone.ts";
import { esc } from "../shell.ts";
import { C, SIZE } from "../tokens.ts";

export const OVER_HEAD = "Over the picture";
export const OVER_ASK = "Words on the screen", OVER_ASK_SAYS = "A few of your own, over whatever is playing. Say which word they come up on, or leave it empty to have them from the start.";
export const OVER_PUT = "Put it on the screen", OVER_ON = "Comes up on the word", OVER_OFF = "Take it off", OVER_TEXT = "What it says", CLOSER_WORD = "The word";
export const CLOSER_ASK = "Closer on a word", CLOSER_SAYS = "The picture jumps in on that word and stays there until the next cut.", CLOSER_PUT = "Jump in on it";
export const HOLD_ON = "Hold on them", HOLD_OFF = "Don’t hold on them", HOLD_SAYS = "It stays on them after their last word, with nothing said and no music.";
export const BACK_PUT = "Run it back", BACK_SAYS = "The picture runs back and they say it again, closer. Leave the words empty to hear all of it.", BACK_WORDS = "The words to hear again", COLD_WORDS = "The words to open on";
export const MARK_ASK = "Point at something", MARK_ASK_SAYS = "A ring, an arrow or a name on the picture. Press the picture where it goes. One on a face goes where the face goes. In a name, what you write after a slash is smaller, on a line of its own.";
export const MARK_RING = "Ring it", MARK_ARROW = "Arrow to it", MARK_FACE = "Ring the face", MARK_LABEL = "Name it", MARK_LABEL_FACE = "Name them", MARK_BESIDE = "Words beside it", MARK_THROUGH = "Through the shot", MARK_WIDE = "How wide the ring is", MARK_FRAME = "The shot. Press where it goes.";
export const MARK_WAITS: Record<"waiting" | "none", string> = { waiting: "Finding the face. It goes on when it’s found, usually in a minute or two.", none: "No face was found here, so there is nothing on it. Take it off, and press the place instead." };
export const FOLLOW_WAITS = "Finding where it goes, usually in a minute or two. Until then it stays where you put it.";
export const STUTTER_ON = "Make it catch as it starts", STUTTER_OFF = "Take the catch off", STUTTER_SAYS = "Its first quarter second plays three times, then it goes on. For one hard moment.";
export const BEHIND_PUT = "Put it behind them", BEHIND_SAYS = "Large, with whoever is in the clip standing in front. A few words, up to 40 letters.", BEHIND_ROW = "behind them";
export const COLOUR_ON = "Keep only them in colour", COLOUR_OFF = "Put all of it in colour", COLOUR_SAYS = "Whoever is in the clip stays in colour and everything round them goes grey.";
export const TONE_ASK = "Black and white", TONE_ASK_SAYS = "For a picture that has colour in it. Leave it black and white all through, or have the colour come in: on a word, or slowly if you leave the word empty.", TONE_GREY = "Make it black and white", TONE_COMES = "Let the colour come in", TONE_IS: Record<Tone["as"], string> = { grey: "Black and white all through", arrives: "The colour comes in" };
export const KEEP_ON = "Keep this as it is", KEEP_OFF = "Let it change", KEEP_SAYS = "Nothing you ask for, here or in Claude, changes its words, its picture or what’s done to it. It can still be moved, and you can still change it yourself.";
export const LAND_ON = "Let it land", LAND_OFF = "Don’t hold for it", LAND_SAYS = "For your biggest line. Everything stops just before it, it’s said with nothing under it, and the picture stays for a moment after.";
export const THEM_ASK = "Pick them out", THEM_SAYS = "A line drawn round whoever is in the clip, or they come forward while the rest goes dark and soft. It moves as they do.", THEM_LINE = "Draw a line round them", THEM_LIFT = "Lift them off the picture", THEM_IS: Record<Them["as"], string> = { outline: "A line round them", lift: "Lifted off the picture" };
/** Where somebody was to be cut out of the clip and isn't, or not yet (src/film-cutout.ts). */
export const CUT_WAITS: Record<CutoutWhy, string> = {
  waiting: "Finding where they are in every frame, usually in a minute or two. Until then the picture stays as it was, with any words over it.",
  none: "Nobody was found in this part of the clip, so the picture is as it was and any words are over it.",
  long: "This shot is longer than somebody can be cut out of, which is 28 seconds. Make it shorter.",
  one: "This works where one clip fills the screen for the whole shot. Here the words are over the picture.",
  room: "There isn’t room behind them for words that could still be read, so these are over the picture. Fewer words, or a clip with more space round them, would fit.",
};
export const SWEEP_ON = "Light across the cut", SWEEP_OFF = "Take the light off", SWEEP_SAYS = "A band of light goes over the cut into this shot. For one big change of place or time.";
export const CROSS_ON = "The way into this shot", CROSS_ON_SAYS = "The picture itself moves from the shot before to this one. For one change of place, or into somebody’s head.", CROSS_PUT: Record<CrossKind, string> = { whip: "Whip across to it", eye: "Go in through their eye" }, CROSS_OFF = "Make it a plain cut";
export const COLD_PUT = "Open the video on it", COLD_SAYS = "The video starts on these words of theirs, and then its title comes up. Leave the words empty to use all of it.";
export const OVER_PROBLEMS: Record<string, string> = { words: "Those words aren’t in what is said on this shot.", long: `Keep it to ${OVER_LETTERS} letters: it has to be read while the shot is on.`, behind: `Words behind somebody have to be short: ${BEHIND_LETTERS} letters at the most.`, own: "This clip is a file with no link, and a script has no way to go back to one yet.", name: "A name needs something to say. Write it in the box beside the buttons first.", beside: `Keep the words beside it to ${MARK_LETTERS} letters.`, many: "That is as many as one shot can have. Take one off first." };

export const COUNT_ON = "The count goes up here", COUNT_OFF = "Don’t count this one", COUNT_BY = "By how many";
export const countHere = (c: { label: string; n?: number }, up: boolean): string => `${up ? "It goes up on this shot" : "The video’s running count"}: “${c.label}”${c.n === undefined ? "" : `, ${c.n} ${up ? "after it" : "so far"}`}.`;
export const CARRY_ON = "Carry on from where it last stopped", CARRY_OFF = "Give it a time of its own", CARRY_SAYS = "This clip has been used earlier. This picks it up where that shot left it, and still does when the video changes.";
export const ZOOM_ASK = "Going in close", ZOOM_SAYS = "This is a recording of a screen, so it goes in to where something is happening, and back out when it’s over.", ZOOM_OFF = "Show the whole screen", ZOOM_ON = "Go in where things happen";
export interface OverOf { /** It is a recording of a screen, and whether it was asked for whole (src/screen-zoom.ts). */ screen?: { whole: boolean }; over: Over; /** It is the first shot, so nothing comes before it; and why a way into it is a plain cut for now (src/film-cross.ts). */ first?: true; crossWhy?: CrossWhy; /** Its video has been on before, and whether it goes on from there (src/film-carry.ts). */ carry?: { on: boolean }; /** The film's running count, and what it is by the end of this shot. */ counts?: { label: string; n?: number }; /** A quiet clip, which can catch as it starts. */ stutters?: true; /** Why somebody isn't cut out of its clip, where that was asked for. */ cut?: CutoutWhy; /** The clip on it, to press a place on: its file, where it starts and for how long, and the part of the picture the shot opens on. */ point?: { src: string; from: number; len: number; box: readonly number[]; held: boolean; ring?: "waiting" | "none"; /** How long the shot is. */ dur: number; /** Something on it is still to be followed. */ seek?: true }; /** Somebody is heard on it, and whether it holds on them. Null where nobody is. */ heard: { linger: boolean } | null; /** Whether anything is said on it for a word to be one of, and whether it is a clip, which is what can jump in. */ said: boolean; clip: boolean; /** The film has a cold open already. */ opens?: boolean; problem?: string }

/** Press the picture and the ring goes there; the slider goes through the shot, and it is framed as the shot opens. */
const POINT_SCRIPT = `<script>(() => {
  const reelView = ${reelView.toString()};
  for (const form of document.querySelectorAll("form[data-point]")) {
    if (form.__on) continue; form.__on = true;
    const v = form.querySelector("video"), on = form.querySelector("[data-point-on]"), ring = form.querySelector("[data-point-ring]"), from = Number(v.dataset.from), len = Number(v.dataset.len), box = v.dataset.box.split(" ").map(Number), dur = Number(v.dataset.dur);
    const fit = () => {
      if (!v.videoWidth) return;
      const r = "held" in v.dataset ? box : reelView(box, v.videoWidth / v.videoHeight, 16 / 9, 0, 0);
      v.style.objectFit = "fill"; v.style.transformOrigin = "0 0";
      v.style.transform = "scale(" + 1 / (r[2] - r[0]) + "," + 1 / (r[3] - r[1]) + ") translate(" + -r[0] * 100 + "%," + -r[1] * 100 + "%)";
    };
    v.addEventListener("loadedmetadata", fit); fit();
    on.addEventListener("click", (e) => {
      const b = on.getBoundingClientRect(), x = Math.round(((e.clientX - b.left) / b.width) * 100), y = Math.round(((e.clientY - b.top) / b.height) * 100);
      form.elements.x.value = x; form.elements.y.value = y; ring.style.left = x + "%"; ring.style.top = y + "%";
    });
    form.elements.wide.addEventListener("input", () => { ring.style.width = form.elements.wide.value + "%"; });
    form.querySelector("[data-point-time]").addEventListener("input", (e) => { v.currentTime = from + (len - 0.05) * (e.target.value / 1000); /* It comes up where the thing was pressed: a tenth of a second is as near as a hand is. */ const t = Math.round((e.target.value / 1000) * dur * 10) / 10; form.elements.after.value = t >= 0.2 ? t : ""; });
  }
})();</script>`;

export function overBlock(projectId: string, at: string, d: OverOf): string {
  const field = `min-width:0;font-family:inherit;font-size:13px;padding:7px 10px;border-radius:7px;border:1px solid ${C.hairline};background:transparent;color:${C.ink}`, press = `font-family:inherit;font-size:12.5px;font-weight:600;padding:7px 12px;border-radius:7px;border:none;background:rgba(236,236,241,0.09);color:${C.ink};cursor:pointer;white-space:nowrap`;
  const form = (does: string, inner: string, k?: number): string => `<form method="post" action="/p/${esc(projectId)}/film/shot/over" style="margin:0;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="do" value="${does}">${k === undefined ? "" : `<input type="hidden" name="k" value="${k}">`}${inner}</form>`;
  const part = (name: string, says: string, inner: string): string => `<div style="margin-top:16px"><div style="font-size:${SIZE.secondary};font-weight:600">${name}</div><div style="margin:3px 0 8px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${says}</div>${inner}</div>`;
  const row = (does: string, k: number, text: string, on?: string, behind?: boolean): string => `<div style="display:flex;gap:10px;align-items:center;margin-bottom:8px"><span data-content style="flex:1 1 auto;min-width:0;font-size:${SIZE.secondary};line-height:1.45;overflow-wrap:anywhere">${esc(text)}${on ? `<span style="color:${C.ink45}"> ${esc(`on “${on}”`)}</span>` : ""}${behind ? `<span style="color:${C.ink45}"> ${BEHIND_ROW}</span>` : ""}</span>${form(does, `<button type="submit" style="${press}">${OVER_OFF}</button>`, k)}</div>`;
  const words = d.over.words ?? [], closer = d.over.closer ?? [];
  /* The shot's own picture to press on, with a ring where the press was, and a way through it to where the thing is. */
  const pointed = (o: OverOf, p: NonNullable<OverOf["point"]>): string => {
    const marks = o.over.marks ?? [], range = "flex:1 1 120px;min-width:0;accent-color:#ECECF1", label = `display:flex;gap:10px;align-items:center;font-size:${SIZE.meta};color:${C.ink45}`;
    return `${p.seek ? `<div role="status" style="margin-bottom:8px;font-size:${SIZE.secondary};line-height:1.5">${FOLLOW_WAITS}</div>` : ""}${p.ring && marks.some((m) => m.at === "face") ? `<div role="status" style="margin-bottom:8px;font-size:${SIZE.secondary};line-height:1.5">${MARK_WAITS[p.ring]}</div>` : ""}${marks.map((m, k) => row("mark-off", k, markSays(m).replace(/^an? (\w)/, (_, c: string) => c.toUpperCase()), m.on)).join("")}${marks.length < MARKS_MOST ? `<form method="post" action="/p/${esc(projectId)}/film/shot/over" data-point style="margin:0;max-width:460px"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="x" value="50"><input type="hidden" name="y" value="45"><input type="hidden" name="after" value="">
      <div data-point-on role="img" aria-label="${MARK_FRAME}" style="position:relative;aspect-ratio:16/9;border-radius:8px;overflow:hidden;background:#000;cursor:crosshair;touch-action:manipulation"><video muted playsinline preload="metadata" src="${esc(p.src)}#t=${p.from.toFixed(2)}" data-from="${p.from}" data-dur="${p.dur.toFixed(2)}" data-len="${p.len}" data-box="${p.box.join(" ")}"${p.held ? " data-held" : ""} style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video><span data-point-ring style="position:absolute;left:50%;top:45%;width:${RING_WIDE}%;aspect-ratio:1;transform:translate(-50%,-50%);border:3px solid #FFFFFF;border-radius:50%;box-shadow:0 0 0 2px rgba(0,0,0,0.4),inset 0 0 0 2px rgba(0,0,0,0.4);pointer-events:none"></span></div>
      <label style="margin-top:10px;${label}"><span style="flex:none">${MARK_THROUGH}</span><input data-point-time type="range" min="0" max="1000" value="0" style="${range}"></label>
      <label style="margin-top:4px;${label}"><span style="flex:none">${MARK_WIDE}</span><input name="wide" type="range" min="4" max="50" value="${RING_WIDE}" style="${range}"></label>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><input name="text" maxlength="${MARK_LETTERS}" aria-label="${MARK_BESIDE}" placeholder="${MARK_BESIDE}" autocomplete="off" style="${field};flex:2 1 200px">${o.said ? `<input name="on" maxlength="${ON_LETTERS}" aria-label="${OVER_ON}" placeholder="${OVER_ON}" autocomplete="off" style="${field};flex:1 1 150px">` : ""}</div>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">${([["circle", MARK_RING], ["arrow", MARK_ARROW], ["face", MARK_FACE], ["label", MARK_LABEL], ["label-face", MARK_LABEL_FACE]] as const).map(([v, t]) => `<button type="submit" name="do" value="${v}" style="${press}">${t}</button>`).join("")}</div></form>${POINT_SCRIPT}` : ""}`;
  };
  return `<section id="over" style="margin-top:0;scroll-margin-top:96px">${d.problem ? `<div data-content role="alert" style="margin-top:8px;font-size:${SIZE.secondary}">${esc(d.problem)}</div>` : ""}
    ${part(OVER_ASK, OVER_ASK_SAYS, (d.cut ? `<div role="status" style="margin-bottom:8px;font-size:${SIZE.secondary};line-height:1.5">${CUT_WAITS[d.cut]}</div>` : "") + words.map((w, k) => row("words-off", k, w.text, w.on, w.behind)).join("") + (words.length < OVER_WORDS_MOST ? form("words", `<input name="text" required maxlength="${OVER_LETTERS}" aria-label="${OVER_ASK}" placeholder="${OVER_TEXT}" autocomplete="off" style="${field};flex:2 1 220px">${d.said ? `<input name="on" maxlength="${ON_LETTERS}" aria-label="${OVER_ON}" placeholder="${OVER_ON}" autocomplete="off" style="${field};flex:1 1 150px">` : ""}<button type="submit" style="${press}">${OVER_PUT}</button>${d.clip ? `<button type="submit" name="behind" value="1" title="${BEHIND_SAYS}" style="${press}">${BEHIND_PUT}</button><div style="flex:1 1 100%;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${BEHIND_PUT}: ${BEHIND_SAYS.charAt(0).toLowerCase()}${BEHIND_SAYS.slice(1)}</div>` : ""}`) : ""))}
    ${part(KEEP_ON, KEEP_SAYS, form(d.over.keep ? "keep-off" : "keep", `<button type="submit" style="${press}">${d.over.keep ? KEEP_OFF : KEEP_ON}</button>`))}
    ${d.said ? part(LAND_ON, LAND_SAYS, form(d.over.land ? "land-off" : "land", `<button type="submit" style="${press}">${d.over.land ? LAND_OFF : LAND_ON}</button>`)) : ""}
    ${part(TONE_ASK, TONE_ASK_SAYS, d.over.tone ? row("tone-off", 0, TONE_IS[d.over.tone.as], d.over.tone.on) : `<div style="display:flex;gap:8px;flex-wrap:wrap">${form("grey", `<button type="submit" style="${press}">${TONE_GREY}</button>`)}${form("arrives", `${d.said ? `<input name="on" maxlength="${ON_LETTERS}" aria-label="${OVER_ON}" placeholder="${OVER_ON}" autocomplete="off" style="${field};flex:0 1 220px">` : ""}<button type="submit" style="${press}">${TONE_COMES}</button>`)}</div>`)}
    ${d.clip ? part(COLOUR_ON, COLOUR_SAYS, form(d.over.colour ? "colour-off" : "colour", `<button type="submit" style="${press}">${d.over.colour ? COLOUR_OFF : COLOUR_ON}</button>`)) : ""}
    ${d.clip ? part(THEM_ASK, THEM_SAYS, d.over.them ? row("them-off", 0, THEM_IS[d.over.them.as], d.over.them.on) : form("outline", `${d.said ? `<input name="on" maxlength="${ON_LETTERS}" aria-label="${OVER_ON}" placeholder="${OVER_ON}" autocomplete="off" style="${field};flex:0 1 220px">` : ""}<button type="submit" style="${press}">${THEM_LINE}</button><button type="submit" name="as" value="lift" style="${press}">${THEM_LIFT}</button>`)) : ""}
    ${d.said && d.clip ? part(CLOSER_ASK, CLOSER_SAYS, closer.map((w, k) => row("closer-off", k, `“${w}”`)).join("") + (closer.length < CLOSER_MOST ? form("closer", `<input name="on" required maxlength="${ON_LETTERS}" aria-label="${CLOSER_ASK}" placeholder="${CLOSER_WORD}" autocomplete="off" style="${field};flex:0 1 220px"><button type="submit" style="${press}">${CLOSER_PUT}</button>`) : "")) : ""}
    ${d.point ? part(MARK_ASK, MARK_ASK_SAYS, pointed(d, d.point)) : ""}
    ${d.stutters ? part(STUTTER_ON, STUTTER_SAYS, form(d.over.stutter ? "stutter-off" : "stutter", `<button type="submit" style="${press}">${d.over.stutter ? STUTTER_OFF : STUTTER_ON}</button>`)) : ""}
    ${d.screen ? part(ZOOM_ASK, ZOOM_SAYS, form(d.screen.whole ? "whole-off" : "whole", `<button type="submit" style="${press}">${d.screen.whole ? ZOOM_ON : ZOOM_OFF}</button>`)) : ""}
    ${d.carry ? part(CARRY_ON, CARRY_SAYS, form(d.carry.on ? "carry-off" : "carry", `<button type="submit" style="${press}">${d.carry.on ? CARRY_OFF : CARRY_ON}</button>`)) : ""}
    ${d.counts ? part(COUNT_ON, `<span data-content>${esc(countHere(d.counts, Boolean(d.over.count)))}</span>`, d.over.count ? form("count-off", `<button type="submit" style="${press}">${COUNT_OFF}</button>`) : form("count", `${d.said ? `<input name="on" maxlength="${ON_LETTERS}" aria-label="${OVER_ON}" placeholder="${OVER_ON}" autocomplete="off" style="${field};flex:0 1 220px">` : ""}<label style="display:flex;gap:8px;align-items:center;font-size:${SIZE.meta};color:${C.ink45}">${COUNT_BY}<input name="k" type="number" min="1" max="999" value="1" style="${field};width:64px"></label><button type="submit" style="${press}">${COUNT_ON}</button>`)) : ""}
    ${part(SWEEP_ON, SWEEP_SAYS, form(d.over.sweep ? "sweep-off" : "sweep", `<button type="submit" style="${press}">${d.over.sweep ? SWEEP_OFF : SWEEP_ON}</button>`))}
    ${d.first ? "" : part(CROSS_ON, CROSS_ON_SAYS, d.over.cross ? `<div role="status" style="margin-bottom:8px;font-size:${SIZE.secondary};line-height:1.5">${d.crossWhy ? CROSS_WHY[d.crossWhy] : CROSS_SAYS[d.over.cross]}</div>${form("cross-off", `<button type="submit" style="${press}">${CROSS_OFF}</button>`)}` : `<div style="display:flex;gap:8px;flex-wrap:wrap">${(["whip", "eye"] as const).map((k) => form(k, `<button type="submit" style="${press}">${CROSS_PUT[k]}</button>`)).join("")}</div>`)}
    ${d.heard ? part(HOLD_ON, HOLD_SAYS, form(d.heard.linger ? "hold-off" : "hold", `<button type="submit" style="${press}">${d.heard.linger ? HOLD_OFF : HOLD_ON}</button>`)) + part(BACK_PUT, BACK_SAYS, form("back", `<input name="on" maxlength="200" aria-label="${BACK_WORDS}" placeholder="${BACK_WORDS}" autocomplete="off" style="${field};flex:1 1 260px"><button type="submit" style="${press}">${BACK_PUT}</button>`)) + (d.opens ? "" : part(COLD_PUT, COLD_SAYS, form("cold", `<input name="on" maxlength="200" aria-label="${COLD_WORDS}" placeholder="${COLD_WORDS}" autocomplete="off" style="${field};flex:1 1 260px"><button type="submit" style="${press}">${COLD_PUT}</button>`))) : ""}
  </section>`;
}
