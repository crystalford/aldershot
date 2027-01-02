/**
 * WHERE PEOPLE LEAVE (src/film-left.ts, decision 264): before a video is
 * posted, its slow places and what makes them so; after, YouTube's own line
 * of how many were still watching, with the shots they left at under it.
 */
import { type LeftAt, type Lesson, lessonSays, leftAt, OPENS_S, type Left, SLOW_SAYS, type Slow, type SlowKind } from "../../film-left.ts";
import { clock } from "../../footage-parts.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const LEFT = {
  head: "Where people leave", back: "Back to Style", before: "Slow places", beforeSays: "These are counted from the video. Slow can be right: a long look at somebody can be the best thing in it.", none: "Nothing in it stands out as slow.",
  after: "Where they left", ask: "Once it’s on YouTube", askSays: "YouTube Studio has how many people were still watching at each point. Give it here and it’s laid on your shots.",
  how1: "In YouTube Studio, open the video, then Analytics, then See more.", how2: "Choose the Audience retention report, press the download arrow, and choose the .csv file.", how3: "Choose that file here, or open it and paste what’s in it.",
  file: "Choose the file", paste: "Or paste it", give: "Lay it on the video", bad: "That doesn’t have how many were watching at each point. It needs the Audience retention table, with a column for the position and one for the retention.",
  steady: "No one place lost people much faster than the rest.", again: "Watched again", see: "See it in the video", swap: "Give newer numbers", drop: "Take the numbers off", was: "This is the video as it was when you gave the numbers.",
} as const;

export interface LeftPage { projectId: string; slow: Slow[]; left: Left | null; lessons: ReadonlyMap<SlowKind, Lesson>; bad?: boolean }
const say = `font-size:${SIZE.body};line-height:1.6;color:${C.ink70}`, h2 = "margin:38px 0 0;font-size:20px;font-weight:600;letter-spacing:-0.015em";
const press = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};border:none;cursor:pointer;text-decoration:none;display:inline-block`;

/** The line, with the places they left lit on it. Two shapes cut out of plain boxes: what is under it, and its edge. */
function curve(l: Left, places: readonly LeftAt[]): string {
  const most = Math.max(100, ...l.curve.map((p) => p.watching)), n = (v: number): string => v.toFixed(2), top = l.curve.map((p) => [p.at * 100, 100 - (p.watching / most) * 94] as const), at = (down: number): string => top.map(([x, y]) => `${n(x)}% calc(${n(y)}% + ${down}px)`).join(",");
  const fill = (path: string, light: number): string => `<div style="position:absolute;inset:0;background:${C.ink};opacity:${light};clip-path:polygon(${path})"></div>`;
  const lit = places.map((p) => `<div style="position:absolute;top:0;bottom:0;left:${n((p.shot.startS / l.total) * 100)}%;width:max(3px,${n((p.shot.dur / l.total) * 100)}%);background:${C.ink};opacity:.14"></div>`).join("");
  return `<figure style="margin:16px 0 0"><div role="img" aria-label="How many were still watching, from the start to the end" style="position:relative;height:clamp(150px,24vw,260px);border-radius:${RADIUS.card};overflow:hidden;background:${C.surface}">${lit}${fill(`0% 100%,${at(0)},100% 100%`, 0.1)}${fill(`${at(0)},${top.slice().reverse().map(([x, y]) => `${n(x)}% calc(${n(y)}% + 3px)`).join(",")}`, 0.95)}</div>
    <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:${SIZE.meta};color:${C.ink45};font-variant-numeric:tabular-nums">${[0, 0.25, 0.5, 0.75, 1].map((k) => `<span data-content>${clock(k * l.total)}</span>`).join("")}</div></figure>`;
}
const row = (P: string, startS: number, n: number, says: string, why: string, more = ""): string => `<article style="display:flex;gap:16px;align-items:flex-start;padding:14px 16px;border-radius:${RADIUS.card};background:${C.surface}"><a data-content href="${P}/film?lens=todo&amp;play=${Math.max(0, startS - 1).toFixed(1)}#now" aria-label="${LEFT.see}" style="flex:none;min-width:44px;font-size:${SIZE.body};font-variant-numeric:tabular-nums;color:${C.ink};text-decoration:underline;text-underline-offset:3px">${clock(startS)}</a><div style="min-width:0;font-size:${SIZE.body};line-height:1.55"><p data-content style="margin:0;font-weight:600">${esc(why)}</p>${says ? `<p data-content style="margin:3px 0 0;color:${C.ink70};overflow-wrap:anywhere">Shot ${n}: ${esc(says)}</p>` : ""}${more ? `<p data-content style="margin:3px 0 0;color:${C.ink70}">${esc(more)}</p>` : ""}</div></article>`;
const list = (rows: string[]): string => `<div style="display:grid;gap:8px;margin-top:14px;max-width:820px">${rows.join("")}</div>`;
const people = (n: number): string => (n < 2 ? "More than 1 of every 100 who started" : `About ${Math.round(n)} of every 100 who started`);

