/**
 * WHAT THEY SAID, BY YEAR (src/said-by-year.ts, decision 169): a subject is
 * given once, and everything said about it in the project's videos is laid
 * out by the day each went up, each with its clip.
 *
 * Not in the canvas. One column, oldest first, with the year at the head of
 * what was said in it, because what is being looked for is what changed. The
 * pairs that don't seem to agree come first, both sides of each with its own
 * clip: whether they do is for somebody who has watched both.
 */
import { EMBED_HOST } from "../../find-embed.ts";
import { watchUrl } from "../../home-look.ts";
import { fmt } from "../../rules.ts";
import { subjectNow, type Pair, type Passage, type SaidRow, type SubjectRow } from "../../said-by-year.ts";
import { dayOf, type Abouts } from "../../video-about.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const SAID_HEAD = "What they said, by year", SAID_TO = "What they said about something",
  SAID_SAYS = "Give a subject. Everything said about it in this project’s videos is laid out by the day each video went up, with the clip.",
  SAID_LABEL = "The subject", SAID_BOX = "Driving, or the night he left", SAID_GO = "Look",
  SAID_NO_VIDEOS = "This project doesn’t link to any YouTube videos yet. Add some here, one link on each line.",
  SAID_ADD = "Add videos", SAID_ADD_GO = "Add them", SAID_LINKS = "One YouTube link on each line",
  SAID_NO_COMPUTER = "What is said in a video is read by your own computer, and none is connected. Connect it in Settings, under Your computer.",
  SAID_READING = "Your computer is reading them now, after any clips your videos are waiting for. You can leave this page: it carries on.",
  SAID_AWAY = "Your computer is off, asleep or offline. It starts when the computer is back on.",
  SAID_NONE = "Nobody says it in the videos read so far.", SAID_NONE_MEANING = "Claude found nothing about it in the videos read so far.",
  SAID_MEANING = "Look by meaning too", SAID_MEANING_SAYS = "It finds what is said about this without using its name, puts what each part says in a sentence, and marks the ones that don’t seem to agree.",
  SAID_KEYLESS = "To look by meaning too, add your own Claude key in Settings.",
  SAID_WORKING = "Claude is going through it. This takes a minute or two.", SAID_AGAIN = "Look again",
  SAID_PAIRS = "These don’t seem to agree", SAID_PAIRS_SAYS = "Claude picked these by reading the captions. Watch both before you say so in a video.",
  SAID_UNDATED = "Day not known yet", SAID_UNDATED_SAYS = "Your computer finds the day out when it reads or fetches a video.",
  SAID_WHO = "Captions don’t say who is talking, and they get words wrong. Listen to a part before you use it.",
  SAID_CLASH = "Find what clashes", SAID_CLASH_SAYS = "No subject needed. Everything they claim in these videos is put beside everything else they claim, and you get the pairs that don’t fit: two amounts for one thing, or a never and a when.",
  SAID_CLASH_WORKING = "Going through everything they’ve said. This takes a few minutes, and you can leave the page.", SAID_CLASH_NONE = "Nothing in the videos read so far plainly clashes. More videos give it more to compare.",
  SAID_CLASH_HEAD = "What clashes", SAID_CLASH_FEW = "It needs at least two videos that have been read.", SAID_CLASH_KEYLESS = "This runs on your own Claude key. Add it in Settings.",
  SAID_KEEP = "Keep this clip", SAID_KEPT = "In your material";

export const saidRests = (until: number, now = Date.now()): string => `YouTube has asked your computer to slow down. It starts again by itself in about ${Math.max(1, Math.round((until - now) / 60_000))} minutes.`;

