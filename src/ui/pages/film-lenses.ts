/**
 * THE TO DO AND SCRIPT LENSES — the film page's middle column, two more ways
 * (design/canvas Studio.dc.html; doc 22, "What is left", 3). The
 * conversation and the player stay beside them, as in the canvas.
 *
 * TO DO is everything left as one list (src/film-todo.ts): each thing with
 * its time, what it is, where, and the one thing to press — which goes where
 * the film page's own buttons go: the booth at that line, the walk-through or
 * Fill for that scene. The time plays the film from there.
 *
 * SCRIPT is the whole film as words (decision 70, the second of the three
 * views the owner was shown): every line in order, by act and scene, large,
 * with the picture it is said over small in the margin and a bar down the
 * lines that picture covers. The cards are the Storyboard's own
 * (src/ui/pages/film-board.ts) laid out words first, so a line, its strip,
 * its Record and a missing picture are the same thing in both; a press on a
 * line plays the film from there, and its Edit opens its shot.
 *
 * No script of their own: the times are the player's `data-play-from` links.
 */
import { STRAIGHT } from "./film-straight.ts";
import { HEAR_TITLE } from "./film-hear.ts";
import { READ_TITLE } from "./film-voiced.ts";
import type { OnItsWay } from "../../home-arriving.ts";
import type { MaybeClaim } from "../../film-claim-looks.ts";
import type { Milestone, SitItem, SittingView } from "../../film-sitting.ts";
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { ComputedFilm } from "../../film-plan.ts";
import { moreSays, READ_THEM, searchNews, scriptRec, todo, todoStat, type TodoGroup } from "../../film-todo.ts";
import { fmt } from "../../rules.ts";
import { claimStat, receiptSays, STANDING_SAYS, type Claim } from "../../film-claims.ts";
import { shortLine, type ArgCheck } from "../../film-argument.ts";
import { DOUBT_MAX, doubtRows, doubtStat, STANDS, STANDS_ASKS, STANDS_SAYS, type Doubt, type DoubtRow } from "../../film-doubts.ts";
import { searchSays, SEND_SCOUT, SEND_SCOUT_AGAIN, type ClaimSearch } from "../../claim-scout.ts";
import type { ScriptCheck } from "../../film-lints.ts";
import { KIND_SAYS, READ_PRESS, READ_WHAT, unreadSays } from "../../film-claim-read.ts";
import { reviewSays, SITTING_LINES, type Review, type ReviewLine } from "../../film-review.ts";
import type { PlayShot } from "../../film-player.ts";
import { card, cardsOf, type Findable } from "./film-board.ts";

const at = (r: { section: string; i: number }) => encodeURIComponent(`${r.section}:${r.i}`);
/** A time that plays the film from there (src/ui/pages/film-player.ts). */
const playFrom = (projectId: string, lens: string, s: number) =>
  `<a data-play-from="${s}" href="/p/${esc(projectId)}/film?lens=${lens}&amp;play=${s}#now" title="Play from here" style="flex:none;width:44px;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45};text-decoration:none"><span data-content>${fmt(Math.floor(s))}</span></a>`;

/** Where an item's button goes: the same places the film page's buttons go. */
function actHref(projectId: string, g: TodoGroup, ref: { section: string; i: number }): string {
  const p = `/p/${esc(projectId)}/film`;
  if (g.kind === "record") return `${p}/booth?line=${at(ref)}`;
  if (g.kind === "fill") return `${p}/fill?scene=${encodeURIComponent(ref.section)}`;
  if (g.kind === "claim") return `${p}/shot?at=${at(ref)}#claim`;
  if (g.kind === "looking") return `${p}/shot?at=${at(ref)}#link`;
  if (g.kind === "fits") return `${p}/shot?at=${at(ref)}#footage`;
  if (g.kind === "film") return `${p}/shot?at=${at(ref)}#clip`;
  return `${p}/look?scene=${encodeURIComponent(ref.section)}`;
}

const GROUP_COLOR: Record<TodoGroup["kind"], string> = { fits: ACCENT.green, record: ACCENT.red, check: ACCENT.cyan, fill: C.ink, approve: C.ink, looking: ACCENT.cyan, drawing: C.ink, film: C.ink, claim: C.ink };

/** Where a sitting's item goes when its button is pressed: the same places the rest of To do's go. */
function sitHref(projectId: string, it: SitItem): string {
  const p = `/p/${esc(projectId)}/film`;
  if (it.kind === "record") return `${p}/booth?line=${at(it.ref)}`;
  if (it.kind === "fill") return `${p}/fill?scene=${encodeURIComponent(it.ref.section)}`;
  if (it.kind === "claim") return `${p}/shot?at=${at(it.ref)}#claim`;
  return `${p}/look?scene=${encodeURIComponent(it.ref.section)}`;
}
const SIT_ACT: Record<SitItem["kind"], string> = { record: "Record", fill: "Fill it", check: "Check it", approve: "Approve", claim: "Back it", watch: "Watch it" };