export function renderLeft(d: LeftPage): string {
  const P = `/p/${esc(d.projectId)}`, l = d.left, got = l ? leftAt(l.curve, l.total, l.shots) : null;
  const give = `<form method="post" action="${P}/film/left" enctype="multipart/form-data" style="margin-top:14px;max-width:640px;display:grid;grid-template-columns:minmax(0,1fr);gap:12px"><ol style="margin:0;padding-left:20px;${say}"><li>${LEFT.how1}</li><li>${LEFT.how2}</li><li>${LEFT.how3}</li></ol>
      <label style="display:grid;grid-template-columns:minmax(0,1fr);gap:6px;${say}">${LEFT.file}<input type="file" name="file" accept=".csv,.tsv,.txt,text/csv" style="min-width:0;max-width:100%;font:inherit;color:${C.ink70}"></label><label style="display:grid;gap:6px;${say}">${LEFT.paste}<textarea name="text" rows="4" style="width:100%;box-sizing:border-box;padding:10px 12px;border:none;border-radius:${RADIUS.button};background:${C.surface};color:${C.ink};font:inherit;font-size:16px;resize:vertical"></textarea></label>
      <div><button name="do" value="give" style="${press};background:${C.ink};color:${C.canvas}">${LEFT.give}</button></div></form>`;
  const after = l && got ? `<h2 style="${h2}">${LEFT.after}</h2><p data-content style="margin:8px 0 0;max-width:640px;${say}">${esc([got.opens ? `${got.opens.still} of every 100 were still there ${OPENS_S} seconds in` : "", `${got.end} of every 100 were there at the end`].filter(Boolean).join(", and "))}. ${LEFT.was}</p>${curve(l, got.places)}
      ${got.places.length ? list(got.places.map((p) => row(P, p.shot.startS, p.shot.n, p.shot.says, `${people(p.lost)} left here, ${p.times} times as fast as usual.`, p.shot.kinds.map((k) => SLOW_SAYS[k].name).join(", ")))) : `<p style="margin:16px 0 0;${say}">${LEFT.steady}</p>`}
      ${got.again.length ? `<h2 style="${h2}">${LEFT.again}</h2>${list(got.again.map((p) => row(P, p.shot.startS, p.shot.n, p.shot.says, "More people were watching at the end of this than at its start, so some went back to it.")))}` : ""}
      <details style="margin-top:20px"><summary style="cursor:pointer;font-size:${SIZE.body};font-weight:600">${LEFT.swap}</summary>${give}</details><form method="post" action="${P}/film/left" style="margin-top:14px"><button name="do" value="drop" style="${press};background:${C.pill};color:${C.ink}">${LEFT.drop}</button></form>` : "";
  const before = `<h2 style="${h2}">${LEFT.before}</h2><p style="margin:8px 0 0;max-width:640px;${say}">${LEFT.beforeSays}</p>${d.slow.length ? list(d.slow.map((s) => row(P, s.startS, s.n, s.says, s.why, lessonSays(d.lessons.get(s.kind))))) : `<p style="margin:14px 0 0;${say}">${LEFT.none}</p>`}`;
  return `<div id="left"><a href="${P}/film?lens=rules" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ ${LEFT.back}</a><h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${LEFT.head}</h1>
    ${d.bad ? `<p role="alert" style="margin:16px 0 0;max-width:640px;font-size:${SIZE.body};line-height:1.6">${LEFT.bad}</p>` : ""}${after}${before}${l ? "" : `<h2 style="${h2}">${LEFT.ask}</h2><p style="margin:8px 0 0;max-width:640px;${say}">${LEFT.askSays}</p>${give}`}</div>`;
}
