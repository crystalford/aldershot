/**
 * THE FILM'S CONVERSATION, ON SCREEN — doc 22, row 9d.
 *
 * The canvas's left column (design/canvas Studio.dc.html, `rm-msgs` and the
 * box under it), drawn from what src/film-talk-store.ts kept: what you said
 * on the right, what Aldershot said on the left under its three bars, an
 * offer as a card with the one it recommends marked, then the tag that says
 * which scene you're talking about, the suggestions for there, and the box.
 *
 * FORMS FIRST. Saying something is a POST that comes back to the film with
 * the conversation where it was; an answer that opens a page (Fill, the
 * walk-through, the booth) opens it. The page reads the same with no script.
 *
 * THE SCRIPT MAKES IT FOLLOW YOU. Without it, the scene in the address
 * (?scene=) is the one in scope, and the tag's × goes back to the whole film.
 * With it, opening a scene card scopes the conversation to that scene and
 * closing the card widens it again — the canvas's `focusSid` — by showing the
 * tag and suggestions already drawn for that scene. One block per scene is
 * drawn, and only the one in scope is shown, so the script only ever chooses
 * between things the server drew; it makes none of them.
 *
 * Not drawn, because it isn't here yet: the Talk button and its "at 0:00"
 * (no microphone or playhead on this page), and the canvas's two directions
 * as suggestions (src/film-talk.ts says why).
 */
