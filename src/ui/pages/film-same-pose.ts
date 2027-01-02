/**
 * MATCH CUTS (src/film-same-pose.ts, decision 258): two clips where somebody
 * is in the same pose, the two moments side by side, the cut to play, and one
 * press to make it. Not in the canvas. Nothing is looked at until it is asked
 * for, and nothing is cut until it is pressed.
 */
import type { Box } from "../../film-plan.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const MATCH_HEAD = "Match cuts", MATCH_TO = "Match cuts", MATCH_SAYS = "Two of your silent clips where somebody is in the same pose. Cut from one to the other on that moment and it looks like one move.",
  MATCH_GO = "Look for them", MATCH_MORE = "Look at the new clips", MATCH_ASK = "Nobody has gone through the clips yet. It takes a few seconds a clip, and you can leave the page.", MATCH_GOING = "Going through the clips now. This page fills in by itself.", MATCH_FAILED = "It stopped before it finished. Press it again and it goes on from there.",
  MATCH_NONE = "There aren’t two silent clips in this video to look between yet.", MATCH_NOTHING = "No two of them match closely enough. It looks for a clear pose, like a hand up or arms out, with one person near the camera.",
  MATCH_NEAR = "One after the other already", MATCH_FAR = "Brought together", MATCH_FAR_SAYS = "These are apart in your video. The second one comes in halfway through the first one’s line, and it stays where it was as well.",
  MATCH_PLAY = "Play the cut", MATCH_CUT = "Cut on it", MATCH_DONE = "Done. The two clips meet on that moment now.", MATCH_SEE = "See it in the video", MATCH_UNDO = "Undo", MATCH_UNDONE = "That’s put back as it was.", MATCH_STALE = "The video has changed since this page was opened, so nothing was cut. Here is what there is now.";

export interface MatchSide { /** Its shot's number. */ n: number; src: string; /** The moment, in its file. */ at: number; box: Box | null }
export interface MatchShown { id: string; near: boolean; a: MatchSide; b: MatchSide }
export interface MatchData { projectId: string; of: number; left: number; going: boolean; failed: boolean; matches: MatchShown[]; /** What the last press did: cut on one (and where it is now), put it back, or found the video changed. */ did: { is: "cut"; at: number; /** The script as it was, to put back. */ back: string } | { is: "back" } | { is: "stale" } | null }

