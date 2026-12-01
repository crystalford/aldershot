/**
 * THE FILM, ON SCREEN — doc 22, row 9b.
 *
 * The Studio led by a script, as the canvas draws its Film tab (design/canvas
 * Studio.dc.html, changelog 32): how much of the film is developed, then the
 * acts, then one card per scene that says the one thing it needs. Open a card
 * and the scene's question and its shots are underneath.
 *
 * EVERY NEED HAS ITS BUTTON NOW (the booth landed after Look through and
 * Fill), with one exception kept on purpose below: a scene whose empty
 * shots are all Sketch's.
 *
 * HOW IT GOT HERE. The canvas puts a button on each need — Fill them,
 * Look through them, Record the next line. Look through is built (the
 * walk-through, src/ui/pages/look.ts); Fill and Record send Scout and open the
 * booth, which are still to come, so those needs are said and not offered,
 * because a button that does nothing is the failure this codebase keeps
 * catching.
 *
 * WHO CHECKS THE WORDS. The scene's need, the voice line and "of 20:00
 * developed" are sentences assembled around numbers, and the canvas assembles
 * them the same way, so the strings rule can match neither against the other
 * and they are marked data-content. The wording is pinned instead: whole
 * sentences in test/film-needs.test.ts and test/film-room.test.ts, and every
 * fixed piece of them found in design/canvas/Studio.dc.html by the last test
 * in film-room — the same arrangement as the archive paragraph in room.ts.
 *
 * Everything on this page is computed from the stored plan on every render:
 * the times, the totals and the needs (src/film-plan.ts, src/film-needs.ts).
 * Scenes open with <details>, which needs no client code — the client is one
 * String.raw template and nothing here is worth the risk of a backtick.
 *
 * THE CONVERSATION sits beside the film (row 9d, src/ui/pages/film-talk.ts),
 * and follows the open scene: a scene in the address opens and is the one
 * talked about, and with the page's own small script, opening a card scopes
 * the conversation to it. A note pinned from the conversation shows on its
 * scene, under the scene's question, the way the canvas marks one on a block.
 */
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { ComputedBlock, ComputedSection, FilmPlan, SectionRule } from "../../film-plan.ts";
import { pictureNeed, planFill, sectionNeed, type BlockRef, type PictureNeed } from "../../film-needs.ts";
import type { Find } from "../../film-crew.ts";
import type { FilmTake } from "../../film-takes.ts";
import type { FilmDrawing } from "../../film-drawings.ts";
import { filmFrom } from "../../film-store.ts";
import type { TalkLine } from "../../film-talk-store.ts";
import { renderTalk, TALK_SCRIPT, type DirectionShown } from "./film-talk.ts";
import { playerScript, renderNow } from "./film-player.ts";
import { playerShots } from "../../film-player.ts";
import { fmt } from "../../rules.ts";

/**
 * One mark per shot: in, back and waiting for the person's eye, or still a
 * sketch. Green is the product's colour for kept; cyan for something that
 * came from elsewhere; empty is plain ink.
 */
const MARK: Record<PictureNeed, string> = { done: ACCENT.green, waiting: ACCENT.cyan, empty: C.ink32 };

/** Your own line, not yet in your voice: the shot is pictured and still not finished. */
const unvoiced = (b: ComputedBlock) => b.sound.mode === "vo" && b.sound.status !== "rec";

/** Developed means nothing left to do to it: pictured, and in your voice if it's your line. */
export const developedS = (blocks: ComputedBlock[]): number =>
  blocks.filter((b) => pictureNeed(b) === "done" && !unvoiced(b)).reduce((a, b) => a + b.dur, 0);

export const waitingS = (blocks: ComputedBlock[]): number =>
  blocks.filter((b) => pictureNeed(b) === "waiting").reduce((a, b) => a + b.dur, 0);

/** What a shot's sound is, when it isn't words: the description is the sound. */
const SOUND_LABEL: Record<string, string> = { breathe: "Breathe", silence: "Silence", sync: "In their words", vo: "Your line" };