export interface SaidPageData {
  projectId: string;
  subject: string;
  videos: Array<{ id: string; name: string }>;
  read: number; silent: number; waiting: number; failed: number; not: number;
  /** When reading starts again, where YouTube has asked for a pause. */
  rests: string | null;
  computer: boolean;
  abouts: Abouts;
  /** What its own words find, in order, and how many more there are than are shown. */
  found: Array<Passage & { exact: boolean; marks: number[] }>;
  more: number;
  one: SubjectRow | null;
  /** What clashes in all of it, when that was asked for, and about what asking costs, in cents (src/said-clash.ts). */
  all: SubjectRow | null;
  clash: number;
  /** The other subjects gone through by meaning. */
  others: string[];
  key: boolean;
  cents: number;
  /** The parts already kept, as "video:second". */
  kept: ReadonlySet<string>;
  now?: number;
}

const quiet = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:8px 13px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.pill};color:${C.ink}`;
const strong = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:10px 16px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.ink};color:${C.canvas}`;
const say = `font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}`;
const field = `box-sizing:border-box;padding:0 14px;border:none;border-radius:${RADIUS.button};background:${C.surface};color:${C.ink};font-family:inherit;font-size:16px`;

/** The words of a passage, with the ones it was found by picked out. */
export const marked = (text: string, marks: readonly number[]): string => { const on = new Set(marks), runs: Array<{ on: boolean; words: string[] }> = []; text.split(/\s+/).forEach((w, i) => { const last = runs.at(-1); if (last?.on === on.has(i)) last.words.push(w); else runs.push({ on: on.has(i), words: [w] }); }); return runs.map((r) => (r.on ? `<b data-content style="font-weight:600;color:${C.ink}">${esc(r.words.join(" "))}</b>` : `<span data-content>${esc(r.words.join(" "))}</span>`)).join(" "); };
export const keptKey = (p: Pick<Passage, "video" | "from">): string => `${p.video}:${Math.floor(p.from)}`;
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

