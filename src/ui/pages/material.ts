/**
 * MATERIAL: the page (src/material.ts, decision 89).
 *
 * One box at the top that takes anything, the pieces under it, and the script
 * beside them as far as it has got. Opening a piece puts it where the script
 * was, so the pieces stay in view while one is worked on.
 *
 * It is a plain page: every press is a form or a link, and works as one. The
 * small script at the end does the same presses without loading the page
 * again, so the place on it is kept.
 */
import { ACCENT, C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { fmt } from "../../rules.ts";
import { agoWords, MAX_TRIES, online, type FetchJob } from "../../home-fetch.ts";
import { youtubeId } from "../../find-embed.ts";
import { clipBar } from "./film-shot.ts";
import { drawingSvg, stillAt } from "../../sketch.ts";
import { clockSays, fileOf, graphicOf, WHOLE_S, type Piece, type PieceKind } from "../../material.ts";

export const KIND_SAYS: Record<PieceKind, string> = { quote: "Quote", clip: "Clip", link: "Link", photo: "Photo", figures: "Figures", note: "Note", question: "Question" };

export interface MaterialPageData {
  projectId: string;
  title: string;
  pieces: Piece[];
  jobs: ReadonlyMap<string, FetchJob>;
  /** The home downloader: whether this person can have it, whether it is set up, and when it last asked for work. */
  fetcher: { may: boolean; on: boolean; seenAt: number | null };
  /** The script so far: null when nothing has been written. */
  script: { totalS: number; parts: Array<{ title: string; line: string; secs: number }> } | null;
  /** The piece that is open, by id. */
  open?: string | null;
  /** Why the last thing done couldn't be. */
  problem?: string | null;
  /** Words sent that couldn't be used, back in the box they came from. */
  kept?: { add?: string; script?: string };
  now?: number;
}

const field = `width:100%;box-sizing:border-box;font-family:${FONT.ui};font-size:${SIZE.body};line-height:1.5;color:${C.ink};background:${C.canvas};border:none;border-radius:${RADIUS.input};padding:9px 11px;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.1)`;
const label = `display:block;margin:14px 0 5px;font-size:${SIZE.meta};color:${C.ink45}`;
const strong = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:8px 15px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};cursor:pointer`;
const quiet = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:8px 13px;border-radius:${RADIUS.button};border:none;background:transparent;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);color:${C.ink};cursor:pointer;text-decoration:none;display:inline-block`;
const side = `padding:18px;border-radius:14px;background:${C.surface};box-shadow:inset 0 0 0 1px ${C.hairline}`;

const tag = (text: string, tone: "green" | "cyan" | "quiet"): string =>
  `<span data-content class="mat-tag" style="${tone === "green" ? `background:rgba(94,201,143,0.13);color:${ACCENT.green}` : tone === "cyan" ? `background:rgba(94,184,201,0.14);color:${ACCENT.cyan}` : `background:${C.pill};color:${C.ink70}`}">${esc(text)}</span>`;

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};
/** "2:14 to 2:31", "from 2:14", or nothing said. */
const partSays = (p: Piece): string => (p.from_s === null ? "" : p.to_s !== null ? `${clockSays(p.from_s)} to ${clockSays(p.to_s)}` : `from ${clockSays(p.from_s)}`);

/** Where a clip is, in a few words for its card and a sentence for its own page. */
export function clipStands(p: Piece, j: FetchJob | undefined, f: MaterialPageData["fetcher"], now = Date.now()): { tag: string; tone: "green" | "cyan" | "quiet"; line: string; again?: boolean } | null {
  const part = partSays(p);
  if (p.r2_key) return { tag: part ? `Ready, ${part}` : "Ready", tone: "green", line: "Your own file, ready to use." };
  if (!f.may) return null;
  if (!f.on) return { tag: "Linked", tone: "quiet", line: "Turn on the home downloader in Settings and your computer fetches this." };
  if (!j) return null;
  if (j.status === "done") {
    const to = (j.from_s ?? 0) + (j.seconds ?? 0), all = (j.from_s ?? 0) === 0 && j.seconds !== null && j.to_s !== null && j.seconds < j.to_s - 1;
    return { tag: part ? `Fetched, ${part}` : "Fetched", tone: "green", line: all ? "The whole video is here." : j.seconds !== null ? `Here from ${clockSays(j.from_s ?? 0)} to ${clockSays(to)}. Say a part outside that and your computer fetches it.` : "It’s here." };
  }
  if (j.status === "failed") return { tag: "Couldn’t fetch it", tone: "quiet", line: `Your computer couldn’t get this: ${j.error || "it gave no reason"}`, again: true };
  if (j.status === "claimed") return { tag: "Your computer is fetching it", tone: "cyan", line: "Your computer is fetching this now." };
  if (j.not_before && j.not_before > now) return { tag: "Not out yet", tone: "cyan", line: (j.error || "").replace(/^Waiting: /, "") || "It isn’t out yet. Your computer will ask again." };
  if (!online(f.seenAt, now)) return { tag: "Waiting for your computer", tone: "cyan", line: `Waiting for your computer, which last checked in ${agoWords(f.seenAt, now)}.` };
  return { tag: "Next to fetch", tone: "cyan", line: j.tries ? `It didn’t work, and your computer will try again (${j.tries} of ${MAX_TRIES}): ${j.error ?? ""}` : p.from_s === null ? `Your computer will fetch it in the next minute or so: all of it, up to ${WHOLE_S / 60} minutes.` : "Your computer will fetch it in the next minute or so." };
}

