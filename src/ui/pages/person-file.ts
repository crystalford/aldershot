/**
 * THE FILE ON ONE PERSON (src/person-file.ts, decision 260): what they have
 * said down the left by year, each to be played or picked for a new video,
 * with one box that searches everything of theirs whose words have been read;
 * and down the right the facts and notes, and what has been said about them
 * already in the person's own lines.
 */
import type { PersonFile, Quote } from "../../person-file.ts";
import { clock } from "../../footage-parts.ts";
import { youtubeId } from "../../find-embed.ts";
import { dayOf } from "../../video-about.ts";
import { esc } from "../shell.ts";
import type { Story } from "../../story.ts";
import { storiesPart } from "./story.ts";
import { channelsPart, freshPart } from "./channel-watch.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const FILE = {
  open: "Open the file on them", said: "What they’ve said", saidSays: "Every clip of theirs that’s heard in your projects, and every quote you’ve saved, by the day its video went up. Tick some to start a video from them.",
  none: "No clip of theirs is heard in a project yet, and no quote of theirs is saved.", find: "Search everything they’ve said", look: "Search", looking: "Looking…", nowhere: "That isn’t said in any of them whose words have been read.",
  start: "Start a video with these", save: "Save to a project", pick: "Tick a quote first.", kept: "They’re saved there.", lost: "Those quotes have no video to play them from.",
  facts: "Facts and notes", add: "Add a fact", what: "What happened, or what’s true", day: "When, like 2014 or 2014-06-02", link: "A link to where it’s from", keep: "Keep it", drop: "Take it out", noFacts: "Nothing yet. A fact you add here is there for every video about them.",
  lines: "What you’ve said about them", linesSays: "Your own lines that name them, so you don’t say it twice or disagree with yourself.", noLines: "No line of yours names them yet.", videos: "Their videos", no: "No date",
} as const;

const KIND = { note: "Note", figures: "Figures", question: "Question", fact: "" } as const;
const btn = `padding:9px 15px;border-radius:${RADIUS.button};border:none;font:inherit;font-size:${SIZE.body};font-weight:600;cursor:pointer`, under = `text-decoration:underline;text-underline-offset:3px`;
const box = `width:100%;box-sizing:border-box;padding:9px 11px;border-radius:${RADIUS.button};border:none;background:${C.canvas};color:${C.ink};font:inherit;font-size:${SIZE.body}`;
const head = (t: string, says = ""): string => `<h2 style="margin:0;font-size:16px;font-weight:600">${t}</h2>${says ? `<p style="margin:5px 0 0;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${says}</p>` : ""}`;
const empty = (t: string): string => `<p style="margin:14px 0 0;font-size:${SIZE.body};line-height:1.55;color:${C.ink70}">${t}</p>`;
const playAt = (url: string, s: number): string => { const id = youtubeId(url); return id ? `https://www.youtube.com/watch?v=${id}&t=${Math.floor(s)}s` : url; };

function quoteRow(q: Quote): string {
  const where = q.in.map((x) => (x.at ? `<a data-content href="/p/${esc(x.id)}/film/shot?at=${encodeURIComponent(x.at)}">${esc(x.name)}</a>` : `<span data-content>${esc(x.name)}</span> <span>(saved)</span>`)).join(", ");
  return `<div class="pf-q"><label><input type="checkbox" name="quote" value="${esc(q.id)}"${q.url ? "" : " disabled"}><span data-content>“${esc(q.words)}”</span></label>
    <div class="pf-by"><span data-content>${esc(dayOf(q.day) || FILE.no)}</span>${q.url ? `<a data-content href="${esc(playAt(q.url, q.from))}" target="_blank" rel="noopener noreferrer">${clock(q.from)}</a>` : ""}<span>${where}</span></div></div>`;
}

