/**
 * YOUR TURN, the page (src/turn.ts, decision 214): one thing at a time, and
 * only what a person has to do. Plain forms, so it works on any phone; the
 * script only plays a clip where it is.
 */
import type { SetNow } from "../../film-set.ts";
import type { PlayShot } from "../../film-player.ts";
import type { ComputedFilm } from "../../film-plan.ts";
import type { TurnQuestion } from "../../turn.ts";
import { fmt } from "../../rules.ts";
import { esc } from "../shell.ts";
import { shotThumb, unvoiced } from "./film-board.ts";
import { longSays } from "./film-page.ts";
import { playerScript, renderNow } from "./film-player.ts";
import type { Way, Ways } from "../../turn-ways.ts";
import type { Side } from "./film-beside.ts";

export type TurnKind = "watch" | "decide" | "record";
export const TURN_KINDS: readonly TurnKind[] = ["watch", "decide", "record"];
export const TURN_WORDS = {
  watch: "Watch", decide: "Decide", record: "Record",
  see: "See what changed", keep: "Keep it", back: "Put it all back",
  me: "Decide for me", say: "Or say what you want", send: "Send it", undo: "Undo",
  press: "Start recording", none: "Nothing needs you right now", play: "Watch it", out: "Export",
  moved: "The video has changed since, so that can’t be undone by itself.", late: "The video changed while you were looking. Here is what’s different now.", list: "See everything left as a list",
  use: "Use this one", asis: "As it is now", stay: "Leave it like this", pick: "Recommended",
} as const;
export interface TurnData {
  projectId: string; title: string; film: ComputedFilm; shots: ReadonlyMap<string, PlayShot>;
  set: SetNow | null; /** Pictures that came back and nobody has looked at. */ waiting: number; questions: readonly TurnQuestion[];
  /** The first question's choices, each to be played, with how the video looks (src/turn-ways.ts). */ ways?: { of: Ways; look: Side["look"] } | null;
  on: TurnKind | null; /** What the last answer came to. */ said?: { id: string; says: string } | null; note?: "moved" | "late" | null; /** What is being done with nobody needed. */ working: string;
}
/** The lines still to read, in order. */
export const linesLeft = (film: ComputedFilm): Array<{ at: string; text: string; dur: number }> => film.sections.flatMap((s) => s.blocks.flatMap((b, i) => (unvoiced(b) ? [{ at: `${s.id}:${i}`, text: b.sound.text.trim(), dur: b.dur }] : [])));
export const turnCount = (d: Pick<TurnData, "set" | "waiting" | "questions">): number => (d.set ? 1 : 0) + (d.waiting ? 1 : 0) + d.questions.length;

function pictures(d: TurnData, q: TurnQuestion): string {
  const all = d.film.sections.flatMap((s) => s.blocks.map((b, i) => ({ at: `${s.id}:${i}`, title: s.title, startS: b.startS }))), of = q.refs.flatMap((r) => all.find((x) => x.at === r) ?? []).slice(0, 2);
  if (!of.length) return "";
  return `<div class="yt-pics">${of.map((x) => {
    const p = d.shots.get(x.at), c = p?.montage || p?.scene ? null : p?.clip;
    const face = c
      ? `<button type="button" class="yt-pic" data-turn-play aria-label="Play it"><video src="${esc(c.src)}#t=${Math.max(0.1, c.fromS).toFixed(1)}" data-from="${c.fromS}" data-till="${(c.fromS + (p!.dur)).toFixed(2)}" playsinline preload="metadata"${c.sound ? "" : " muted"}></video></button>`
      : `<div class="yt-pic film-thumb" data-content>${shotThumb(p)}</div>`;
    return `<figure>${face}<figcaption data-content>${esc(x.title)}, ${fmt(x.startS)}</figcaption></figure>`;
  }).join("")}</div>`;
}

