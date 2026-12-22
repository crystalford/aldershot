/**
 * RECEIPTS FOR VIEWERS, the page where a person publishes them or takes
 * them down.
 *
 * It was a page of its own with none of the app around it: no bar, its own
 * type and colours, and no way back to the film it belongs to but the
 * browser's. Now it is in the shell like every other page, and says where
 * it came from.
 */
import { C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";

export interface ReceiptsAdmin { projectId: string; title: string; /** The public address, when it is live. */ url: string | null }

export function renderReceiptsAdmin(d: ReceiptsAdmin): string {
  const says = `margin:12px 0 0;font-size:${SIZE.body};line-height:1.6;color:${C.ink70};text-wrap:pretty`;
  const press = (kind: "publish" | "revoke", label: string): string =>
    `<form method="post" action="/api/projects/${esc(d.projectId)}/receipts" style="margin:18px 0 0">
      <input type="hidden" name="do" value="${kind}">
      <button type="submit" style="font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border:none;border-radius:${RADIUS.button};cursor:pointer;background:${kind === "publish" ? C.ink : C.pill};color:${kind === "publish" ? C.canvas : C.ink}">${label}</button>
    </form>`;
  return `<div style="max-width:620px">
    <a href="/p/${esc(d.projectId)}" data-content style="font-size:${SIZE.meta};color:${C.ink45};text-decoration:none">‹ ${esc(d.title || "Untitled")}</a>
    <h1 style="margin:8px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">Receipts for viewers</h1>
    ${
      d.url
        ? `<p style="${says}">This page is live. Anyone with the link can read what this video quoted and where from — nothing else about your footage is on it.</p>
           <div data-content style="margin:16px 0 0;padding:12px 14px;border-radius:${RADIUS.card};background:${C.surface};font-family:${FONT.mono};font-size:${SIZE.secondary};color:${C.ink};overflow-wrap:anywhere;user-select:all">${esc(d.url)}</div>
           <p style="${says}"><a href="${esc(d.url)}" style="color:${C.ink};font-weight:600;text-underline-offset:3px">Open it &nearr;</a></p>
           ${press("revoke", "Take it down")}
           <p style="${says};font-size:${SIZE.secondary};color:${C.ink45}">Taking it down stops the link working. Publishing again makes a new link, so the old one stays dead.</p>`
        : `<p style="${says}">Publish a page your viewers can read: every clip in this cut that came from somebody else, the words, the link to the original, and whether it was checked. It does not list your own footage, your rules or anything you cut.</p>
           ${press("publish", "Publish it")}
           <p style="${says};font-size:${SIZE.secondary};color:${C.ink45}">Nothing is public until you press this.</p>`
    }
  </div>`;
}