/** The canvas's milestones: four cards, what the film can do so far, counted in things. */
function milesBlock(projectId: string, ms: Milestone[]): string {
  return `<div style="margin-top:20px;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">${ms
    .map((m) => {
      const next = m.state === "Next";
      return `<div style="padding:12px 13px;border-radius:10px;background:${next ? "rgba(111,140,255,0.07)" : "#141418"};box-shadow:${next ? "inset 0 0 0 1px rgba(111,140,255,0.35)" : "none"}">
        <div style="display:flex;gap:8px;align-items:center"><span style="flex:none;width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;background:${m.done ? ACCENT.green : "transparent"};color:#0E0E11;box-shadow:${m.done ? "none" : next ? "inset 0 0 0 2px #6F8CFF" : "inset 0 0 0 1.5px rgba(236,236,241,0.25)"}">${m.done ? "✓" : ""}</span><span style="font-size:11px;font-weight:600;color:${m.done ? ACCENT.green : next ? "#6F8CFF" : "rgba(236,236,241,0.4)"}">${m.state}</span></div>
        <div style="margin-top:8px;font-size:13.5px;font-weight:600;line-height:1.3;color:${m.done || next ? C.ink : "rgba(236,236,241,0.6)"}">${m.name}</div>
        <div data-content style="margin-top:4px;font-size:12px;line-height:1.45;color:rgba(236,236,241,0.6)">${esc(m.count)}</div>
        ${m.go ? `<a href="/p/${esc(projectId)}/film/booth" style="margin-top:9px;display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;padding:5px 10px;border-radius:6px;background:rgba(239,91,79,0.14);color:#F6A79F;text-decoration:none">${m.go.label}</a>` : ""}
      </div>`;
    })
    .join("")}</div>`;
}