/** One version of the stretch, with its player and its button. */
function wayCard(d: TurnData, w: Way, name: string, says: string, best: boolean, button: string): string {
  return `<section class="yt-way"${best ? " data-best" : ""}><h2><span data-content>${esc(name)}</span>${best ? `<small>${TURN_WORDS.pick}</small>` : ""}</h2><p data-content>${esc(says)}</p>
    ${renderNow(d.projectId, w.shots, w.secs, { ...d.ways!.look, music: null, score: false, id: null })}
    <div class="yt-foot-of">${w.coming ? `<p class="yt-coming" data-content>${w.coming === 1 ? "1 clip isn’t in yet. It is fetched when you choose this." : `${w.coming} clips aren’t in yet. They are fetched when you choose this.`}</p>` : ""}${button}</div></section>`;
}
/** The question as versions to watch: as it is, then each choice, each with its own button. A choice that changes nothing that can be played is a button under them. */
function versions(d: TurnData, q: TurnQuestion, hid: (k: string, v: string) => string): string {
  const of = d.ways!.of, leave = q.options.findIndex((o) => o.leave), btn = (i: number, label: string): string => `<button type="submit" form="yt-pick" data-use name="pick" value="${i}">${label}</button>`;
  /* The player has a form of its own in it, and a form in a form isn't one: the buttons name theirs. */
  return `<form method="post" action="/p/${esc(d.projectId)}/turn" id="yt-pick">${hid("id", q.id)}</form><div class="yt-ways" id="yt-ways">
    ${wayCard(d, of.now, TURN_WORDS.asis, "", Boolean(leave >= 0 && q.options[leave].best), leave >= 0 ? btn(leave, TURN_WORDS.stay) : "")}
    ${q.options.map((o, i) => { const w = of.options[i]; return w ? wayCard(d, w, o.label, o.says ?? "", Boolean(o.best), btn(i, TURN_WORDS.use)) : ""; }).join("")}</div>`;
}

