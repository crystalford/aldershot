/**
 * SHORTS FROM THE FILM (src/film-shorts.ts, decision 175): the ones made, then
 * the exchanges that would stand by themselves, each with its words and why,
 * and last a stretch picked by hand.
 *
 * Not in the canvas. The words are the card: what a short is about is what is
 * said in it, and nobody can pick between eight of them by a time.
 */
import type { MadeShort } from "../../film-short-make.ts";
import { SHORT_LEAST_S, type SaidHere, type ShortPick } from "../../film-shorts.ts";
import { RENDER_WAIT_MS } from "../../film-live.ts";
import { fmt } from "../../rules.ts";
import { GRADE_NAME } from "../../shorts.ts";
import { playerBar } from "../player-bar.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const SHORTS_HEAD = "Shorts from the film", SHORTS_TO = "Make shorts from it", SHORTS_LINK_HEAD = "Shorts", SHORTS_LINK_SAYS = "The strongest exchanges in the film, and vertical versions of the ones you pick.",
  SHORTS_SAYS = "The exchanges that would make sense by themselves, with the reason for each. The ones you pick are made vertical, with the words underneath.",
  SHORTS_HOW = "Somebody talking fills the frame and is followed. Anything with writing, a drawing or a mark on it is shown whole. The film isn’t changed.",
  SHORTS_MADE = "Made", SHORTS_PICKS = "Exchanges worth a short", SHORTS_NONE = `Nothing in the film is somebody in a clip and an answer to them in ${SHORT_LEAST_S} seconds to a minute. You can still pick a stretch yourself.`,
  SHORT_MAKE = "Make it vertical", SHORT_AGAIN = "Make it again", SHORT_GET = "Download", SHORT_SEE = "See it in the film",
  SHORT_OWN = "Pick a stretch yourself", SHORT_FROM = "Starts with", SHORT_TILL = "Ends with", SHORT_YOU = "You", SHORT_CLIP = "In the clip",
  SHORT_LONG = "A short can be a minute and a half at most. Pick a later start or an earlier end.", SHORT_BRIEF = "That is under five seconds. Pick a later end.", SHORT_BACK = "It has to end after it starts.",
  SHORT_BUSY = "Three are being made already. Ask for this one when one of them is done.", SHORT_WAIT = "This takes a few minutes. You can leave this page.", SHORT_QUIET = "It stopped part way. Make it again.";
const WHY: Record<string, string> = { long: SHORT_LONG, brief: SHORT_BRIEF, back: SHORT_BACK, busy: SHORT_BUSY };

export interface ShortsData {
  projectId: string;
  picks: ShortPick[];
  made: MadeShort[];
  /** Every shot, for picking by hand: what it is known by, its number and its words. */
  shots: Array<{ at: string; n: number; scene: string; text: string }>;
  problem: string | null;
  /** Why nothing may be made of the film yet (src/film-hold.ts). */
  held: string | null;
  now: number;
}
const strong = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.ink};color:${C.canvas};text-decoration:none;display:inline-block`;
const quiet = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 13px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.pill};color:${C.ink};text-decoration:none;display:inline-block`;
const say = `font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}`, small = `font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}`, h2 = "margin:32px 0 0;font-size:20px;font-weight:600;letter-spacing:-0.015em";

/** Being made, and heard from lately enough to believe. */
export const shortGoing = (m: MadeShort, now: number): boolean => (m.state === "queued" || m.state === "running") && now - m.aliveAt < RENDER_WAIT_MS;