const say = `font-size:${SIZE.body};line-height:1.6;color:${C.ink70}`, small = `font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}`, h2 = "margin:32px 0 0;font-size:20px;font-weight:600;letter-spacing:-0.015em";
const press = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};border:none;cursor:pointer;text-decoration:none;display:inline-block`;
/** A clip in a frame of the screen's shape, the part of it that is shown filling it. */
function framed(box: Box | null): string {
  const [l, t, r, b] = box ?? [0, 0, 1, 1], k = Math.min(r - l, b - t), x = (l + r) / 2 - k / 2, y = (t + b) / 2 - k / 2, pc = (n: number): string => `${Math.round(n * 1e4) / 100}%`;
  return `position:absolute;width:${pc(1 / k)};height:${pc(1 / k)};left:${pc(-x / k)};top:${pc(-y / k)};object-fit:cover;max-width:none`;
}

export function renderMatches(d: MatchData): string {
  const side = (s: MatchSide, says: string): string => `<div style="min-width:0"><div style="position:relative;overflow:hidden;aspect-ratio:16/9;border-radius:8px;background:#000"><video muted playsinline preload="none" data-still="${esc(s.src)}#t=${s.at.toFixed(2)}" style="${framed(s.box)}"></video></div><div data-content style="margin-top:6px;${small}">Shot ${s.n} ${says} here</div></div>`;
  const card = (m: MatchShown): string => `<article data-match="${esc(m.id)}" data-a="${esc(m.a.src)}" data-at="${m.a.at.toFixed(3)}" data-b="${esc(m.b.src)}" data-bt="${m.b.at.toFixed(3)}" style="padding:14px;border-radius:${RADIUS.card};background:${C.surface};min-width:0">
      <div style="position:relative"><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${side(m.a, "ends")}${side(m.b, "begins")}</div>
        <div data-stage hidden style="position:absolute;inset:0;border-radius:8px;overflow:hidden;background:${C.surface};display:none;justify-content:center"><div style="position:relative;overflow:hidden;height:100%;aspect-ratio:16/9;max-width:100%;background:#000;border-radius:8px"><video muted playsinline preload="none" data-one style="${framed(m.a.box)}"></video><video muted playsinline preload="none" data-two style="${framed(m.b.box)};visibility:hidden"></video></div></div></div>
      <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-play style="${press};background:${C.pill};color:${C.ink}">${MATCH_PLAY}</button><form method="post" action="/p/${esc(d.projectId)}/film/match" style="margin:0"><input type="hidden" name="match" value="${esc(m.id)}"><button type="submit" name="do" value="cut" style="${press};background:${C.ink};color:${C.canvas}">${MATCH_CUT}</button></form></div>
    </article>`;
  const grid = (ms: MatchShown[]): string => `<div style="margin-top:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(420px,100%),1fr));gap:14px">${ms.map(card).join("")}</div>`, near = d.matches.filter((m) => m.near), far = d.matches.filter((m) => !m.near);
  const go = d.left && !d.going ? `<form method="post" action="/p/${esc(d.projectId)}/film/match" style="margin:14px 0 0"><button type="submit" name="do" value="look" style="${press};background:${C.ink};color:${C.canvas}">${d.left === d.of ? MATCH_GO : MATCH_MORE}</button></form>` : "";
  const did = !d.did ? "" : d.did.is === "cut" ? `<div role="status" style="margin-top:16px;padding:14px 16px;border-radius:${RADIUS.card};background:${C.surface};display:flex;gap:12px;align-items:center;flex-wrap:wrap;font-size:${SIZE.body}"><span style="flex:1 1 240px">${MATCH_DONE}</span><a href="/p/${esc(d.projectId)}/film?lens=todo&amp;play=${Math.max(0, d.did.at - 2).toFixed(1)}#now" style="${press};background:${C.ink};color:${C.canvas}">${MATCH_SEE}</a><form method="post" action="/p/${esc(d.projectId)}/film/match" style="margin:0"><input type="hidden" name="back" value="${esc(d.did.back)}"><button type="submit" name="do" value="undo" style="${press};background:${C.pill};color:${C.ink}">${MATCH_UNDO}</button></form></div>` : `<div role="status" style="margin-top:14px;font-size:${SIZE.body}">${d.did.is === "back" ? MATCH_UNDONE : MATCH_STALE}</div>`;
  return `<div id="matches">
    <a href="/p/${esc(d.projectId)}/film?lens=rules" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to Style</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${MATCH_HEAD}</h1>
    <p style="margin:10px 0 0;max-width:640px;${say}">${MATCH_SAYS}</p>${did}
    ${d.of < 2 ? `<p style="margin:18px 0 0;${say}">${MATCH_NONE}</p>` : d.going ? `<div role="status" style="margin-top:14px;${say}">${MATCH_GOING} <span data-content>${d.of - d.left} of ${d.of} so far.</span></div>` : d.left ? `<div style="margin-top:14px;max-width:640px;${say}">${d.failed ? MATCH_FAILED : d.left === d.of ? MATCH_ASK : `<span data-content>${d.left} ${d.left === 1 ? "clip hasn’t" : "clips haven’t"} been gone through yet.</span>`}</div>${go}` : !d.matches.length ? `<p style="margin:18px 0 0;max-width:640px;${say}">${MATCH_NOTHING}</p>` : ""}
    ${near.length ? `<h2 style="${h2}">${MATCH_NEAR}</h2>${grid(near)}` : ""}
    ${far.length ? `<h2 style="${h2}">${MATCH_FAR}</h2><p style="margin:6px 0 0;max-width:640px;${say}">${MATCH_FAR_SAYS}</p>${grid(far)}` : ""}
  </div>
<script type="module">
/* Each still is fetched when it is nearly on the screen. */
const see = new IntersectionObserver((all) => { for (const x of all) if (x.isIntersecting) { const v = x.target; see.unobserve(v); v.preload = "metadata"; v.src = v.dataset.still; } }, { rootMargin: "300px" });
for (const v of document.querySelectorAll("#matches video[data-still]")) see.observe(v);
/* The cut, as it will be: a second and a half of the first, up to the moment, and on with the second from it. */
const SIDE = 1.5;
let stop = null;
for (const b of document.querySelectorAll("#matches [data-play]")) b.addEventListener("click", async () => {
  if (stop) stop();
  const m = b.closest("[data-match]"), st = m.querySelector("[data-stage]"), one = m.querySelector("[data-one]"), two = m.querySelector("[data-two]"), ta = Number(m.dataset.at), tb = Number(m.dataset.bt);
  let on = true;
  const end = () => { if (!on) return; on = false; one.pause(); two.pause(); st.style.display = "none"; st.hidden = true; if (stop === end) stop = null; };
  stop = end;
  const ready = (v, src, t) => new Promise((ok) => { const there = () => { v.removeEventListener("seeked", there); ok(); }; v.addEventListener("seeked", there); setTimeout(ok, 6000); const go = () => { v.currentTime = t; }; v.preload = "auto"; if (v.src && v.readyState > 0) go(); else { v.addEventListener("loadedmetadata", go, { once: true }); v.src = src; } });
  st.hidden = false; st.style.display = "flex"; two.style.visibility = "hidden"; one.style.visibility = "visible"; st.dataset.playing = "one";
  await Promise.all([ready(one, m.dataset.a, Math.max(0, ta - SIDE)), ready(two, m.dataset.b, tb)]);
  if (!on) return;
  await one.play().catch(() => {});
  const look = () => {
    if (!on) return;
    if (st.dataset.playing === "one" && (one.currentTime >= ta || one.ended)) { one.pause(); two.style.visibility = "visible"; one.style.visibility = "hidden"; st.dataset.playing = "two"; two.play().catch(() => {}); }
    if (st.dataset.playing === "two" && (two.currentTime >= tb + SIDE || two.ended)) return end();
    requestAnimationFrame(look);
  };
  look();
});
</script>`;
}