/** What a piece looks like, or null for one that is only words. */
function face(p: Piece, j: FetchJob | undefined): string | null {
  const g = graphicOf(p);
  if (g && "drawing" in g) return drawingSvg(g.drawing, stillAt(8), 8);
  if (p.kind === "photo" && p.r2_key) return `<img src="/media/${esc(p.r2_key)}" alt="" loading="lazy" decoding="async">`;
  if (p.kind !== "clip") return null;
  const file = fileOf(p, j);
  if (file) return `<video src="/media/${esc(file.key)}#t=${Math.max(0, (p.from_s ?? 0) - file.startsAt + 0.5).toFixed(1)}" preload="metadata" muted playsinline tabindex="-1"></video>`;
  const yt = p.url ? youtubeId(p.url) : null;
  return yt ? `<img src="https://i.ytimg.com/vi/${yt}/hqdefault.jpg" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentElement.remove()">` : null;
}

/** A piece's name on its card: its own words where it has them, and its page's name where it is a link. */
const headOf = (p: Piece): string => (p.kind === "clip" || p.kind === "link" ? p.title || p.note || (p.url ? hostOf(p.url) : "A clip") : p.kind === "photo" ? p.note || "A photo" : p.kind === "figures" ? p.who || p.words.split("\n")[0] : p.words);

function card(p: Piece, d: MaterialPageData, now: number): string {
  const j = d.jobs.get(p.id), pic = face(p, j), g = graphicOf(p), st = p.kind === "clip" ? clipStands(p, j, d.fetcher, now) : null;
  /* A drawn quote says its words in its picture; under it goes whose they are, and what was noted. */
  const drawnQuote = p.kind === "quote" && !!pic && !!p.who;
  const under = drawnQuote ? p.note : p.kind === "quote" ? p.who : p.kind === "clip" || p.kind === "link" ? (p.title && p.note ? p.note : p.who) : p.kind === "note" || p.kind === "question" ? p.note : null;
  const part = p.kind === "clip" && p.from_s !== null && p.to_s !== null ? `<span data-content class="mat-len">${clockSays(p.to_s - p.from_s)}</span>` : "";
  const open = d.open === p.id;
  return `<a class="mat-card" data-kind="${p.kind}" href="/p/${esc(d.projectId)}/material?piece=${esc(p.id)}" data-swap${open ? ' aria-current="true"' : ""} style="background:${open ? C.raised : C.surface};box-shadow:inset 0 0 0 1px ${open ? "rgba(236,236,241,0.32)" : C.hairline};color:${C.ink}">
    ${pic ? `<span class="mat-face">${pic}${part}</span>` : ""}
    <span class="mat-says"><span style="display:block;font-size:${SIZE.meta};color:${C.ink45}">${KIND_SAYS[p.kind]}</span>
    <span data-content class="mat-head${pic || p.kind === "link" ? "" : " mat-words"}">${esc(drawnQuote ? p.who! : headOf(p))}</span>
    ${under ? `<span data-content class="mat-under" style="color:${C.ink70}">${esc(under)}</span>` : ""}
    ${st ? tag(st.tag, st.tone) : g ? ("drawing" in g ? tag("Graphic ready", "green") : tag("No graphic yet", "quiet")) : ""}</span>
  </a>`;
}

const hidden = (k: string, v: string): string => `<input type="hidden" name="${k}" value="${esc(v)}">`;

