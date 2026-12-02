/**
 * THE FILM, TAKEN AWAY — the page (src/film-export.ts makes what it shows).
 *
 * Before it goes out: the canvas's check, each line a sentence with a dot —
 * green is fine, blue is worth a look, red stops — and the one fix that
 * matters first, which goes to the shot, the booth, the claim or the rules.
 * Then the package: each file with what it is and a way to take it, and all
 * of it as one .zip.
 *
 * The first thing it says is what it is not: the film as a video.
 */
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { Check, PackageFile } from "../../film-export.ts";

const WORK = "#6F8CFF";

export function renderFilmExport(d: { projectId: string; title: string; length: string; checks: Check[]; files: PackageFile[]; zipName: string }): string {
  const p = `/p/${esc(d.projectId)}/film`;
  const at = (r: { section: string; i: number }) => encodeURIComponent(`${r.section}:${r.i}`);
  const href = (c: Check) => {
    const f = c.fix!;
    return f.to === "receipts" ? `/p/${esc(d.projectId)}/receipts` : f.to === "rules" ? `${p}?lens=rules` : f.to === "booth" ? `${p}/booth?line=${at(f.ref!)}` : f.to === "claim" ? `${p}/shot?at=${at(f.ref!)}#claim` : `${p}/shot?at=${at(f.ref!)}`;
  };
  const dot = (s: Check["state"]) => (s === "stop" ? ACCENT.red : s === "look" ? WORK : ACCENT.green);
  const stop = d.checks.filter((c) => c.state === "stop").length, look = d.checks.filter((c) => c.state === "look").length;
  const verdict = stop ? `${stop === 1 ? "One thing" : `${stop} things`} to fix before this goes out.` : look ? `Nothing stops it. ${look === 1 ? "One thing is" : `${look} things are`} worth a look first.` : "Nothing stops it.";
  return `<div style="max-width:760px;margin:0 auto">
    <a href="${p}" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back</a>
    <div style="margin-top:10px;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap">
      <span data-content style="font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${esc(d.title)}</span>
      <span data-content style="font-size:${SIZE.secondary};color:${C.ink45};font-variant-numeric:tabular-nums">${esc(d.length)}</span>
    </div>
    <div style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">The film itself isn’t rendered here yet. This is the check before it goes out, and everything that goes with it.</div>

    <div style="margin-top:26px;font-size:15px;font-weight:600">Before it goes out</div>
    <div data-content style="margin-top:4px;font-size:${SIZE.secondary};color:${C.ink70}">${verdict}</div>
    <div style="margin-top:12px;display:flex;flex-direction:column;gap:6px">${d.checks
      .map(
        (c) => `<div style="padding:10px 12px;border-radius:8px;background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06)">
        <div style="display:flex;gap:8px;align-items:baseline"><span style="width:7px;height:7px;border-radius:50%;background:${dot(c.state)};flex:none"></span><span style="font-size:13px;font-weight:600">${c.name}</span>${
          c.fix ? `<a href="${href(c)}" style="margin-left:auto;flex:none;font-size:${SIZE.meta};font-weight:600;padding:4px 10px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${c.fix.label}</a>` : ""
        }</div>
        <div data-content style="margin-top:3px;padding-left:15px;font-size:12.5px;line-height:1.5;color:rgba(236,236,241,0.6)">${esc(c.line)}</div>
      </div>`,
      )
      .join("")}</div>

    <div style="margin-top:28px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <span style="font-size:15px;font-weight:600">The package</span>
      <a href="${p}/export/${esc(d.zipName)}" download style="margin-left:auto;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};text-decoration:none">Take all of it (.zip)</a>
    </div>
    <div style="margin-top:10px;display:flex;flex-direction:column">${d.files
      .map(
        (f) => `<div style="display:flex;gap:12px;align-items:baseline;padding:10px 0;border-top:1px solid ${C.hairline}">
        <a href="${p}/export/${esc(f.name)}" download data-content style="flex:none;width:130px;font-size:${SIZE.secondary};font-weight:600;color:${C.ink};text-decoration:underline">${esc(f.name)}</a>
        <span data-content style="flex:1;min-width:0;font-size:12.5px;line-height:1.5;color:${C.ink70}">${esc(f.what)}</span>
      </div>`,
      )
      .join("")}</div>
  </div>`;
}
