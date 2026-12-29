/**
 * KEEP A NAME OUT (src/film-names.ts, decision 166): the name is given once,
 * and every place it is found is a row with a way to hear or see it and a yes
 * or a no. Not in the canvas, which has nothing like it. It is laid out like
 * the other pages that belong to a film and not to a shot
 * (src/ui/pages/film-rhythm.ts): a box to ask in, then what came of it.
 *
 * A press doesn't load the page again. Somebody going through forty of these
 * is going down a list, and a list that jumps back to its top forty times is
 * not one anybody finishes.
 */
import type { KeptOut, NameHit } from "../../film-names.ts";
import { COVER_GREY } from "../../film-mark.ts";
import { NAMES_MOST } from "../../film-names.ts";
import { fmt } from "../../rules.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const NAMES_HEAD = "Keep a name out", NAMES_TO = "Keep a name out of the film",
  NAMES_SAYS = "Give the name once. Every clip in the film is listened to and looked at for it, and each place it is found is listed here for you to say yes or no to. A yes puts a tone over it, or a grey bar.",
  NAMES_BOX = "Janice, Jan", NAMES_LABEL = "The name", NAMES_GO = "Look for it",
  NAMES_HOW = "Put a comma between the ways one person is said or written.",
  NAMES_SAID = "Said", NAMES_SEEN = "On the screen", NAMES_LESS = "less likely",
  NAMES_BLEEP = "Bleep it", NAMES_COVER = "Cover it", NAMES_LEAVE = "Leave it", NAMES_DROP = "Stop looking for it",
  NAMES_YOURS = "You wrote it yourself", NAMES_YOURS_SAID = "You say it in this line. The tone only goes over clips, so change the line and record it again.", NAMES_YOURS_SHOWN = "It is written on this shot. Change what it says.",
  NAMES_MISS = "It can miss a name that is shouted over or hard to read, and a short name sounds like other words. Listen through the film before it goes out. In captions the name is written as [name].",
  NAMES_NONE = "It wasn’t found in any clip.", NAMES_WAIT = "Nothing found so far.",
  NAMES_AGAIN = "Try those again";
export const NAMES_WHY: Record<string, string> = { none: "Write a name to look for, of two letters or more.", many: `A film can keep ${NAMES_MOST} names out. Stop looking for one of them first.` };

/** One place, with the shot it is on and when that is in the film. */
export interface NameRow { hit: NameHit; ref: string; n: number; /** In the film, and where it is played from and to in its file. */ at: number; /** What the shot says or shows, to know it by. */ line: string }
export interface NamesPage {
  projectId: string;
  names: KeptOut[];
  rows: NameRow[];
  written: Array<{ ref: string; n: number; how: "said" | "shown"; text: string }>;
  /** Clips still to be gone through, and how many there are. */
  left: number; of: number;
  /** Ones that couldn't be. */
  failed: number;
  problem: string | null;
  /** The name it was opened with, put in the box and not looked for until somebody presses. */
  asked?: string;
}

const quiet = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:8px 13px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.pill};color:${C.ink}`;
const strong = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:10px 16px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.ink};color:${C.canvas}`;
const say = `font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}`;

const secs = (s: number): string => { const n = Math.max(1, Math.round(s)); return `${n} second${n === 1 ? "" : "s"}`; };
function row(d: NamesPage, r: NameRow): string {
  const h = r.hit, said = h.kind === "said", on = (v: string): string => `aria-pressed="${h.answer === v}"`;
  return `<div class="name-row" data-id="${esc(h.id)}" data-src="/media/${esc(h.key)}" data-from="${h.from}" data-till="${h.till}"${h.at ? ` data-at="${esc(JSON.stringify(h.at))}"` : ""} style="padding:12px 14px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="display:flex;gap:12px 14px;align-items:center;flex-wrap:wrap">
      <button type="button" class="name-play" aria-label="${said ? "Hear it" : "See it"}" style="flex:none;width:34px;height:34px;border-radius:50%;border:none;cursor:pointer;background:${C.pill};color:${C.ink};font-size:12px;padding:0 0 0 2px">▶</button>
      <a data-content href="/p/${esc(d.projectId)}/film/shot?at=${encodeURIComponent(r.ref)}" style="flex:1 1 220px;min-width:0;color:${C.ink};text-decoration:none"><span style="display:block;font-size:${SIZE.body};line-height:1.45;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.line)}</span><span style="display:block;margin-top:2px;font-size:${SIZE.meta};color:${C.ink45}">Shot ${r.n}, at ${fmt(Math.floor(r.at))}${!said ? ` for ${secs(h.till - h.from)}` : ""}${h.text ? `, “${esc(h.text)}”` : ""}</span></a>
      <span style="flex:none;display:flex;gap:6px"><button type="button" class="name-say" data-say="yes" ${on("yes")} style="${quiet}">${said ? NAMES_BLEEP : NAMES_COVER}</button><button type="button" class="name-say" data-say="no" ${on("no")} style="${quiet}">${NAMES_LEAVE}</button></span>
    </div></div>`;
}

