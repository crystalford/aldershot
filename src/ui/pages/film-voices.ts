/**
 * REAL VOICES (src/film-voices.ts): find a recording of somebody who was
 * there, hear it, and let one line of it take the place of a shot's.
 *
 * Not in the canvas, which has no archive voices. It is laid out like the
 * page an old film's shots are on (src/ui/pages/film-reel.ts): one player at
 * the top, a list under it, a press to hear each and a press to use it.
 *
 * Two things the page always says. The words are a machine's hearing of an
 * old tape, so listen before using one, and they can be put right in the
 * same press. And a recording that can't be used says so, with a link, and
 * never a button.
 */
import { C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { fmt } from "../../rules.ts";
import { closestLines, searchNow, voiceLines, voiceNow, VOICE_Q_MAX, type Voice, type VoiceLine, type VoiceSearch } from "../../film-voices.ts";
import type { Recording } from "../../voices-loc.ts";

export const VOICES_HEAD = "Recordings of people talking";
export const VOICES_SAYS = "Interviews, oral histories and speeches kept by the Library of Congress. A recording has no picture, so one sentence from it plays over what the shot shows, in place of the shot’s line.";
export const VOICE_ON = "Told by a recording";
export const VOICES_FIND = "Find a recording";
export const VOICES_ASK = "What are they talking about?";
export const VOICES_WAIT = "Asking the Library of Congress. It takes ten seconds to a minute.";
export const VOICES_NONE = "Nobody was found talking about that. Try fewer words, or a plainer one.";
export const VOICES_LISTEN = "Listen to it";
export const VOICES_LISTENING = "This copies the recording in and writes down what is said. A half-hour one takes a minute or two. You can leave this page: it carries on.";
export const VOICES_COUNTS = "Listening to one counts as reading that much footage. Using its lines after that is free.";
export const VOICES_CARE = "The Library knows of no restrictions on using these. It also says a person’s privacy can still matter, so think about whose voice it is.";
export const VOICES_CANT = "Can’t be used without permission. Its page says whose it is.";
export const VOICES_SCOUT = "Scout came across these";
export const VOICES_HAVE = "Already listened to";
export const VOICES_CLOSE = "Closest to this line";
export const VOICES_ALL = "Everything said";
export const VOICES_HEARD = "The words are a machine’s hearing of an old recording. Listen to a line before you use it.";
export const VOICES_SILENT = "Nobody was heard talking in it.";
export const VOICES_USE = "Use this line";
export const VOICES_FIX = "Fix the words or the name";
export const VOICES_WHO = "Who is talking";
export const VOICES_WHO_WHY = "This name goes on the picture and in the credits.";
export const VOICES_RUN = "The lines around this one are recordings too. Three in a row starts to repeat itself, so put something else between them.";
export const VOICES_SEARCH = "Find a line: dust, father, left home";
export const VOICES_OFF = "Take it off";
export const VOICES_WORDS = "Rewrite the words above and the recording comes off the shot.";
export const VOICES_AGAIN = "Try again";

const quiet = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:7px 12px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px ${C.ink32}`;
const strong = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.ink};color:${C.canvas}`;
const field = `font-family:inherit;font-size:16px;box-sizing:border-box;padding:9px 12px;border:none;border-radius:${RADIUS.button};background:${C.surface};color:${C.ink}`;
const say = `font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}`;
const head = (t: string): string => `<div style="font-size:${SIZE.body};font-weight:600">${t}</div>`;

export interface VoicesPageData {
  projectId: string;
  at: string;
  /** The shot's words now, and what it shows. */
  line: string;
  shows: string;
  q: string;
  search: VoiceSearch | null;
  scout: Recording[];
  voices: Voice[];
  /** The recording that is open. */
  open: Voice | null;
  step: string | null;
  why: string | null;
  /** A recording here would make three in a row. */
  runs: boolean;
  /** The lines already in the film, as "recording:from". */
  used: ReadonlySet<string>;
  now?: number;
}

const from = (r: Pick<Recording, "who" | "made" | "place">): string => [r.who, r.made, r.place].filter(Boolean).join(" · ");

function card(d: VoicesPageData, r: Recording): string {
  const have = d.voices.find((v) => v.itemId === r.id);
  return `<div style="padding:13px 14px;border-radius:${RADIUS.card};background:${C.surface};display:flex;gap:10px 16px;align-items:flex-start;flex-wrap:wrap">
    <div style="flex:1 1 260px;min-width:0">
      <a data-content href="${esc(r.url)}" rel="noreferrer" style="font-size:${SIZE.body};font-weight:600;line-height:1.4;color:${C.ink};text-decoration:none">${esc(r.title)}</a>
      ${from(r) ? `<div data-content style="margin-top:3px;font-size:${SIZE.meta};color:${C.ink45}">${esc(from(r))}</div>` : ""}
      ${r.about ? `<div data-content style="margin-top:6px;${say}">${esc(r.about)}</div>` : ""}
    </div>
    ${
      !r.free
        ? `<div style="flex:0 1 190px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${VOICES_CANT}</div>`
        : have
          ? `<a href="/p/${esc(d.projectId)}/film/voices?at=${encodeURIComponent(d.at)}&v=${esc(have.id)}" style="${quiet};text-decoration:none">Open it</a>`
          : `<form method="post" action="/p/${esc(d.projectId)}/film/voices/listen" style="margin:0"><input type="hidden" name="at" value="${esc(d.at)}"><input type="hidden" name="item" value="${esc(r.id)}"><input type="hidden" name="title" value="${esc(r.title)}"><button type="submit" style="${strong}">${VOICES_LISTEN}</button></form>`
    }
  </div>`;
}

function lineCard(d: VoicesPageData, v: Voice, l: VoiceLine, find: boolean): string {
  const on = d.used.has(`${v.id}:${l.from}`);
  return `<div${find ? ` class="voice-line" data-find="${esc(l.text.toLowerCase())}"` : ""} style="padding:12px 14px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="display:flex;gap:12px;align-items:flex-start">
      <button type="button" class="voice-play" data-from="${Math.max(0, l.s - 0.25).toFixed(2)}" data-to="${(l.e + 0.35).toFixed(2)}" aria-label="Hear it" style="flex:none;width:34px;height:34px;border-radius:50%;border:none;cursor:pointer;background:${C.pill};color:${C.ink};font-size:12px;padding:0 0 0 2px">▶</button>
      <div style="flex:1;min-width:0">
        <div data-content style="font-size:${SIZE.body};line-height:1.5;color:${C.ink}">${esc(l.text)}</div>
        <div data-content style="margin-top:3px;font-family:${FONT.mono};font-size:${SIZE.meta};color:${C.ink45}">${fmt(Math.floor(l.s))} · ${Math.max(1, Math.round(l.e - l.s))}s</div>
      </div>
    </div>
    <form method="post" action="/p/${esc(d.projectId)}/film/voices/use" class="voice-use" style="margin:10px 0 0 46px;display:flex;gap:10px 14px;align-items:flex-start;flex-wrap:wrap">
      <input type="hidden" name="at" value="${esc(d.at)}"><input type="hidden" name="v" value="${esc(v.id)}"><input type="hidden" name="from" value="${l.from}">
      ${on ? `<span style="font-size:${SIZE.secondary};color:${C.ink45};padding:7px 0">In your video</span>` : ""}
      <button type="submit" style="${quiet}">${VOICES_USE}</button>
      <details style="flex:1 1 200px;min-width:0"><summary style="cursor:pointer;font-size:${SIZE.secondary};color:${C.ink70};padding:7px 0">${VOICES_FIX}</summary>
        <textarea data-content name="says" rows="3" maxlength="600" aria-label="The words" style="${field};display:block;width:100%;margin-top:6px;line-height:1.5;resize:vertical">${esc(l.text)}</textarea>
        <input data-content name="who" maxlength="80" value="${esc(v.who ?? "")}" placeholder="${VOICES_WHO}" aria-label="${VOICES_WHO}" style="${field};display:block;width:100%;margin-top:6px"></details>
    </form>
  </div>`;
}

const list = (inner: string): string => `<div style="margin-top:10px;display:flex;flex-direction:column;gap:8px">${inner}</div>`;

function openVoice(d: VoicesPageData, v: Voice): string {
  const at = voiceNow(v, d.now), all = `<a href="/p/${esc(d.projectId)}/film/voices?at=${encodeURIComponent(d.at)}" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ All recordings</a>`;
  const top = `${all}<h2 data-content style="margin:10px 0 0;font-size:18px;font-weight:600;line-height:1.35">${esc(v.title)}</h2>
    <div style="margin-top:4px;font-size:${SIZE.meta};color:${C.ink45}"><span data-content>${esc([v.made, v.place].filter(Boolean).join(" · "))}</span> <a href="${esc(v.url)}" rel="noreferrer" style="color:${C.ink70}">its page at the Library of Congress</a></div>`;
  if (at.state === "working")
    return `${top}<div id="voice-wait" role="status" style="margin-top:18px;max-width:560px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface}"><div data-content style="font-size:${SIZE.body};font-weight:600">${esc(d.step ? d.step[0]!.toUpperCase() + d.step.slice(1) : "Waiting to start")}…</div><div style="margin-top:6px;${say}">${VOICES_LISTENING}</div></div>`;
  if (at.state === "failed")
    return `${top}<div role="status" data-content style="margin-top:18px;max-width:560px;${say};color:${C.ink}">${esc(at.why ?? "")}</div><form method="post" action="/p/${esc(d.projectId)}/film/voices/listen" style="margin:12px 0 0"><input type="hidden" name="at" value="${esc(d.at)}"><input type="hidden" name="item" value="${esc(v.itemId)}"><input type="hidden" name="title" value="${esc(v.title)}"><button type="submit" style="${quiet}">${VOICES_AGAIN}</button></form>`;
  const lines = voiceLines(v.words ?? []);
  if (!lines.length) return `${top}<div role="status" style="margin-top:18px;${say}">${VOICES_SILENT}</div>`;
  const near = closestLines(lines, `${d.line} ${d.shows}`);
  return `${top}
    <div style="position:sticky;top:calc(52px + var(--way-back,0px));z-index:3;margin-top:14px;padding:10px 0;background:${C.canvas}"><audio id="voice-audio" controls preload="metadata" src="/media/${esc(v.key ?? "")}" style="display:block;width:100%;max-width:560px;height:40px"></audio></div>
    <div style="max-width:620px;${say}">${VOICES_HEARD}</div>
    <form method="post" action="/p/${esc(d.projectId)}/film/voices/name" style="margin:14px 0 0;display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap"><input type="hidden" name="at" value="${esc(d.at)}"><input type="hidden" name="v" value="${esc(v.id)}">
      <label style="flex:0 1 300px;min-width:0"><span style="display:block;font-size:${SIZE.secondary};font-weight:600">${VOICES_WHO}</span><input data-content name="who" maxlength="80" value="${esc(v.who ?? "")}" style="${field};width:100%;margin-top:6px"></label>
      <button type="submit" style="${quiet};padding:10px 14px">Save</button>
      <span style="flex-basis:100%;font-size:${SIZE.meta};color:${C.ink45}">${VOICES_WHO_WHY}</span></form>
    ${near.length ? `<section style="margin-top:26px">${head(VOICES_CLOSE)}${list(near.map((l) => lineCard(d, v, l, false)).join(""))}</section>` : ""}
    <section style="margin-top:28px">${head(VOICES_ALL)}
      <input id="voice-find" type="search" aria-label="Find a line" placeholder="${VOICES_SEARCH}" style="${field};display:block;margin-top:10px;width:min(100%,340px)">
      ${list(lines.map((l) => lineCard(d, v, l, true)).join(""))}</section>`;
}

export function renderVoices(d: VoicesPageData): string {
  const s = d.search ? searchNow(d.search, d.now) : null, found = d.search?.found ?? [];
  const wrap = (inner: string): string => `<div>
    <a href="/p/${esc(d.projectId)}/film/shot?at=${encodeURIComponent(d.at)}#talk" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to the shot</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${VOICES_HEAD}</h1>
    <div style="margin-top:8px;max-width:620px;${say}">${VOICES_SAYS}</div>
    <div data-content style="margin-top:14px;padding-left:12px;box-shadow:inset 2px 0 0 ${C.ink32};font-size:${SIZE.body};line-height:1.5;color:${C.ink70}">“${esc(d.line)}”</div>
    ${d.runs ? `<div role="status" style="margin-top:12px;max-width:620px;${say};color:${C.ink}">${VOICES_RUN}</div>` : ""}
    ${d.why ? `<div role="status" data-content style="margin-top:12px;max-width:620px;${say};color:${C.ink}">${esc(d.why)}</div>` : ""}
    <div style="margin-top:22px">${inner}</div></div>`;
  if (d.open) return wrap(openVoice(d, d.open));
  const scout = d.scout.filter((r) => !found.some((f) => f.id === r.id));
  return wrap(`<form method="post" action="/p/${esc(d.projectId)}/film/voices" style="margin:0"><input type="hidden" name="at" value="${esc(d.at)}">
      <label for="voices-q" style="display:block;font-size:${SIZE.body};font-weight:600">${VOICES_ASK}</label>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><input data-content id="voices-q" name="q" maxlength="${VOICE_Q_MAX}" value="${esc(d.q)}" required style="${field};flex:1 1 240px;min-width:0"><button type="submit" style="${strong}">${VOICES_FIND}</button></div></form>
    ${s?.state === "working" ? `<div id="voice-wait" role="status" style="margin-top:14px;${say}">${VOICES_WAIT}</div>` : ""}
    ${s?.state === "failed" ? `<div role="status" data-content style="margin-top:14px;${say};color:${C.ink}">${esc(s.why ?? "")}</div>` : ""}
    ${s?.state === "none" ? `<div role="status" style="margin-top:14px;${say}">${VOICES_NONE}</div>` : ""}
    ${found.length ? `<section style="margin-top:18px"><div data-content style="${say}">For “${esc(d.search?.asked ?? "")}”</div>${list(found.map((r) => card(d, r)).join(""))}<div style="margin-top:10px;max-width:620px;font-size:${SIZE.meta};line-height:1.6;color:${C.ink45}">${VOICES_CARE} ${VOICES_COUNTS}</div></section>` : ""}
    ${d.voices.length ? `<section style="margin-top:28px">${head(VOICES_HAVE)}${list(d.voices.map((v) => {
      const now = voiceNow(v, d.now);
      return `<a href="/p/${esc(d.projectId)}/film/voices?at=${encodeURIComponent(d.at)}&v=${esc(v.id)}" style="display:flex;gap:12px;justify-content:space-between;padding:11px 14px;border-radius:${RADIUS.card};background:${C.surface};text-decoration:none;color:${C.ink};font-size:${SIZE.secondary}"><span data-content style="min-width:0">${esc([v.who, v.title].filter(Boolean).join(" · "))}</span><span style="flex:none;color:${C.ink45}">${now.state === "working" ? "Listening…" : now.state === "failed" ? "It stopped" : now.state === "none" ? "Nobody heard" : `<span data-content>${v.made ?? "Open it"}</span>`}</span></a>`;
    }).join(""))}</section>` : ""}
    ${scout.length ? `<section style="margin-top:28px">${head(VOICES_SCOUT)}${list(scout.map((r) => card(d, r)).join(""))}</section>` : ""}`);
}

/** On a shot's page: whose recording tells it, or the way to find one. */
export function voiceBlock(projectId: string, at: string, on: { who: string; sub: string; url: string; src: string } | null): string {
  /* Only when one is on the shot: finding one is the libraries' search, like any other find (decision 66). */
  if (!on) return "";
  const go = `<a href="/p/${esc(projectId)}/film/voices?at=${encodeURIComponent(at)}" style="${quiet};display:inline-block;text-decoration:none">Choose another line</a>`;
  return `<div id="voice" style="margin-top:22px;scroll-margin-top:calc(96px + var(--way-back,0px))"><div style="font-size:13px;font-weight:600">${VOICE_ON}</div>
    ${
      on
        ? `<div style="margin-top:8px;padding:12px 14px;border-radius:${RADIUS.card};background:${C.surface}"><div style="font-size:${SIZE.body}"><span data-content>${esc(on.who)}</span></div><div style="margin-top:2px;font-size:${SIZE.meta};color:${C.ink45}"><span data-content>${esc(on.sub)}</span> · <a href="${esc(on.url)}" rel="noreferrer" style="color:${C.ink70}">its page at the Library of Congress</a></div>
            <audio controls preload="metadata" src="${esc(on.src)}" style="display:block;width:100%;max-width:460px;height:38px;margin-top:10px"></audio>
            <div style="margin-top:8px;font-size:${SIZE.meta};color:${C.ink45}">${VOICES_WORDS}</div>
            <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">${go}<form method="post" action="/p/${esc(projectId)}/film/voices/off" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><button type="submit" style="${quiet}">${VOICES_OFF}</button></form></div></div>`
        : ""
    }</div>`;
}

/**
 * PEOPLE TALKING, as one group of a shot's library search (src/libraries.ts):
 * what the Library of Congress has on the words searched for. It answers
 * slowly, so the group says it is being asked and the page looks again by
 * itself (src/ui/client.ts). A card is a picture where the Library has one
 * and the year where it hasn't; one that can be used opens to its words, and
 * one that can't says so and links to its page.
 */
export const TALK_HEAD = "People talking, from the Library of Congress";
export const TALK_SAYS = "Interviews, oral histories and speeches. Open one to read what is said and hear it. One sentence of it can then play over this shot, in place of its line.";
export const TALK_OPEN = "Open it";
export const TALK_NEEDS = "Needs permission";
export function talkGroup(projectId: string, at: string, q: string, search: VoiceSearch | null, voices: readonly Voice[], now = Date.now()): string {
  if (!search) return "";
  const s = searchNow(search, now), found = search.found ?? [];
  const wrap = (inner: string): string => `<div id="talk" style="margin-top:18px;scroll-margin-top:calc(96px + var(--way-back,0px))"><div style="font-size:13px;font-weight:600">${TALK_HEAD}</div>${inner}</div>`;
  if (s.state === "working") return wrap(`<div id="talk-wait" role="status" data-src="/p/${esc(projectId)}/film/voices?at=${encodeURIComponent(at)}&q=${encodeURIComponent(q)}" style="margin-top:6px;${say}">${VOICES_WAIT}</div>`);
  if (s.state === "failed") return wrap(`<div role="status" data-content style="margin-top:6px;${say};color:${C.ink}">${esc(s.why ?? "")}</div>`);
  if (!found.length) return wrap(`<div style="margin-top:6px;font-size:${SIZE.secondary};color:${C.ink45}">${VOICES_NONE}</div>`);
  const cards = found
    .map((r) => {
      const have = voices.find((v) => v.itemId === r.id);
      const tile = r.thumb
        ? `<img alt="" referrerpolicy="no-referrer" loading="lazy" src="${esc(r.thumb)}" style="display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:6px;background:#000">`
        : `<div aria-hidden="true" style="display:flex;flex-direction:column;justify-content:flex-end;min-height:64px;padding:10px;border-radius:6px;background:${C.pill}"><span data-content style="font-size:22px;font-weight:600;letter-spacing:-0.02em;color:${C.ink70}">${esc(r.made ?? "")}</span><span style="font-size:${SIZE.meta};color:${C.ink45}">Sound only</span></div>`;
      const press = !r.free
        ? `<span style="margin-top:auto;padding:7px 0;font-size:${SIZE.meta};color:${C.ink45}">${TALK_NEEDS}</span>`
        : have
          ? `<a href="/p/${esc(projectId)}/film/voices?at=${encodeURIComponent(at)}&v=${esc(have.id)}" style="${quiet};margin-top:auto;text-align:center;text-decoration:none">${TALK_OPEN}</a>`
          : `<form method="post" action="/p/${esc(projectId)}/film/voices/listen" style="margin:auto 0 0;display:flex"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="item" value="${esc(r.id)}"><input type="hidden" name="title" value="${esc(r.title)}"><button type="submit" style="${quiet};flex:1">${TALK_OPEN}</button></form>`;
      return `<div style="display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:8px;background:${C.surface}">${tile}
        <a data-content href="${esc(r.url)}" rel="noreferrer" style="font-size:${SIZE.meta};line-height:1.4;color:${C.ink70};text-decoration:none;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(r.title)}</a>
        ${r.who || r.place ? `<span data-content style="font-size:${SIZE.meta};color:${C.ink45}">${esc([r.who, r.place].filter(Boolean).join(" · "))}</span>` : ""}
        ${press}</div>`;
    })
    .join("");
  return wrap(`<div style="margin-top:6px;max-width:620px;${say}">${TALK_SAYS}</div>
    <div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px">${cards}</div>
    <div style="margin-top:8px;max-width:620px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${VOICES_CARE} ${VOICES_COUNTS}</div>`);
}
