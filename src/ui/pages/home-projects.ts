/**
 * HOME: YOUR PROJECTS.
 *
 * The owner, 22 Dec, on finding his film: "i gotta go back go to footage go
 * to projects … it's just kind of hard to navigate". Home opened on a list
 * of videos, empty for somebody who makes films from a script, with the
 * films behind a tab. This is what somebody comes back for: what they were
 * making, as pictures, newest first; and under it the ways to start another.
 *
 * The room with footage and the box to say what to make is at /make, "New"
 * on the bar. Nothing it had has gone.
 */
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { itemMenu } from "../item-menu.ts";
import { fmt } from "../../rules.ts";
import { coverOf, tintsFor, type Tint } from "../../project-tint.ts";

export interface ProjectCard {
  id: string;
  title: string;
  /** What it is, in a word or two: "Film", "Cut". */
  kind: string;
  /** A picture out of it, or null while it has none. */
  poster: string | null;
  /** Its length in seconds and how many parts it has, when they are known. */
  secs: number | null;
  parts: number | null;
  updatedAt: number;
  /** A film with no picture kept for it: one of its own shots, drawn small (src/ui/pages/film.ts, shotThumb). */
  frame?: string;
  /** Where a film stands (src/film-standing.ts): its level, what holds it there, and how much of what it needs is in. */
  stands?: { level: string; why: string; done: number; of: number };
  /** Lines still to record: a press on the card starts on the first of them. */
  unread?: number;
  /** Claude asked something about it, or changed it, and nobody has answered (src/turn.ts). */
  turn?: boolean;
  /** How many things have come back for it since it was last open: what Scout found and what was drawn (src/film-away.ts). */
  landed?: number;
  /** How many pieces of material it holds, for one that is still being collected (src/material.ts). */
  pieces?: number;
  /** When it was made. Said where two projects have the same name. */
  madeAt?: number;
  /** Nobody has opened it since it was made: one a connected chat started, say. */
  unopened?: boolean;
}

export const STARTS: ReadonlyArray<{ href: string; name: string; what: string }> = [
  { href: "/collect", name: "Start collecting", what: "No script yet. Clips, quotes and notes as you find them, in any order." },
  { href: "/film/new", name: "From a script", what: "Paste what you’ll say. It becomes a video, a part at a time." },
  { href: "/pile", name: "From a pile of notes", what: "Documents, links and scraps, sorted into a script." },
  { href: "/make", name: "From footage", what: "A cut, shorts, an essay or a reaction, from videos you’ve recorded." },
  { href: "/footage", name: "Add footage", what: "Bring videos in now and decide what to make later." },
];

