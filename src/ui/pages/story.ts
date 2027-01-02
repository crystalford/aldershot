/**
 * ONE STORY, EVERY TIME IT WAS TOLD (src/story.ts, decision 268): what isn't
 * the same in every telling at the top, and under it each telling in full, by
 * the day its video went up, to be played, taken out, or picked for a video.
 */
import { clock } from "../../footage-parts.ts";
import type { Story, Tellings, Told } from "../../story.ts";
import { dayOf } from "../../video-about.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const STORY = {
  head: "Stories they tell", says: "A story somebody has told more than once. Give it a name and a few words that come up when they tell it, and every telling is laid out by date, with the numbers that change.",
  name: "The story, like “The day the shop burned”", words: "Words that come up in it, like fire, insurance, landlord", keep: "Find every telling",
  changes: "What changes", changesSays: "The same thing, with a different number. Listen to both before you call it a change: it can be about two different things, and captions mishear.", same: "No number in it changes, as far as the captions have it.",
  every: "Every telling", none: "It isn’t found in any of their videos whose words have been read. Try other words for it.", no: "No date",
  by: "Found by these words", save: "Look again", two: "A telling has at least two of these in it, close together.", drop: "Take this story off the file", out: "Not this story", back: "Put them back",
  start: "Start a video with these", pick: "Tick a telling first.", lost: "Those have no video to play them from.", play: "Play it",
} as const;

const btn = `padding:9px 15px;border-radius:${RADIUS.button};border:none;font:inherit;font-size:${SIZE.body};font-weight:600;cursor:pointer`;
const box = `width:100%;box-sizing:border-box;padding:9px 11px;border-radius:${RADIUS.button};border:none;background:${C.canvas};color:${C.ink};font:inherit;font-size:${SIZE.body}`;
const n = (k: number, one: string, more: string): string => `${k} ${k === 1 ? one : more}`;

/** The stories on somebody's file, and the way to add one: on the file's page. */
export const storiesPart = (g: string, stories: readonly Story[]): string => `<section><h2 style="margin:0;font-size:16px;font-weight:600">${STORY.head}</h2><p style="margin:5px 0 0;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${STORY.says}</p>
  ${stories.length ? `<div class="pf-card" style="margin-top:12px">${stories.map((s) => `<div class="pf-q"><p><a data-content href="/footage/story?id=${esc(s.id)}" style="color:${C.ink};font-weight:600;text-decoration:none">${esc(s.name)}</a></p><div class="pf-by"><span data-content>${esc(s.words.join(", "))}</span></div></div>`).join("")}</div>` : ""}
  <form method="post" action="/footage/story" style="display:grid;gap:8px;margin-top:12px"><input type="hidden" name="g" value="${esc(g)}"><input name="name" required maxlength="80" autocomplete="off" aria-label="${STORY.name}" placeholder="${STORY.name}" style="${box};background:${C.surface}"><input name="words" required maxlength="600" autocomplete="off" aria-label="${STORY.words}" placeholder="${STORY.words}" style="${box};background:${C.surface}"><button name="do" value="keep" style="${btn};justify-self:start;background:${C.active};color:${C.ink}">${STORY.keep}</button></form></section>`;

const playAt = (t: Pick<Told, "item" | "from">): string => (t.item.startsWith("s:") ? `/sources/${encodeURIComponent(t.item.slice(2))}?t=${Math.floor(t.from)}` : `/footage/used?v=${encodeURIComponent(t.item)}&t=${Math.floor(t.from)}`);
/** A telling's words, with the story's own brought up and the numbers that change underlined. */
function marked(t: Told, turns: ReadonlySet<string>): string {
  const mine = new Set(t.marks), num = new Map(t.numbers.filter((x) => turns.has(x.of)).map((x) => [x.at, x.till])), w = t.text.split(" "), out: Array<{ as: "span" | "b" | "u"; words: string[] }> = [];
  for (let i = 0; i < w.length; i++) {
    const till = num.get(i), as = till !== undefined ? "u" : mine.has(i) ? "b" : "span", some = w.slice(i, (till ?? i) + 1), last = out.at(-1);
    if (last && last.as === as && as !== "u") last.words.push(...some); else out.push({ as, words: some });
    i = till ?? i;
  }
  return out.map((x) => `<${x.as} data-content>${esc(x.words.join(" "))}</${x.as}>`).join(" ");
}

