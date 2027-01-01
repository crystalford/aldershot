/**
 * TWO VERSIONS SIDE BY SIDE (decision 230): a version as it was and the video
 * as it is, each playing by itself, and under them what is different. Press a
 * difference and both go to it. On the owner's list, 30 Dec 2026: "two versions
 * side by side".
 *
 * Not in step, as a scene's rough and finished are: two versions are two
 * lengths, and the same second of each is rarely the same line.
 */
import type { PlayShot } from "../../film-player.ts";
import { editShots } from "../../film-edit.ts";
import { filmChanges, type WatchFilm } from "../../film-watch.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";
import { renderNow } from "./film-player.ts";

export const BESIDE_THEN = "As it was", BESIDE_NOW = "As it is now", BESIDE_HEAD = "What is different", BESIDE_SAYS = "Press one and both go to it.", BESIDE_SAME = "Nothing in the script is different.";
/** As many as are worth reading. The rest are counted. */
export const BESIDE_MOST = 60;

export interface Side { film: WatchFilm; shots: PlayShot[]; secs: number; look: Omit<NonNullable<Parameters<typeof renderNow>[3]>, "id" | "name" | "sub" | "pair"> }
export interface Difference { says: string; /** Where it is in each, in seconds. Null where it isn't in that one. */ then: number | null; now: number | null }

const short = (t: string): string => (t.length > 70 ? `${t.slice(0, 68).replace(/\s+\S*$/, "")}…` : t);
/** What was done to get from one to the other, and where that is in each. What is in only one of them is, in the other, where the shot before it ends. */
export function differences(then: Side, now: Side): { list: Difference[]; more: number } {
  const { steps: all, from } = filmChanges(then.film, now.film, 100_000), at = (s: Side): Map<string, number> => new Map(s.shots.map((x) => [`${x.section}:${x.shot - 1}`, x.startS])), words = new Map([...editShots(then.film), ...editShots(now.film)].map((s) => [s.k, s.words])), a = at(then), b = at(now);
  const ends = (s: Side, k: number): number => { const x = s.shots.find((y) => `${y.section}:${y.shot - 1}` === s.film.shots[k]?.k); return x ? x.startS + x.dur - 0.05 : 0; };
  /* In only one of them: in the other, the end of the nearest shot before it that both have. */
  const before = (k: string, side: "then" | "now"): number => {
    if (side === "now") { for (let i = now.film.shots.findIndex((s) => s.k === k) - 1; i >= 0; i--) if (from[i] >= 0) return ends(then, from[i]); return 0; }
    for (let i = then.film.shots.findIndex((s) => s.k === k) - 1; i >= 0; i--) if (from.includes(i)) return ends(now, from.indexOf(i));
    return 0;
  };
  const list = all.slice(0, BESIDE_MOST).map((s) => ({ says: s.did === "changed" && s.now && words.get(s.now) ? `${s.says}: “${short(words.get(s.now)!)}”` : s.says, then: s.was ? a.get(s.was) ?? null : s.now ? before(s.now, "now") : null, now: s.now ? b.get(s.now) ?? null : s.was ? before(s.was, "then") : null }));
  return { list, more: all.length - list.length };
}

export function renderBeside(projectId: string, then: Side, now: Side): string {
  const d = differences(then, now), row = (x: Difference): string => x.then === null && x.now === null ? `<div data-content style="padding:10px 14px;font-size:${SIZE.body};line-height:1.5">${esc(x.says)}</div>`
    : `<button type="button" data-go${x.then === null ? "" : ` data-then="${x.then}"`}${x.now === null ? "" : ` data-now="${x.now}"`} data-content style="display:block;width:100%;text-align:left;font-family:inherit;font-size:${SIZE.body};line-height:1.5;padding:10px 14px;border:none;border-radius:${RADIUS.button};background:${C.surface};color:${C.ink};cursor:pointer">${esc(x.says)}</button>`;
  return `<style>#beside>.film-now:first-child .now-edit{display:none}</style><div id="beside" class="film-pair" style="margin-top:22px">
      ${renderNow(projectId, then.shots, then.secs, { ...then.look, id: null, name: BESIDE_THEN })}
      ${renderNow(projectId, now.shots, now.secs, { ...now.look, id: null, name: BESIDE_NOW })}
    </div>
    <h2 style="margin:28px 0 0;font-size:${SIZE.body};font-weight:600">${BESIDE_HEAD}</h2>
    ${d.list.length ? `<div style="margin-top:2px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${BESIDE_SAYS}</div><div id="beside-list" style="margin-top:10px;display:grid;gap:6px">${d.list.map(row).join("")}</div>${d.more ? `<div data-content style="margin-top:8px;font-size:${SIZE.secondary};color:${C.ink70}">And ${d.more} more.</div>` : ""}`
      : `<div style="margin-top:4px;font-size:${SIZE.secondary};color:${C.ink70}">${BESIDE_SAME}</div>`}`;
}

/** After the player's own script (playerScript), which puts each player on its root. */
export const besideScript = (): string => `<script type="module">
const list = document.getElementById("beside-list"), two = [...document.querySelectorAll("#beside .film-now")];
if (list) list.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-go]");
  if (!b) return;
  two.forEach((r, i) => { const s = b.getAttribute(i ? "data-now" : "data-then"); if (!r.player) return; r.player.pause(); if (s !== null) r.player.seek(Number(s) + 0.01); });
  for (const x of list.querySelectorAll("button[data-go]")) x.style.boxShadow = x === b ? "inset 0 0 0 2px ${C.ink}" : "none";
  document.getElementById("beside").scrollIntoView({ block: "nearest", behavior: "smooth" });
});
</script>`;