function part(d: SaidPageData, p: Passage & { marks: readonly number[]; says?: string }, dated = false): string {
  const a = d.abouts.get(p.video), name = a?.title || d.videos.find((v) => v.id === p.video)?.name || "A video", from = Math.max(0, Math.floor(p.from) - 1), day = dayOf(a?.up);
  return `<div class="said-part" data-src="${EMBED_HOST}/embed/${esc(p.video)}?autoplay=1&playsinline=1&rel=0&start=${from}&end=${Math.ceil(p.to) + 2}" style="padding:14px 16px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="display:flex;gap:10px 14px;align-items:flex-start">
      <button type="button" data-said-play aria-label="Play it" aria-expanded="false" style="flex:none;width:34px;height:34px;border-radius:50%;border:none;cursor:pointer;background:${C.pill};color:${C.ink};font-size:12px;padding:0 0 0 2px">▶</button>
      <div style="flex:1 1 auto;min-width:0">
        ${p.says ? `<div data-content style="font-size:${SIZE.body};font-weight:600;line-height:1.45">${esc(p.says)}</div>` : ""}
        <div data-content style="${p.says ? "margin-top:6px;" : ""}font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};overflow-wrap:anywhere">${marked(p.text, p.marks)}</div>
        <div style="margin-top:8px;display:flex;gap:6px 14px;align-items:center;flex-wrap:wrap;font-size:${SIZE.meta};color:${C.ink45}"><a data-content href="${watchUrl(esc(p.video))}&t=${from}s" target="_blank" rel="noreferrer" style="color:${C.ink45};min-width:0;overflow-wrap:anywhere">${esc(name)}, at ${fmt(Math.floor(p.from))}</a>${dated || day ? `<span data-content>${day ?? SAID_UNDATED}</span>` : ""}
          ${d.kept.has(keptKey(p)) ? `<span>${SAID_KEPT}</span>` : `<form method="post" action="/p/${esc(d.projectId)}/said" class="said-keep" style="margin:0"><input type="hidden" name="do" value="keep"><input type="hidden" name="q" value="${esc(d.subject)}"><input type="hidden" name="video" value="${esc(p.video)}"><input type="hidden" name="from" value="${p.from}"><button type="submit" style="font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:4px 0;border:none;background:none;color:${C.ink};text-decoration:underline;text-underline-offset:3px;cursor:pointer">${SAID_KEEP}</button></form>`}</div>
      </div></div></div>`;
}
/** The year a video went up, or null. */
const yearOf = (d: SaidPageData, video: string): string | null => d.abouts.get(video)?.up?.slice(0, 4) ?? null;
function years(d: SaidPageData, rows: ReadonlyArray<Passage & { marks: readonly number[]; says?: string }>): string {
  const by: Array<{ year: string | null; rows: typeof rows[number][] }> = [];
  for (const r of rows) { const y = yearOf(d, r.video); if (by.at(-1)?.year !== y) by.push({ year: y, rows: [] }); by.at(-1)!.rows.push(r); }
  return by.map((g) => `<section style="margin-top:28px"><h2 style="margin:0;font-size:20px;font-weight:600;letter-spacing:-0.015em"><span data-content>${g.year ?? SAID_UNDATED}</span></h2>${g.year ? "" : `<div style="margin-top:4px;${say}">${SAID_UNDATED_SAYS}</div>`}<div style="margin-top:12px;display:grid;grid-template-columns:minmax(0,1fr);gap:8px">${g.rows.map((r) => part(d, r)).join("")}</div></section>`).join("");
}
/** What clashes in all of it: the press, what it costs, and what it found. Shown while no subject is being looked at. */
function clashes(d: SaidPageData): string {
  if (d.subject || !d.read) return "";
  const r = d.all, state = r ? subjectNow(r, d.now) : null, more = r?.rows ? d.read - r.videos : 0;
  if (state === "working") return `<div id="said-wait" role="status" style="margin-top:22px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.body}">${SAID_CLASH_WORKING}</div>`;
  const press = r?.rows && more <= 0 ? "" : `<div id="said-clash" style="margin-top:22px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface}">
      ${state === "failed" ? `<div data-content role="alert" style="margin-bottom:10px;font-size:${SIZE.body}">${esc(r!.why ?? "It didn’t come back. Try again.")}</div>` : ""}${r?.rows ? `<div data-content style="margin-bottom:10px;font-size:${SIZE.body}">${count(more, "more video has", "more videos have")} been read since.</div>` : `<div style="font-size:17px;font-weight:600">${SAID_CLASH}</div><div style="margin:6px 0 12px;max-width:640px;${say}">${SAID_CLASH_SAYS}</div>`}
      ${d.read < 2 ? `<div style="${say}">${SAID_CLASH_FEW}</div>` : d.key ? `<form method="post" action="/p/${esc(d.projectId)}/said" style="margin:0;display:flex;gap:10px 14px;align-items:center;flex-wrap:wrap"><input type="hidden" name="do" value="clash"><button type="submit" style="${strong}">${state ? SAID_AGAIN : SAID_CLASH}</button><span data-content style="${say}">Up to about ${d.clash}¢ on your Claude key.</span></form>` : `<div style="${say}">${SAID_CLASH_KEYLESS}</div>`}
    </div>`;
  return `${press}${r?.rows ? (r.pairs.length ? pairs(d, r.rows, r.pairs, SAID_CLASH_HEAD) : `<div style="margin-top:20px;${say}">${SAID_CLASH_NONE}</div>`) : ""}`;
}
function pairs(d: SaidPageData, rows: readonly SaidRow[], all: readonly Pair[], head: string = SAID_PAIRS): string {
  if (!all.length) return "";
  return `<section id="said-pairs" style="margin-top:28px"><h2 style="margin:0;font-size:20px;font-weight:600;letter-spacing:-0.015em">${head}</h2><div style="margin-top:4px;${say}">${SAID_PAIRS_SAYS}</div>
    ${all.map((p) => `<div style="margin-top:16px"><div data-content style="font-size:${SIZE.body};line-height:1.5">${esc(p.why)}</div><div style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:8px;align-items:start">${part(d, rows[p.a], true)}${part(d, rows[p.b], true)}</div></div>`).join("")}</section>`;
}