/** Today's sitting: the plan, each thing ticked off as it's done, the next one with its button. */
function sitBlock(projectId: string, v: SittingView): string {
  const rows = v.items
    .map(
      (it) => `<div style="display:flex;gap:12px;align-items:center;padding:8px 10px;margin:0 -10px;border-radius:9px;background:${it.current ? "rgba(111,140,255,0.08)" : "transparent"};flex-wrap:wrap">
        <span style="flex:none;width:20px;height:20px;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;background:${it.done ? ACCENT.green : "transparent"};color:#0E0E11;box-shadow:${it.done ? "none" : it.current ? "inset 0 0 0 2px #6F8CFF" : "inset 0 0 0 1.5px rgba(236,236,241,0.2)"}">${it.done ? "✓" : ""}</span>
        <div style="flex:1 1 220px;min-width:0"><a href="/p/${esc(projectId)}/film/shot?at=${at(it.ref)}" data-content style="font-size:13.5px;font-weight:${it.current ? 600 : 400};color:${it.done ? "rgba(236,236,241,0.45)" : it.current ? C.ink : "rgba(236,236,241,0.7)"};text-decoration:none">${esc(it.label)}</a><span data-content style="margin-left:8px;font-size:12px;color:rgba(236,236,241,0.6)">${esc(it.where)}</span></div>
        <span style="flex:none;font-size:12px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.5)">${it.m} min</span>
        ${
          !it.current
            ? ""
            : it.kind === "watch"
              ? /* Watching it through is kept as it's pressed (film_watched), then the scene plays in the film's player. */
                `<form method="post" action="/p/${esc(projectId)}/film/scenes/watched" style="margin:0;flex:none"><input type="hidden" name="scene" value="${esc(it.ref.section)}">${it.all ? `<input type="hidden" name="all" value="1">` : ""}<button type="submit" style="font:inherit;font-size:12.5px;font-weight:600;padding:7px 14px;border-radius:7px;border:0;background:#6F8CFF;color:#FFFFFF;cursor:pointer;white-space:nowrap">${SIT_ACT.watch}</button></form>`
              : `<a href="${sitHref(projectId, it)}" style="flex:none;font-size:12.5px;font-weight:600;padding:7px 14px;border-radius:7px;background:${it.kind === "record" ? ACCENT.red : "#6F8CFF"};color:#FFFFFF;text-decoration:none;white-space:nowrap">${SIT_ACT[it.kind]}</a>`
        }
      </div>`,
    )
    .join("");
  return `<div style="margin-top:22px;padding:18px 18px 14px;border-radius:14px;background:#17171C">
    <div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap">
      <span style="font-size:16px;font-weight:600;letter-spacing:-0.01em">Today’s sitting</span>
      ${v.items.length ? `<span data-content style="font-size:12.5px;color:rgba(236,236,241,0.6)">about ${v.minutes} minutes · ${v.doneN} of ${v.items.length} done</span>` : ""}
      <form method="post" action="/p/${esc(projectId)}/film/sitting" style="margin:0 0 0 auto"><button type="submit" style="font-family:inherit;font-size:12px;color:rgba(236,236,241,0.6);background:none;border:none;padding:0;cursor:pointer">${v.doneLine ? "Plan the next one" : "Plan a different one"}</button></form>
    </div>
    <div data-content style="margin-top:4px;font-size:13px;line-height:1.5;color:rgba(236,236,241,0.6)">${esc(v.plan)}</div>
    ${rows ? `<div style="margin-top:12px;display:flex;flex-direction:column;gap:2px">${rows}</div>` : ""}
    ${v.doneLine ? `<div data-content style="margin-top:12px;font-size:13.5px;line-height:1.5;color:${ACCENT.green}">${esc(v.doneLine)}</div>` : ""}
  </div>`;
}

export function todoLens(
  projectId: string,
  film: ComputedFilm,
  busy: ReadonlySet<string>,
  unbacked: ReadonlySet<string> = new Set(),
  top?: { miles: Milestone[]; sitting: SittingView | null },
  fits: ReadonlyMap<string, { id?: string; quote: string; source_title: string; start_ms: number; more?: number }> = new Map(),
  fresh: ReadonlySet<string> = new Set(),
  maybes: MaybeClaim[] = [],
  searches: ReadonlyMap<string, ClaimSearch> = new Map(),
  /** While the film checks its facts: how many lines haven't been read for claims in plain words, and what the last press said (src/film-claim-read.ts). */
  reading: ClaimReading | null = null,
): string {
  const groups = todo(film, busy, unbacked, fits, fresh, searches);
  const news = searchNews(unbacked, searches);
  const body = groups.length
    ? groups
        .map(
          (g) => `<div style="margin-top:24px">
        <div style="display:flex;gap:8px;align-items:baseline;flex-wrap:wrap">
          <span style="font-size:13px;font-weight:600;color:${GROUP_COLOR[g.kind]}">${g.name}</span>
          <span data-content style="font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45}">${g.items.length}</span>
        </div>
        <div style="margin-top:3px;font-size:12px;line-height:1.5;color:${C.ink45}">${g.why}</div>
        <div style="margin-top:8px;display:flex;flex-direction:column">${g.items
          .map(
            (it) => `<div style="display:flex;gap:12px;align-items:baseline;padding:9px 0;border-top:1px solid ${C.hairline}">
            ${playFrom(projectId, "todo", it.startS)}
            <span style="flex:1;min-width:0">
              <a href="/p/${esc(projectId)}/film/shot?at=${at(it.ref)}" data-content style="display:block;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink};text-decoration:none;text-wrap:pretty">${esc(it.text)}</a>
              <span data-content style="display:block;margin-top:2px;font-size:${SIZE.meta};color:${C.ink45}">${esc(it.where)}</span>
              ${it.search ? `<span data-content data-search style="display:block;margin-top:4px;font-size:${SIZE.meta};line-height:1.5;color:${it.read ? ACCENT.cyan : C.ink70}">${esc(it.search)}</span>` : ""}
              ${it.fit ? `<span style="display:block;margin-top:4px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink70};text-wrap:pretty">${it.fresh ? `<span style="font-weight:600;color:${ACCENT.green}">New</span> ` : ""}<span data-content>${esc(it.fit)}</span>${it.more ? ` <span style="color:${C.ink45};white-space:nowrap">${moreSays(it.more)}</span>` : ""}</span>` : ""}
            </span>
            ${it.fitId ? `<form method="post" action="/p/${esc(projectId)}/film/fit/no" style="flex:none;margin:0"><input type="hidden" name="at" value="${esc(`${it.ref.section}:${it.ref.i}`)}"><input type="hidden" name="clip" value="${esc(it.fitId)}"><button type="submit" title="This moment isn’t this shot. Don’t offer it here again." style="font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:5px 9px;border-radius:${RADIUS.button};border:none;background:transparent;color:${C.ink45};cursor:pointer">Not this</button></form>` : ""}
            ${g.action ? `<a href="${actHref(projectId, g, it.ref)}" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:5px 11px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${it.read ? READ_THEM : g.action}</a>` : ""}
          </div>`,
          )
          .join("")}</div>
      </div>`,
        )
        .join("")
    : `<div style="margin-top:24px;font-size:14px;color:${ACCENT.green}">Nothing is waiting on you.</div>`;
  return `<div style="margin-top:22px;font-size:22px;font-weight:600;letter-spacing:-0.02em">To do</div>
    <div data-content style="margin-top:6px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${esc(todoStat(film, groups, busy, unbacked))}</div>
    ${
      /* What Scout brought back for the film's claims, wherever their shots sit in the list (src/film-todo.ts, searchNews). */
      news ? `<a data-search-news href="/p/${esc(projectId)}/film?lens=argument" style="display:block;margin-top:10px;padding:10px 13px;border-radius:9px;background:#141418;font-size:12.5px;line-height:1.5;color:${news.read ? C.ink : C.ink70};text-decoration:none"><span data-content>${esc(news.says)}</span> <span style="font-weight:600;color:${C.ink}">${news.read ? "Read them on Argument" : "See them on Argument"}</span></a>` : ""
    }
    ${top ? `${milesBlock(projectId, top.miles)}${top.sitting ? sitBlock(projectId, top.sitting) : ""}<div style="margin-top:30px;font-size:15px;font-weight:600">Everything else</div>` : ""}
    ${body}
    ${maybeBlock(projectId, maybes, reading)}`;
}

/** What the suggestions are, said over them. */
export const MAYBE_NAME = "Might be claims";
/** The same, once a reading of the script has put lines of its own on the list. */
export const MAYBE_WHY_READ = "Lines nobody has marked: ones with a year, a figure, a “first” or someone’s words in them, and ones a reading of the script pointed at. Mark the ones that claim something, so the video can show what backs them.";
const READ_REASONS: ReadonlySet<string> = new Set(Object.values(KIND_SAYS));
/** Under the name when no line is listed and some are unread. */
export const MAYBE_NONE = "No unmarked line has a year, a figure, a “first” or someone’s words in it.";
export const MAYBE_WHY = "Lines with a year, a figure, a “first” or someone’s words in them, which nobody has marked. Mark the ones that claim something, so the video can show what backs them.";

/**
 * Lines that look like claims (src/film-claim-looks.ts), under everything
 * that is waiting: suggestions, so they are not counted among the things
 * between the person and the film. Each says why it is here, goes to the
 * shot's claim box, and can be told it isn't one.
 */
export interface ClaimReading {
  unread: number;
  /** What the press just made said, and whether it was a problem. */
  done: { says: string; problem: boolean } | null;
}

function maybeBlock(projectId: string, maybes: MaybeClaim[], reading: ClaimReading | null = null): string {
  /* The reading: what the last press said, and the lines still unread with the press that reads them. */
  const read = reading && (reading.unread || reading.done)
    ? `<div id="claims-read" style="margin-top:14px;padding-top:12px;border-top:1px solid ${C.hairline};max-width:620px">
      ${reading.done ? `<div role="status" data-content style="font-size:${SIZE.secondary};line-height:1.5;color:${reading.done.problem ? C.ink : C.ink70}">${esc(reading.done.says)}</div>` : ""}
      ${
        reading.unread
          ? `<div style="${reading.done ? "margin-top:10px;" : ""}font-size:12.5px;line-height:1.5;color:${C.ink45}"><span data-content>${esc(unreadSays(reading.unread))}</span> ${READ_WHAT}</div>
        <form method="post" action="/p/${esc(projectId)}/film/claims/read" style="margin:10px 0 0"><button type="submit" style="font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:6px 12px;border-radius:${RADIUS.button};border:none;background:${C.pill};color:${C.ink};cursor:pointer">${READ_PRESS}</button></form>`
          : ""
      }
    </div>`
    : "";
  if (!maybes.length && !read) return "";
  if (!maybes.length)
    return `<div id="maybe" style="margin-top:30px;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:14px;font-weight:600;color:${C.ink70}">${MAYBE_NAME}</div>
    <div style="margin-top:3px;max-width:620px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${MAYBE_NONE}</div>
    ${read}
  </div>`;
  return `<div id="maybe" style="margin-top:30px;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="display:flex;gap:8px;align-items:baseline">
      <span style="font-size:14px;font-weight:600;color:${C.ink70}">${MAYBE_NAME}</span>
      <span data-content style="font-size:${SIZE.meta};color:${C.ink45}">${maybes.length}</span>
    </div>
    <div style="margin-top:3px;max-width:620px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${maybes.some((m) => READ_REASONS.has(m.why)) ? MAYBE_WHY_READ : MAYBE_WHY}</div>
    <div style="margin-top:8px">${maybes
      .map(
        (m) => `<div style="display:flex;gap:12px;align-items:baseline;padding:9px 0;border-top:1px solid ${C.hairline}">
        <span style="flex:1;min-width:0">
          <a href="/p/${esc(projectId)}/film/shot?at=${at(m.ref)}#claim" data-content style="display:block;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink};text-decoration:none;text-wrap:pretty">“${esc(m.line)}”</a>
          <span data-content style="display:block;margin-top:2px;font-size:${SIZE.meta};color:${C.ink45}">${esc(m.scene)} · ${esc(m.why)}</span>
        </span>
        <form method="post" action="/p/${esc(projectId)}/film/claim/no" style="flex:none;margin:0"><input type="hidden" name="at" value="${esc(`${m.ref.section}:${m.ref.i}`)}"><button type="submit" style="font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:5px 9px;border-radius:${RADIUS.button};border:none;background:transparent;color:${C.ink45};cursor:pointer">Not a claim</button></form>
        <a href="/p/${esc(projectId)}/film/shot?at=${at(m.ref)}#claim" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:5px 11px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">Mark it</a>
      </div>`,
      )
      .join("")}</div>
    ${read}
  </div>`;
}

/**
 * THE ARGUMENT — what the film stands on (the canvas's Argument lens; on the
 * bar only while the film checks its facts). Every line marked as a claim,
 * in film order, with what backs it: the words, where they are, and who
 * checked them — or that nothing backs it yet, which is said as plainly as
 * the rest (invariant 4).
 */
/** A standing's colour: green for the thing itself, red for somebody's say-so, quiet for a report. The canvas's three. */
export const STANDING_INK = { confirmed: ACCENT.green, secondary: C.ink70, attributed: ACCENT.red } as const;

/** A check's dot: green for nothing to do, Scout's cyan for worth a look, red for more than the film can carry. The canvas's three. */
const CHECK_DOT = { ok: ACCENT.green, look: ACCENT.cyan, stop: ACCENT.red } as const;

/** The film laid against its claims (src/film-argument.ts): each check a name, a sentence, and the rows it is about. */
function checksBlock(projectId: string, checks: Array<ArgCheck | ScriptCheck>, lens: "argument" | "script" = "argument"): string {
  if (!checks.length) return "";
  return `<div class="arg-checks" style="margin-top:16px;display:flex;flex-direction:column;gap:8px">${checks
    .map(
      (ck) => `<div data-check="${ck.kind}" data-state="${ck.state}" style="padding:12px 14px;border-radius:10px;background:#141418">
        <div style="display:flex;gap:8px;align-items:center"><span style="flex:none;width:7px;height:7px;border-radius:50%;background:${CHECK_DOT[ck.state]}"></span><span style="font-size:13px;font-weight:600">${ck.name}</span>${ck.items.length ? `<span data-content style="font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45}">${ck.items.length}</span>` : ""}</div>
        <div data-content style="margin-top:3px;padding-left:15px;font-size:12.5px;line-height:1.5;color:${C.ink70};text-wrap:pretty">${esc(ck.text)}</div>
        ${
          ck.items.length
            ? `<div style="margin-top:8px;padding-left:15px;display:flex;flex-direction:column;gap:2px">${ck.items
                .map(
                  (it) =>
                    `<div style="display:flex;gap:10px;align-items:baseline">${playFrom(projectId, lens, it.startS)}<a data-content href="/p/${esc(projectId)}/film/shot?at=${at(it.ref)}${lens === "argument" ? "#claim" : ""}" style="flex:1;min-width:0;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink};text-decoration:none">${esc(it.label)}</a>${it.note ? `<span data-content data-note style="flex:none;font-size:${SIZE.meta};color:${C.ink45};white-space:nowrap">${esc(it.note)}</span>` : ""}</div>`,
                )
                .join("")}</div>`
            : ""
        }
      </div>`,
    )
    .join("")}</div>`;
}

/** How a doubt stands, in the canvas's inks: the doubt that holds is the loud one. */
const STANDS_INK = { holds: C.ink, turns: C.ink45, open: C.ink70 } as const;

const DOUBT_FIELD = `display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:8px 10px;border-radius:7px;border:none;background:${C.canvas};color:${C.ink};font:inherit;font-size:13px;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.08)`;
const DOUBT_SMALL = `display:block;margin-top:12px;font-size:12px;color:${C.ink45}`;
const DOUBT_BTN = `font-family:inherit;font-size:12.5px;font-weight:600;padding:6px 13px;border-radius:7px;border:none;cursor:pointer`;

/** The form a doubt is written or changed in. `d` null: a new one. Ids are per form, so every label finds its own field. */
function doubtForm(projectId: string, claims: Claim[], d: Doubt | null): string {
  const k = d ? esc(d.id) : "new";
  const named = new Set(d?.claims ?? []);
  return `<form method="post" action="/p/${esc(projectId)}/film/doubt" style="margin:0">
    ${d ? `<input type="hidden" name="id" value="${esc(d.id)}">` : ""}
    <label for="doubt-text-${k}" style="${DOUBT_SMALL};margin-top:0">The doubt, as someone who doesn’t believe the video would say it</label>
    <input id="doubt-text-${k}" name="text" type="text" required maxlength="${DOUBT_MAX}" value="${esc(d?.text ?? "")}" style="${DOUBT_FIELD}">
    <label for="doubt-stands-${k}" style="${DOUBT_SMALL}">How it stands</label>
    <select id="doubt-stands-${k}" name="stands" required style="${DOUBT_FIELD}">
      ${d ? "" : `<option value="" selected>Choose one</option>`}
      ${STANDS.map((s) => `<option value="${s}"${d?.stands === s ? " selected" : ""}>${STANDS_ASKS[s]}</option>`).join("")}
    </select>
    ${
      claims.length
        ? `<div style="${DOUBT_SMALL}">The claims that answer it</div>
    <div style="margin-top:5px;max-height:220px;overflow-y:auto;display:flex;flex-direction:column;gap:1px;border-radius:7px;background:${C.canvas};padding:4px 0">${
      /* The ones it names first, each group in film order: a list that opens on what is ticked. */
      [...claims.filter((c) => named.has(`${c.ref.section}:${c.ref.i}`)), ...claims.filter((c) => !named.has(`${c.ref.section}:${c.ref.i}`))]
      .map((c) => {
        const key = `${c.ref.section}:${c.ref.i}`;
        return `<label style="display:flex;gap:9px;align-items:baseline;padding:5px 10px;cursor:pointer;font-size:12.5px;line-height:1.45;color:${C.ink70}"><input type="checkbox" name="claim" value="${esc(key)}"${named.has(key) ? " checked" : ""} style="flex:none;margin:0;accent-color:${C.ink};transform:translateY(1px)"><span data-content style="min-width:0">${esc(shortLine(c.line))}</span></label>`;
      })
      .join("")}</div>`
        : ""
    }
    <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
      <button type="submit" style="${DOUBT_BTN};background:${C.ink};color:${C.canvas}">${d ? "Save the doubt" : "Add the doubt"}</button>
      ${d ? `<button type="submit" name="aside" value="1" formnovalidate style="${DOUBT_BTN};background:${C.pill};color:${C.ink70}">Set it aside</button>` : ""}
    </div>
  </form>`;
}

function doubtRow(projectId: string, claims: Claim[], r: DoubtRow): string {
  const d = r.doubt;
  return `<details data-doubt="${esc(d.id)}" data-stands="${d.stands}"${r.bare ? " data-bare" : ""} style="border-top:1px solid ${C.hairline}">
    <summary style="display:flex;gap:12px;align-items:baseline;padding:10px 2px;cursor:pointer;list-style:none;flex-wrap:wrap">
      <span data-content style="flex:1 1 240px;min-width:0;font-size:13.5px;line-height:1.45;color:${C.ink}">${esc(d.text)}</span>
      <span data-content style="flex:none;font-size:${SIZE.meta};color:${r.bare ? ACCENT.red : C.ink45}">${esc(r.says)}</span>
      <span data-stand style="flex:none;font-size:${SIZE.meta};font-weight:600;color:${STANDS_INK[d.stands]}">${STANDS_SAYS[d.stands]}</span>
    </summary>
    <div style="padding:2px 2px 16px">
      ${
        r.answers.length
          ? `<div style="margin-bottom:12px;display:flex;flex-direction:column;gap:2px">${r.answers
              .map(
                (c) =>
                  `<div style="display:flex;gap:10px;align-items:baseline">${playFrom(projectId, "argument", c.startS)}<a data-content href="/p/${esc(projectId)}/film/shot?at=${at(c.ref)}#claim" style="flex:1;min-width:0;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70};text-decoration:none">${esc(shortLine(c.line))}</a>${c.receipt ? "" : `<span data-note style="flex:none;font-size:${SIZE.meta};color:${ACCENT.red};white-space:nowrap">Nothing yet</span>`}</div>`,
              )
              .join("")}</div>`
          : ""
      }
      <div style="padding:14px;border-radius:10px;background:#141418">${doubtForm(projectId, claims, d)}</div>
    </div>
  </details>`;
}

/**
 * The doubter's patterns (src/film-doubts.ts): each doubt a row that opens
 * onto the claims that answer it and the form that changes it; then a new
 * one; then the ones set aside, each with its way back.
 */
function doubtsBlock(projectId: string, claims: Claim[], doubts: { all: Doubt[]; why: string | null }): string {
  const rows = doubtRows(doubts.all, claims);
  const aside = doubts.all.filter((d) => !d.on);
  return `<div id="doubts" style="margin-top:28px;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap"><span style="font-size:12px;font-weight:600;color:${C.ink70}">What a doubter would say</span>${rows.length ? `<span data-content style="font-size:11.5px;font-variant-numeric:tabular-nums;color:${C.ink45}">${esc(doubtStat(rows))}</span>` : ""}</div>
    <div style="margin-top:4px;font-size:12.5px;line-height:1.55;color:${C.ink45};text-wrap:pretty">Objections somebody could raise. You say which of your claims answers each one, and whether it holds.</div>
    ${doubts.why ? `<div role="alert" data-content style="margin-top:10px;font-size:12.5px;color:${ACCENT.red}">${esc(doubts.why)}</div>` : ""}
    ${rows.length ? `<div style="margin-top:10px;border-bottom:1px solid ${C.hairline}">${rows.map((r) => doubtRow(projectId, claims, r)).join("")}</div>` : ""}
    <details data-doubt-new${doubts.why ? " open" : ""} style="margin-top:12px">
      <summary style="cursor:pointer;list-style:none;display:inline-block;font-size:12.5px;font-weight:600;padding:6px 13px;border-radius:7px;background:${C.pill};color:${C.ink}">Add a doubt</summary>
      <div style="margin-top:10px;padding:14px;border-radius:10px;background:#141418">${doubtForm(projectId, claims, null)}</div>
    </details>
    ${
      aside.length
        ? `<details data-doubt-aside style="margin-top:10px"><summary style="cursor:pointer;list-style:none;font-size:12px;color:${C.ink45}"><span data-content>Set aside · ${aside.length}</span></summary>
      <div style="margin-top:6px;display:flex;flex-direction:column;gap:4px">${aside
        .map(
          (d) =>
            `<form method="post" action="/p/${esc(projectId)}/film/doubt" style="margin:0;display:flex;gap:10px;align-items:baseline"><input type="hidden" name="id" value="${esc(d.id)}"><span data-content style="flex:1;min-width:0;font-size:12.5px;color:${C.ink45}">${esc(d.text)}</span><button type="submit" name="aside" value="0" style="flex:none;font-family:inherit;font-size:12px;color:${C.ink70};background:none;border:none;padding:0;cursor:pointer;text-decoration:underline">Bring it back</button></form>`,
        )
        .join("")}</div></details>`
        : ""
    }
  </div>`;
}

export function argumentLens(projectId: string, claims: Claim[], searches: ReadonlyMap<string, ClaimSearch> = new Map(), checks: ArgCheck[] = [], doubts?: { all: Doubt[]; why: string | null }): string {
  const rows = claims
    .map((c) => {
      const r = c.receipt;
      return `<div style="padding:12px 0;border-top:1px solid ${C.hairline}">
        <div style="display:flex;gap:12px;align-items:baseline">
          ${playFrom(projectId, "argument", c.startS)}
          <span style="flex:1;min-width:0">
            <span data-content style="display:block;font-size:${SIZE.body};line-height:1.5;color:${C.ink};text-wrap:pretty">“${esc(c.line)}”</span>
            <span data-content style="display:block;margin-top:2px;font-size:${SIZE.meta};color:${C.ink45}">${esc(c.scene)}</span>
            ${
              r
                ? `<span style="display:block;margin-top:8px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}"><span data-content>“${esc(r.says)}”</span><br>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener" style="color:${C.ink};text-decoration:underline"><span data-content>${esc(r.from || r.url)}</span> &nearr;</a>` : `<span data-content style="color:${C.ink}">${esc(r.from)}</span>`}<br>${r.standing ? `<span data-standing="${r.standing}" style="font-size:${SIZE.meta};font-weight:600;color:${STANDING_INK[r.standing]}">${STANDING_SAYS[r.standing]}</span><br>` : ""}<span style="font-size:${SIZE.meta};color:${C.ink45}">${receiptSays(r)}</span></span>`
                : `<span style="display:block;margin-top:8px;font-size:${SIZE.secondary};color:${C.ink}">Nothing backs this yet.${
                    /* Where sending Scout for it stands (src/claim-scout.ts): out, back with something to read, or back with nothing. */
                    searchSays(searches.get(`${c.ref.section}:${c.ref.i}`)) ? `<span class="claim-search" data-state="${searches.get(`${c.ref.section}:${c.ref.i}`)!.state}" style="display:block;margin-top:4px;font-size:${SIZE.meta};color:${C.ink70}">${searchSays(searches.get(`${c.ref.section}:${c.ref.i}`))}</span>` : ""
                  }</span>`
            }
          </span>
          ${
            /* Send Scout for a claim nothing backs, unless he is out for it now. The most a run may spend is on the button (doc 18: shown before Run). */
            !r && searches.get(`${c.ref.section}:${c.ref.i}`)?.state !== "looking"
              ? `<form method="post" action="/p/${esc(projectId)}/film/claim/scout" style="flex:none;margin:0"><input type="hidden" name="at" value="${esc(`${c.ref.section}:${c.ref.i}`)}"><button type="submit" data-claim-scout style="font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:5px 11px;border-radius:${RADIUS.button};border:none;background:${C.pill};color:${C.ink};cursor:pointer;white-space:nowrap">${searches.has(`${c.ref.section}:${c.ref.i}`) ? SEND_SCOUT_AGAIN : SEND_SCOUT}</button></form>`
              : ""
          }
          <a href="/p/${esc(projectId)}/film/shot?at=${at(c.ref)}#claim" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:5px 11px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${r ? "Change" : searches.get(`${c.ref.section}:${c.ref.i}`)?.finds.length ? "Read them" : "Back it"}</a>
        </div>
      </div>`;
    })
    .join("");
  return `<div style="margin-top:22px;display:flex;align-items:baseline;gap:12px;flex-wrap:wrap"><span style="font-size:15px;font-weight:600">The argument</span><span data-content style="font-size:11.5px;font-variant-numeric:tabular-nums;color:${C.ink45}">${esc(claimStat(claims))}</span></div>
    <div style="margin-top:6px;font-size:12.5px;line-height:1.55;color:${C.ink45}">What the video stands on.</div>
    ${checksBlock(projectId, checks)}
    ${doubts ? doubtsBlock(projectId, claims, doubts) : ""}
    ${claims.length ? `<div style="margin-top:14px">${rows}</div>` : `<div style="margin-top:22px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">No line is marked as a claim yet. Open a shot and say its line claims something.</div>`}`;
}