function shot(b: ComputedBlock): string {
  const need = pictureNeed(b);
  const words = b.sound.mode === "vo" || b.sound.mode === "sync";
  return `<div style="display:flex;gap:12px;align-items:flex-start;padding:11px 0;border-top:1px solid ${C.hairline}">
    <span style="flex:none;width:7px;height:7px;margin-top:6px;border-radius:50%;background:${MARK[need]}"></span>
    <div style="flex:1;min-width:0">
      <div data-content style="font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${esc(b.picture.what)}</div>
      <div style="margin-top:3px;font-size:${SIZE.meta};color:${C.ink32}">${SOUND_LABEL[b.sound.mode]}</div>
      <div data-content style="margin-top:2px;font-size:${words ? SIZE.body : SIZE.secondary};line-height:1.6;color:${words ? C.ink : C.ink70};text-wrap:pretty">${esc(b.sound.text)}</div>
    </div>
    <span data-content style="flex:none;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink32}">${fmt(b.dur)}</span>
  </div>`;
}

/** The scene's first line not yet in your voice, as "section:index". */
const firstUnrecorded = (s: ComputedSection) => {
  const i = s.blocks.findIndex((b) => b.sound.mode === "vo" && b.sound.status !== "rec");
  return `${s.id}:${Math.max(i, 0)}`;
};

/** A note the person pinned, as the canvas marks one on its block: a diamond, their words, and "Note". */
const note = (n: TalkLine) =>
  `<div style="margin-top:6px;display:flex;gap:8px;align-items:baseline;font-size:${SIZE.meta};color:${C.ink70}"><span style="flex:none;color:${C.ink}">◆</span><span data-content style="min-width:0">“${esc(n.text)}”</span><span style="flex:none;font-weight:600;color:rgba(236,236,241,0.6)">Note</span></div>`;

function scene(s: ComputedSection, open: boolean, projectId: string, busy: ReadonlySet<string>, canFill: boolean, notes: TalkLine[]): string {
  const need = sectionNeed(s, busy);
  /* Look through and Fill have buttons. Fill only when Scout has something
     in the scene to look for: Sketch's drawings aren't built, and a scene of
     those says its need without offering a press that sends nothing. Record
     waits for the booth. */
  const chip = (href: string, label: string) =>
    `<a href="${href}" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:5px 11px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${esc(label)}</a>`;
  const q = `?scene=${encodeURIComponent(s.id)}`;
  const look =
    need.kind === "look" && need.action ? chip(`/p/${esc(projectId)}/film/look${q}`, need.action)
    : need.kind === "fill" && need.action && canFill ? chip(`/p/${esc(projectId)}/film/fill${q}`, need.action)
    : need.kind === "record" && need.action ? chip(`/p/${esc(projectId)}/film/booth?line=${encodeURIComponent(firstUnrecorded(s))}`, need.action)
    /* Watch it plays the scene in the player beside the film, from its start. */
    : need.kind === "done" && need.action ? chip(`/p/${esc(projectId)}/film?play=${s.startS}#now`, need.action).replace("<a ", `<a data-play-from="${s.startS}" `)
    : "";
  const marks = s.blocks
    .map((b) => `<span style="width:14px;height:3px;border-radius:2px;background:${MARK[pictureNeed(b)]}"></span>`)
    .join("");
  return `<details data-scene="${esc(s.id)}"${open ? " open" : ""} style="scroll-margin-top:96px;border-radius:${RADIUS.card};background:${C.surface}">
    <summary style="list-style:none;cursor:pointer;display:flex;gap:14px;align-items:center;padding:14px 16px">
      <span data-content style="flex:none;width:22px;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink32}">${s.n}</span>
      <span style="flex:1;min-width:0">
        <span data-content style="display:block;font-size:${SIZE.body};font-weight:600">${esc(s.title)}</span>
        <span style="display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap">
          <span style="display:flex;gap:3px">${marks}</span>
          <span data-content style="font-size:${SIZE.meta};color:${need.kind === "done" ? ACCENT.green : C.ink45}">${esc(need.says)}</span>
        </span>
      </span>
      ${look}
      <span data-content style="flex:none;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45}">${fmt(s.durS)}</span>
    </summary>
    <div style="padding:0 16px 8px clamp(16px,9vw,52px)">
      <div data-content style="font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};padding-bottom:10px">${esc(s.question.text)}</div>
      ${notes.length ? `<div style="padding-bottom:10px">${notes.map(note).join("")}</div>` : ""}
      ${s.blocks.map(shot).join("")}
    </div>
  </details>`;
}

