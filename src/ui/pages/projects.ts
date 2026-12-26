/**
 * Projects — everything being made.
 *
 * "Everything you're building — a cut, a reaction, an essay. Clips and shorts
 * aren't projects; those are material, and they live in Footage."
 *
 * The surface is two lists, not one: the thing you were last touching gets a
 * wide card of its own, and the rest sit in a grid. That split is the whole
 * point — coming back and finding what you were doing should not require
 * reading a list.
 */

import { allProjectsSays, LIST_SHOWS } from "./home-projects.ts";
import { C, ACCENT, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { itemMenu } from "../item-menu.ts";
import { selectBar, selectBox } from "../select-bar.ts";
import { hms } from "./footage.ts";

export interface ProjectRow {
  id: string;
  title: string;
  /** cut | reaction | essay | idea */
  kind: string;
  pct: number;
  runtime_s: number | null;
  next_action: string | null;
  poster_r2_key: string | null;
  updated_at: number;
  /** Beats still wanting the user, for the state pill and the act bar. */
  needs: number;
  beats: number;
}

/** The three states a project can be in, with the design's own wording. */
const STATE: Record<string, [string, string]> = {
  needsyou: ["needs you", ACCENT.gold],
  ready: ["ready to render", ACCENT.green],
  idle: ["not started", "rgba(236,236,241,0.4)"],
};

const KIND: Record<string, [string, string]> = {
  essay: ["rgba(143,180,255,0.12)", ACCENT.gold],
  cut: ["rgba(94,201,143,0.12)", ACCENT.green],
  reaction: ["rgba(224,108,96,0.12)", "#E06C60"],
  idea: ["rgba(143,180,255,0.12)", ACCENT.gold],
};

function stateOf(p: ProjectRow): "needsyou" | "ready" | "idle" {
  if (!p.beats) return "idle";
  return p.needs > 0 ? "needsyou" : "ready";
}

/** Relative time, as the cards read it. */
export function touched(ms: number): string {
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  const days = Math.round(hrs / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

const kindLabel = (k: string) => k.charAt(0).toUpperCase() + k.slice(1);

function poster(key: string | null): string {
  return key
    ? `<img loading="lazy" src="/media/${esc(key)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block"/>`
    : "";
}

function runtimeBadge(p: ProjectRow): string {
  if (!p.runtime_s) return "";
  return `<span data-content style="position:absolute;right:8px;bottom:8px;font-size:${SIZE.pill};font-family:${FONT.mono};color:rgba(255,255,255,0.85);background:rgba(0,0,0,0.55);padding:2px 6px;border-radius:4px">${hms(p.runtime_s)}</span>`;
}

/** The wide card: what you were last in the middle of. */
function hero(p: ProjectRow): string {
  const [kindBg, kindColor] = KIND[p.kind] ?? KIND.cut;
  const cta = p.needs > 0 ? "Record" : "Render";

  return `<div style="margin-top:32px">
    <div style="font-size:${SIZE.body};font-weight:600;color:rgba(236,236,241,0.5);padding-left:2px">Pick up where you left off</div>
    <div data-item-row style="position:relative">
    <div style="position:absolute;right:10px;top:22px;z-index:5">${itemMenu("projects", p.id, p.title, "edit")}</div>
    <a href="/p/${esc(p.id)}/cut" style="margin-top:16px;display:flex;gap:18px;padding:16px;border-radius:11px;background:${C.surface};box-shadow:inset 0 0 0 1px rgba(143,180,255,0.22);flex-wrap:wrap;align-items:center">
      <div style="flex:none;width:min(220px,100%);aspect-ratio:16/9;border-radius:7px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06);background:#0B0B0E;position:relative">
        ${poster(p.poster_r2_key)}${runtimeBadge(p)}
      </div>
      <div style="flex:1 1 280px;min-width:min(260px,100%)">
        <div style="display:flex;align-items:center;gap:9px;flex-wrap:wrap">
          <span data-content style="font-size:16.5px;font-weight:600;min-width:0;flex:0 1 auto">${esc(p.title)}</span>
          <span data-content style="font-size:${SIZE.meta};padding:2px 7px;border-radius:4px;background:${kindBg};color:${kindColor};flex:none;white-space:nowrap">${kindLabel(p.kind)}</span>
          <span data-content style="font-size:11.5px;color:${C.ink32};flex:none">${touched(p.updated_at)}</span>
        </div>
        <div data-content style="font-size:14px;font-weight:500;color:${C.ink};margin-top:8px">${esc(p.next_action ?? "")}</div>
        <div style="display:flex;gap:12px;align-items:center;margin-top:14px;flex-wrap:wrap">
          <span style="font-size:${SIZE.secondary};font-weight:600;padding:8px 18px;border-radius:${RADIUS.button};background:${C.ink};color:#131316;white-space:nowrap">${cta}</span>
          <!-- "Branch a version" and "Archive" were <span> elements here:
               not buttons, not wired, decoration in the shape of controls.
               Branching is not built, so it is gone rather than faked; the
               two verbs that ARE built live in the menu on the row. -->
        </div>
      </div>
    </a>
    </div>
  </div>`;
}

function card(p: ProjectRow): string {
  const [kindBg, kindColor] = KIND[p.kind] ?? KIND.cut;
  const [stateLabel, stateColor] = STATE[stateOf(p)];

  /* The menu sits OUTSIDE the anchor, floated over the poster. Nesting a
     button inside a link is invalid and makes the whole card behave oddly on
     a click. data-item-row lets the client take this card off the page when
     it is deleted, rather than reloading and throwing away the Undo. */
  return `<div data-item-row style="position:relative;display:flex">
  ${selectBox("projects", p.id)}
  <div style="position:absolute;right:6px;top:6px;z-index:5;background:rgba(11,11,14,0.66);border-radius:${RADIUS.button}">${itemMenu("projects", p.id, p.title, "edit")}</div>
  <a href="/p/${esc(p.id)}/cut" style="flex:1;min-width:0;border-radius:11px;background:${C.surface};overflow:hidden;display:flex;flex-direction:column">
    <div style="width:100%;aspect-ratio:16/9;background:#0B0B0E;position:relative">
      ${poster(p.poster_r2_key)}
      <span data-content style="position:absolute;left:8px;top:8px;display:flex;align-items:center;gap:5px;font-size:${SIZE.pill};font-weight:600;color:${stateColor};background:rgba(0,0,0,0.6);padding:3px 8px;border-radius:4px;white-space:nowrap"><span style="width:5px;height:5px;border-radius:50%;background:${stateColor}"></span>${stateLabel}</span>
      ${runtimeBadge(p)}
    </div>
    <div style="padding:13px 14px 14px;flex:1;display:flex;flex-direction:column;gap:6px">
      <div style="display:flex;align-items:center;gap:8px">
        <span data-content style="font-size:14px;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1">${esc(p.title)}</span>
        <span data-content style="font-size:${SIZE.pill};padding:2px 6px;border-radius:4px;background:${kindBg};color:${kindColor};flex:none;white-space:nowrap">${kindLabel(p.kind)}</span>
      </div>
      <div data-content style="font-size:${SIZE.secondary};color:rgba(236,236,241,0.55);line-height:1.5">${esc(p.next_action ?? "")}</div>
      <div data-content style="font-size:${SIZE.meta};color:rgba(236,236,241,0.28);margin-top:auto">${touched(p.updated_at)}</div>
    </div>
  </a>
  </div>`;
}

/*
 * renderProjects IS GONE, 28 Oct 2026, and editList below says why it always
 * should have been: "/projects was a fourth surface you could only reach by
 * knowing it was there."
 *
 * It was the page heading, the blurb and the empty state around editList —
 * a whole second answer to "what am I building", with no door into it. No
 * href in src/ui/ pointed at /projects, so the only way there was typing it.
 * The route is a 303 into the room's own projects tab now, and the list it
 * wrapped is still the list that tab renders.
 */


/**
 * The edits themselves, with no page heading of their own.
 *
 * Split out because Footage carries this as a tab now. The nav is Home,
 * Editor, Footage — "all footage, clips, shorts, edits, videos, exports
 * whatever can be found on footage page" — and /projects was a fourth surface
 * you could only reach by knowing it was there. Footage is already
 * "everything you have"; an edit is something you have.
 */
export function editList(projects: ProjectRow[]): string {
  if (!projects.length) return "";
  /*
   * Most recently touched leads. The rest keep that order too — a project's
   * position should mean "when did I last work on this", not a rank the
   * product invented.
   */
  const [first, ...every] = [...projects].sort((a, b) => b.updated_at - a.updated_at);
  /* The newest, and the way to all of them: this list ran to as many screens as there were projects, and Projects is where all of them are. */
  const rest = every.slice(0, LIST_SHOWS - 1);

  return `${hero(first)}
  ${
    rest.length
      ? `<div style="margin-top:32px">
          <div style="font-size:${SIZE.body};font-weight:600;color:rgba(236,236,241,0.5);padding-left:2px">Everything else</div>
          <div style="margin-top:16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:8px">${rest.map(card).join("")}</div>
          ${every.length > rest.length ? `<div style="margin-top:18px"><a href="/?all=1" data-content style="font-size:${SIZE.secondary};font-weight:600;color:${C.ink70};text-underline-offset:3px">${allProjectsSays(projects.length)}</a></div>` : ""}
          ${selectBar("edit")}
        </div>`
      : ""
  }`;
}
