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
 * TALK, AT THE PLAYHEAD (the Studio canvas's `mic()` and "at {{ atNow }}"):
 * press Talk, say it, press it again. What was heard is put in the box and
 * sent at once, as the canvas sends it, in the scene under the playhead — the
 * film's player says where it is (document.body.dataset.filmAt / filmScene).
 * Heard by the same capability the rest of the product uses (/api/dictate,
 * one Whisper call), not the browser's own recogniser, so it works in every
 * browser that can record and the words come from one place.
 *
 * Not drawn, because it isn't here yet: the canvas's two directions as
 * suggestions (src/film-talk.ts says why).
 */
import { ACCENT, C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { iconMic, iconPlus } from "../icons.ts";
import { esc } from "../shell.ts";
import type { ComputedFilm } from "../../film-plan.ts";
import type { TalkLine } from "../../film-talk-store.ts";
import { suggestions } from "../../film-talk.ts";
import { AWAY_END, AWAY_WATCH } from "../../film-away.ts";
import type { DirectionProgress } from "../../film-direction-store.ts";
import type { FilmLine } from "../../film-ask.ts";
import { atMoment } from "./look.ts";
import { fmt } from "../../rules.ts";
import type { Wide } from "../../film-wide.ts";

/** The canvas's colour for what the conversation proposes and the scene it's about. */
const PROPOSE = { ink: "#B9C6FF", bg: "rgba(111,140,255,0.16)", tag: "rgba(111,140,255,0.12)", ring: "rgba(111,140,255,0.28)" };
/** The canvas's colour for the crew at work (`WORK`). */
const WORK = "#6F8CFF";

const PLACEHOLDER = {
  scene: "Say what to change in this scene, or ask about it",
  film: "Say an edit, like “freeze him there”, or ask about the video",
};

/** Aldershot's three bars, as the canvas marks its replies. */
const mark = `<span title="Aldershot" style="flex:none;margin-top:4px;display:inline-flex;align-items:flex-end;gap:2px;height:11px">${[1, 0.5, 0.22]
  .map((o) => `<span style="width:3px;height:11px;border-radius:1.5px;background:${C.ink};opacity:${o}"></span>`)
  .join("")}</span>`;

/**
 * One line of an answer: the words, with the sentence that answers lit and
 * the rest of the moment around it (a line out of context can mislead), then
 * where it is — the receipt. Each kind goes where you can hear it: the scene
 * in the film, the source at the moment Scout found it, the video at its time.
 * Every time here came off the film, the ledger or the moment, never a model.
 */
function answerLine(projectId: string, l: FilmLine, backs: boolean): string {
  const at = l.line ? l.quote.indexOf(l.line) : -1;
  const words = at >= 0
    ? `${esc(l.quote.slice(0, at))}<span style="color:${C.ink}">${esc(l.line!)}</span>${esc(l.quote.slice(at + l.line!.length))}`
    : esc(l.line ?? l.quote);
  const r = l.receipt;
  const link = (href: string, text: string, out = false) =>
    `<a href="${esc(href)}"${out ? ' target="_blank" rel="noopener"' : ""} style="color:rgba(236,236,241,0.62);text-decoration:none">${text}</a>`;
  const where =
    r.kind === "film"
      ? link(`/p/${projectId}/film?scene=${encodeURIComponent(r.section)}#talk`, `In the video · <span data-content>“${esc(r.sceneTitle)}”, shot ${r.shot} · ${fmt(Math.floor(r.atS))}</span>`)
      : r.kind === "find"
        ? `<span>Scout’s find for <span data-content>“${esc(r.sceneTitle)}”</span> · </span>${link(atMoment(r.url, r.atS), `<span data-content>${esc(r.source)}</span> · Open it at <span data-content>${fmt(Math.floor(r.atS))}</span> &nearr;`, true)}`
        : link(`/sources/${encodeURIComponent(r.sourceId)}?t=${Math.floor(r.atMs / 1000)}`, `Your footage · <span data-content>${esc(r.sourceTitle)} · ${fmt(Math.floor(r.atMs / 1000))}</span>`);
  return `<div style="padding:9px 11px;border-radius:8px;background:${backs ? "#1A1A1F" : "#141418"}">
    <div data-content style="font-size:${SIZE.meta};line-height:1.5;color:${backs ? "rgba(236,236,241,0.62)" : "rgba(236,236,241,0.45)"}">“${words}”</div>
    <div style="margin-top:5px;font-size:11.5px;line-height:1.45;color:rgba(236,236,241,0.6);font-variant-numeric:tabular-nums">${where}</div>
    ${l.why ? `<div data-content style="margin-top:3px;font-size:11.5px;line-height:1.45;color:rgba(236,236,241,0.6)">${esc(l.why)}</div>` : ""}
  </div>`;
}

function line(projectId: string, m: TalkLine): string {
  if (m.who === "you") {
    return `<div style="display:flex;justify-content:flex-end">
      <div data-content style="max-width:88%;padding:8px 12px;border-radius:10px;background:rgba(236,236,241,0.12);font-size:${SIZE.secondary};line-height:1.55;color:rgba(236,236,241,0.85);text-wrap:pretty">${esc(m.text)}</div>
    </div>`;
  }
  const o = m.offer;
  /* "While you were away" asks nothing: its lines are the news, and its reel is the one button (src/film-away.ts). */
  const away = o?.kind === "away";
  const offer = !o || away
    ? ""
    : m.done
      ? `<div data-content style="margin-top:6px;font-size:${SIZE.meta};color:${ACCENT.green}">${esc(m.done)}</div>`
      : `<div style="margin-top:10px;padding:13px 14px;border-radius:${RADIUS.card};background:#17171E;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.08)">
        <div data-content style="font-size:${SIZE.secondary};font-weight:600;line-height:1.5">${esc(o.head)}</div>
        <div style="margin-top:10px;display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <form method="post" action="/p/${esc(projectId)}/film/talk/${esc(m.id)}/yes" style="margin:0"><button type="submit" style="font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:6px 13px;border-radius:6px;border:none;background:${PROPOSE.bg};color:${PROPOSE.ink};box-shadow:inset 0 0 0 1px ${PROPOSE.ring};cursor:pointer;white-space:nowrap">${esc(o.yes)}</button></form>
          <form method="post" action="/p/${esc(projectId)}/film/talk/${esc(m.id)}/no" style="margin:0"><button type="submit" style="font-family:inherit;font-size:${SIZE.meta};font-weight:500;padding:6px 10px;border-radius:${RADIUS.button};border:none;background:transparent;color:rgba(236,236,241,0.6);cursor:pointer;white-space:nowrap">${esc(o.no)}</button></form>
          <span style="flex:1"></span><span data-content style="font-size:11px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6)">${esc(o.diff)}</span>
        </div>
      </div>`;
  /*
   * THE REEL (src/film-player.ts): "Watch what it did", on the line a
   * finished direction says. It stays after the walk-through is answered:
   * what changed can be watched again. A link, so that on a page with no
   * player it goes to the film and plays there; with the player on the
   * page, the player's script takes the press. The length is filled in by
   * that script from the film as it stands, and the button is hidden if
   * none of its shots are in the film any more.
   */
  const keys = (o?.reel ?? []).filter((k) => /^[\w-]+:\d+$/.test(k));
  const reel = keys.length
    ? `<div style="margin-top:10px"><a class="talk-reel" data-reel="${esc(keys.join(","))}" href="/p/${esc(projectId)}/film?reel=${encodeURIComponent(keys.join(","))}" style="display:inline-flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;padding:7px 13px;border-radius:6px;background:${C.ink};color:${C.canvas};text-decoration:none">▶ <span class="reel-say">${away ? AWAY_WATCH : "Watch what it did"}</span><span class="reel-len" data-content style="font-variant-numeric:tabular-nums"></span></a><div class="reel-end" hidden style="margin-top:8px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}">${away ? AWAY_END : "That’s everything from that direction. Approve what you like right in the video — or redo any of it."}</div></div>`
    : "";
  /* A direction's steps, listed under what it says, as the canvas lists them — and what landed while you were away, the same way. */
  const listed = away ? (o?.list ?? []) : o?.kind === "direction" && o.plan ? o.plan.steps.map((x) => x.label) : [];
  const steps = listed.length
    ? `<div style="margin-top:8px;display:flex;flex-direction:column;gap:6px">${listed
        .map((x) => `<div style="display:flex;gap:8px;font-size:12.5px;line-height:1.45;color:${C.ink70}"><span style="flex:none;color:${away ? ACCENT.cyan : "rgba(236,236,241,0.6)"}">●</span><span data-content>${esc(x)}</span></div>`)
        .join("")}</div>`
    : "";
  /* A question's answer: the lines that say it, then — apart, and said to
     be only near — the nearest things, when nothing says it. */
  const a = m.answer;
  const answered = a && (a.lines.length || a.nearby.length)
    ? `<div style="margin-top:8px;display:flex;flex-direction:column;gap:6px">${a.lines.map((l) => answerLine(projectId, l, true)).join("")}${
        a.nearby.length ? `${a.lines.length ? `<div style="margin-top:4px;font-size:11.5px;color:rgba(236,236,241,0.6)">Also on the subject</div>` : ""}${a.nearby.map((l) => answerLine(projectId, l, false)).join("")}` : ""
      }</div>`
    : "";
  return `<div style="display:flex;gap:10px;align-items:flex-start">
    ${mark}
    <div style="min-width:0;flex:1">
      <div data-content style="font-size:${SIZE.secondary};line-height:1.55;color:rgba(236,236,241,0.85);text-wrap:pretty">${esc(m.text)}</div>
      ${answered}
      ${steps}
      ${reel}
      ${offer}
    </div>
  </div>`;
}

/** The tag and the suggestions for one scope: a scene, or the whole film (""). */
function scopeBlock(projectId: string, film: ComputedFilm, busy: ReadonlySet<string>, scope: string, shown: boolean, wide?: Wide): string {
  const sec = scope ? film.sections.find((s) => s.id === scope) : undefined;
  const tag = sec
    ? `<div style="margin-bottom:8px;display:flex;align-items:center;gap:8px">
        <span title="What you say is about this scene. Say “the whole video” to go wider." style="display:inline-flex;align-items:center;gap:7px;font-size:${SIZE.meta};padding:4px 6px 4px 10px;border-radius:999px;background:${PROPOSE.tag};color:${PROPOSE.ink};max-width:100%">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">About <span data-content>“${esc(sec.title)}”</span></span>
          <a href="/p/${esc(projectId)}/film#talk" data-scope-off title="Talk about the whole video instead" style="flex:none;width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:${SIZE.meta};color:${PROPOSE.ink};text-decoration:none">×</a>
        </span>
      </div>`
    : "";
  const chips = suggestions(film, scope || null, busy, wide)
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

/** The direction under way, as the canvas's list beside the conversation shows it. */
export interface DirectionShown {
  id: string;
  text: string;
  done: boolean;
  progress: DirectionProgress;
}

function directionCard(projectId: string, d: DirectionShown, scope: string | null): string {
  const color = d.done ? ACCENT.green : WORK;
  const doneN = d.progress.steps.filter((x) => x.state === "done").length;
  const of = Math.max(1, d.progress.steps.length);
  const rows = d.progress.steps
    .map((x) => {
      const dot = x.state === "done" ? ACCENT.green : WORK;
      return `<div style="display:flex;gap:9px;align-items:baseline;font-size:${SIZE.meta};line-height:1.4">
        <span style="flex:none;width:7px;height:7px;border-radius:50%;background:${dot};transform:translateY(-1px)${x.state === "done" || d.done ? "" : ";animation:blip 1.1s ease-in-out infinite"}"></span>
        <span data-content style="flex:1;min-width:0;color:${x.state === "done" ? "rgba(236,236,241,0.6)" : C.ink}">${esc(x.label)}</span>
        <span data-content style="flex:none;font-size:11px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6)">${x.finished}/${x.of}</span>
      </div>`;
    })
    .join("");
  const q = scope ? `?scene=${encodeURIComponent(scope)}` : "";
  return `<div class="film-direction" style="margin-bottom:12px;padding:12px 13px 13px;border-radius:10px;background:#15151B;box-shadow:inset 0 0 0 1px ${d.done ? "rgba(94,201,143,0.3)" : "rgba(111,140,255,0.3)"}">
    <div style="display:flex;gap:8px;align-items:center">
      <span style="width:7px;height:7px;border-radius:50%;background:${color}"></span>
      <span style="font-size:${SIZE.meta};font-weight:600;color:${color}">${d.done ? "Done" : "Working on it"}</span>
      <span data-content style="margin-left:auto;font-size:11px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6)">${doneN} of ${d.progress.steps.length}</span>
      <form method="post" action="/p/${esc(projectId)}/film/direction/${esc(d.id)}/clear${esc(q)}" style="margin:0"><button type="submit" title="${d.done ? "Clear" : "Hide — it keeps working"}" aria-label="${d.done ? "Clear" : "Hide — it keeps working"}" style="font-family:inherit;font-size:13px;line-height:1;padding:0 2px;border:none;background:transparent;color:rgba(236,236,241,0.6);cursor:pointer">×</button></form>
    </div>
    <div data-content style="margin-top:4px;font-size:${SIZE.meta};line-height:1.45;color:rgba(236,236,241,0.62);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">“${esc(d.text)}”</div>
    <div style="margin-top:9px;display:flex;flex-direction:column;gap:6px">${rows}</div>
    <div style="margin-top:9px;height:3px;border-radius:2px;background:rgba(236,236,241,0.07);overflow:hidden"><div style="height:100%;width:${((doneN / of) * 100).toFixed(0)}%;background:${color};border-radius:2px"></div></div>
  </div>`;
}

export interface TalkData {
  projectId: string;
  film: ComputedFilm;
  busy: ReadonlySet<string>;
  talk: TalkLine[];
  /** The scene the conversation is about, or null for the whole film. */
  scope: string | null;
  /** The direction under way, or done and not yet cleared. */
  direction?: DirectionShown | null;
  /** Where the film-wide rules stand: a direction is suggested only where it would do something. */
  wide?: Wide;
  /** Whether a picture of the look can be given here (src/film-style.ts): where a scene can be made to it. */
  takesLook?: boolean;
}

/** What the picture button beside the microphone is for. */
export const TALK_LOOK = "Show it a picture of how the video should look";

/** Over the box before anything has been said, and what its button says. */
export const TALK_HELLO = { head: "Talk to your video", line: "Say what to change, or ask about the video. It answers here." } as const;
export const TALK_SEND = "Send";

export function renderTalk(d: TalkData): string {
  const scopes = ["", ...d.film.sections.map((s) => s.id)];
  const now = d.scope ?? "";
  /* Before anything has been said, the column says what it is and the box is under that. Once there is a conversation its lines are there instead, and the box under the last of them (src/ui/shell.ts, .film-talk-scroll). */
  const fresh = d.talk.length === 0 && !d.direction;
  return `<aside class="film-talk${fresh ? " film-talk-new" : ""}" id="talk">
    ${fresh ? `<div class="film-talk-hello" style="padding:2px 2px 14px"><div style="font-size:${SIZE.body};font-weight:600">${TALK_HELLO.head}</div><div style="margin-top:5px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink45}">${TALK_HELLO.line}</div></div>` : ""}
    <div class="film-talk-scroll">
      <div style="display:flex;flex-direction:column;gap:16px;padding:${d.talk.length ? "2px 2px 16px" : "0"}">
        ${d.talk.map((m) => line(d.projectId, m)).join("")}
      </div>
    </div>
    <div style="flex:none">
      <div class="film-talk-above">
      ${d.direction ? directionCard(d.projectId, d.direction, d.scope) : ""}
      ${scopes.map((s) => scopeBlock(d.projectId, d.film, d.busy, s, s === now, d.wide)).join("")}
      </div>
      <form class="film-say" method="post" action="/p/${esc(d.projectId)}/film/talk" style="margin:0;border-radius:10px;background:#1C1C24;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.12)">
        <input type="hidden" name="scope" value="${esc(now)}">
        <textarea name="text" rows="2" maxlength="2000" required placeholder="${esc(d.scope ? PLACEHOLDER.scene : PLACEHOLDER.film)}" aria-label="Say something to Aldershot" style="display:block;width:100%;box-sizing:border-box;resize:none;font-family:${FONT.ui};font-size:${SIZE.body};line-height:1.55;padding:12px 15px 4px;border-radius:10px;border:none;outline:none;background:transparent;color:${C.ink}"></textarea>
        <div class="film-mic-at" data-content style="padding:0 15px 8px;font-size:11.5px;line-height:1.4;color:rgba(236,236,241,0.6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis" hidden></div>
        <div style="display:flex;align-items:center;gap:6px;padding:0 10px 10px">
          ${d.takesLook ? `<label title="${TALK_LOOK}" style="position:relative;flex:none;display:flex;align-items:center;height:32px;padding:0 10px;border-radius:8px;background:#141418;color:rgba(236,236,241,0.82);cursor:pointer">${iconPlus({ size: 15 })}<span style="margin-left:6px;font-size:11.5px;font-weight:600">Picture</span><input type="file" accept="image/jpeg,image/png,image/webp" data-look-pick="talk" data-look-to="/p/${esc(d.projectId)}/film/style/picture" aria-label="${TALK_LOOK}" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer"></label>` : ""}
          <button type="button" class="film-mic" title="Say it instead of typing. It lands at the playhead." aria-label="Say it instead of typing" style="flex:none;display:flex;align-items:center;gap:7px;height:32px;padding:0 10px;border-radius:8px;border:none;background:#141418;color:rgba(236,236,241,0.82);cursor:pointer;font-family:inherit;font-size:11.5px;font-weight:600">${iconMic({ size: 15 })}<span class="film-mic-label">Speak</span></button>
          <button type="submit" style="flex:none;margin-left:auto;font-family:inherit;font-size:12.5px;font-weight:500;padding:6px 14px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};cursor:pointer;white-space:nowrap">${TALK_SEND}</button>
        </div>
      </form>
    </div>
  </aside>`;
}

/**
 * The script that makes the conversation follow the open scene. No
 * backticks, no template: it is a plain string with nothing interpolated.
 */
/**
 * A PICTURE TO GO BY, GIVEN (src/film-style.ts). From the style's card on
 * Rules, from the button beside the microphone, or pasted into the box. It
 * is made small here first, so a phone's screenshot goes up in a second and
 * is no bigger than what looks at it will take; one this browser can't draw
 * goes as it is and the route says what is wrong with it. No backticks and
 * no backslash: a plain string, with only its two sentences put in.
 */
export const LOOK_SENDING = "Sending the picture";
export const LOOK_LOST = "The picture didn’t arrive. Try it again.";
export const LOOK_SCRIPT = `<script type="module">
const MOST = 1568, AS_IT_IS = 900000;
const kinds = ["image/jpeg", "image/png", "image/webp"];
const say = (where, text) => {
  for (const el of document.querySelectorAll("[data-look-says]")) el.textContent = text;
  const box = document.querySelector("#talk form.film-say textarea");
  if (where === "talk" && box) box.placeholder = text;
};
const small = async (file) => {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, MOST / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size <= AS_IT_IS && kinds.includes(file.type)) return file;
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(bmp.width * k));
    cv.height = Math.max(1, Math.round(bmp.height * k));
    cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
    return await new Promise((ok) => cv.toBlob((b) => ok(b || file), "image/jpeg", 0.88));
  } catch (e) {
    return file;
  }
};
let sending = false;
const give = async (file, where, to) => {
  if (sending || !to) return;
  sending = true;
  say(where, "${LOOK_SENDING}");
  try {
    const body = await small(file);
    const res = await fetch(to + (where === "talk" ? "?from=talk" : ""), { method: "POST", headers: { "content-type": body.type || "application/octet-stream" }, body });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.go) { say(where, out.error || "${LOOK_LOST}"); return; }
    const u = new URL(out.go, location.href);
    if (where === "talk" || u.pathname + u.search === location.pathname + location.search) location.reload();
    else location.assign(u);
  } catch (e) {
    say(where, "${LOOK_LOST}");
  } finally {
    sending = false;
  }
};
/* Delegated: the film beside the conversation is redrawn in place after each thing said. */
document.addEventListener("change", (e) => {
  const pick = e.target.closest && e.target.closest("[data-look-pick]");
  if (!pick || !pick.files || !pick.files[0]) return;
  const file = pick.files[0];
  give(file, pick.getAttribute("data-look-pick"), pick.getAttribute("data-look-to"));
  pick.value = "";
});
document.addEventListener("paste", (e) => {
  const box = e.target.closest && e.target.closest("#talk form.film-say textarea");
  const pick = box && document.querySelector('[data-look-pick="talk"]');
  if (!pick) return;
  const file = Array.from((e.clipboardData && e.clipboardData.files) || []).find((f) => f.type.indexOf("image/") === 0);
  if (!file) return;
  e.preventDefault();
  give(file, "talk", pick.getAttribute("data-look-to"));
});
</script>`;

export const TALK_SCRIPT = `<script type="module">
const talk = document.getElementById("talk");
if (talk) {
  const form = talk.querySelector("form.film-say");
  const scopeIn = form.querySelector("input[name=scope]");
  const box = form.querySelector("textarea");
  const setScope = (id) => {
    scopeIn.value = id;
    for (const b of talk.querySelectorAll("[data-scope-for]")) {
      const on = b.getAttribute("data-scope-for") === id;
      b.hidden = !on;
      if (on) box.placeholder = b.getAttribute("data-placeholder");
    }
    const u = new URL(location.href);
    if (id) u.searchParams.set("scene", id); else u.searchParams.delete("scene");
    history.replaceState(null, "", u);
  };
  /* Delegated, because the film beside the conversation is redrawn in place after each thing said. */
  document.addEventListener("click", (e) => {
    const s = e.target.closest && e.target.closest("details[data-scene] > summary");
    if (!s || e.target.closest("a")) return;
    const d = s.parentElement;
    setTimeout(() => {
      const id = d.getAttribute("data-scene");
      if (d.open) setScope(id);
      else if (scopeIn.value === id) setScope("");
    }, 0);
  });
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
  /* The box grows with what is typed, up to a few lines, as a chat box does. */
  const grow = () => { box.style.height = "auto"; box.style.height = Math.min(box.scrollHeight, 180) + "px"; };
  box.addEventListener("input", grow);

  /*
   * TALK, AT THE PLAYHEAD. Press to talk, press again when done: the words are
   * heard (/api/dictate), put in the box, and sent in the scene under the
   * playhead. "at 0:00" follows the player.
   */
  const mic = form.querySelector(".film-mic");
  const micLabel = form.querySelector(".film-mic-label");
  const micAt = form.querySelector(".film-mic-at");
  const clock = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  /* What "him" and "this" are: the shot the player is on, by what is said on it. */
  /* From the first letter, or the press of Speak, it stays the shot it was: the film plays on while you type, and "him" is still him. */
  let meant = null;
  const now = () => ({ k: document.body.dataset.filmShot, at: document.body.dataset.filmAt });
  const follow = () => {
    const { k, at } = meant || (document.body ? now() : {});
    if (!micAt || !k) return;
    const parts = document.getElementById("film-parts");
    if (follow.key !== k || follow.of !== parts) {
      follow.key = k; follow.of = parts; follow.says = "";
      try { const s = JSON.parse(parts.textContent).shots.find((x) => x.k === k); follow.says = (s ? s.t : "").split("\\n").filter((l) => l && l[0] !== "[").join(" ").replace(/^["\u201C]+|["\u201D]+$/g, ""); } catch (e) {}
    }
    micAt.hidden = false;
    micAt.textContent = "On " + (follow.says ? "\u201C" + follow.says + "\u201D" : "the shot at " + clock(Number(at || 0)));
  };
  box.addEventListener("input", () => { meant = box.value.trim() ? meant || now() : null; follow(); });
  if (mic) {
    follow();
    if (typeof MutationObserver === "function" && document.body) new MutationObserver(follow).observe(document.body, { attributes: true, attributeFilter: ["data-film-at", "data-film-shot"] });
  }
  let rec = null, stream = null, chunks = [];
  const micIdle = (say) => {
    /* A microphone and no word while it waits. */
    if (micLabel) micLabel.textContent = say || "Speak";
    mic.style.background = "#141418";
    mic.style.color = "rgba(236,236,241,0.82)";
    mic.disabled = false;
  };
  const micSays = (t) => { box.placeholder = t; };
  if (mic) mic.addEventListener("click", async () => {
    if (rec) { rec.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { micSays("Talking isn't available in this browser — type instead; it lands the same way."); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { micSays("Couldn't reach your microphone — type instead; it lands the same way."); return; }
    chunks = [];
    meant = now(); follow();
    rec = new MediaRecorder(stream);
    rec.addEventListener("dataavailable", (e) => { if (e.data && e.data.size) chunks.push(e.data); });
    rec.addEventListener("stop", async () => {
      stream.getTracks().forEach((t) => t.stop());
      rec = null;
      mic.disabled = true;
      if (micLabel) micLabel.textContent = "Hearing it…";
      mic.style.background = "#141418";
      mic.style.color = "rgba(236,236,241,0.82)";
      const blob = new Blob(chunks, { type: chunks[0] ? chunks[0].type : "audio/webm" });
      if (blob.size < 1200) { micIdle(); return; }
      try {
        const res = await fetch("/api/dictate", { method: "POST", headers: { "content-type": blob.type || "audio/webm" }, body: blob });
        const out = await res.json().catch(() => ({}));
        if (!res.ok || !out.text) throw new Error(out.error || "I didn't catch that");
        /* At the playhead: the scene the player is in is the one this lands in. */
        const here = document.body.dataset.filmScene;
        if (here && talk.querySelector('[data-scope-for="' + here + '"]')) setScope(here);
        box.value = out.text;
        grow();
        micIdle();
        form.requestSubmit();
      } catch (err) {
        micIdle();
        micSays(((err && err.message) || "I didn't catch that") + " — try again, or type it.");
      }
    });
    rec.start();
    if (micLabel) micLabel.textContent = "Listening";
    mic.style.background = "#EF5B4F";
    mic.style.color = "#FFFFFF";
  });

  /*
   * IT FLOWS: saying something never reloads the page. Enter (or a
   * suggestion, or an offer's button) puts what you said in the conversation
   * at once, shows that Aldershot is working on it, sends it, and puts the
   * answer in place — and the film beside it is brought up to date from the
   * page the server draws, so there is still one renderer. The scenes you had
   * open stay open; the player keeps playing. An answer that takes you
   * somewhere else (Look through, Fill) goes there. If it can't be sent, it
   * says so and what you typed is put back.
   */
  const scroll = talk.querySelector(".film-talk-scroll");
  const list = () => scroll.firstElementChild;
  const css = document.createElement("style");
  css.textContent = "@keyframes film-dot{0%,80%,100%{opacity:.25}40%{opacity:1}}.film-dots span{display:inline-block;width:6px;height:6px;margin-right:4px;border-radius:50%;background:rgba(236,236,241,.7);animation:film-dot 1.2s infinite}.film-dots span:nth-child(2){animation-delay:.15s}.film-dots span:nth-child(3){animation-delay:.3s}";
  document.head.appendChild(css);
  const bubble = (text) => {
    const w = document.createElement("div");
    w.style.cssText = "display:flex;justify-content:flex-end";
    const b = document.createElement("div");
    b.setAttribute("data-content", "");
    b.style.cssText = "max-width:88%;padding:8px 12px;border-radius:10px;background:rgba(236,236,241,0.12);font-size:13px;line-height:1.55;color:rgba(236,236,241,0.85);white-space:pre-wrap";
    b.textContent = text;
    w.appendChild(b);
    return w;
  };
  /* The one thing said here that takes a while (src/film-edit.ts, EDITOR_SAY). */
  const EDITOR_SAY = /^go over the whole (?:film|video)/i;
  const thinking = (says) => {
    const w = document.createElement("div");
    w.className = "film-dots";
    w.setAttribute("aria-label", "Working on it");
    w.style.cssText = "padding:4px 2px";
    w.innerHTML = "<span></span><span></span><span></span>";
    if (says) { const t = document.createElement("em"); t.style.cssText = "margin-left:10px;font-style:normal;font-size:12.5px;color:rgba(236,236,241,0.6)"; t.textContent = says; w.append(t); }
    return w;
  };
  const toBottom = () => scroll.scrollTo({ top: scroll.scrollHeight, behavior: "smooth" });
  /* On a phone the ways of looking at the film run off the side: the one that is open is brought into view. */
  const lensHere = () => { const bar = document.querySelector(".film-lenses"), on = bar && bar.querySelector("[aria-current]"); if (on && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = on.offsetLeft - bar.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2; };
  lensHere();
  const redraw = async (res, why) => {
    const url = new URL(res.url);
    if (!url.pathname.endsWith("/film")) { location.href = res.url; return false; }
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    const nt = doc.getElementById("talk");
    if (!nt) { location.href = res.url; return false; }
    const before = list().children.length;
    scroll.innerHTML = nt.querySelector(".film-talk-scroll").innerHTML;
    /* The first thing said makes it a conversation: the words over the box go, and the column is pinned with the box under its lines. */
    talk.className = nt.className;
    const hello = talk.querySelector(".film-talk-hello");
    if (hello && !nt.querySelector(".film-talk-hello")) hello.remove();
    talk.querySelector(".film-talk-above").innerHTML = nt.querySelector(".film-talk-above").innerHTML;
    scopeIn.value = nt.querySelector("form.film-say input[name=scope]").value;
    box.placeholder = nt.querySelector("form.film-say textarea").placeholder;
    const main = document.querySelector(".film-main"), nm = doc.querySelector(".film-main");
    if (main && nm) {
      const open = Array.from(main.querySelectorAll("details[data-scene]")).filter((d) => d.open).map((d) => d.getAttribute("data-scene"));
      main.innerHTML = nm.innerHTML;
      /* Which film the page is drawn from now, for a shot open beside it (src/ui/pages/film-player.ts). */
      const rev = doc.querySelector(".film-room[data-film-rev]"), room = document.querySelector(".film-room[data-film-rev]");
      if (rev && room) room.setAttribute("data-film-rev", rev.getAttribute("data-film-rev"));
      for (const d of main.querySelectorAll("details[data-scene]")) if (open.includes(d.getAttribute("data-scene"))) d.open = true;
    }
    lensHere();
    /* The Timeline's strip, and the lines beside the player (src/ui/pages/film-timeline.ts): drawn outside the rest. How far along it somebody is stays. */
    const strip = document.querySelector(".film-tracks"), nstrip = doc.querySelector(".film-tracks");
    if (strip && nstrip) { const x = strip.querySelector(".tl-scroll") ? strip.querySelector(".tl-scroll").scrollLeft : 0; strip.innerHTML = nstrip.innerHTML; const s = strip.querySelector(".tl-scroll"); if (s) s.scrollLeft = x; }
    const side = document.querySelector(".tl-side"), nside = doc.querySelector(".tl-side");
    if (side && nside) side.innerHTML = nside.innerHTML;
    /* The whole film under the player (src/ui/pages/film-timeline.ts, filmStrip). Before the player hears of the change, which looks for its playhead. */
    const fs = document.getElementById("film-strip"), nf = doc.getElementById("film-strip");
    if (fs && nf) fs.replaceWith(nf);
    /* Where the film stands, under the player. */
    const sd = document.getElementById("stands"), ns = doc.getElementById("stands");
    if (sd && ns) sd.replaceWith(ns);
    const pd = document.getElementById("film-play"), np = doc.getElementById("film-play");
    if (pd && np && pd.textContent !== np.textContent) { pd.textContent = np.textContent; document.dispatchEvent(new Event("film-play-changed")); }
    /* What is new since this was sent eases in. */
    const items = list().children.length > before ? Array.from(list().children).slice(Math.max(0, before - 2)) : [];
    for (const el of items) if (el.animate) el.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" });
    history.replaceState(null, "", url.pathname + url.search);
    scroll.scrollTop = scroll.scrollHeight;
    document.dispatchEvent(new CustomEvent("film-redrawn", { detail: why || {} }));
    return true;
  };
  /* Something saved in a shot open beside the film (src/ui/pages/film-player.ts): the film is brought up to date the same way, with nothing reloaded. */
  document.addEventListener("film-changed", async (e) => {
    try {
      const res = await fetch(location.pathname + location.search);
      if (!res.ok) throw new Error("HTTP " + res.status);
      await redraw(res, { why: e.detail.why, by: e.detail.by });
    } catch (err) { e.detail.failed(); }
  });
  /*
   * ANSWERED AS IT'S WRITTEN (src/talk-stream.ts). What the box says goes to
   * /film/chat. What the conversation catches comes back as where to go, and
   * goes there the way it always has. Anything else is answered in words,
   * and the reply grows in the conversation as the model writes it, piece by
   * piece. When it ends, the film is brought up to date from the page.
   */
  const reply = () => {
    const w = document.createElement("div");
    w.style.cssText = "display:flex;gap:10px;align-items:flex-start";
    const markEl = talk.querySelector('[title="Aldershot"]');
    if (markEl) w.appendChild(markEl.cloneNode(true));
    const b = document.createElement("div");
    b.setAttribute("data-content", "");
    b.setAttribute("aria-live", "polite");
    b.style.cssText = "min-width:0;flex:1;font-size:13px;line-height:1.55;color:rgba(236,236,241,0.85);white-space:pre-wrap";
    w.appendChild(b);
    return { w, b };
  };
  const chat = async (body, dots, said) => {
    const talkPath = new URL(form.action, location.href).pathname;
    const chatUrl = talkPath.slice(0, talkPath.length - "/talk".length) + "/chat";
    const res = await fetch(chatUrl, { method: "POST", body });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const type = res.headers.get("content-type") || "Speak";
    if (!type.includes("text/event-stream")) {
      const out = await res.json();
      const next = await fetch(out.go, { headers: { "x-film-flow": "1" } });
      if (!next.ok) throw new Error("HTTP " + next.status);
      await redraw(next, { why: "said", said });
      return;
    }
    const r = reply();
    let started = false, failed = "", note = "";
    const read = res.body.getReader();
    const dec = new TextDecoder();
    const gap = String.fromCharCode(10, 10);
    let buf = "";
    for (;;) {
      const { value, done } = await read.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let cut;
      while ((cut = buf.indexOf(gap)) >= 0) {
        const ev = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        if (!ev.startsWith("data: ")) continue;
        let m;
        try { m = JSON.parse(ev.slice(6)); } catch (e) { continue; }
        if (m.t) {
          if (!started) { started = true; dots.replaceWith(r.w); }
          r.b.textContent += m.t;
          scroll.scrollTop = scroll.scrollHeight;
        } else if (m.error) failed = m.error;
        else if (m.note && started) note = m.note;
      }
    }
    if (!started) {
      dots.remove();
      const e = new Error(failed || "nothing came back");
      e.said = failed;
      throw e;
    }
    /* What was said is kept now: the page's own drawing of it takes over, so there is still one renderer. */
    const page = await fetch(location.pathname + location.search, { headers: { "x-film-flow": "1" } });
    if (page.ok) await redraw(page, { why: "said", said });
    /* Which model answered, when it wasn't Claude: under the newest reply, as drawn again, and not kept with it. */
    if (note) {
      const list = talk.querySelector(".film-talk-scroll")?.firstElementChild;
      const n = document.createElement("div");
      n.className = "talk-model-note";
      n.style.cssText = "margin:4px 0 0 30px;font-size:11.5px;line-height:1.5;color:rgba(236,236,241,0.6)";
      n.textContent = note;
      list?.appendChild(n);
    }
  };
  let sending = false;
  document.addEventListener("submit", async (e) => {
    const f = e.target;
    if (!(f instanceof HTMLFormElement) || !talk.contains(f)) return;
    const path = new URL(f.action, location.href).pathname;
    if (!(path.endsWith("/film/talk") || path.includes("/film/talk/") || path.includes("/film/direction/"))) return;
    e.preventDefault();
    if (sending) return;
    const typed = f === form ? box.value.trim() : "";
    if (f === form && !typed) return;
    const chip = f !== form ? f.querySelector("input[name=text]") : null;
    const said = typed || (chip ? chip.value : "");
    const body = new FormData(f);
    const about = f === form && meant ? meant.k : document.body.dataset.filmShot;
    if (about) body.set("at", about);
    if (f === form) { meant = null; follow(); }
    sending = true;
    if (said) list().appendChild(bubble(said));
    const dots = thinking(EDITOR_SAY.test(said) ? "Reading the whole video. This can take a minute." : "");
    list().appendChild(dots);
    toBottom();
    if (f === form) { box.value = ""; grow(); }
    const buttons = Array.from(f.querySelectorAll("button"));
    for (const b of buttons) b.disabled = true;
    try {
      if (f === form) await chat(body, dots, said);
      else {
        const res = await fetch(f.action, { method: "POST", body, headers: { "x-film-flow": "1" } });
        if (!res.ok) throw new Error("HTTP " + res.status);
        await redraw(res, chip ? { why: "said", said } : {});
      }
    } catch (err) {
      dots.remove();
      const note = document.createElement("div");
      note.setAttribute("role", "alert");
      note.style.cssText = "font-size:12px;color:#EF5B4F";
      note.textContent = (err && err.said) || "That didn’t send. Try again.";
      list().appendChild(note);
      if (f === form) { box.value = typed; grow(); }
    } finally {
      sending = false;
      for (const b of buttons) b.disabled = false;
      box.focus();
    }
  });
  const sc = talk.querySelector(".film-talk-scroll");
  if (sc) sc.scrollTop = sc.scrollHeight;
  /* Back from saying something: on a phone the conversation is under the
     video and the address takes you to it. Beside the video it is already in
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
