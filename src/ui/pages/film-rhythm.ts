/**
 * CUT IT LIKE ANOTHER VIDEO (decision 146): a video is given by its link or
 * as a file, it is measured, and its first minute is drawn over this film's,
 * a block for each picture. What the film would take on is said, and done
 * with one press; what it can't is a shot that needs something to cut to.
 *
 * Not in the canvas. Seconds are the only numbers on it, since they are what
 * somebody with a stopwatch would say (src/film-rhythm.ts).
 */
import { C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { WatchFilm } from "../../film-watch.ts";
import { besides, DRAWN_S, ownRhythm, staysSays, takenSays, type Taken } from "../../film-rhythm.ts";
import type { RhythmRow, RhythmState } from "../../film-rhythm-store.ts";

export const RHYTHM_HEAD = "Cut it like another video";
export const RHYTHM_SAYS = "Give it a video whose rhythm you like. It measures how long each picture stays and how much quiet is left after somebody speaks, and cuts yours the same way where it can.";
export const RHYTHM_BIG = "That file is over 95 MB. A few minutes of it is enough.";
export const RHYTHM_LINK = "Paste a link", RHYTHM_GO = "Measure it", RHYTHM_FILE = "or choose a file";
export const RHYTHM_FROM = { computer: "A YouTube link is fetched by your own computer. An Internet Archive link and a file of yours work too.", none: "A link to a film on the Internet Archive, or a video file of yours up to 95 MB. A few minutes is enough." } as const;
export const RHYTHM_WHY: Record<string, string> = { link: "That isn’t a link this can use.", computer: "A YouTube video can’t be copied from here. Choose a file of it, or use a film on the Internet Archive." };
export const RHYTHM_USE = "Cut mine like it";
export const RHYTHM_SAME = "Yours is cut much like it already.";
export const RHYTHM_THEIRS = "Theirs", RHYTHM_YOURS = "Yours";
export const RHYTHM_WOULD = "What this changes", RHYTHM_STAYS = "Still one picture for a long time", RHYTHM_STAYS_SAYS = "There is nothing on these to cut to. Put another clip under the line.";
export const RHYTHM_LOUD = "There is sound all the way through theirs, so the quiet after a line couldn’t be measured.";
export const RHYTHM_GONE = "Only these measurements are kept. The video itself is deleted.";

export interface RhythmPageData {
  projectId: string;
  /** The person has a computer that fetches links. */
  computer: boolean;
  problem: string | null;
  /** A link given before they got here. */
  url?: string | null;
  film: WatchFilm;
  one: RhythmRow | null;
  at: { state: RhythmState; why: string | null } | null;
  step: string | null;
  taken: Taken | null;
  /** The shot each of `taken.stays` is, as "section:i". */
  refs: string[];
  others: RhythmRow[];
}

/** A minute of cutting, a block a picture. */
const strip = (first: number[], hot: boolean): string =>
  `<div aria-hidden="true" style="display:flex;gap:2px;height:44px">${first.map((s) => `<span style="flex:${s} 1 0;min-width:0;border-radius:3px;background:${hot ? "#6F8CFF" : C.ink45}"></span>`).join("")}${first.reduce((n, s) => n + s, 0) < DRAWN_S - 0.5 ? `<span style="flex:${Math.round((DRAWN_S - first.reduce((n, s) => n + s, 0)) * 10) / 10} 1 0;min-width:0"></span>` : ""}</div>`;

export function renderRhythm(d: RhythmPageData): string {
  const p = esc(d.projectId), { one, at, taken } = d, press = `min-height:42px;padding:0 18px;border:none;border-radius:${RADIUS.button};font-family:inherit;font-size:${SIZE.body};font-weight:600;cursor:pointer`, solid = `${press};background:${C.ink};color:${C.canvas}`;
  const wait = (says: string): string => `<div id="rhythm-wait" role="status" style="margin-top:28px;padding:18px 20px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.body}" data-content>${esc(says)}…</div>`;
  const ready = (): string => {
    const r = one!.rhythm!, mine = ownRhythm(d.film), says = takenSays(taken!), rows = besides(r, d.film);
    return `<h2 data-content style="margin:34px 0 0;font-size:17px;font-weight:600;letter-spacing:-0.01em;overflow-wrap:anywhere">${esc(one!.name)}</h2>
    <div style="margin-top:16px;display:grid;gap:8px">
      <div style="font-size:${SIZE.secondary};color:${C.ink70}">${RHYTHM_THEIRS}, the first minute</div>${strip(r.first, true)}
      <div style="margin-top:10px;font-size:${SIZE.secondary};color:${C.ink70}">${RHYTHM_YOURS}</div>${strip(mine.first, false)}
    </div>
    <table style="margin-top:20px;border-collapse:collapse;font-size:${SIZE.body}"><thead><tr style="font-size:${SIZE.secondary};color:${C.ink70};text-align:left"><td></td><th scope="col" style="padding:0 26px 6px 0;font-weight:500">${RHYTHM_THEIRS}</th><th scope="col" style="padding:0 0 6px;font-weight:500">${RHYTHM_YOURS}</th></tr></thead><tbody>${rows.map((x) => `<tr><th scope="row" style="padding:5px 26px 5px 0;font-weight:400;text-align:left;color:${C.ink70}">${x.what}</th><td data-content style="padding:5px 26px 5px 0;white-space:nowrap">${x.theirs}</td><td data-content style="padding:5px 0;white-space:nowrap">${x.yours}</td></tr>`).join("")}</tbody></table>
    ${r.quietS === null ? `<div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink45}">${RHYTHM_LOUD}</div>` : ""}
    ${
      says.length
        ? `<div style="margin-top:26px;font-size:${SIZE.body};font-weight:600">${RHYTHM_WOULD}</div><ul style="margin:8px 0 0;padding:0 0 0 18px;font-size:${SIZE.body};line-height:1.65">${says.map((s) => `<li data-content>${s}</li>`).join("")}</ul>
    <form method="post" action="/p/${p}/film/rhythm" style="margin:18px 0 0"><input type="hidden" name="use" value="${esc(one!.id)}"><button type="submit" style="${solid}">${RHYTHM_USE}</button></form>`
        : `<div style="margin-top:26px;font-size:${SIZE.body}">${taken!.stays.length ? "" : RHYTHM_SAME}</div>`
    }
    ${
      taken!.stays.length
        ? `<div style="margin-top:30px;font-size:${SIZE.body};font-weight:600">${RHYTHM_STAYS}</div><div style="margin-top:4px;font-size:${SIZE.secondary};color:${C.ink70}">${RHYTHM_STAYS_SAYS}</div>
    <div style="margin-top:10px;display:grid;gap:6px">${taken!.stays.slice(0, 12).map((s, i) => `<a data-content href="/p/${p}/film/shot?at=${encodeURIComponent(d.refs[i] ?? "")}" style="padding:10px 14px;border-radius:${RADIUS.card};background:${C.surface};color:${C.ink};font-size:${SIZE.body};line-height:1.45;text-decoration:none">${esc(staysSays(s))}</a>`).join("")}</div>${taken!.stays.length > 12 ? `<div style="margin-top:8px;font-size:${SIZE.secondary};color:${C.ink70}" data-content>and ${taken!.stays.length - 12} more</div>` : ""}`
        : ""
    }
    <div style="margin-top:22px;font-size:${SIZE.secondary};color:${C.ink45}">${RHYTHM_GONE}</div>`;
  };
  return `<div style="max-width:720px;margin:0 auto">
    <a href="/p/${p}/film" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to the film</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${RHYTHM_HEAD}</h1>
    <p style="margin:10px 0 0;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${RHYTHM_SAYS}</p>
    <form method="post" action="/p/${p}/film/rhythm" style="margin:20px 0 0;display:flex;gap:8px;flex-wrap:wrap">
      <input type="url" name="url" value="${esc(d.url ?? "")}" required maxlength="500" placeholder="${RHYTHM_LINK}" aria-label="${RHYTHM_LINK}" style="flex:1 1 260px;min-width:0;min-height:42px;box-sizing:border-box;padding:0 14px;border:none;border-radius:${RADIUS.button};background:${C.surface};box-shadow:inset 0 0 0 1px rgba(236,236,241,0.16);color:${C.ink};font-family:inherit;font-size:16px">
      <button type="submit" style="${solid}">${RHYTHM_GO}</button>
      <label style="${press};display:inline-flex;align-items:center;background:${C.pill};color:${C.ink}"><span id="rhythm-file-says">${RHYTHM_FILE}</span><input id="rhythm-file" type="file" accept="video/mp4,video/quicktime,video/webm" style="position:absolute;width:1px;height:1px;opacity:0"></label>
    </form>
    <div id="rhythm-problem" role="status" style="margin-top:10px;font-size:${SIZE.secondary};line-height:1.5;color:${d.problem && RHYTHM_WHY[d.problem] ? C.ink : C.ink45}">${d.problem && RHYTHM_WHY[d.problem] ? RHYTHM_WHY[d.problem] : d.computer ? RHYTHM_FROM.computer : RHYTHM_FROM.none}</div>
    ${
      !one || !at
        ? ""
        : at.state === "ready"
          ? ready()
          : at.state === "failed"
            ? `<div role="status" style="margin-top:28px;padding:18px 20px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.body};line-height:1.55"><div data-content>${esc(at.why ?? "")}</div><form method="post" action="/p/${p}/film/rhythm" style="margin:12px 0 0"><input type="hidden" name="again" value="${esc(one.id)}"><button type="submit" style="${press};background:${C.pill};color:${C.ink}">Try again</button></form></div>`
            : wait(at.state === "waiting" ? "Your computer is fetching the first few minutes of it" : d.step ? d.step[0].toUpperCase() + d.step.slice(1) : "Watching how it is cut")
    }
    ${d.others.length ? `<div style="margin-top:34px;font-size:${SIZE.secondary};color:${C.ink70}">Measured before: ${d.others.map((r) => `<a data-content href="/p/${p}/film/rhythm?id=${esc(r.id)}" style="color:${C.ink}">${esc(r.name)}</a>`).join(", ")}</div>` : ""}
  </div>
<script type="module">
const file = document.getElementById("rhythm-file"), says = document.getElementById("rhythm-file-says"), said = document.getElementById("rhythm-problem");
file.addEventListener("change", async () => {
  const f = file.files[0];
  if (!f) return;
  if (f.size > 95 * 1024 * 1024) { said.textContent = ${JSON.stringify(RHYTHM_BIG)}; return; }
  says.textContent = "Sending it…";
  let out = {};
  try { out = await (await fetch("/p/${p}/film/rhythm/file?name=" + encodeURIComponent(f.name), { method: "PUT", headers: { "content-type": f.type || "video/mp4" }, body: f })).json(); } catch (e) {}
  if (out.go) location.assign(out.go);
  else { said.textContent = out.error || "That didn’t go through. Try it again."; says.textContent = ${JSON.stringify(RHYTHM_FILE)}; file.value = ""; }
});
/* What it is waiting for comes by itself. */
if (document.getElementById("rhythm-wait")) setTimeout(() => { const url = document.querySelector("input[name=url]"); if (!url.value && says.textContent === ${JSON.stringify(RHYTHM_FILE)}) location.reload(); }, 5000);
</script>`;
}
