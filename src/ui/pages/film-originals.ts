/**
 * FIND THE ORIGINALS (src/film-original-store.ts, decision 173): whose own
 * videos the clips should come from, said once, and each clip of somebody
 * else's with the same moment in them beside it.
 *
 * Not in the canvas. The two are side by side to be played one after the
 * other, because whether they are the same moment is for a person to say.
 * What was found is first; what couldn't be is last, each with its reason.
 */
import { EMBED_HOST } from "../../find-embed.ts";
import { originalOpen, type ClipIn, type Original, type OwnChannel, type Place } from "../../film-original-store.ts";
import { watchUrl } from "../../home-look.ts";
import { fmt } from "../../rules.ts";
import { dayOf, type Abouts } from "../../video-about.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const ORIG_HEAD = "Find the originals", ORIG_TO = "Find the originals of the clips",
  ORIG_SAYS = "Clips that came from somebody else’s upload are matched to the same moment in the person’s own videos, by what is said in both.",
  ORIG_WHOSE = "Whose own videos should the clips come from?", ORIG_WHOSE_SAYS = "Pick their channel, or paste a link to it.",
  ORIG_LABEL = "Their channel", ORIG_BOX = "youtube.com/@name", ORIG_ADD = "Use this channel", ORIG_DROP = "Take it off", ORIG_ANOTHER = "Add another channel of theirs",
  ORIG_BAD = "That isn’t a YouTube channel. Paste its address, like youtube.com/@name.", ORIG_MANY = "Four channels is the most.",
  ORIG_COST = "It costs nothing. Your computer reads the captions, in turn with everything else it fetches, so a whole film can take hours. You can leave this page.",
  ORIG_NO_COMPUTER = "This is done by your own computer, and none is connected. Connect it in Settings, under Your computer.",
  ORIG_AWAY = "Your computer is off, asleep or offline. It starts when the computer is back on.",
  ORIG_NONE = "This film has no clips from YouTube yet.", ORIG_ALL_OWN = "Every clip whose channel is known is from their own videos already.",
  ORIG_USE = "Use the original", ORIG_USED = "In the film", ORIG_LOOK = "Look for it", ORIG_AGAIN = "Look again",
  ORIG_NOW = "In the film now", ORIG_THEIRS = "Their own video", ORIG_LESS = "The words are the same but the pace isn’t, so this may be another time they said it. Play both.",
  ORIG_AFTER = "It went up after the other one, so it may not be the first.", ORIG_ALSO = "It is said in other videos of theirs too",
  ORIG_UNKNOWN = "Channel not known yet",
  ORIG_USING = "Using the original changes the clip’s link, its time and whose it is. A crop, and anything pointing at a place in the picture, is taken off, because the picture is laid out differently.";
const STEP: Partial<Record<Original["state"], string>> = { reading: "Reading what is said in this clip", searching: "Searching their channel", checking: "Reading the likeliest of their videos" };

export interface OriginalsData {
  projectId: string;
  own: OwnChannel[];
  channels: Array<{ page: string; name: string; n: number }>;
  clips: Array<{ clip: ClipIn; row: Original | undefined; /** From one of their own channels already; null where nobody knows whose it is. */ own: boolean | null }>;
  abouts: Abouts;
  computer: "on" | "away" | "none";
  problem: string | null;
}