import { ACCENT, C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { ComputedFilm } from "../../film-plan.ts";
import type { TalkLine } from "../../film-talk-store.ts";
import { suggestions } from "../../film-talk.ts";

/** The canvas's colour for what the conversation proposes and the scene it's about. */
const PROPOSE = { ink: "#B9C6FF", bg: "rgba(111,140,255,0.16)", tag: "rgba(111,140,255,0.12)", ring: "rgba(111,140,255,0.28)" };

const PLACEHOLDER = {
  scene: "Say what to change in this scene, or ask about it",
  film: "Say what to change, or ask about the film",
};

/** Aldershot's three bars, as the canvas marks its replies. */
const mark = `<span title="Aldershot" style="flex:none;margin-top:4px;display:inline-flex;align-items:flex-end;gap:2px;height:11px">${[1, 0.5, 0.22]
  .map((o) => `<span style="width:3px;height:11px;border-radius:1.5px;background:${C.ink};opacity:${o}"></span>`)
  .join("")}</span>`;

function line(projectId: string, m: TalkLine): string {
  if (m.who === "you") {
    return `<div style="display:flex;justify-content:flex-end">
      <div data-content style="max-width:88%;padding:8px 12px;border-radius:10px;background:rgba(236,236,241,0.12);font-size:${SIZE.secondary};line-height:1.55;color:rgba(236,236,241,0.85);text-wrap:pretty">${esc(m.text)}</div>
    </div>`;
  }
  const o = m.offer;
  const offer = !o
    ? ""
    : m.done
      ? `<div data-content style="margin-top:6px;font-size:${SIZE.meta};color:${ACCENT.green}">${esc(m.done)}</div>`
      : `<div style="margin-top:10px;padding:13px 14px;border-radius:${RADIUS.card};background:#17171E;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.08)">
        <div data-content style="font-size:${SIZE.secondary};font-weight:600;line-height:1.5">${esc(o.head)}</div>
        <div style="margin-top:10px;display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <form method="post" action="/p/${esc(projectId)}/film/talk/${esc(m.id)}/yes" style="margin:0"><button type="submit" style="font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:6px 13px;border-radius:6px;border:none;background:${PROPOSE.bg};color:${PROPOSE.ink};box-shadow:inset 0 0 0 1px ${PROPOSE.ring};cursor:pointer;white-space:nowrap">${esc(o.yes)}</button></form>
          <form method="post" action="/p/${esc(projectId)}/film/talk/${esc(m.id)}/no" style="margin:0"><button type="submit" style="font-family:inherit;font-size:${SIZE.meta};font-weight:500;padding:6px 10px;border-radius:${RADIUS.button};border:none;background:transparent;color:rgba(236,236,241,0.5);cursor:pointer;white-space:nowrap">${esc(o.no)}</button></form>
          <span style="flex:1"></span><span data-content style="font-size:11px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.5)">${esc(o.diff)}</span>
        </div>
      </div>`;
  return `<div style="display:flex;gap:10px;align-items:flex-start">
    ${mark}
    <div style="min-width:0;flex:1">
      <div data-content style="font-size:${SIZE.secondary};line-height:1.55;color:rgba(236,236,241,0.85);text-wrap:pretty">${esc(m.text)}</div>
      ${offer}
    </div>
  </div>`;
}

/** The tag and the suggestions for one scope: a scene, or the whole film (""). */
function scopeBlock(projectId: string, film: ComputedFilm, busy: ReadonlySet<string>, scope: string, shown: boolean): string {
  const sec = scope ? film.sections.find((s) => s.id === scope) : undefined;
  const tag = sec
    ? `<div style="margin-bottom:8px;display:flex;align-items:center;gap:8px">
        <span title="What you say is about this scene. Say “the whole film” to go wider." style="display:inline-flex;align-items:center;gap:7px;font-size:${SIZE.meta};padding:4px 6px 4px 10px;border-radius:999px;background:${PROPOSE.tag};color:${PROPOSE.ink};max-width:100%">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">About <span data-content>“${esc(sec.title)}”</span></span>
          <a href="/p/${esc(projectId)}/film#talk" data-scope-off title="Talk about the whole film instead" style="flex:none;width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:${SIZE.meta};color:${PROPOSE.ink};text-decoration:none">×</a>
        </span>
      </div>`
    : "";
  const chips = suggestions(film, scope || null, busy)
    .map(
      (t) => `<form method="post" action="/p/${esc(projectId)}/film/talk" style="margin:0;max-width:100%">
        ${scope ? `<input type="hidden" name="scope" value="${esc(scope)}">` : ""}
        <button type="submit" name="text" value="${esc(t)}" style="font-family:inherit;font-size:11.5px;line-height:1.35;padding:4px 9px;border-radius:${RADIUS.button};border:none;background:rgba(236,236,241,0.09);color:rgba(236,236,241,0.75);cursor:pointer;max-width:100%;text-align:left">${esc(t)}</button>
      </form>`,
    )
    .join("");
  return `<div data-scope-for="${esc(scope)}" data-placeholder="${esc(sec ? PLACEHOLDER.scene : PLACEHOLDER.film)}"${shown ? "" : " hidden"}>
    ${tag}
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${chips}</div>
  </div>`;
}

export interface TalkData {
  projectId: string;
  film: ComputedFilm;
  busy: ReadonlySet<string>;
  talk: TalkLine[];
  /** The scene the conversation is about, or null for the whole film. */
  scope: string | null;
}

export function renderTalk(d: TalkData): string {
  const scopes = ["", ...d.film.sections.map((s) => s.id)];
  const now = d.scope ?? "";
  return `<aside class="film-talk" id="talk">
    <div class="film-talk-scroll">
      <div style="margin-top:auto;display:flex;flex-direction:column;gap:16px;padding:6px 2px 14px">
        ${d.talk.map((m) => line(d.projectId, m)).join("")}
      </div>
    </div>
    <div style="flex:none">
      ${scopes.map((s) => scopeBlock(d.projectId, d.film, d.busy, s, s === now)).join("")}
      <form class="film-say" method="post" action="/p/${esc(d.projectId)}/film/talk" style="margin:0;border-radius:10px;background:#1C1C24;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.12)">
        <input type="hidden" name="scope" value="${esc(now)}">
        <textarea name="text" rows="2" maxlength="2000" required placeholder="${esc(d.scope ? PLACEHOLDER.scene : PLACEHOLDER.film)}" aria-label="Say something to Aldershot" style="display:block;width:100%;box-sizing:border-box;resize:none;font-family:${FONT.ui};font-size:${SIZE.body};line-height:1.55;padding:12px 15px 4px;border-radius:10px;border:none;outline:none;background:transparent;color:${C.ink}"></textarea>
        <div style="display:flex;align-items:center;gap:6px;padding:0 10px 10px">
          <button type="submit" style="flex:none;margin-left:auto;font-family:inherit;font-size:12.5px;font-weight:500;padding:6px 14px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};cursor:pointer;white-space:nowrap">Run it</button>
        </div>
      </form>
    </div>
  </aside>`;
}

/**
 * The script that makes the conversation follow the open scene. No
 * backticks, no template: it is a plain string with nothing interpolated.
 */
export const TALK_SCRIPT = `<script type="module">
const talk = document.getElementById("talk");
if (talk) {
  const form = talk.querySelector("form.film-say");
  const scopeIn = form.querySelector("input[name=scope]");
  const box = form.querySelector("textarea");
  const blocks = Array.from(talk.querySelectorAll("[data-scope-for]"));
  const setScope = (id) => {
    scopeIn.value = id;
    for (const b of blocks) {
      const on = b.getAttribute("data-scope-for") === id;
      b.hidden = !on;
      if (on) box.placeholder = b.getAttribute("data-placeholder");
    }
    const u = new URL(location.href);
    if (id) u.searchParams.set("scene", id); else u.searchParams.delete("scene");
    history.replaceState(null, "", u);
  };
  for (const d of document.querySelectorAll("details[data-scene]")) {
    const s = d.querySelector("summary");
    if (!s) continue;
    s.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      setTimeout(() => {
        const id = d.getAttribute("data-scene");
        if (d.open) setScope(id);
        else if (scopeIn.value === id) setScope("");
      }, 0);
    });
  }
  talk.addEventListener("click", (e) => {
    if (!e.target.closest("[data-scope-off]")) return;
    e.preventDefault();
    setScope("");
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (box.value.trim()) form.requestSubmit();
    }
  });
  const sc = talk.querySelector(".film-talk-scroll");
  if (sc) sc.scrollTop = sc.scrollHeight;
  /* Back from saying something: on a phone the conversation is under the
     film and the address takes you to it. Beside the film it is already in
     view, so the scene it was about is brought back instead. */
  if (location.hash === "#talk" && getComputedStyle(talk).position === "sticky") {
    /* After load, or the browser's own jump to #talk lands after this. */
    const settle = () => setTimeout(() => {
      const d = scopeIn.value ? document.querySelector('details[data-scene="' + CSS.escape(scopeIn.value) + '"]') : null;
      if (d) d.scrollIntoView({ block: "start" }); else window.scrollTo(0, 0);
    }, 0);
    if (document.readyState === "complete") settle(); else window.addEventListener("load", settle);
  }
}
</script>`;