export const READ_THROUGH = "Read it through";
export const READ_WHY = "Every line, the ones most worth your eye first. Play a line, read it, and say when you have. A line that changes afterwards comes back.";

/** One line of the read-through: its time, its words, why it is here, what backs it when it claims something, and the one button. */
function readRow(projectId: string, l: ReviewLine, claim: Claim | undefined, done: boolean): string {
  const backs = claim?.receipt ? `Backed by ${claim.receipt.from || claim.receipt.url}: ${receiptSays(claim.receipt)}` : "";
  return `<div data-read-line="${esc(`${l.ref.section}:${l.ref.i}`)}" style="display:flex;gap:12px;align-items:baseline;padding:9px 0;border-top:1px solid ${C.hairline}">
    ${playFrom(projectId, "script", l.startS)}
    <div style="flex:1;min-width:0">
      <a href="/p/${esc(projectId)}/film/shot?at=${at(l.ref)}" data-content style="font-size:${SIZE.body};line-height:1.5;color:${done ? C.ink70 : C.ink};text-decoration:none;text-wrap:pretty">${esc(l.text)}</a>
      ${l.why && !done ? `<div data-read-why data-content style="margin-top:3px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${esc(l.why)}</div>` : ""}
      ${backs && !done ? `<div data-content style="margin-top:2px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${esc(backs)}</div>` : ""}
    </div>
    <form method="post" action="/p/${esc(projectId)}/film/read" style="flex:none;margin:0">
      <input type="hidden" name="at" value="${esc(`${l.ref.section}:${l.ref.i}`)}"><input type="hidden" name="said" value="${esc(l.text)}"><input type="hidden" name="read" value="${done ? "0" : "1"}">
      <button type="submit" style="font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:5px 11px;border-radius:${RADIUS.button};border:none;background:${C.pill};color:${C.ink};cursor:pointer;white-space:nowrap">${done ? "Not read" : "Read"}</button>
    </form>
  </div>`;
}

/** The read-through: this sitting's lines under their scenes, and what has been read beneath. */
export function readLens(projectId: string, review: Review, claims: Claim[], held: string | null = null): string {
  const says = reviewSays(review);
  const claim = new Map(claims.map((c) => [`${c.ref.section}:${c.ref.i}`, c]));
  const now = review.left.slice(0, SITTING_LINES);
  let scene = "";
  const rows = now
    .map((l) => {
      const head = l.ref.section !== scene;
      scene = l.ref.section;
      return `${head ? `<div data-content style="margin-top:18px;margin-bottom:6px;font-size:${SIZE.meta};color:${C.ink45}">${l.sceneN}. ${esc(l.scene)}</div>` : ""}${readRow(projectId, l, claim.get(`${l.ref.section}:${l.ref.i}`), false)}`;
    })
    .join("");
  const later = review.left.length - now.length;
  return `<div id="read" style="margin-top:22px;display:flex;align-items:baseline;gap:12px;flex-wrap:wrap">
      <span style="font-size:15px;font-weight:600">${READ_THROUGH}</span>
      <span data-read-count data-content style="font-size:11.5px;font-variant-numeric:tabular-nums;color:${C.ink45}">${esc(says.count)}</span>
      <a href="/p/${esc(projectId)}/film?lens=script" style="margin-left:auto;font-size:${SIZE.meta};color:${C.ink70};text-decoration:none">Back to the script</a>
    </div>
    <div style="margin-top:6px;max-width:620px;font-size:12.5px;line-height:1.55;color:${C.ink45}">${READ_WHY}</div>
    <div data-content style="margin-top:10px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${esc(says.sittings)}</div>
    ${held ? `<div data-held data-content style="margin-top:8px;max-width:620px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink}">${esc(held)}</div>` : ""}
    <div style="max-width:760px">${rows}</div>
    ${later > 0 ? `<div data-content style="margin-top:14px;font-size:${SIZE.meta};color:${C.ink45}">${later} more after ${now.length === 1 ? "this" : "these"}.</div>` : ""}
    ${review.read.length ? `<details data-read-done style="margin-top:22px;max-width:760px"><summary data-content style="cursor:pointer;font-size:${SIZE.secondary};color:${C.ink70}">Read (${review.read.length})</summary>${review.read.map((l) => readRow(projectId, l, undefined, true)).join("")}</details>` : ""}`;
}

/** What the Script lens draws its cards with: each shot as the film plays it, whether the film has music, and the shots someone can be sent for. */
export interface ScriptWith { shots: ReadonlyMap<string, PlayShot>; music: boolean; findable: Findable; ways?: ReadonlyMap<string, OnItsWay> }

export function scriptLens(projectId: string, film: ComputedFilm, review?: Review, lints: ScriptCheck[] = [], w: ScriptWith = { shots: new Map(), music: false, findable: new Set() }): string {
  const rec = scriptRec(film);
  let lastAct = -1;
  const many = new Set(film.sections.map((s) => s.act)).size > 1;
  const scenes = film.sections
    .map((s) => {
      const head = many && s.act !== lastAct;
      lastAct = s.act;
      return `${head ? `<div data-content style="margin-top:26px;font-size:${SIZE.meta};color:${C.ink45}">Act ${s.act + 1}: ${esc(film.acts[s.act]?.name ?? "")}</div>` : ""}
      <div style="margin-top:22px;display:flex;gap:10px;align-items:baseline;padding-bottom:8px;border-bottom:1px solid ${C.hairline}">
        <span data-content style="flex:none;width:22px;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink32}">${s.n}</span>
        <span data-content style="font-size:${SIZE.body};font-weight:600">${esc(s.title)}</span>
        <span data-content style="margin-left:auto;flex:none;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45}">${fmt(s.durS)}</span>
      </div>
      <div class="sb sb-script" data-section="${esc(s.id)}">${cardsOf(s, w.shots).map((idx) => card(s, idx, projectId, w.shots, w.music, w.findable, w.ways)).join("")}</div>`;
    })
    .join("");
  return `<div style="margin-top:22px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
      <div style="flex:1 1 260px;min-width:0">
        <div style="font-size:15px;font-weight:600">The script</div>
        <div style="margin-top:3px;font-size:11.5px;font-variant-numeric:tabular-nums;color:${C.ink45}">The whole video as sound. <span data-content>${esc(rec.label)}.</span></div>
      </div>
      ${review && review.left.length + review.read.length ? `<a data-read-through href="/p/${esc(projectId)}/film?lens=script&amp;read=1#read" style="flex:none;display:flex;align-items:baseline;gap:8px;font-size:13px;font-weight:600;padding:8px 14px;border-radius:8px;background:${C.pill};color:${C.ink};text-decoration:none">${READ_THROUGH}<span data-content style="font-size:${SIZE.meta};font-weight:400;font-variant-numeric:tabular-nums;color:${C.ink45}">${esc(reviewSays(review).count)}</span></a>` : ""}
      <a href="/p/${esc(projectId)}/film/booth${rec.next ? `?line=${at(rec.next)}` : ""}" style="flex:none;display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;padding:8px 14px;border-radius:8px;background:rgba(239,91,79,0.14);color:#F6A79F;text-decoration:none"><span style="width:8px;height:8px;border-radius:50%;background:${ACCENT.red}"></span>${rec.btn}</a>
      ${rec.next ? `<a href="/p/${esc(projectId)}/film/straight" style="flex:none;font-size:13px;font-weight:600;padding:8px 14px;border-radius:8px;background:${C.pill};color:${C.ink};text-decoration:none">${STRAIGHT.to}</a>` : ""}
      <a href="/p/${esc(projectId)}/film/hear" style="flex:none;font-size:13px;font-weight:600;padding:8px 14px;border-radius:8px;background:${C.pill};color:${C.ink};text-decoration:none">${HEAR_TITLE}</a>
      <a href="/p/${esc(projectId)}/film/voiced" style="flex:none;font-size:13px;font-weight:600;padding:8px 14px;border-radius:8px;background:${C.pill};color:${C.ink};text-decoration:none">${READ_TITLE}</a>
    </div>
    <div style="margin-top:10px;max-width:620px;font-size:12.5px;line-height:1.55;color:${C.ink45}">Recording the voice first is how animated films are made: the read sets the timing, and the pictures are cut to it.</div>
    ${checksBlock(projectId, lints, "script")}
    ${scenes}`;
}