/** One piece, open: everything about it that can be changed. */
function piecePanel(p: Piece, d: MaterialPageData, now: number): string {
  const j = d.jobs.get(p.id), base = `/p/${esc(d.projectId)}/material`, file = fileOf(p, j), g = graphicOf(p), st = p.kind === "clip" ? clipStands(p, j, d.fetcher, now) : null, pic = p.kind === "clip" && file ? null : face(p, j);
  const text = (name: string, says: string, v: string | null, more = ""): string => `<label for="mat-${name}" style="${label}">${says}</label><input id="mat-${name}" name="${name}" type="text" value="${esc(v ?? "")}" ${more} style="${field}">`;
  const area = (name: string, says: string, v: string | null, rows: number): string => `<label for="mat-${name}" style="${label}">${says}</label><textarea data-content id="mat-${name}" name="${name}" rows="${rows}" style="${field};resize:vertical">${esc(v ?? "")}</textarea>`;
  const worded = p.kind === "quote" || p.kind === "note" || p.kind === "question" || p.kind === "figures";
  const clip = p.kind === "clip";
  return `<div class="mat-piece" style="${side}">
    <div style="display:flex;align-items:center;gap:10px"><span style="flex:1;font-size:${SIZE.body};font-weight:600">${KIND_SAYS[p.kind]}</span><a href="${base}" data-swap class="mat-close" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">Close</a></div>
    ${clip && file ? `<video class="mat-play" src="/media/${esc(file.key)}#t=${Math.max(0, (p.from_s ?? 0) - file.startsAt).toFixed(1)}" data-starts="${file.startsAt}" playsinline preload="metadata"></video>${clipBar("")}` : pic ? `<span class="mat-face" style="margin-top:12px;border-radius:8px">${pic}</span>` : ""}
    ${st ? `<div data-content style="margin-top:10px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${esc(st.line)}</div>` : ""}
    ${st?.again ? `<form method="post" action="${base}" data-swap style="margin:8px 0 0">${hidden("do", "again")}${hidden("piece", p.id)}<button type="submit" style="${quiet}">Try again</button></form>` : ""}
    ${g && "why" in g ? `<div data-content style="margin-top:10px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${esc(g.why)}</div>` : ""}
    <form method="post" action="${base}" data-swap style="margin:0">${hidden("do", "save")}${hidden("piece", p.id)}
      ${worded ? area("words", p.kind === "quote" ? "The words" : p.kind === "figures" ? "One a line, like 1990: 40" : p.kind === "question" ? "The question" : "The note", p.words, p.kind === "question" ? 3 : 6) : ""}
      ${p.kind === "figures" ? text("who", "What they’re figures of", p.who, 'maxlength="300"') : p.kind === "note" || p.kind === "question" ? "" : text("who", p.kind === "quote" ? "Who said it, and when" : "Whose it is", p.who, 'maxlength="300"')}
      ${clip ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div>${text("from", "Starts at", p.from_s === null ? "" : clockSays(p.from_s), 'placeholder="2:14" inputmode="numeric"')}${file ? `<button type="button" class="mat-mark" data-mark="from" style="${quiet};margin-top:6px;padding:5px 10px;font-size:${SIZE.meta}">Start here</button>` : ""}</div><div>${text("to", "Ends at", p.to_s === null ? "" : clockSays(p.to_s), 'placeholder="2:31" inputmode="numeric"')}${file ? `<button type="button" class="mat-mark" data-mark="to" style="${quiet};margin-top:6px;padding:5px 10px;font-size:${SIZE.meta}">End here</button>` : ""}</div></div>` : ""}
      ${p.kind === "note" ? "" : area("note", "Your note on it", p.note, 2)}
      ${p.r2_key ? "" : text("url", p.kind === "clip" || p.kind === "link" ? "The link" : "Where it’s from (a link)", p.url, 'maxlength="600"')}
      ${text("part_of", "What it goes with", p.part_of, 'maxlength="60" list="mat-groups" placeholder="A name of your own"')}
      ${p.r2_key ? hidden("kind", p.kind) : `<label for="mat-kind" style="${label}">What it is</label><select id="mat-kind" name="kind" style="${field}">${(Object.keys(KIND_SAYS) as PieceKind[]).filter((k) => k !== "photo").map((k) => `<option value="${k}"${k === p.kind ? " selected" : ""}>${KIND_SAYS[k]}</option>`).join("")}</select>`}
      <div class="mat-foot" style="background:${C.surface}"><button type="submit" style="${strong}">Save</button>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noreferrer" style="${quiet}">Open the page</a>` : ""}<button type="submit" name="do" value="away" style="${quiet};box-shadow:none;color:${C.ink45};margin-left:auto">Put away</button></div>
    </form>
  </div>`;
}

/** The script as far as it has got, with a box for the next part of it. */
function scriptPanel(d: MaterialPageData): string {
  const s = d.script, base = `/p/${esc(d.projectId)}`;
  return `<div class="mat-script" style="${side}">
    <div style="display:flex;align-items:baseline;gap:10px"><span style="flex:1;font-size:${SIZE.body};font-weight:600">Script, so far</span>${s ? `<a href="${base}/film" style="font-size:${SIZE.secondary};font-weight:600;color:${C.ink}">Open the film</a>` : ""}</div>
    ${s ? `<div data-content style="margin-top:4px;font-size:${SIZE.meta};color:${C.ink45}">${s.parts.length} ${s.parts.length === 1 ? "part" : "parts"}, ${fmt(Math.round(s.totalS))}</div>
    <div class="mat-parts">${s.parts.map((p) => `<div style="margin-top:14px"><div data-content style="font-size:${SIZE.body};font-weight:600;line-height:1.4">${esc(p.title)}</div><div data-content class="mat-line" style="color:${C.ink45}">${esc(p.line)}</div></div>`).join("")}</div>` : `<div style="margin-top:6px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">Nothing yet, and it can wait. Keep collecting, and add a part here when you have one.</div>`}
    <details class="mat-add-part"${d.kept?.script ? " open" : ""} style="margin-top:16px;padding-top:14px;border-top:1px solid ${C.hairline}"><summary style="cursor:pointer;font-size:${SIZE.secondary};font-weight:600;color:${C.ink70}">Add a part</summary>
      <form method="post" action="${base}/material" data-swap style="margin:10px 0 0">${hidden("do", "script")}
        <textarea data-content name="script" required rows="9" aria-label="The words of this part" placeholder="# What this part is called" style="${field};resize:vertical">${esc(d.kept?.script ?? "")}</textarea>
        <div style="margin-top:6px;font-size:${SIZE.meta};line-height:1.6;color:${C.ink45}">Write what you’ll say. A line starting with # names the part. It goes after what’s there, and you can change it later.</div>
        <button type="submit" style="${strong};margin-top:10px">Add it to the script</button>
      </form></details>
  </div>`;
}

/** The pieces in the groups the person named, newest group first, with the ones in no group last. */
export function groupsOf(pieces: Piece[]): Array<{ name: string | null; pieces: Piece[] }> {
  const by = new Map<string, { name: string | null; pieces: Piece[] }>();
  for (const p of pieces) {
    const k = p.part_of?.toLowerCase() ?? "";
    if (!by.has(k)) by.set(k, { name: p.part_of, pieces: [] });
    by.get(k)!.pieces.push(p);
  }
  return [...by.entries()].sort(([a], [b]) => Number(a === "") - Number(b === "")).map(([, g]) => g);
}

export function renderMaterial(d: MaterialPageData): string {
  const now = d.now ?? Date.now(), base = `/p/${esc(d.projectId)}/material`, here = d.pieces.filter((p) => !p.off_at), away = d.pieces.filter((p) => p.off_at), groups = groupsOf(here), open = d.pieces.find((p) => p.id === d.open);
  const names = groups.flatMap((g) => (g.name ? [g.name] : []));
  const waiting = here.some((p) => p.kind === "clip" && ["queued", "claimed"].includes(d.jobs.get(p.id)?.status ?? ""));
  return `<div id="material" data-project="${esc(d.projectId)}"${waiting ? " data-waiting" : ""}>
    <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap"><h1 data-content style="margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${esc(d.title)}</h1><span data-content style="font-size:${SIZE.secondary};color:${C.ink45}">${here.length ? `${here.length} ${here.length === 1 ? "piece" : "pieces"} of material` : "Material"}</span></div>
    <div class="mat-cols">
      <div class="mat-main">
        <form method="post" action="${base}" data-swap class="mat-box" style="margin:0">${hidden("do", "add")}
          <textarea data-content name="add" rows="1" aria-label="Add a piece" placeholder="Paste a link, a quote, a thought or a question" style="font-family:${FONT.ui};font-size:${SIZE.quote};color:${C.ink}">${esc(d.kept?.add ?? "")}</textarea>
          <div class="mat-box-foot"><input name="part_of" type="text" maxlength="60" list="mat-groups" aria-label="What it goes with" placeholder="Goes with…" value="${esc(open?.part_of ?? "")}" style="font-family:${FONT.ui};font-size:${SIZE.secondary};color:${C.ink}">
            <label class="mat-file" style="${quiet};cursor:pointer">Add a file<input type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"></label>
            <button type="submit" style="${strong}">Add</button></div>
          <datalist id="mat-groups">${names.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
        </form>
        <div class="mat-said" data-content role="status" style="font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}">${esc(d.problem ?? "")}</div>
        ${here.length ? "" : `<div class="mat-empty" style="color:${C.ink70}"><p style="margin:0;font-size:${SIZE.quote};color:${C.ink}">Start with anything you have.</p><p style="margin:10px 0 0">Put quotation marks around a quote and a dash before who said it, and it’s drawn as a graphic you can use.</p><p style="margin:8px 0 0">${d.fetcher.may ? "Paste a video’s link with the part you want, like 2:14 to 2:31, and your computer fetches it." : "Paste a video’s link with the part you want, like 2:14 to 2:31."}</p><p style="margin:8px 0 0">Nothing has to be in order, and there’s no script to write first.</p></div>`}
        ${groups.map((g) => `${groups.length > 1 || g.name ? `<h2 style="margin:28px 0 12px;font-size:${SIZE.body};font-weight:600"><span data-content>${esc(g.name ?? "Loose")}</span> <span data-content style="font-weight:400;color:${C.ink45}">${g.pieces.length}</span></h2>` : `<div style="height:20px"></div>`}<div class="mat-grid">${g.pieces.map((p) => card(p, d, now)).join("")}</div>`).join("")}
        ${away.length ? `<details class="mat-away" style="margin-top:32px"><summary style="cursor:pointer;font-size:${SIZE.secondary};color:${C.ink45}">Put away <span data-content>${away.length}</span></summary>${away.map((p) => `<form method="post" action="${base}" data-swap style="margin:10px 0 0;display:flex;gap:12px;align-items:center">${hidden("do", "back")}${hidden("piece", p.id)}<span data-content style="flex:1;min-width:0;font-size:${SIZE.secondary};color:${C.ink70};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(headOf(p))}</span><button type="submit" style="${quiet};padding:5px 10px;font-size:${SIZE.meta}">Put back</button></form>`).join("")}</details>` : ""}
      </div>
      <div class="mat-side">${open && !open.off_at ? piecePanel(open, d, now) : scriptPanel(d)}</div>
    </div>
  </div>${SCRIPT}`;
}

/* The same presses, without loading the page again. Plain words to the browser: no build step touches what is between the tags. */
const SCRIPT = `<script type="module">(() => {
  const root = () => document.getElementById("material");
  const say = (t) => { const s = root().querySelector(".mat-said"); if (s) s.textContent = t; };
  let turn = 0;
  const swap = async (url, init, to) => {
    const mine = ++turn, r = await fetch(url, init), doc = new DOMParser().parseFromString(await r.text(), "text/html"), next = doc.getElementById("material");
    if (!next) { location.href = r.url || url; return; }
    if (mine !== turn) return;
    const typed = root().querySelector("[name=add]"), had = typed && init.keep ? typed.value : "", parts = root().querySelector(".mat-parts"), at = parts ? parts.scrollTop : 0;
    root().replaceWith(document.importNode(next, true));
    if (had) root().querySelector("[name=add]").value = had;
    const p2 = root().querySelector(".mat-parts"); if (p2) p2.scrollTop = at;
    history.replaceState(null, "", to || r.url || url);
    grow();
    document.dispatchEvent(new Event("page-part"));
    if (init.show) { const s = root().querySelector(".mat-side"), b = s.getBoundingClientRect(); if (b.top > innerHeight - 80 || b.bottom < 80) s.scrollIntoView({ block: "start", behavior: "smooth" }); }
  };
  const failed = () => say("That didn\\u2019t go through. Check your connection and try again.");
  const grow = () => { const t = root().querySelector("[name=add]"); if (t) { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 260) + "px"; } };
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[data-swap]");
    if (a && root().contains(a) && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { e.preventDefault(); swap(a.href, { keep: true, show: a.classList.contains("mat-card") }).catch(() => { location.href = a.href; }); return; }
    const m = e.target.closest && e.target.closest(".mat-mark");
    if (m) {
      const v = root().querySelector(".mat-play"), s = Math.max(0, Math.round(v.currentTime + Number(v.dataset.starts || 0))), h = Math.floor(s / 3600), two = (n) => String(n).padStart(2, "0");
      root().querySelector("#mat-" + m.dataset.mark).value = (h ? h + ":" + two(Math.floor(s % 3600 / 60)) : Math.floor(s / 60)) + ":" + two(s % 60);
    }
  });
  document.addEventListener("submit", (e) => {
    const f = e.target;
    if (!f.matches("form[data-swap]") || !root().contains(f)) return;
    e.preventDefault();
    const body = new FormData(f), b = e.submitter;
    if (b && b.name) body.set(b.name, b.value);
    if (body.get("do") === "add" && !String(body.get("add")).trim()) { f.querySelector("[name=add]").focus(); return; }
    if (b) { b.disabled = true; b.style.opacity = "0.6"; }
    const back = () => { if (b) { b.disabled = false; b.style.opacity = ""; } };
    swap(f.getAttribute("action"), { method: "POST", body: new URLSearchParams(body), keep: body.get("do") !== "add" }).then(() => { back(); if (body.get("do") === "add") { if (!root().querySelector("[name=add]").value) root().querySelector(".mat-box [name=part_of]").value = body.get("part_of"); root().querySelector("[name=add]").focus(); } }).catch(() => { back(); failed(); });
  });
  document.addEventListener("input", (e) => { if (e.target.name === "add") grow(); });
  document.addEventListener("keydown", (e) => {
    if (e.target.name === "add" && e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); }
    if (e.key === "Escape") { const c = root().querySelector(".mat-close"); if (c && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) c.click(); }
  });
  const send = async (files) => {
    const list = [...files], url = "/api/material/" + root().dataset.project, name = root().querySelector(".mat-box [name=part_of]").value;
    let put = 0, why = "";
    for (const [i, file] of list.entries()) {
      say("Adding " + (i + 1) + " of " + list.length + "\\u2026");
      const r = await fetch(url + "?part_of=" + encodeURIComponent(name) + "&name=" + encodeURIComponent(file.name), { method: "POST", headers: { "content-type": file.type || "application/octet-stream" }, body: file }).catch(() => null), j = r ? await r.json().catch(() => ({})) : {};
      if (r && r.ok) put++; else why = j.error || "That file didn\\u2019t go through. Try it again.";
    }
    if (put) await swap(location.pathname, { keep: true }).catch(failed);
    say(why);
  };
  document.addEventListener("change", (e) => { if (e.target.matches(".mat-file input") && e.target.files.length) send(e.target.files); });
  document.addEventListener("dragover", (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) e.preventDefault(); });
  document.addEventListener("drop", (e) => { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); send(e.dataTransfer.files); } });
  document.addEventListener("paste", (e) => { const fs = [...(e.clipboardData ? e.clipboardData.files : [])]; if (fs.length) { e.preventDefault(); send(fs); } });
  /* While the computer is fetching, look again now and then, and leave alone whatever somebody is in the middle of. */
  setInterval(() => {
    const v = root().querySelector(".mat-play"), busy = document.hidden || root().querySelector("details[open]") || (v && !v.paused) || (root().contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) || root().querySelector(".mat-piece");
    if (root().hasAttribute("data-waiting") && !busy) swap(location.href, { keep: true }).catch(() => {});
  }, 20000);
  grow();
})();</script>`;

/** Start one: a name, and nothing else. */
export function renderCollect(d: { title?: string; problem?: string | null } = {}): string {
  return `<div style="max-width:560px;margin:0 auto">
    <h1 style="margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">Start collecting</h1>
    <div style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">For a film with no script yet. Put in clips, quotes, figures, photos, notes and questions as you find them, in any order. The script comes later, a part at a time.</div>
    ${d.problem ? `<div data-content role="alert" style="margin-top:14px;font-size:${SIZE.secondary};color:${C.ink}">${esc(d.problem)}</div>` : ""}
    <form method="post" action="/collect" style="margin:18px 0 0"><label for="collect-title" style="${label}">What it’s called, for now</label>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><input id="collect-title" name="title" type="text" required maxlength="140" autofocus value="${esc(d.title ?? "")}" style="${field};flex:1 1 240px;width:auto"><button type="submit" style="${strong}">Start</button></div></form>
  </div>`;
}
