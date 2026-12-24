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
import { fmt } from "../../rules.ts";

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
}

export const STARTS: ReadonlyArray<{ href: string; name: string; what: string }> = [
  { href: "/film/new", name: "From a script", what: "Paste what you’ll say. It becomes a film, a part at a time." },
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

const facts = (p: ProjectCard, now: number): string =>
  [p.kind, p.secs ? fmt(Math.floor(p.secs)) : "", p.parts && p.parts > 1 ? `${p.parts} parts` : "", whenSays(p.updatedAt, now)].filter(Boolean).join(" · ");

/**
 * WHERE THE FILM STANDS, ON ITS CARD: a bar of how much of what it needs is
 * in, its level, and the one thing holding it there. A project is something
 * that grows, and a card that shows only a title can't show that.
 */
function stands(st: NonNullable<ProjectCard["stands"]>): string {
  const share = st.of > 0 ? Math.max(0, Math.min(1, st.done / st.of)) : 0, strong = st.level === "Strong";
  return `<span class="proj-stands" data-level="${esc(st.level)}" style="display:block;margin-top:9px">
      <span aria-hidden="true" style="display:block;height:3px;border-radius:2px;background:${C.hairline};overflow:hidden"><span style="display:block;height:100%;width:${(share * 100).toFixed(1)}%;background:${strong ? ACCENT.green : C.ink70}"></span></span>
      <span style="display:block;margin-top:6px;font-size:${SIZE.meta};line-height:1.45;color:${C.ink70}"><span data-content style="font-weight:600;color:${strong ? ACCENT.green : C.ink}">${esc(st.level)}</span> <span data-content>${esc(st.why)}</span></span>
    </span>`;
}

function card(p: ProjectCard, now: number): string {
  return `<a href="/p/${esc(p.id)}" style="display:block;color:${C.ink};text-decoration:none;min-width:0">
    <span style="display:flex;aspect-ratio:16/9;border-radius:${RADIUS.card};overflow:hidden;background:${C.surface};box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06);align-items:center;justify-content:center">${
      p.poster ? `<img src="${esc(p.poster)}" alt="" loading="lazy" decoding="async" onerror="this.remove()" style="width:100%;height:100%;object-fit:cover">` : p.frame ? `<span class="proj-frame" data-content aria-hidden="true">${p.frame}</span>` : `<span data-content aria-hidden="true" style="padding:0 12%;text-align:center;font-size:${SIZE.body};line-height:1.35;color:rgba(236,236,241,0.42)">${esc(p.title)}</span>`
    }</span>
    <span data-content style="display:block;margin-top:10px;font-size:${SIZE.body};font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.title)}</span>
    <span data-content style="display:block;margin-top:3px;font-size:${SIZE.meta};color:${C.ink45}">${esc(facts(p, now))}</span>
    ${p.stands ? stands(p.stands) : ""}
  </a>`;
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
  return `<div class="home-projects">
    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><h1 style="flex:1;margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">Projects</h1></div>
    ${d.working.length ? `<div data-content style="margin-top:10px;font-size:${SIZE.secondary};color:${C.ink70}">Working on ${esc(d.working.join(", "))}.</div>` : ""}
    ${any ? `<div class="proj-grid" style="margin-top:20px">${shown.map((p) => card(p, now)).join("")}</div>${more > 0 ? `<div style="margin-top:22px"><a href="/?all=1" data-content style="display:inline-block;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${allProjectsSays(d.projects.length)}</a></div>` : ""}` : `<div style="margin-top:12px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">Nothing yet. Start one below, and it’s here whenever you come back.</div>`}
    <h2 style="margin:${any ? "44px" : "28px"} 0 0;font-size:${SIZE.body};font-weight:600">Start something</h2>
    <div class="start-grid" style="margin-top:14px">${STARTS.map(
      (s) => `<a href="${s.href}" style="display:block;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface};color:${C.ink};text-decoration:none"><span style="display:block;font-size:${SIZE.body};font-weight:600">${s.name}</span><span style="display:block;margin-top:5px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink45}">${s.what}</span></a>`,
    ).join("")}</div>
    <div style="margin-top:18px;font-size:${SIZE.meta};line-height:2;color:${C.ink45}">Or open a sample: ${sample("/api/film/sample", "NASA as a medium")}, ${sample("/api/film/scene", "The moon child")}</div>
  </div>`;
}