const quiet = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:8px 13px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.pill};color:${C.ink}`;
const strong = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:10px 16px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.ink};color:${C.canvas}`;
const say = `font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}`, small = `font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}`;
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const list = (all: string[]): string => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`);

/** One of the two, played where it is. */
function side(head: string, video: string, from: number, till: number, title: string, a: ReturnType<Abouts["get"]>, who: string): string {
  const day = dayOf(a?.up);
  return `<div class="orig-side" data-src="${EMBED_HOST}/embed/${esc(video)}?autoplay=1&playsinline=1&rel=0&start=${Math.max(0, Math.floor(from))}&end=${Math.ceil(till) + 1}" style="min-width:0">
    <div style="${small};font-weight:600">${head}</div>
    <div style="margin-top:6px;display:flex;gap:10px;align-items:flex-start"><button type="button" data-orig-play aria-label="Play it" aria-expanded="false" style="flex:none;width:34px;height:34px;border-radius:50%;border:none;cursor:pointer;background:${C.pill};color:${C.ink};font-size:12px;padding:0 0 0 2px">▶</button>
      <div style="min-width:0"><div data-content style="font-size:${SIZE.secondary};line-height:1.45;overflow-wrap:anywhere">${esc(title)}</div><div style="${small}"><span data-content>${esc([a?.channel || who || ORIG_UNKNOWN, day].filter(Boolean).join(", "))}</span> · <a data-content href="${watchUrl(esc(video))}&t=${Math.floor(from)}s" target="_blank" rel="noreferrer" style="color:${C.ink45}">${fmt(Math.floor(from))}–${fmt(Math.ceil(till))}</a></div></div></div>
  </div>`;
}
/** What was cut out of the copy, in the words that went. */
export const leftSays = (p: Pick<Place, "left">): string[] => p.left.map((l) => { const w = l.words.split(/\s+/), text = w.length > 60 ? `${w.slice(0, 30).join(" ")} … ${w.slice(-20).join(" ")}` : l.words; return `The clip in the film leaves out ${count(Math.round(l.secs), "second")} here: “${text}”`; });

function card(d: OriginalsData, x: OriginalsData["clips"][number]): string {
  const { clip: c, row: o } = x, a = d.abouts.get(c.video), p = o?.places[0], key = `${c.video}:${c.from}`, open = o && originalOpen(o);
  const shots = `Shot${c.on.length === 1 ? "" : "s"} ${list(c.on.map((s) => `<a data-content href="/p/${esc(d.projectId)}/film/shot?at=${encodeURIComponent(s.at)}" style="color:${C.ink70}">${s.n || "?"}</a>`))}`;
  const form = (go: string, label: string, how: string, more = ""): string => `<form method="post" action="/p/${esc(d.projectId)}/film/originals" style="margin:0"><input type="hidden" name="do" value="${go}">${more}<button type="submit" style="${how}">${label}</button></form>`;
  const theirs = (q: Place, k: number, button: string): string => {
    const up = d.abouts.get(q.video)?.up, after = up && a?.up && up > a.up;
    return `${side(ORIG_THEIRS, q.video, q.from, q.till, q.title ?? d.abouts.get(q.video)?.title ?? "Their video", d.abouts.get(q.video), "")}
      ${leftSays(q).map((t) => `<div data-content style="margin-top:10px;font-size:${SIZE.secondary};line-height:1.55">${esc(t)}</div>`).join("")}
      ${q.steady ? "" : `<div style="margin-top:10px;${say}">${ORIG_LESS}</div>`}${after ? `<div style="margin-top:10px;${say}">${ORIG_AFTER}</div>` : ""}
      ${button ? `<div style="margin-top:12px">${form("use", button, k ? quiet : strong, `<input type="hidden" name="id" value="${esc(o!.id)}"><input type="hidden" name="k" value="${k}">`)}</div>` : ""}`;
  };
  return `<section class="orig" style="padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="${small}">${shots}</div>
    <div data-content style="margin-top:4px;font-size:${SIZE.body};line-height:1.5;overflow-wrap:anywhere">${esc(c.line.length > 220 ? `${c.line.slice(0, 218).replace(/\s+\S*$/, "")}…` : c.line)}</div>
    <div style="margin-top:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:16px 20px;align-items:start">
      ${side(ORIG_NOW, c.video, c.from, c.till, a?.title ?? c.who ?? "A video", a, c.who ?? "")}
      <div style="min-width:0">${o?.state === "found" && p ? theirs(p, 0, ORIG_USE) : open ? `<div role="status" style="${say}">${STEP[o!.state]}…</div>` : o && o.state !== "own" ? `<div data-content style="${say}">${esc(o.why ?? "")}</div><div style="margin-top:10px">${d.computer === "none" ? "" : form("look", ORIG_AGAIN, quiet, `<input type="hidden" name="clip" value="${esc(key)}">`)}</div>` : d.own.length && d.computer !== "none" ? form("look", ORIG_LOOK, quiet, `<input type="hidden" name="clip" value="${esc(key)}">`) : ""}</div>
    </div>
    ${o?.state === "found" && o.places.length > 1 ? `<details style="margin-top:14px"><summary style="cursor:pointer;${say}">${ORIG_ALSO}</summary><div style="margin-top:12px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:18px 20px">${o.places.slice(1).map((q, k) => `<div style="min-width:0">${theirs(q, k + 1, ORIG_USE)}</div>`).join("")}</div></details>` : ""}
  </section>`;
}

export function renderOriginals(d: OriginalsData): string {
  const p = esc(d.projectId), others = d.clips.filter((x) => x.own !== true), mine = d.clips.length - others.length, going = others.filter((x) => x.row && originalOpen(x.row)).length;
  const left = others.filter((x) => !x.row || x.row.state === "failed").length, rank = (x: OriginalsData["clips"][number]): number => (x.row?.state === "found" ? 0 : x.row && originalOpen(x.row) ? 1 : !x.row ? 2 : 3), sorted = [...others].sort((a, b) => rank(a) - rank(b));
  const found = others.filter((x) => x.row?.state === "found").length, picks = d.channels.filter((c) => !d.own.some((o) => o.page === c.page || o.uc === c.page));
  const box = `<form method="post" action="/p/${p}/film/originals" style="margin:12px 0 0;display:flex;gap:8px;flex-wrap:wrap"><input type="hidden" name="do" value="own"><input data-content name="channel" required maxlength="200" autocomplete="off" placeholder="${ORIG_BOX}" aria-label="${ORIG_LABEL}" style="box-sizing:border-box;flex:1 1 240px;min-width:0;min-height:42px;padding:0 14px;border:none;border-radius:${RADIUS.button};background:${C.surface};color:${C.ink};font-family:inherit;font-size:16px"><button type="submit" style="${d.own.length ? quiet : strong}">${ORIG_ADD}</button></form>`;
  const pills = picks.length ? `<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">${picks.slice(0, 12).map((c) => `<form method="post" action="/p/${p}/film/originals" style="margin:0;max-width:100%"><input type="hidden" name="do" value="own"><input type="hidden" name="channel" value="https://www.youtube.com/${esc(c.page)}"><button type="submit" style="${quiet};max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><span data-content>${esc(c.name)}</span> <span data-content style="font-weight:400;color:${C.ink45}">${count(c.n, "clip")}</span></button></form>`).join("")}</div>` : "";
  const whose = d.own.length
    ? `<div style="margin-top:20px;display:grid;gap:8px">${d.own.map((o) => `<form method="post" action="/p/${p}/film/originals" style="margin:0;padding:10px 14px;border-radius:${RADIUS.card};background:${C.surface};display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap"><input type="hidden" name="do" value="drop"><input type="hidden" name="page" value="${esc(o.page)}"><span data-content style="min-width:0;font-size:${SIZE.body};font-weight:600;overflow-wrap:anywhere">${esc(o.name ?? o.page)}</span><button type="submit" style="${quiet}">${ORIG_DROP}</button></form>`).join("")}</div>
      <details style="margin-top:10px"><summary style="cursor:pointer;${say}">${ORIG_ANOTHER}</summary>${pills}${box}</details>`
    : `<h2 style="margin:26px 0 0;font-size:20px;font-weight:600;letter-spacing:-0.015em">${ORIG_WHOSE}</h2><div style="margin-top:4px;${say}">${ORIG_WHOSE_SAYS}</div>${pills}${box}`;
  const state = !d.own.length || !d.clips.length ? "" : `<div id="orig-state" role="status" style="margin-top:18px;${say}"><span data-content>${others.length ? `${count(others.length, "clip is", "clips are")} from somebody else’s videos${mine ? `, and ${mine} from their own` : ""}.${found ? ` ${count(found, "original")} found.` : ""}${going ? ` ${going} being looked for.` : ""}` : ORIG_ALL_OWN}</span>${going && d.computer === "away" ? ` <span>${ORIG_AWAY}</span>` : ""}</div>
    ${left && d.computer === "none" ? `<div style="margin-top:8px;${say}">${ORIG_NO_COMPUTER}</div>` : left ? `<form method="post" action="/p/${p}/film/originals" style="margin:12px 0 0"><input type="hidden" name="do" value="look"><button type="submit" style="${strong}"><span data-content>${left === 1 ? "Look for the one left" : `Look for all ${left}`}</span></button></form><div style="margin-top:8px;max-width:640px;${small}">${ORIG_COST}</div>` : ""}`;
  return `<div id="originals" style="max-width:860px;margin:0 auto"${going ? ' data-going="1"' : ""}>
    <a href="/p/${p}/film" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to the film</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${ORIG_HEAD}</h1>
    <p style="margin:10px 0 0;max-width:640px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${ORIG_SAYS}</p>
    ${d.problem ? `<div role="alert" style="margin-top:14px;font-size:${SIZE.body}">${d.problem === "many" ? ORIG_MANY : ORIG_BAD}</div>` : ""}
    ${d.clips.length ? `${whose}${state}${d.own.length && sorted.length ? `<div style="margin-top:22px;display:grid;grid-template-columns:minmax(0,1fr);gap:10px">${sorted.map((x) => card(d, x)).join("")}</div>${found ? `<div style="margin-top:14px;max-width:640px;${small}">${ORIG_USING}</div>` : ""}` : ""}` : `<p style="margin:20px 0 0;font-size:${SIZE.body}">${ORIG_NONE}</p>`}
  </div>
<script type="module">
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-orig-play]");
  if (!b) return;
  const row = b.closest(".orig-side"), had = row.querySelector("iframe");
  document.querySelectorAll(".orig-side iframe").forEach((f) => { f.closest(".orig-side").querySelector("[data-orig-play]").setAttribute("aria-expanded", "false"); f.parentNode.remove(); });
  if (had) return;
  const box = document.createElement("div"), f = document.createElement("iframe");
  box.style.cssText = "position:relative;margin-top:12px;aspect-ratio:16/9;border-radius:8px;overflow:hidden;background:#000";
  f.src = row.dataset.src; f.title = "The clip"; f.allow = "autoplay; encrypted-media; picture-in-picture"; f.referrerPolicy = "strict-origin-when-cross-origin"; f.allowFullscreen = true;
  f.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0";
  box.append(f); row.append(box); b.setAttribute("aria-expanded", "true");
});
const again = () => {
  if (document.getElementById("originals").dataset.going !== "1") return;
  if (document.querySelector(".orig-side iframe") || /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || "") || document.hidden) return void setTimeout(again, 8000);
  location.reload();
};
setTimeout(again, 30000);
</script>`;
}