export function renderStory(s: Story, person: { id: string; name: string }, t: Tellings, says = ""): string {
  const days = t.told.flatMap((x) => (x.day ? [x.day.slice(0, 4)] : [])), turns = new Set(t.changes.map((c) => c.of)), id = `<input type="hidden" name="id" value="${esc(s.id)}">`;
  const sum = `Told ${n(t.told.length, "time", "times")}${days.length ? (days[0] === days.at(-1) ? ` in ${days[0]}` : `, from ${days[0]} to ${days.at(-1)}`) : ""}. Their words have been read in ${n(t.read, "video", "videos")}${t.unread ? ` and not yet in ${t.unread}` : ""}.`;
  return `<a href="/footage/file?g=${encodeURIComponent(person.id)}" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ <span data-content>${esc(person.name)}</span></a><div style="height:12px"></div>
  <h1 data-content style="margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em;line-height:1.2;overflow-wrap:anywhere">${esc(s.name)}</h1><p data-content style="margin:6px 0 0;font-size:${SIZE.body};color:${C.ink70}">${esc(sum)}</p>
  ${says ? `<p role="status" style="margin:14px 0 0;font-size:${SIZE.body}">${says}</p>` : ""}
  <form method="post" action="/footage/story" style="display:flex;gap:8px;align-items:end;flex-wrap:wrap;margin-top:22px;max-width:860px">${id}<input type="hidden" name="name" value="${esc(s.name)}"><label style="flex:1 1 320px;display:grid;gap:5px;font-size:${SIZE.secondary};color:${C.ink70}">${STORY.by}<input name="words" required maxlength="600" autocomplete="off" value="${esc(s.words.join(", "))}" style="${box};background:${C.surface}"></label><button name="do" value="keep" style="${btn};background:${C.active};color:${C.ink}">${STORY.save}</button></form>
  ${s.words.length > 1 ? `<p style="margin:6px 0 0;font-size:${SIZE.meta};color:${C.ink45}">${STORY.two}</p>` : ""}
  ${t.told.length > 1 ? `<section style="margin-top:34px;max-width:860px"><h2 style="margin:0;font-size:16px;font-weight:600">${STORY.changes}</h2>
    ${t.changes.length ? `<p style="margin:5px 0 0;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${STORY.changesSays}</p><div class="st-card">${t.changes.map((c) => `<div class="st-c">${c.said.map((v) => `<div><strong data-content>${esc(v.words.replace(/[.,;:!?]+$/, ""))}</strong><span data-content>${v.in.map((k) => `<a href="#t${k}">${esc(dayOf(t.told[k]!.day) || STORY.no)}</a>`).join(", ")}</span></div>`).join("")}</div>`).join("")}</div>` : `<p style="margin:5px 0 0;font-size:${SIZE.body};color:${C.ink70}">${STORY.same}</p>`}</section>` : ""}
  <section style="margin-top:34px;max-width:860px"><h2 style="margin:0;font-size:16px;font-weight:600">${STORY.every}</h2>
    ${t.told.length ? `<form method="post" action="/footage/story" id="st-form">${id}<div class="st-card">${t.told.map((x, k) => `<article id="t${k}" class="st-t"><header><label><input type="checkbox" name="telling" value="${esc(x.key)}"${x.url ? "" : " disabled"}><span data-content>${esc(dayOf(x.day) || STORY.no)}</span></label><a data-content href="${esc(playAt(x))}" aria-label="${STORY.play}">${clock(x.from)}</a><span class="st-v" data-content>${esc(x.title)}</span><button name="not" value="${esc(x.key)}">${STORY.out}</button></header><p data-content>${marked(x, turns)}</p></article>`).join("")}</div>
      <div class="st-do"><span id="st-n" role="status" data-content></span><span style="flex:1"></span><button name="do" value="start" style="${btn};background:${C.ink};color:${C.canvas}">${STORY.start}</button></div></form>` : `<p style="margin:12px 0 0;font-size:${SIZE.body};line-height:1.55;color:${C.ink70}">${STORY.none}</p>`}</section>
  <div class="st-end"><form method="post" action="/footage/story">${id}${t.out ? `<span data-content>${n(t.out, "telling", "tellings")} taken out.</span><button name="do" value="back">${STORY.back}</button>` : ""}<button name="do" value="drop">${STORY.drop}</button></form></div>
  <style>.st-card{margin-top:12px;border-radius:${RADIUS.card};overflow:hidden;background:${C.surface}}
  .st-c{display:flex;gap:10px 36px;flex-wrap:wrap;padding:14px 16px}.st-c+.st-c,.st-t+.st-t{border-top:1px solid ${C.hairline}}.st-c strong{display:block;font-size:17px;font-weight:600;overflow-wrap:anywhere}.st-c span{font-size:${SIZE.secondary};color:${C.ink45}}.st-c a{color:${C.ink70};text-decoration:none}
  .st-t{padding:14px 16px;scroll-margin-top:80px;content-visibility:auto;contain-intrinsic-size:auto 120px}.st-t:has(input:checked),.st-t:target{background:${C.active}}.st-t header{display:flex;gap:4px 14px;align-items:center;flex-wrap:wrap;font-size:${SIZE.secondary};color:${C.ink45}}.st-t label{display:flex;gap:10px;align-items:center;font-size:${SIZE.body};font-weight:600;color:${C.ink};cursor:pointer}.st-t label input{width:16px;height:16px;margin:0;accent-color:${C.ink}}
  .st-t header a,.st-t button,.st-end button{padding:0;border:none;background:none;color:${C.ink70};font:inherit;font-size:${SIZE.secondary};text-decoration:underline;text-underline-offset:3px;cursor:pointer}.st-v{flex:1 1 180px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .st-t p{margin:8px 0 0;font-size:14.5px;line-height:1.65;color:${C.ink70};overflow-wrap:anywhere}.st-t b{font-weight:600;color:${C.ink}}.st-t u{color:${C.ink};font-weight:600;text-decoration-thickness:2px;text-underline-offset:4px}
  .st-do{position:sticky;bottom:0;z-index:2;display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 0;background:${C.canvas};font-size:${SIZE.body};color:${C.ink70}}.st-end form{display:flex;gap:16px;flex-wrap:wrap;margin-top:26px;font-size:${SIZE.secondary};color:${C.ink45}}</style>
  <script type="module">
  const form = document.getElementById("st-form"), n = document.getElementById("st-n");
  if (form) {
    const on = () => form.querySelectorAll("input[name=telling]:checked").length, tell = () => { const k = on(); n.textContent = k ? k + (k === 1 ? " telling" : " tellings") : ""; };
    form.addEventListener("change", tell); tell();
    form.addEventListener("submit", (e) => { if (e.submitter && e.submitter.value === "start" && !on()) { e.preventDefault(); n.textContent = ${JSON.stringify(STORY.pick)}; } });
  }
  </script>`;
}