export function renderSaid(d: SaidPageData): string {
  const p = esc(d.projectId), state = d.one ? subjectNow(d.one, d.now) : null, rows = d.one?.rows ?? null, all = d.videos.length, left = d.not + d.failed;
  const add = `<form method="post" action="/p/${p}/said" style="margin:12px 0 0"><input type="hidden" name="do" value="videos"><input type="hidden" name="q" value="${esc(d.subject)}"><textarea name="links" rows="4" aria-label="${SAID_LINKS}" placeholder="${SAID_LINKS}" style="${field};display:block;width:100%;padding:12px 14px;line-height:1.5;resize:vertical"></textarea><button type="submit" style="${quiet};margin-top:8px">${SAID_ADD_GO}</button></form>`;
  /* How much of them has been read, and the press that has the rest read. */
  const reading = !all ? "" : `<div id="said-reading" role="status" style="margin-top:14px;${say}"><span data-content>${count(all, "video")}, ${d.read + d.silent === all ? "all read" : `${d.read + d.silent} read`}${d.silent ? `, ${d.silent} with no captions` : ""}${d.waiting ? `, ${d.waiting} being read` : ""}.</span>${d.waiting ? ` <span>${d.rests ? `<span data-content>${esc(d.rests)}</span>` : SAID_READING}</span>` : ""}</div>
    ${left ? (d.computer ? `<form method="post" action="/p/${p}/said" style="margin:10px 0 0"><input type="hidden" name="do" value="read"><input type="hidden" name="q" value="${esc(d.subject)}"><button type="submit" style="${quiet}"><span data-content>Read ${left === all ? (all === 1 ? "it" : `all ${all}`) : `the other ${left}`}</span></button></form>` : `<div style="margin-top:8px;${say}">${SAID_NO_COMPUTER}</div>`) : ""}`;
  const meaning = !d.subject || !d.read ? "" : state === "working"
    ? `<div id="said-wait" role="status" style="margin-top:22px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.body}">${SAID_WORKING}</div>`
    : rows && d.one!.videos >= d.read
      ? ""
      : `<div style="margin-top:22px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface}">${state === "failed" ? `<div data-content role="alert" style="margin-bottom:10px;font-size:${SIZE.body}">${esc(d.one!.why ?? "It didn’t come back. Try again.")}</div>` : ""}${rows ? `<div data-content style="margin-bottom:10px;font-size:${SIZE.body}">${count(d.read - d.one!.videos, "more video has", "more videos have")} been read since Claude went through it.</div>` : ""}
      ${d.key ? `<form method="post" action="/p/${p}/said" style="margin:0;display:flex;gap:10px 14px;align-items:center;flex-wrap:wrap"><input type="hidden" name="do" value="meaning"><input type="hidden" name="q" value="${esc(d.subject)}"><button type="submit" style="${strong}">${rows || state === "failed" ? SAID_AGAIN : SAID_MEANING}</button><span data-content style="${say}">Up to about ${d.cents}¢ on your Claude key.</span></form><div style="margin-top:10px;${say}">${SAID_MEANING_SAYS}</div>` : `<a href="/settings#keys" style="font-size:${SIZE.body};color:${C.ink}">${SAID_KEYLESS}</a>`}</div>`;
  const results = !d.subject ? "" : rows
    ? `<div style="margin-top:20px;${say}"><span data-content>${rows.length ? `${count(rows.length, "part")} about “${esc(d.subject)}”, oldest first.` : ""}</span> ${rows.length ? SAID_WHO : SAID_NONE_MEANING}</div>${pairs(d, rows, d.one!.pairs)}${years(d, rows)}`
    : d.read
      ? `<div style="margin-top:20px;${say}"><span data-content>${d.found.length ? `“${esc(d.subject)}” is said in ${count(d.found.length + d.more, "part")}, oldest first.${d.more ? ` These are the ${d.found.length} with the most of it.` : ""}` : ""}</span> ${d.found.length ? SAID_WHO : SAID_NONE}</div>${years(d, d.found)}`
      : "";
  return `<div id="said"${d.waiting || state === "working" || (!d.subject && d.all && subjectNow(d.all, d.now) === "working") ? ' data-going="1"' : ""}>
    <a href="/p/${p}/material" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to the material</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${SAID_HEAD}</h1>
    <p style="margin:10px 0 0;max-width:640px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${SAID_SAYS}</p>
    ${all ? `<form method="get" action="/p/${p}/said" style="margin:20px 0 0;display:flex;gap:8px;flex-wrap:wrap"><input data-content name="q" required maxlength="120" autocomplete="off" placeholder="${SAID_BOX}" value="${esc(d.subject)}" aria-label="${SAID_LABEL}" style="flex:1 1 260px;min-width:0;min-height:42px;${field}"><button type="submit" style="${strong}">${SAID_GO}</button></form>` : `<p style="margin:20px 0 0;font-size:${SIZE.body}">${SAID_NO_VIDEOS}</p>${add}`}
    ${d.others.length ? `<div style="margin-top:12px;display:flex;gap:6px;flex-wrap:wrap">${d.others.map((o) => `<a data-content href="/p/${p}/said?q=${encodeURIComponent(o)}" style="padding:6px 11px;border-radius:999px;background:${C.pill};color:${C.ink70};font-size:${SIZE.meta};text-decoration:none">${esc(o)}</a>`).join("")}</div>` : ""}
    ${reading}
    ${all ? `<details style="margin-top:10px"><summary style="cursor:pointer;padding:4px 0;font-size:${SIZE.secondary};color:${C.ink70}">${SAID_ADD}</summary>${add}</details>` : ""}
    ${meaning}${clashes(d)}
    <div id="said-found">${results}</div>
  </div>
<script type="module">
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-said-play]");
  if (!b) return;
  const row = b.closest(".said-part"), had = row.querySelector("iframe");
  document.querySelectorAll(".said-part iframe").forEach((f) => { f.closest(".said-part").querySelector("[data-said-play]").setAttribute("aria-expanded", "false"); f.parentNode.remove(); });
  if (had) return;
  const box = document.createElement("div"), f = document.createElement("iframe");
  box.style.cssText = "position:relative;margin-top:12px;aspect-ratio:16/9;border-radius:8px;overflow:hidden;background:#000";
  f.src = row.dataset.src; f.title = "The clip"; f.allow = "autoplay; encrypted-media; picture-in-picture"; f.referrerPolicy = "strict-origin-when-cross-origin"; f.allowFullscreen = true;
  f.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0";
  box.append(f);
  row.append(box);
  b.setAttribute("aria-expanded", "true");
});
/* Kept without losing the place: somebody keeping ten of these is going down a list. */
document.addEventListener("submit", async (e) => {
  const f = e.target.closest(".said-keep");
  if (!f) return;
  e.preventDefault();
  const b = f.querySelector("button");
  b.disabled = true;
  let ok = false;
  try { ok = (await fetch(f.action, { method: "POST", headers: { accept: "application/json" }, body: new URLSearchParams(new FormData(f)) })).ok; } catch (err) {}
  if (!ok) { b.disabled = false; f.submit(); return; }
  const s = document.createElement("span");
  s.textContent = "${SAID_KEPT}";
  f.replaceWith(s);
});
/* What is still being read or gone through comes by itself, and never under somebody watching one or typing. */
const again = () => {
  const s = document.getElementById("said");
  if (s.dataset.going !== "1") return;
  const busy = document.querySelector(".said-part iframe") || /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || "") || document.hidden;
  if (busy) return void setTimeout(again, 8000);
  location.reload();
};
setTimeout(again, document.getElementById("said-wait") ? 6000 : 20000);
</script>`;
}