export function renderPersonFile(f: PersonFile, o: { films: ReadonlyArray<{ id: string; title: string }>; says?: string; stories?: readonly Story[]; fresh?: Parameters<typeof freshPart>[1]; watched?: Parameters<typeof channelsPart>[1]; could?: Parameters<typeof channelsPart>[2] }): string {
  const years = new Map<string, Quote[]>(), dated = f.videos.flatMap((v) => (v.dated && v.day ? [v.day.slice(0, 4)] : [])).sort(), g = esc(f.group.id);
  for (const q of f.quotes) { const y = q.day?.slice(0, 4) ?? FILE.no; years.set(y, [...(years.get(y) ?? []), q]); }
  const n = (k: number, one: string, more: string): string => `${k} ${k === 1 ? one : more}`;
  const sum = [`${n(f.videos.length, "video", "videos")}${dated.length ? (dated[0] === dated.at(-1) ? ` from ${dated[0]}` : ` from ${dated[0]} to ${dated.at(-1)}`) : ""}`, n(f.quotes.length, "quote", "quotes"), f.films.length ? `in ${n(f.films.length, "project", "projects")}` : ""].filter(Boolean).join(", ");
  const facts = [...f.notes].sort((a, b) => (a.day ?? "9999").localeCompare(b.day ?? "9999"));
  return `<a href="/footage?g=${g}" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ <span>Footage</span></a><div style="height:12px"></div>
  <h1 data-content style="margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em;line-height:1.2;overflow-wrap:anywhere">${esc(f.group.name)}</h1><p data-content style="margin:6px 0 0;font-size:${SIZE.body};color:${C.ink70}">${esc(sum)}</p>
  ${o.says ? `<p role="status" data-content style="margin:14px 0 0;font-size:${SIZE.body}">${esc(o.says)}</p>` : ""}
  <form class="pf-find" id="pf-find"><input type="search" name="q" placeholder="${FILE.find}" aria-label="${FILE.find}" autocomplete="off"><button style="${btn};background:${C.active};color:${C.ink}">${FILE.look}</button></form><div id="pf-hits" role="status" data-content hidden></div>
  ${freshPart(f.group.id, o.fresh ?? [])}
  <div class="pf">
    <section style="min-width:0">${head(FILE.said, FILE.saidSays)}
      ${f.quotes.length ? `<form method="post" action="/footage/file" id="pf-form"><input type="hidden" name="g" value="${g}">${[...years].map(([y, qs]) => `<h3 class="pf-y" data-content>${esc(y)}</h3><div class="pf-card">${qs.map(quoteRow).join("")}</div>`).join("")}
        <div class="pf-do"><span id="pf-n" role="status" data-content></span><span style="flex:1"></span>${o.films.length ? `<button name="do" value="save" style="${btn};background:${C.active};color:${C.ink}">${FILE.save}</button><select name="film" aria-label="${FILE.save}">${o.films.map((x) => `<option value="${esc(x.id)}" data-content>${esc(x.title || "Untitled")}</option>`).join("")}</select>` : ""}<button name="do" value="start" style="${btn};background:${C.ink};color:${C.canvas}">${FILE.start}</button></div></form>` : empty(FILE.none)}</section>
    <div style="min-width:0;display:grid;gap:40px;align-content:start">
      <section>${head(FILE.facts)}
        ${facts.length ? `<div class="pf-card" style="margin-top:12px">${facts.map((x) => `<div class="pf-q"><p data-content>${esc(x.words)}</p><div class="pf-by">${x.day ? `<span data-content>${esc(x.day.length === 10 ? dayOf(x.day) || x.day : x.day)}</span>` : ""}${KIND[x.kind] ? `<span>${KIND[x.kind]}</span>` : ""}${x.url ? `<a data-content href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.url.replace(/^https?:\/\/(?:www\.)?/, "").split("/")[0])}</a>` : ""}${x.film ? `<a data-content href="/p/${esc(x.film)}">${esc(x.name)}</a>` : `<form method="post" action="/footage/file"><input type="hidden" name="g" value="${g}"><input type="hidden" name="fact" value="${esc(x.id)}"><button name="do" value="drop">${FILE.drop}</button></form>`}</div></div>`).join("")}</div>` : empty(FILE.noFacts)}
        <details class="pf-add"><summary>${FILE.add}</summary><form method="post" action="/footage/file"><input type="hidden" name="g" value="${g}"><label>${FILE.what}<textarea name="words" required rows="2" maxlength="2000" style="${box};resize:vertical"></textarea></label><label>${FILE.day}<input name="day" pattern="\\d{4}(-\\d{2}(-\\d{2})?)?" autocomplete="off" style="${box}"></label><label>${FILE.link}<input name="url" type="url" autocomplete="off" style="${box}"></label><button name="do" value="fact" style="${btn};justify-self:start;background:${C.ink};color:${C.canvas}">${FILE.keep}</button></form></details></section>
      ${storiesPart(f.group.id, o.stories ?? [])}
      ${channelsPart(f.group.id, o.watched ?? [], o.could ?? [])}
      <section>${head(FILE.lines, FILE.linesSays)}${f.lines.length ? `<div class="pf-card" style="margin-top:12px">${f.lines.map((l) => `<div class="pf-q"><p data-content>${esc(l.words)}</p><div class="pf-by"><a data-content href="/p/${esc(l.film)}/film/shot?at=${encodeURIComponent(l.at)}">${esc(l.name)}</a></div></div>`).join("")}</div>` : empty(FILE.noLines)}</section>
    </div>
  </div>
  <style>.pf{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:44px;margin-top:34px;align-items:start}
  .pf-find{display:flex;gap:8px;margin-top:22px;max-width:640px}.pf-find input{flex:1;min-width:0;padding:12px 15px;border:none;border-radius:10px;background:${C.surface};color:${C.ink};font:inherit;font-size:15px}
  #pf-hits{max-width:860px;margin-top:12px;font-size:${SIZE.body};line-height:1.55;color:${C.ink70}}#pf-hits a{display:block;padding:10px 0;border-top:1px solid ${C.hairline};color:${C.ink};text-decoration:none}#pf-hits a small{display:block;font-size:${SIZE.secondary};color:${C.ink45}}
  .pf-y{margin:22px 0 8px;font-size:${SIZE.body};font-weight:600}.pf-card{border-radius:${RADIUS.card};overflow:hidden;background:${C.surface}}
  .pf-q{padding:12px 14px;content-visibility:auto;contain-intrinsic-size:auto 74px}.pf-q+.pf-q{border-top:1px solid ${C.hairline}}.pf-q:has(input:checked){background:${C.active}}.pf-q label{display:flex;gap:12px;font-size:14.5px;line-height:1.55;cursor:pointer;overflow-wrap:anywhere}.pf-q label input{flex:none;width:16px;height:16px;margin:4px 0 0;accent-color:${C.ink}}.pf-q p{margin:0;font-size:${SIZE.body};line-height:1.55;overflow-wrap:anywhere}
  .pf-by{display:flex;gap:4px 14px;flex-wrap:wrap;margin-top:5px;font-size:${SIZE.secondary};color:${C.ink45}}.pf-q label+.pf-by{padding-left:28px}.pf-by a,.pf-by button{padding:0;border:none;background:none;color:${C.ink70};font:inherit;${under};cursor:pointer}
  .pf-do{position:sticky;bottom:0;z-index:2;display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 0;background:${C.canvas};font-size:${SIZE.body};color:${C.ink70}}.pf-do select{max-width:min(230px,100%);padding:9px 11px;border-radius:${RADIUS.button};border:none;background:${C.active};color:${C.ink};font:inherit;font-size:${SIZE.body}}
  .pf-add{margin-top:12px}.pf-add summary{cursor:pointer;font-size:${SIZE.body};font-weight:600}.pf-add form{display:grid;gap:10px;margin-top:10px;padding:14px;border-radius:${RADIUS.card};background:${C.surface}}.pf-add label{display:grid;gap:5px;font-size:${SIZE.secondary};color:${C.ink70}}
  @media (width<900px){.pf{grid-template-columns:minmax(0,1fr)}}</style>
  <script type="module">
  const form = document.getElementById("pf-form"), n = document.getElementById("pf-n"), find = document.getElementById("pf-find"), hits = document.getElementById("pf-hits");
  const on = () => form.querySelectorAll("input[name=quote]:checked").length, tell = () => { const k = on(); n.textContent = k ? k + (k === 1 ? " quote" : " quotes") : ""; };
  if (form) { form.addEventListener("change", tell); form.addEventListener("submit", (e) => { if (!on()) { e.preventDefault(); n.textContent = ${JSON.stringify(FILE.pick)}; } }); tell(); }
  find.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = find.q.value.trim();
    if (!q) { hits.hidden = true; return; }
    hits.hidden = false; hits.textContent = ${JSON.stringify(FILE.looking)};
    try {
      const j = await (await fetch("/footage/file/said?g=" + encodeURIComponent(${JSON.stringify(f.group.id)}) + "&q=" + encodeURIComponent(q))).json();
      hits.replaceChildren(...(j.hits.length ? [] : [document.createTextNode(${JSON.stringify(FILE.nowhere)})]), ...j.hits.map((h) => { const a = document.createElement("a"), s = document.createElement("small"); a.href = h.href; a.textContent = "“" + h.line + "”"; s.textContent = h.by + (h.more ? ", and " + h.more + " more in this one" : ""); a.append(s); return a; }));
    } catch (x) { hits.textContent = "That didn’t come back. Try again."; }
  });
  </script>`;
}