const make = (d: ShortsData, from: string, till: string, label: string, how: string): string => d.held ? "" : `<form method="post" action="/p/${esc(d.projectId)}/film/shorts" style="margin:0"><input type="hidden" name="from" value="${esc(from)}"><input type="hidden" name="till" value="${esc(till)}"><button type="submit" style="${how}">${label}</button></form>`;
/** What is said in it, by whom: the same voice twice running is one paragraph. */
export function saidLines(said: readonly SaidHere[]): Array<{ who: string; theirs: boolean; text: string }> {
  const out: Array<{ who: string; theirs: boolean; text: string }> = [];
  for (const s of said) {
    const who = s.theirs ? s.who ?? SHORT_CLIP : SHORT_YOU, last = out.at(-1);
    if (last && last.theirs === s.theirs && last.who === who) last.text += ` ${s.text}`; else out.push({ who, theirs: s.theirs, text: s.text });
  }
  return out;
}
function pick(d: ShortsData, p: ShortPick): string {
  return `<article class="short-pick" style="padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="display:flex;gap:6px 12px;align-items:baseline;flex-wrap:wrap"><span style="font-size:${SIZE.secondary};font-weight:600">${GRADE_NAME[p.grade]}</span><span data-content style="${small}">${Math.round(p.secs)} seconds, ${fmt(p.startS)} in, ${esc(p.title)}</span></div>
    <div data-content style="margin-top:4px;max-width:640px;${say}">${esc(p.reason)}</div>
    <div style="margin-top:12px;display:grid;gap:8px;max-width:640px">${saidLines(p.said).map((s) => `<div><div data-content style="${small}">${esc(s.who)}</div><div data-content style="font-size:${SIZE.body};line-height:1.55;overflow-wrap:anywhere;color:${s.theirs ? C.ink : C.ink70}">${s.theirs && !/[“”]/.test(s.text) ? `“${esc(s.text)}”` : esc(s.text)}</div></div>`).join("")}</div>
    ${p.missing ? `<div data-content style="margin-top:12px;${small}">${p.missing === 1 ? "One of its clips hasn’t" : `${p.missing} of its clips haven’t`} been fetched yet, and would be a card with the credit on it.</div>` : ""}
    <div style="margin-top:14px;display:flex;gap:10px 14px;align-items:center;flex-wrap:wrap">${make(d, p.from, p.till, SHORT_MAKE, strong)}<a href="/p/${esc(d.projectId)}/film/shot?at=${encodeURIComponent(p.from)}" style="${say};color:${C.ink70}">${SHORT_SEE}</a></div>
  </article>`;
}
function one(d: ShortsData, m: MadeShort): string {
  const src = m.key ? `/media/${esc(m.key)}` : "", going = shortGoing(m, d.now), ready = m.state === "ready" && src;
  const box = "width:100%;aspect-ratio:9/16;border-radius:8px;background:#000;display:block";
  return `<article class="short-made" style="min-width:0">
    ${ready ? `<div><video playsinline preload="metadata" src="${src}" style="${box}"></video>${playerBar(fmt(m.secs ?? 0), true)}</div>`
      : `<div${going ? ' role="status"' : ""} style="${box};background:${C.surface};display:grid;align-content:center;padding:18px;box-sizing:border-box;${say}">${going ? `<span data-content>${esc((m.stage ?? "waiting for a machine").replace(/^./, (c) => c.toUpperCase()))}, ${Math.max(0, Math.min(100, m.pct))}%.</span><span style="margin-top:6px;${small}">${SHORT_WAIT}</span>` : `<span data-content>${esc(m.state === "failed" ? m.error ?? SHORT_QUIET : SHORT_QUIET)}</span>`}</div>`}
    <div data-content style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.45;overflow-wrap:anywhere">${esc(m.line.length > 90 ? `${m.line.slice(0, 88).replace(/\s+\S*$/, "")}…` : m.line)}</div>
    <div data-content style="${small}">${m.secs ? `${m.secs} seconds, ` : ""}${esc(m.title)}</div>
    ${going ? "" : `<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">${ready ? `<a href="${src}?download=1" style="${strong}">${SHORT_GET}</a>` : ""}${make(d, m.from, m.till, SHORT_AGAIN, quiet)}</div>`}
  </article>`;
}

export function renderShorts(d: ShortsData): string {
  const going = d.made.some((m) => shortGoing(m, d.now)), seen = new Set<string>(), made = d.made.filter((m) => { const k = `${m.from}|${m.till}`; return !seen.has(k) && seen.add(k); }), left = d.picks.filter((p) => !seen.has(`${p.from}|${p.till}`));
  const field = `width:100%;min-width:0;font-family:inherit;font-size:${SIZE.secondary};padding:9px 10px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.canvas};color:${C.ink}`;
  const options = (): string => { let on = "", out = ""; for (const s of d.shots) { if (s.scene !== on) { out += `${on ? "</optgroup>" : ""}<optgroup label="${esc(s.scene)}">`; on = s.scene; } out += `<option data-content value="${esc(s.at)}">${s.n}. ${esc(s.text)}</option>`; } return out + (on ? "</optgroup>" : ""); };
  return `<div id="shorts" style="max-width:860px;margin:0 auto"${going ? ' data-going="1"' : ""}>
    <a href="/p/${esc(d.projectId)}/film/export" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to the export</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${SHORTS_HEAD}</h1>
    <p style="margin:10px 0 0;max-width:640px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${SHORTS_SAYS} ${SHORTS_HOW}</p>
    ${d.problem && WHY[d.problem] ? `<div role="alert" style="margin-top:14px;font-size:${SIZE.body}">${WHY[d.problem]}</div>` : ""}
    ${d.held ? `<div data-held data-content style="margin-top:14px;max-width:640px;${say}">${esc(d.held)}</div>` : ""}
    ${made.length ? `<h2 style="${h2}">${SHORTS_MADE}</h2><div style="margin-top:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(max(146px,22%),1fr));gap:20px 16px">${made.map((m) => one(d, m)).join("")}</div>` : ""}
    ${left.length || !made.length ? `<h2 style="${h2}">${SHORTS_PICKS}</h2>${left.length ? `<div style="margin-top:12px;display:grid;grid-template-columns:minmax(0,1fr);gap:10px">${left.map((p) => pick(d, p)).join("")}</div>` : `<div style="margin-top:8px;max-width:640px;${say}">${SHORTS_NONE}</div>`}` : ""}
    ${d.held || d.shots.length < 2 ? "" : `<details style="margin-top:28px"${d.problem && d.problem !== "busy" ? " open" : ""}><summary style="cursor:pointer;font-size:${SIZE.body};font-weight:600">${SHORT_OWN}</summary>
      <form method="post" action="/p/${esc(d.projectId)}/film/shorts" style="margin:12px 0 0;display:grid;gap:12px;max-width:640px"><input type="hidden" name="own" value="1">
        <label style="${say};display:grid;gap:5px;min-width:0">${SHORT_FROM}<select data-content name="from" style="${field}">${options()}</select></label>
        <label style="${say};display:grid;gap:5px;min-width:0">${SHORT_TILL}<select data-content name="till" style="${field}">${options()}</select></label>
        <div><button type="submit" style="${strong}">${SHORT_MAKE}</button></div>
      </form></details>`}
  </div>
<script type="module">
const box = document.getElementById("shorts"), from = box.querySelector("select[name=from]"), till = box.querySelector("select[name=till]");
/* The end follows the start, so it is never behind it. */
if (from) from.addEventListener("change", () => { if (till.selectedIndex <= from.selectedIndex) till.selectedIndex = Math.min(till.length - 1, from.selectedIndex + 3); });
const again = () => {
  if (box.dataset.going !== "1") return;
  const busy = [...document.querySelectorAll("video")].some((v) => !v.paused) || /^(SELECT|INPUT)$/.test((document.activeElement || {}).tagName || "") || document.hidden;
  if (busy) return void setTimeout(again, 6000);
  location.reload();
};
setTimeout(again, 6000);
</script>`;
}