export function renderTurn(d: TurnData): string {
  const P = `/p/${esc(d.projectId)}`, lines = linesLeft(d.film), has: Record<TurnKind, number> = { watch: (d.set ? 1 : 0) + (d.waiting ? 1 : 0), decide: d.questions.length, record: lines.length };
  const open = TURN_KINDS.filter((k) => has[k]), on = d.on && has[d.on] ? d.on : open[0] ?? null, hid = (k: string, v: string): string => `<input type="hidden" name="${k}" value="${esc(v)}">`;
  let inner = "";
  if (on === "watch" && d.set) {
    const s = d.set, rest = s.n - s.says.length;
    inner = `<h1 data-content>Claude changed ${s.n === 1 ? "one thing" : `${s.n} things`}</h1><ul class="yt-list" data-content>${s.says.map((x) => `<li>${esc(x)}</li>`).join("")}${rest > 0 ? `<li>And ${rest} more</li>` : ""}</ul>
    <div class="yt-do"><a class="yt-main" href="${P}/film?set=see&amp;turn=1">${TURN_WORDS.see}</a><form method="post" action="${P}/film/set">${hid("id", s.id)}${hid("mark", s.mark)}${hid("back", "turn")}<button type="submit" class="yt-quiet" name="do" value="keep">${TURN_WORDS.keep}</button><button type="submit" class="yt-quiet" name="do" value="back">${TURN_WORDS.back}</button></form></div>`;
  } else if (on === "watch") {
    inner = `<h1 data-content>${d.waiting === 1 ? "A new picture came back" : `${d.waiting} new pictures came back`}</h1><p class="yt-why">Say yes or no to each.</p><div class="yt-do"><a class="yt-main" href="${P}/film/look">Look at them</a></div>`;
  } else if (on === "decide") {
    const q = d.questions[0];
    inner = `${d.questions.length > 1 ? `<p class="yt-n" data-content>1 of ${d.questions.length}</p>` : ""}<h1 data-content>${esc(q.ask)}</h1>${q.why ? `<p class="yt-why" data-content>${esc(q.why)}</p>` : ""}${d.ways ? versions(d, q, hid) : pictures(d, q)}
    <div class="yt-do"><form method="post" action="${P}/turn">${hid("id", q.id)}${q.options.map((o, i) => d.ways && (d.ways.of.options[i] || o.leave) ? "" : `<button type="submit" class="yt-opt" name="pick" value="${i}"${o.best ? " data-best" : ""}><span data-content>${esc(o.label)}</span>${o.best || o.says ? `<small data-content>${esc([o.best ? "Recommended." : "", o.says ?? ""].filter(Boolean).join(" "))}</small>` : ""}</button>`).join("")}<button type="submit" class="yt-main" name="pick" value="decide">${TURN_WORDS.me}</button></form>
    <details class="yt-say"><summary>${TURN_WORDS.say}</summary><form method="post" action="${P}/turn">${hid("id", q.id)}<textarea name="say" required maxlength="600" aria-label="What you want instead"></textarea><button type="submit" class="yt-main">${TURN_WORDS.send}</button></form></details></div>`;
  } else if (on === "record") {
    inner = `<h1 data-content>${lines.length === 1 ? "One line to record" : `${lines.length} lines to record`}</h1><p class="yt-why" data-content>About ${longSays(lines.reduce((n, l) => n + l.dur, 0))}. Stop whenever you like.</p>
    <p class="yt-line" data-content>${esc(lines[0].text)}</p>${lines[1] ? `<p class="yt-next" data-content>Next: ${esc(lines[1].text)}</p>` : ""}
    <a class="yt-rec" href="${P}/film/booth?line=${encodeURIComponent(lines[0].at)}&amp;turn=1"><i aria-hidden="true"></i>${TURN_WORDS.press}</a>`;
  } else {
    inner = `<h1>${TURN_WORDS.none}</h1><div class="yt-do"><a class="yt-main" href="${P}/film">${TURN_WORDS.play}</a><a class="yt-quiet" href="${P}/film/export">${TURN_WORDS.out}</a></div>`;
  }
  return `<div class="yt"${on === "decide" && d.ways ? " data-wide" : ""}>
  <div class="yt-top"><a href="${P}/film" data-content>‹ ${esc(d.title)}</a></div>
  ${open.length > 1 ? `<nav class="yt-kinds" aria-label="What needs you">${open.map((k) => `<a href="${P}/turn?on=${k}"${k === on ? ' aria-current="page"' : ""}>${TURN_WORDS[k]} <span data-content>${has[k]}</span></a>`).join("")}</nav>` : ""}
  ${d.note ? `<div class="yt-said" role="alert"><span>${TURN_WORDS[d.note]}</span></div>` : d.said ? `<form class="yt-said" role="status" method="post" action="${P}/turn">${hid("undo", d.said.id)}<span data-content>${esc(d.said.says)}</span><button type="submit">${TURN_WORDS.undo}</button></form>` : ""}
  ${inner}
  <div class="yt-foot">${d.working ? `<p data-content>${esc(d.working)}</p>` : ""}<a href="${P}/film?lens=fix">${TURN_WORDS.list}</a></div>
</div>
<script type="module">
document.addEventListener("click", (e) => {
  const b = e.target.closest ? e.target.closest("[data-turn-play]") : null;
  if (!b) return;
  const v = b.querySelector("video"), from = Number(v.dataset.from), till = Number(v.dataset.till);
  if (!v.paused) { v.pause(); return; }
  document.querySelectorAll("[data-turn-play] video").forEach((x) => { if (x !== v) x.pause(); });
  if (v.currentTime < from || v.currentTime >= till - 0.1) v.currentTime = from;
  v.ontimeupdate = () => { if (v.currentTime >= till) { v.pause(); v.currentTime = from; } };
  v.onplay = () => b.setAttribute("data-on", "");
  v.onpause = () => b.removeAttribute("data-on");
  v.play().catch(() => {});
});
const ways = document.getElementById("yt-ways");
if (ways) ways.addEventListener("click", (e) => {
  const mine = e.target.closest(".film-now");
  if (mine) ways.querySelectorAll(".film-now").forEach((r) => { if (r !== mine && r.player) r.player.pause(); });
}, true);
</script>${on === "decide" && d.ways ? playerScript() : ""}`;
}