export interface FilmPageData {
  projectId: string;
  title: string;
  plan: FilmPlan;
  /** Every rule the film has had, on and off. computeFilm applies the ones that are on. */
  rules: SectionRule[];
  /** What the crew has brought back (src/film-crew.ts), applied among the rules by time. */
  finds?: Find[];
  /** Shots the crew is out for, as "section:index". */
  busy?: ReadonlySet<string>;
  /** The newest fill run failed. */
  failed?: boolean;
  /** Shots the newest finished run came back without. */
  missed?: BlockRef[];
  /** Every take of every line; a line with one is recorded. */
  takes?: FilmTake[];
  /** Sketch's drawings: a drawn shot without one is a ghost. */
  drawings?: FilmDrawing[];
  /** Shots whose newest drawing failed, and why. */
  drawFailed?: Array<{ ref: BlockRef; why: string }>;
  /** The conversation, newest last (src/film-talk-store.ts). */
  talk?: TalkLine[];
  /** Everything pinned as a note, each on its scene or on the film. */
  notes?: TalkLine[];
  /** The scene the conversation is about: it opens, and the conversation says so. */
  scope?: string | null;
  /** The direction under way, shown beside the conversation. */
  direction?: DirectionShown | null;
}

export function renderFilm(d: FilmPageData): string {
  const film = filmFrom(d.plan, d);
  const busy = d.busy ?? new Set<string>();
  const fill = planFill(film, null, busy);
  /* Where Fill has something to send: Scout's shots and Sketch's. */
  const sendable = [...fill.scout, ...fill.draw, ...fill.moods];
  const fillIn = new Set(sendable.map((r) => r.section));
  const all = film.sections.flatMap((s) => s.blocks);
  const dev = developedS(all), wait = waitingS(all);
  const of = Math.max(film.totalS, 1);
  const pct = (n: number) => `${((n / of) * 100).toFixed(1)}%`;
  const minutes = Math.round(d.plan.targetS / 60);

  /* The scene the conversation is about opens. Otherwise the first scene with
     something to do opens, so the page starts on work rather than on a wall
     of closed cards — without scoping the conversation to it, which only
     opening a scene yourself does. */
  const scope = d.scope && film.sections.some((s) => s.id === d.scope) ? d.scope : null;
  const firstOpen = scope ?? film.sections.find((s) => sectionNeed(s, busy).kind !== "done")?.id;
  const notesOf = (id: string | null) => (d.notes ?? []).filter((n) => n.scene === id);

  const acts = film.acts
    .map((a, i) => {
      const mine = film.sections.filter((s) => s.act === i);
      if (!mine.length) return "";
      return `<div style="margin-top:26px">
        <div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;margin-bottom:10px">
          <span style="font-size:${SIZE.meta};color:${C.ink45}">Act <span data-content>${i + 1}</span></span>
          <span data-content style="font-size:${SIZE.body};font-weight:600">${esc(a.name)}</span>
          <span data-content style="margin-left:auto;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45}">${fmt(a.startS)} to ${fmt(a.endS)}</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px">${mine.map((s) => scene(s, s.id === firstOpen, d.projectId, busy, fillIn.has(s.id), notesOf(s.id))).join("")}</div>
      </div>`;
    })
    .join("");

  const filmNotes = notesOf(null);
  return `<div class="film-room">
  ${renderTalk({ projectId: d.projectId, film, busy, talk: d.talk ?? [], scope, direction: d.direction ?? null })}
  ${renderNow(d.projectId, playerShots(film, { drawings: d.drawings, finds: d.finds, takes: d.takes }), film.totalS)}
  <div class="film-main">
    <div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap">
      <span data-content style="font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${esc(d.title)}</span>
      <span style="font-size:${SIZE.secondary};color:${C.ink45}">Video essay, ${minutes} minutes</span>
    </div>

    <div style="margin-top:22px;display:flex;gap:10px;align-items:baseline">
      <span data-content style="font-size:${SIZE.pageTitle};font-weight:600;font-variant-numeric:tabular-nums">${fmt(dev)}</span>
      <span data-content style="font-size:${SIZE.secondary};color:${C.ink45}">of ${fmt(film.totalS)} developed</span>
    </div>
    <div style="margin-top:10px;height:4px;border-radius:2px;background:${C.pill};display:flex;overflow:hidden;max-width:420px">
      <span style="width:${pct(dev)};background:${ACCENT.green}"></span>
      <span style="width:${pct(wait)};background:${ACCENT.cyan}"></span>
    </div>
    <div data-content style="margin-top:10px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">Your voice: ${fmt(film.voice.recordedS)} recorded of ${fmt(film.voice.totalS)}.${wait ? ` ${fmt(wait)} is waiting for your eye.` : ""}</div>
    ${
      wait || sendable.length
        ? `<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">${
            wait ? `<a href="/p/${esc(d.projectId)}/film/look" style="display:inline-block;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};text-decoration:none">Look through what came back</a>` : ""
          }${
            sendable.length ? `<a href="/p/${esc(d.projectId)}/film/fill" style="display:inline-block;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};${wait ? `background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px ${C.ink32}` : `background:${C.ink};color:${C.canvas}`};text-decoration:none">Fill the film</a>` : ""
          }</div>`
        : ""
    }
    ${
      /* The crew's news, never silent: a run that failed, and shots a
         finished run came back without (the board says what he tried). */
      d.failed || d.missed?.length
        ? `<div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${
            d.failed ? "Scout’s last look failed before he finished. Fill again to send him back." : ""
          }${d.failed && d.missed?.length ? " " : ""}${
            d.missed?.length ? `<span data-content>${d.missed.length === 1 ? "Scout came back without one shot." : `Scout came back without ${d.missed.length} shots.`}</span> <a href="/p/${esc(d.projectId)}/scout" style="color:${C.ink};text-decoration:underline">The board</a>` : ""
          }</div>`
        : ""
    }
    ${
      /* Sketch's news, never silent either: each shot he couldn't draw, and
         why, in his own sentence. Fill again sends him back. */
      d.drawFailed?.length
        ? `<div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}"><span data-content>${d.drawFailed.length === 1 ? "Sketch couldn’t draw one shot." : `Sketch couldn’t draw ${d.drawFailed.length} shots.`}</span> Fill again to send him back.<ul style="margin:6px 0 0;padding-left:16px">${d.drawFailed
            .map((x) => {
              const sec = film.sections.find((q) => q.id === x.ref.section);
              return `<li><span data-content>“${esc(sec?.title ?? x.ref.section)}”, shot ${x.ref.i + 1}: ${esc(x.why)}</span></li>`;
            })
            .join("")}</ul></div>`
        : ""
    }
    ${
      /* A rule that can't apply says so (computeFilm never drops one silently). */
      film.problems.length
        ? `<ul style="margin:14px 0 0;padding-left:16px;font-size:${SIZE.secondary};line-height:1.6;color:${ACCENT.red}">${film.problems.map((p) => `<li data-content>${esc(p)}</li>`).join("")}</ul>`
        : ""
    }

    ${filmNotes.length ? `<div style="margin-top:14px">${filmNotes.map(note).join("")}</div>` : ""}

    ${acts}
  </div>
  </div>
  ${TALK_SCRIPT}
  ${playerScript()}`;
}