function group(d: NamesPage, head: string, rows: NameRow[]): string {
  if (!rows.length) return "";
  const sure = rows.filter((r) => !r.hit.unsure), less = rows.filter((r) => r.hit.unsure), kind = rows[0].hit.kind === "said" ? "Bleep" : "Cover", list = (rs: NameRow[]): string => `<div style="margin-top:10px;display:grid;grid-template-columns:minmax(0,1fr);gap:8px">${rs.map((r) => row(d, r)).join("")}</div>`;
  return `<section style="margin-top:28px"><div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap"><div style="font-size:${SIZE.body};font-weight:600">${head}<span style="font-weight:400;color:${C.ink45}">, ${sure.length || less.length}</span></div>${sure.length > 1 ? `<button type="button" class="name-all" style="${quiet}">${kind} all ${sure.length}</button>` : ""}</div>
    ${sure.length ? `<div class="name-sure">${list(sure)}</div>` : ""}
    ${less.length ? `<details style="margin-top:10px"${sure.length ? "" : " open"}><summary style="cursor:pointer;padding:6px 0;font-size:${SIZE.secondary};color:${C.ink70}">${less.length} ${NAMES_LESS}</summary>${list(less)}</details>` : ""}</section>`;
}

export function renderNames(d: NamesPage): string {
  const p = esc(d.projectId), going = d.left > 0;
  const status = !d.names.length ? "" : `<div id="names-status" role="status" data-going="${going ? 1 : 0}" style="margin-top:18px;${say}"><span data-content>${going ? `${d.of - d.left} of ${d.of} clips gone through. You can leave this page: it carries on.` : d.rows.length ? `All ${d.of} clips have been gone through.` : ""}</span></div>`;
  return `<div style="max-width:760px;margin:0 auto">
    <a href="/p/${p}/film" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to the film</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${NAMES_HEAD}</h1>
    <p style="margin:10px 0 0;max-width:640px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${NAMES_SAYS}</p>
    <form method="post" action="/p/${p}/film/names" style="margin:20px 0 0;display:flex;gap:8px;flex-wrap:wrap">
      <input data-content name="name" required maxlength="200" autocomplete="off" placeholder="${NAMES_BOX}" value="${esc(d.asked ?? "")}" aria-label="${NAMES_LABEL}" style="flex:1 1 260px;min-width:0;min-height:42px;box-sizing:border-box;padding:0 14px;border:none;border-radius:${RADIUS.button};background:${C.surface};color:${C.ink};font-family:inherit;font-size:16px">
      <button type="submit" name="do" value="add" style="${strong}">${NAMES_GO}</button></form>
    <div role="status" style="margin-top:8px;font-size:${SIZE.secondary};color:${d.problem && NAMES_WHY[d.problem] ? C.ink : C.ink45}">${(d.problem && NAMES_WHY[d.problem]) || NAMES_HOW}</div>
    ${d.names.length ? `<div style="margin-top:20px;display:grid;gap:8px">${d.names.map((n) => `<form method="post" action="/p/${p}/film/names" style="margin:0;padding:10px 14px;border-radius:${RADIUS.card};background:${C.surface};display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap"><input type="hidden" name="name" value="${esc(n.name)}"><span data-content style="font-size:${SIZE.body}">${esc(n.name)}${n.ways.length > 1 ? `<span data-content style="color:${C.ink45}">, or ${esc(n.ways.slice(1).join(", "))}</span>` : ""}</span><button type="submit" name="do" value="drop" style="${quiet}">${NAMES_DROP}</button></form>`).join("")}</div>` : ""}
    ${status}
    ${d.failed ? `<form method="post" action="/p/${p}/film/names" style="margin:12px 0 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span data-content style="${say};color:${C.ink}">${d.failed} ${d.failed === 1 ? "clip" : "clips"} couldn’t be gone through.</span><button type="submit" name="do" value="again" style="${quiet}">${NAMES_AGAIN}</button></form>` : ""}
    <div id="names-found">${d.names.length && !d.rows.length ? `<div style="margin-top:22px;font-size:${SIZE.body}">${going ? NAMES_WAIT : NAMES_NONE}</div>` : ""}
    ${group(d, NAMES_SAID, d.rows.filter((r) => r.hit.kind === "said"))}
    ${group(d, NAMES_SEEN, d.rows.filter((r) => r.hit.kind === "seen"))}
    ${d.written.length ? `<section style="margin-top:28px"><div style="font-size:${SIZE.body};font-weight:600">${NAMES_YOURS}</div><div style="margin-top:10px;display:grid;gap:8px">${d.written.map((w) => `<a data-content href="/p/${p}/film/shot?at=${encodeURIComponent(w.ref)}" style="display:block;padding:12px 14px;border-radius:${RADIUS.card};background:${C.surface};color:${C.ink};text-decoration:none"><span style="display:block;font-size:${SIZE.body};line-height:1.45">${esc(w.text)}</span><span style="display:block;margin-top:2px;font-size:${SIZE.meta};color:${C.ink45}">Shot ${w.n}. ${w.how === "said" ? NAMES_YOURS_SAID : NAMES_YOURS_SHOWN}</span></a>`).join("")}</div></section>` : ""}</div>
    ${d.names.length ? `<p style="margin:28px 0 0;max-width:640px;${say};color:${C.ink45}">${NAMES_MISS}</p>` : ""}
  </div>
<style>.name-say[aria-pressed="true"],.name-say[aria-pressed="true"]:hover{background:${C.ink} !important;color:${C.canvas} !important}</style>
<script type="module">
const found = document.getElementById("names-found"), go = "/p/${p}/film/names";
const answer = async (rows, say) => {
  const was = rows.map((r) => [...r.querySelectorAll(".name-say")].map((b) => b.getAttribute("aria-pressed")));
  for (const r of rows) for (const b of r.querySelectorAll(".name-say")) b.setAttribute("aria-pressed", String(b.dataset.say === say));
  const body = new URLSearchParams({ do: "answer", say: say || "", ids: rows.map((r) => r.dataset.id).join(",") });
  let ok = false;
  try { ok = (await fetch(go, { method: "POST", headers: { accept: "application/json" }, body })).ok; } catch (e) {}
  /* Not kept: it isn't shown as if it was. */
  if (!ok) rows.forEach((r, i) => r.querySelectorAll(".name-say").forEach((b, k) => b.setAttribute("aria-pressed", was[i][k])));
};
const shut = () => document.querySelectorAll("[data-names-seen]").forEach((x) => x.remove());
/* Its moment, a little before and after, with the bars where they would be. */
const play = (row) => {
  const had = row.querySelector("[data-names-seen]");
  shut();
  if (had) return;
  const box = document.createElement("div"), v = document.createElement("video"), from = Math.max(0, Number(row.dataset.from) - 1.2), till = Number(row.dataset.till) + 0.9, at = JSON.parse(row.dataset.at || "[]");
  box.dataset.namesSeen = "1";
  box.style.cssText = "position:relative;margin-top:12px;border-radius:8px;overflow:hidden;background:#000;line-height:0";
  v.src = row.dataset.src; v.playsInline = true; v.style.cssText = "display:block;width:100%;height:auto;cursor:pointer";
  const bars = at.map((a) => { const b = document.createElement("i"); b.hidden = true; b.style.cssText = "position:absolute;background:${COVER_GREY};left:" + (a[2] * 100 - 0.4) + "%;top:" + (a[3] * 100 - 0.6) + "%;width:" + ((a[4] - a[2]) * 100 + 0.8) + "%;height:" + ((a[5] - a[3]) * 100 + 1.2) + "%"; return b; });
  box.append(v, ...bars);
  row.append(box);
  const step = () => {
    if (!v.isConnected) return;
    const s = v.currentTime, yes = row.querySelector('.name-say[data-say="yes"]').getAttribute("aria-pressed") === "true";
    bars.forEach((b, k) => { b.hidden = !(s >= at[k][0] && s < at[k][1]); b.style.background = yes ? "${COVER_GREY}" : "transparent"; b.style.outline = yes ? "none" : "2px solid #fff"; });
    v.muted = yes && !at.length && s >= Number(row.dataset.from) - 0.06 && s < Number(row.dataset.till) + 0.09;
    if (s >= till) { v.pause(); v.currentTime = from; }
    requestAnimationFrame(step);
  };
  v.addEventListener("loadedmetadata", () => { v.currentTime = from; v.play().catch(() => 0); step(); }, { once: true });
  v.addEventListener("click", () => (v.paused ? v.play().catch(() => 0) : v.pause()));
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.classList.contains("name-play")) play(b.closest(".name-row"));
  else if (b.classList.contains("name-say")) answer([b.closest(".name-row")], b.getAttribute("aria-pressed") === "true" ? "" : b.dataset.say);
  else if (b.classList.contains("name-all")) answer([...b.closest("section").querySelectorAll(".name-sure .name-row")], "yes");
});
/* What is still being gone through comes by itself, and never under somebody watching one. */
const again = async () => {
  const st = document.getElementById("names-status");
  if (!st || st.dataset.going !== "1") return;
  if (!document.querySelector("[data-names-seen]")) {
    try {
      const p = new DOMParser().parseFromString(await (await fetch(location.pathname)).text(), "text/html"), f = p.getElementById("names-found"), s = p.getElementById("names-status");
      if (f && s && !document.querySelector("[data-names-seen]")) { const open = [...found.querySelectorAll("details")].map((x) => x.open); if (f.innerHTML !== found.innerHTML) { found.innerHTML = f.innerHTML; found.querySelectorAll("details").forEach((x, k) => { x.open = x.open || Boolean(open[k]); }); } st.replaceWith(s); }
    } catch (e) {}
  }
  setTimeout(again, 6000);
};
setTimeout(again, 6000);
</script>`;
}