/** "just now", "3 hours ago", "12 Dec". */
export function whenSays(at: number, now = Date.now()): string {
  const m = Math.floor((now - at) / 60_000);
  if (m < 2) return "just now";
  if (m < 60) return `${m} minutes ago`;
  if (m < 24 * 60) { const h = Math.floor(m / 60); return `${h} ${h === 1 ? "hour" : "hours"} ago`; }
  if (m < 7 * 24 * 60) { const d = Math.floor(m / 1440); return d === 1 ? "yesterday" : `${d} days ago`; }
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** When, and where another project has the same name, when it was made: the one thing that is always different. */
const facts = (p: ProjectCard, now: number, twin: boolean): string =>
  [p.kind, p.pieces !== undefined ? `${p.pieces} ${p.pieces === 1 ? "piece" : "pieces"} so far` : "", p.secs ? fmt(Math.floor(p.secs)) : "", p.parts && p.parts > 1 ? `${p.parts} parts` : "", whenSays(p.updatedAt, now), twin && p.madeAt ? `made ${new Date(p.madeAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : ""].filter(Boolean).join(" · ");

/**
 * WHERE THE FILM STANDS, ON ITS CARD: a bar of how much of what it needs is
 * in, its level, and the one thing holding it there. A project is something
 * that grows, and a card that shows only a title can't show that.
 */
function stands(st: NonNullable<ProjectCard["stands"]>): string {
  const share = st.of > 0 ? Math.max(0, Math.min(1, st.done / st.of)) : 0;
  return `<span class="proj-stands" data-level="${esc(st.level)}" style="display:block;margin-top:12px">
      <span aria-hidden="true" style="display:block;height:3px;border-radius:2px;background:rgba(236,236,241,0.1);overflow:hidden"><span style="display:block;height:100%;width:${(share * 100).toFixed(1)}%;background:${st.level === "Strong" ? ACCENT.green : C.ink70}"></span></span>
      <span style="display:block;margin-top:8px;font-size:${SIZE.meta};line-height:1.45;color:${C.ink70}"><span data-content style="font-weight:600;color:${C.ink}">${esc(st.level)}</span> <span data-content>${esc(st.why)}</span></span>
    </span>`;
}

export const PROJ_LANDED = (n: number): string => (n === 1 ? "1 new thing in it" : `${n} new things in it`);
export const PROJ_NEW = "New";
export const PROJ_LAST = "The last one you worked on";
export const PROJ_TURN = "Your turn";
export const PROJ_GO = "Keep going";
export const PROJ_OLDER = "Older";
/** Not touched for this long, it is out of the way: folded under Older, when there is enough else to look at. */
export const OLDER_MS = 14 * 86_400_000, OLDER_LEAST = 4;

/** New is new to the person. It was anything made in the last two days, and stayed on a film the owner had worked in for hours (27 Dec 2026: "it says phil's day off is new even though we made that one before customer syde phil"). */
const tagOf = (p: ProjectCard): string => (p.landed ? PROJ_LANDED(p.landed) : p.unopened ? PROJ_NEW : "");
/** A cover's own ground: the app's dark, whoever's colour is drawn on it. */
const COVER_GROUND = "#0E0E12", COVER_SHAPE = "#2E2E36";
const cover = (p: ProjectCard, t: Tint): string => coverOf(p.id, { ...t, dark: COVER_GROUND, deep: COVER_SHAPE });
/** A frame of the film, with its cover waiting under it for a picture that doesn't load; or with none to show a cover: its own shape, its colour only in what is drawn. */
const face = (p: ProjectCard, t: Tint): string =>
  p.poster ? `<img src="${esc(p.poster)}" alt="" loading="lazy" decoding="async" onerror="this.remove()" style="width:100%;height:100%;object-fit:cover"><span data-cover data-under aria-hidden="true">${cover(p, t)}</span>` : p.frame ? `<span class="proj-frame" data-content aria-hidden="true">${p.frame}</span>` : `<span class="proj-frame" data-cover aria-hidden="true">${cover(p, t)}</span>`;

interface In { p: ProjectCard; t: Tint; now: number; twin: boolean }
/** One project: its frame, its name and where it stands, on the app's own flat dark card (decision 85: the owner, of cards filled with a colour each, "this looks bad… i dont think this fits for the aldershot looks"). The picture is what tells one from another. The first is large, with the way back into it. */
function card({ p, t, now, twin }: In, big = false): string {
  const tag = big ? (p.landed ? PROJ_LANDED(p.landed) : "") : tagOf(p);
  return `<div class="proj-card${big ? " proj-big" : ""}" style="background:${C.surface};box-shadow:inset 0 0 0 1px ${C.hairline}"><a href="/p/${esc(p.id)}" style="color:${C.ink};text-decoration:none">
    <span class="proj-face" style="background:${COVER_GROUND}">${face(p, t)}</span>
    <span class="proj-says">${big ? `<span style="display:block;margin-bottom:6px;font-size:${SIZE.meta};color:${C.ink45}">${PROJ_LAST}</span>` : ""}
    ${tag ? `<span data-content class="proj-tag" style="background:rgba(94,184,201,0.14);color:${ACCENT.cyan}">${tag}</span>` : ""}
    <span data-content class="proj-name">${esc(p.title)}</span>
    <span data-content style="display:block;margin-top:5px;font-size:${SIZE.meta};color:${C.ink45}">${esc(facts(p, now, twin))}</span>
    ${p.stands ? stands(p.stands) : ""}
    ${big ? `<span class="proj-go" style="background:${C.ink};color:${C.canvas}">${PROJ_GO}</span>` : ""}</span>
  </a>${p.turn ? `<div class="proj-rec"><a href="/p/${esc(p.id)}/turn">${PROJ_TURN}</a></div>` : p.unread ? `<div class="proj-rec"><a href="/p/${esc(p.id)}/film/booth"><i aria-hidden="true"></i><span data-content>${p.unread === 1 ? "Record 1 line" : `Record ${p.unread} lines`}</span></a></div>` : ""}<div class="proj-menu">${itemMenu("projects", p.id, p.title, p.kind.toLowerCase())}</div></div>`;
}

const sample = (action: string, name: string): string =>
  `<form method="post" action="${action}" style="margin:0;display:inline"><button type="submit" style="font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:0;border:none;background:transparent;color:${C.ink70};text-decoration:underline;text-underline-offset:3px;cursor:pointer">${name}</button></form>`;

/** How many projects Home shows before it is asked for all of them: four rows of three. */
export const HOME_SHOWS = 12;
/** The same for the lists of projects elsewhere (Footage's Edits, a cut's Projects), which lead here for the rest. */
export const LIST_SHOWS = 12;
export const allProjectsSays = (n: number): string => `Show all ${n} projects`;

export function renderProjects(d: { projects: ProjectCard[]; working: string[]; now?: number; all?: boolean }): string {
  const now = d.now ?? Date.now(), any = d.projects.length > 0, shown = d.all ? d.projects : d.projects.slice(0, HOME_SHOWS), more = d.projects.length - shown.length;
  const tints = tintsFor(d.projects.map((p) => p.id)), names = new Map<string, number>();
  for (const p of d.projects) { const k = p.title.trim().toLowerCase(); names.set(k, (names.get(k) ?? 0) + 1); }
  const one = (p: ProjectCard, big = false): string => card({ p, t: tints.get(p.id)!, now, twin: names.get(p.title.trim().toLowerCase())! > 1 }, big);
  const rest = shown.slice(1), old = shown.length > OLDER_LEAST ? rest.filter((p) => now - p.updatedAt > OLDER_MS) : [], lately = rest.filter((p) => !old.includes(p));
  return `<div class="home-projects">
    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><h1 style="flex:1;margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">Projects</h1></div>
    ${d.working.length ? `<div data-content style="margin-top:10px;font-size:${SIZE.secondary};color:${C.ink70}">Working on ${esc(d.working.join(", "))}.</div>` : ""}
    ${any ? `<div style="margin-top:20px">${one(shown[0], true)}</div>${lately.length ? `<div class="proj-grid" style="margin-top:18px">${lately.map((p) => one(p)).join("")}</div>` : ""}${old.length ? `<details class="proj-older" style="margin-top:26px"><summary style="cursor:pointer;font-size:${SIZE.body};font-weight:600;color:${C.ink70}">${PROJ_OLDER} <span data-content style="color:${C.ink45};font-weight:400">${old.length}</span></summary><div class="proj-grid" style="margin-top:14px">${old.map((p) => one(p)).join("")}</div></details>` : ""}${more > 0 ? `<div style="margin-top:22px"><a href="/?all=1" data-content style="display:inline-block;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${allProjectsSays(d.projects.length)}</a></div>` : ""}` : `<div style="margin-top:12px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">Nothing yet. Start one below, and it’s here whenever you come back.</div>`}
    <h2 style="margin:${any ? "44px" : "28px"} 0 0;font-size:${SIZE.body};font-weight:600">Start something</h2>
    <div class="start-grid" style="margin-top:14px">${STARTS.map(
      (s) => `<a href="${s.href}" style="display:block;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface};color:${C.ink};text-decoration:none"><span style="display:block;font-size:${SIZE.body};font-weight:600">${s.name}</span><span style="display:block;margin-top:5px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink45}">${s.what}</span></a>`,
    ).join("")}</div>
    <div style="margin-top:18px;font-size:${SIZE.meta};line-height:2;color:${C.ink45}">Or open a sample: ${sample("/api/film/sample", "NASA as a medium")}, ${sample("/api/film/scene", "The moon child")}</div>
  </div>`;
}
