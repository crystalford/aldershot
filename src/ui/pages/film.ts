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
 *
 * THE LENSES. The canvas's Studio has five (Film, To do, Script, Argument,
 * Rules), on the bar beside the film's name; the conversation and the player
 * stay where they are and the middle column changes. Four are built — Film,
 * To do, Script (src/ui/pages/film-lenses.ts) and Rules — and only those are
 * on the bar. Rules is the film-wide rules
 * (src/film-wide.ts), each with its switch — a plain form, so it works with
 * no script — and the player beside it plays the film as the rules now stand.
 */
import { hasWords } from "../../film-plan.ts";
import type { FilmScene, Stage } from "../../film-staged.ts";
import type { JobNow } from "../../job-steps.ts";
import { workLine } from "./at-work.ts";
import { stageShots } from "../../film-director.ts";
import { maybeClaims } from "../../film-claim-looks.ts";
import { readWhys, spokenLines, unreadCount, type ClaimReads } from "../../film-claim-read.ts";
import type { ClaimSearch } from "../../claim-scout.ts";
import { arrivedSays, type ClipMoment, type FilmClip } from "../../film-clips.ts";
import { SCENE_AGAIN, SCENE_ASK, SCENE_KEY, SCENE_KEY_ADD, SCENE_MAKE, SCENE_OFF, sceneSays } from "../../scene-write.ts";
import { musicSays, musicSrc, type FilmMusic } from "../../film-music.ts";
import { beatOf, tempoNow, tempoSays } from "../../film-tempo.ts";
import { milestones, sittingView, type SitItem } from "../../film-sitting.ts";
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";
import { iconPlay } from "../icons.ts";
import { esc } from "../shell.ts";
import type { ComputedBlock, ComputedFilm, ComputedSection, FilmPlan, SectionRule } from "../../film-plan.ts";
import { STOCK_Q_MAX } from "../../stock-nasa.ts";
import { pictureNeed, planFill, sectionNeed, type BlockRef } from "../../film-needs.ts";
import type { Find } from "../../film-crew.ts";
import type { FilmTake } from "../../film-takes.ts";
import type { FilmDrawing } from "../../film-drawings.ts";
import { filmFrom } from "../../film-store.ts";
import type { TalkLine } from "../../film-talk-store.ts";
import { LOOK_SCRIPT, renderTalk, TALK_SCRIPT, type DirectionShown } from "./film-talk.ts";
import { playerScript, renderNow } from "./film-player.ts";
import { argumentLens, readLens, scriptLens, todoLens } from "./film-lenses.ts";
import { heldSays, reviewQueue, unreadNames } from "../../film-review.ts";
import { scriptLints, voiceLints } from "../../film-lints.ts";
import { claimsOf, unbacked } from "../../film-claims.ts";
import { argumentChecks } from "../../film-argument.ts";
import type { Doubt } from "../../film-doubts.ts";
import { liveMarker, liveScript } from "./film-live.ts";
import { shotsNow, type PlayShot } from "../../film-player.ts";
import { shotFrame } from "../../film-render.ts";
import { LEVELS, standing, type Move, type MoveKind, type Standing } from "../../film-standing.ts";
import { fmt } from "../../rules.ts";
import { STRICT_CHOICES, WIDE_DEFAULT, WIDE_RULES, WIDE_TEXT, type Wide } from "../../film-wide.ts";
import { LOOK_DEFAULT, LOOK_NAME, LOOK_RULE, LOOKS, type Look } from "../../picture-look.ts";
import { REF_MIMES, REF_PROBLEMS, REF_RULE, STYLE_MAX, STYLE_RULE } from "../../film-style.ts";
import { BUDGET_HEAD, BUDGET_TEXT, BUDGETS, type Budget, type BudgetView } from "../../film-budget.ts";

/** Your own line, not yet in your voice: the shot is pictured and still not finished. */
const unvoiced = (b: ComputedBlock) => b.sound.mode === "vo" && b.sound.status !== "rec";

/** Developed means nothing left to do to it: pictured, and in your voice if it's your line. */
export const developedS = (blocks: ComputedBlock[]): number =>
  blocks.filter((b) => pictureNeed(b) === "done" && !unvoiced(b)).reduce((a, b) => a + b.dur, 0);

export const waitingS = (blocks: ComputedBlock[]): number =>
  blocks.filter((b) => pictureNeed(b) === "waiting").reduce((a, b) => a + b.dur, 0);

/** What a shot still needs, in words, where it needs something. */
export const NEEDS_PICTURE = "No picture yet", NEEDS_CLIP = "A clip plays here", NEEDS_LOOK = "A new picture, waiting for you to check", IN_SCENE = "One scene";

/**
 * THE SHOT, SMALL: its own frame as the film has it (src/film-render.ts,
 * shotFrame: the same drawing the render machine encodes), with a still or
 * a montage's pictures asked for where they are kept; or its clip, held on
 * the moment it plays from. A list of what a film says, with nothing of what
 * it shows, is a list a person has to read to see their film.
 */
export function shotThumb(p: PlayShot | undefined, frame?: SceneFrame): string {
  if (!p) return "";
  /* A section told as one scene is one moving picture across its shots: each shot shows what that scene has on screen while the shot plays. */
  if (p.scene && frame?.img) return `<img src="${esc(frame.img)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`;
  if (p.scene && frame?.text) return `<span data-content style="display:flex;align-items:center;justify-content:center;height:100%;padding:0 8px;font-family:Georgia,serif;font-size:10px;line-height:1.3;text-align:center;color:${C.ink70};overflow:hidden">${esc(frame.text.slice(0, 60))}</span>`;
  if (p.scene && !(frame?.clip && p.clip)) return `<span style="display:flex;align-items:center;justify-content:center;height:100%;font-size:11px;color:${C.ink45}">${frame?.clip ? NEEDS_CLIP : IN_SCENE}</span>`;
  if (p.clip && !p.montage) return `<video muted playsinline preload="metadata" tabindex="-1" aria-hidden="true" src="${esc(p.clip.src)}#t=${Math.max(0.1, p.clip.fromS)}"></video>`;
  const pics: Record<string, string> = {};
  if (p.image) pics[p.image] = p.image;
  for (const c of p.montage?.cuts ?? []) if (c.image) pics[c.image] = c.image;
  /* The words in a frame are the film's own (its lines, its drawings' words), not the page's copy: each is marked as such, as every other piece of the film on a page is. */
  return shotFrame(p, pics).replace(/<(text|tspan)\b(?![^>]*\bdata-content\b)/g, "<$1 data-content");
}

/**
 * WHAT A SCENE HAS ON SCREEN WHILE ONE OF ITS SHOTS PLAYS: the view that is
 * up at the middle of the shot, and in it a picture, a clip's window, or
 * words. Read off the scene as it is timed (src/scene.ts), so a shot's small
 * picture is the one that is on, and never one picked in turn.
 */
export interface SceneFrame { img?: string; text?: string; clip?: boolean; /** What the scene says of a clip's window while the clip isn't in. */ empty?: string }
export function sceneFrameAt(stage: Stage | undefined, p: PlayShot | undefined): SceneFrame | undefined {
  if (!stage || !p?.scene) return undefined;
  const t = p.scene.at + p.dur / 2;
  const view = [...stage.scene.views].reverse().find((v) => v.from <= t)?.view ?? stage.scene.views[0]?.view;
  /* A view is one photograph with words over it, or layers. */
  if (view && !("layers" in view)) return stage.pictures[view.photo] ? { img: stage.pictures[view.photo] } : {};
  const layers = (view?.layers ?? []) as Array<{ kind: string; img?: string; text?: string; empty?: string }>;
  const body = layers.find((l) => l.img && stage.pictures[l.img]);
  if (body?.img) return { img: stage.pictures[body.img] };
  const win = layers.find((l) => l.kind === "window");
  if (win) return { clip: true, ...(typeof win.empty === "string" && win.empty.trim() ? { empty: win.empty.trim() } : {}) };
  const words = layers.find((l) => l.kind === "words" && l.text);
  return words ? { text: words.text } : {};
}

/**
 * THE STORYBOARD (decision 70). One card for each picture, big enough to see,
 * with what is heard over it beside it: your lines, a clip's words, or quiet.
 *
 * WHY. Five lists in a row were turned down by the owner, each a notation
 * that needed a key ("it seems very coded… it takes me like 2 seconds to even
 * understand"; "there should be a certain language to describe what's going
 * on"; "things that show instead of tell"). A storyboard is a form film
 * already has, and it needs no key: the picture is the picture, and the
 * lines sit beside the picture they are spoken over.
 *
 * TWO THINGS, AND THEY ALWAYS LOOK THE SAME.
 *   A picture is a frame of the film. One that is missing is a dashed frame
 *   that says what goes there, with the press that puts it there.
 *   A line has a voice strip under it: drawn bars once it is recorded, a
 *   dotted rule while it is not, with the press that records it. Quiet is a
 *   flat dash with how long it lasts.
 *
 * A section told as one scene holds a picture across several shots, so its
 * shots are gathered under the picture they share (`cardsOf`); every other
 * shot has a picture of its own and is a card of its own. Each line is still
 * a `.film-shot`, so the player lights the line that is on, and a press on a
 * line or a picture plays the film from there (src/ui/pages/film-player.ts).
 */
export const RECORD = "Record", FIND_IT = "Find it for me", ADD_CLIP = "Add the clip", ADD_PICTURE = "Add a picture", IN_CLIP = "Said in the clip", A_RECORDING = "A recording", CLIP_SOUND = "The clip’s own sound", ON_SCREEN = "Text on screen", CHANGE_PICTURE = "Change the picture", EDIT = "Edit";
const secs = (d: number): string => { const n = Math.max(1, Math.round(d)); return `${n} ${n === 1 ? "second" : "seconds"}`; };
/** A stretch nobody speaks over, as what is heard instead. */
export const quietSays = (d: number, mode: string, music: boolean): string => `${secs(d)} ${mode === "silence" ? "of silence" : music ? "of music" : "of quiet"}`;

/**
 * A VOICE, DRAWN, with bars of the page's own (no ninth icon: src/ui/icons.ts).
 * A mark and not a measurement: the bars are made from the
 * line's own words (a cluster a word, taller for a longer one), so a line
 * always draws the same and no recording is read to draw it. `on` false is
 * the same strip with nothing in it yet.
 */
export function voiceStrip(text: string, on: boolean): string {
  const words = text.split(/\s+/).filter(Boolean).slice(0, 18);
  const bars: number[] = [];
  for (const w of words) {
    const k = Math.min(4, Math.max(1, Math.ceil(w.length / 2)));
    for (let i = 0; i < k; i++) bars.push(on ? 5 + ((w.charCodeAt(i % w.length) + i * 7 + w.length * 3) % 14) : 2);
    bars.push(2);
  }
  while (bars.length < 12) bars.push(2);
  return `<span class="sb-strip" aria-hidden="true">${bars.map((h) => `<i style="height:${h}px"></i>`).join("")}</span>`;
}

/** Which of a told section's views is up while a shot plays: the one on at the shot's middle. -1 for a shot with a picture of its own. */
export function viewAt(stage: Stage | undefined, p: PlayShot | undefined): number {
  if (!stage || !p?.scene) return -1;
  const t = p.scene.at + p.dur / 2;
  let k = 0;
  stage.scene.views.forEach((v, i) => { if (v.from <= t) k = i; });
  return k;
}

/** A section's shots, gathered by the picture they are under: runs of shots that share one view of a scene, and every other shot alone. */
export function cardsOf(s: ComputedSection, shots: ReadonlyMap<string, PlayShot>): number[][] {
  const stage = shots.get(`${s.id}:0`)?.stage;
  const out: number[][] = [];
  let last = -1;
  s.blocks.forEach((_, i) => {
    const v = viewAt(stage, shots.get(`${s.id}:${i}`));
    if (v >= 0 && v === last && out.length) out[out.length - 1].push(i);
    else out.push([i]);
    last = v;
  });
  return out;
}

/* Heard, as against shown: a line of yours or a clip's words. Words on the picture are part of the picture here, on purpose (the pair is spelled through `hasWords` everywhere it means "has words at all"). */
const HEARD = new Set(["vo", "sync"]);
const isSaid = (b: ComputedBlock): boolean => HEARD.has(b.sound.mode) && b.sound.text.trim().length > 0;

const quietLink = `font-size:${SIZE.meta};color:${C.ink45};text-decoration:none`;

/** One thing heard: a line of yours, a clip's words, or a stretch with nobody speaking. */
function heard(b: ComputedBlock, projectId: string, at: string, music: boolean): string {
  const mode = b.sound.mode, text = b.sound.text.trim();
  const spoken = isSaid(b);
  /* Somebody else's recording used as the voice is answered before this is asked (below). */
  const toRecord = unvoiced(b);
  const shotHref = `/p/${esc(projectId)}/film/shot?at=${encodeURIComponent(at)}`;
  const end = `<span data-content style="margin-left:auto;flex:none;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45}">${fmt(b.dur)}</span><a href="${shotHref}" title="Edit this shot" style="flex:none;${quietLink}">${EDIT}</a>`;
  const row = (kind: string, inner: string) => `<div class="film-shot sb-line" data-shot="${esc(at)}" data-play-from="${b.startS}" data-kind="${kind}">${inner}</div>`;
  if (!spoken) {
    const says = mode === "sync" ? CLIP_SOUND : mode === "words" ? `${secs(b.dur)}, ${ON_SCREEN.toLowerCase()}` : quietSays(b.dur, mode, music);
    return row(mode === "sync" ? "clip" : "quiet", `<span class="sb-mark" aria-hidden="true"><span style="width:22px;height:2px;border-radius:1px;background:${C.ink32}"></span></span><div class="sb-under film-shot-says" style="min-height:34px"><span data-content style="font-size:${SIZE.meta};color:${C.ink45}">${says}</span>${end}</div>`);
  }
  if (mode === "sync" || b.sound.voiced)
    return row(mode === "sync" ? "clip" : "recording", `<span class="sb-mark" aria-hidden="true" style="box-shadow:inset 0 0 0 1.5px rgba(94,184,201,0.55);color:${ACCENT.cyan};font-size:22px;line-height:1;padding-top:7px">“</span>
      <div class="sb-words film-shot-says" data-content style="color:rgba(236,236,241,0.86)">“${esc(text)}”</div>
      <div class="sb-under"><span style="font-size:${SIZE.meta};color:${C.ink45}">${mode === "sync" ? IN_CLIP : A_RECORDING}</span>${end}</div>`);
  return row(toRecord ? "line" : "recorded", `${toRecord
      ? `<a data-record href="/p/${esc(projectId)}/film/booth?line=${encodeURIComponent(at)}" title="Record this line" aria-label="Record this line" style="display:grid;place-items:center;width:34px;height:34px;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(224,106,106,0.8)"><span style="width:12px;height:12px;border-radius:50%;background:${ACCENT.red}"></span></a>`
      : `<span class="sb-mark" aria-hidden="true" style="background:${C.ink}">${iconPlay(13, C.canvas)}</span>`}
      <div class="sb-words film-shot-says" data-content>${esc(text)}</div>
      <div class="sb-under" style="color:${toRecord ? C.ink32 : ACCENT.green}">${voiceStrip(text, !toRecord)}${toRecord ? `<a data-record href="/p/${esc(projectId)}/film/booth?line=${encodeURIComponent(at)}" style="flex:none;font-size:${SIZE.meta};font-weight:600;color:${ACCENT.red};text-decoration:none">${RECORD}</a>` : ""}${end}</div>`);
}

/** One picture and what is heard over it. */
function card(s: ComputedSection, idx: number[], projectId: string, shots: ReadonlyMap<string, PlayShot>, music: boolean, findable: ReadonlySet<string>): string {
  const at = (i: number) => `${s.id}:${i}`;
  const first = s.blocks[idx[0]], p = shots.get(at(idx[0])), stage = shots.get(at(0))?.stage;
  const dur = idx.reduce((a, i) => a + s.blocks[i].dur, 0);
  /* The shot whose picture the card's is: a clip's shot, where the card has one. */
  const clipI = idx.find((i) => s.blocks[i].sound.mode === "sync"), lead = clipI ?? idx[0], leadB = s.blocks[lead], leadP = shots.get(at(lead));
  const frame = sceneFrameAt(stage, leadP);
  const need = pictureNeed(leadB);
  const shotHref = `/p/${esc(projectId)}/film/shot?at=${encodeURIComponent(at(lead))}`;
  /* In a told section only the shot whose clip the scene has a window for can be without its picture (src/film-store.ts, scenesMade). */
  const missing = need === "empty";
  /* A told section's own words for its clip's empty window, where it wrote some ("McLuhan’s clip plays here"). */
  const wants = leadB.sound.mode === "sync" ? frame?.empty ?? NEEDS_CLIP : leadB.picture.what.trim() || NEEDS_PICTURE;
  const lenTag = `<span data-content class="sb-len">${fmt(dur)}</span>`;
  const pic = missing
    ? `<div class="sb-slot"><span data-content style="font-size:${SIZE.secondary};line-height:1.45;color:${C.ink70};text-wrap:balance">${esc(wants)}</span><span style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><a href="${shotHref}" style="flex:none;font-size:${SIZE.secondary};font-weight:600;padding:8px 15px;border-radius:${RADIUS.button};${
        /* A clip somebody speaks in is the person's to bring, so its press is the solid one. Any other missing picture can be found or drawn, and the section's own press sends for all of them: a new film is every shot missing, and a solid button on each would be a wall of them. */
        leadB.sound.mode === "sync" ? `background:${C.ink};color:${C.canvas}` : `color:${C.ink};box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2)`
      };text-decoration:none">${leadB.sound.mode === "sync" ? ADD_CLIP : ADD_PICTURE}</a>${
        /* Where this is the one shot in its section that can be looked for, the look is for it. With several, the section's own press sends for all of them. */
        findable.has(at(lead)) && findable.size === 1 ? `<a href="/p/${esc(projectId)}/film/fill?scene=${encodeURIComponent(s.id)}" style="flex:none;font-size:${SIZE.secondary};font-weight:600;padding:8px 15px;border-radius:${RADIUS.button};color:${C.ink};box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);text-decoration:none">${FIND_IT}</a>` : ""
      }</span></div>`
    : `<div class="sb-frame film-thumb" data-content data-play-from="${first.startS}" title="Play from here">${shotThumb(leadP, frame)}${
        /* A told section's own frame, drawn by the engine that plays it (src/scene.ts) once its pictures are in; what is under it shows until then. */
        p?.scene ? `<canvas data-scene-frame data-key="${esc(p.scene.key)}" data-at="${(p.scene.at + dur * 0.6).toFixed(2)}" width="640" height="360" hidden></canvas>` : ""
      }${lenTag}</div>`;
  /* What is seen, in words, for a shot with a picture of its own: one nobody speaks over carries its description as its text. A told section's picture is the frame itself, drawn; the plan's words for its quiet stretches belong to moments, and under a picture held across several they would name the wrong one. */
  const t0 = first.sound.text.trim(), spoken0 = isSaid(first);
  const cap = missing || p?.scene ? "" : first.sound.mode === "words" ? ON_SCREEN : !spoken0 && t0 ? t0 : first.picture.what.trim();
  return `<div class="sb-card">
    <div class="sb-at" data-content>${fmt(first.startS)}</div>
    <div class="sb-pic">
      ${pic}
      ${cap ? `<div data-content style="margin-top:9px;font-size:${SIZE.meta};line-height:1.45;color:${C.ink45};text-wrap:pretty">${esc(cap)}</div>` : ""}
      ${need === "waiting" ? `<div style="margin-top:6px;font-size:${SIZE.meta};color:${ACCENT.cyan}">${NEEDS_LOOK}</div>` : ""}
      ${missing ? "" : `<a href="${shotHref}" style="display:inline-block;margin-top:8px;${quietLink}">${CHANGE_PICTURE}</a>`}
    </div>
    <div class="sb-says">${idx.map((i) => heard(s.blocks[i], projectId, at(i), music)).join("")}</div>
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

function scene(s: ComputedSection, open: boolean, projectId: string, busy: ReadonlySet<string>, findable: ReadonlySet<string>, notes: TalkLine[], claimsOpen: ReadonlySet<string>, making = "", shots: ReadonlyMap<string, PlayShot> = new Map(), music = false): string {
  const need = sectionNeed(s, busy, claimsOpen);
  const firstClaim = s.blocks.findIndex((_, i) => claimsOpen.has(`${s.id}:${i}`));
  /* Look through and Fill have buttons. Fill only when Scout has something
     in the scene to look for: Sketch's drawings aren't built, and a scene of
     those says its need without offering a press that sends nothing. Record
     waits for the booth. */
  const chip = (href: string, label: string) =>
    `<a href="${href}" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:5px 11px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${esc(label)}</a>`;
  const q = `?scene=${encodeURIComponent(s.id)}`;
  const look =
    need.kind === "look" && need.action ? chip(`/p/${esc(projectId)}/film/look${q}`, need.action)
    : need.kind === "fill" && need.action && findable.size ? chip(`/p/${esc(projectId)}/film/fill${q}`, need.action)
    : need.kind === "record" && need.action ? chip(`/p/${esc(projectId)}/film/booth?line=${encodeURIComponent(firstUnrecorded(s))}`, need.action)
    /* A claim with nothing behind it: its shot, where it is backed or said not to be one. */
    : need.kind === "claims" && need.action ? chip(`/p/${esc(projectId)}/film/shot?at=${encodeURIComponent(`${s.id}:${firstClaim}`)}#claim`, need.action)
    /* Watch it plays the scene in the player beside the film, from its start. */
    : need.kind === "done" && need.action ? chip(`/p/${esc(projectId)}/film?play=${s.startS}#now`, need.action).replace("<a ", `<a data-play-from="${s.startS}" `)
    : "";
  return `<details data-scene="${esc(s.id)}"${open ? " open" : ""} style="scroll-margin-top:96px;border-top:1px solid ${C.hairline}">
    <summary id="${esc(s.id)}" style="scroll-margin-top:96px;list-style:none;cursor:pointer;display:flex;gap:14px;align-items:center;padding:14px 0">
      <span data-content style="flex:none;width:22px;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink32}">${s.n}</span>
      <span style="flex:1;min-width:0">
        <span data-content style="display:block;font-size:${SIZE.body};font-weight:600">${esc(s.title)}</span>
        <span style="display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap">
          <span data-content style="font-size:${SIZE.meta};color:${need.kind === "done" ? ACCENT.green : C.ink45}">${esc(need.says)}</span>
        </span>
      </span>
      ${look}
      <span data-content style="flex:none;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45}">${fmt(s.durS)}</span>
    </summary>
    <div style="padding:0 0 12px">
      ${
        /* A scene laid out from a pasted script has a question only when it asks one (src/film-script.ts). */
        s.question.text ? `<div data-content style="font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};padding-bottom:10px">${esc(s.question.text)}</div>` : ""
      }
      ${notes.length ? `<div style="padding-bottom:10px">${notes.map(note).join("")}</div>` : ""}
      <div class="sb">${cardsOf(s, shots).map((idx) => card(s, idx, projectId, shots, music, findable)).join("")}</div>
      ${making}
    </div>
  </details>`;
}

/** THE NEXT PART: more of the film's words, pasted under what is there and laid out as the next section. */
export const ADD_PART = "Add the next part", ADD_WHAT = "Paste more of what you’ll say. It’s laid out as the next section, and nothing already in the film changes. Start it with a line like “# The novel” to name it.", ADD_GO = "Add it";
const addPart = (projectId: string, script = "", open = false): string =>
  `<details class="film-add"${open ? " open" : ""} style="border-radius:${RADIUS.card};background:${C.surface}"><summary style="list-style:none;cursor:pointer;padding:14px 16px;font-size:${SIZE.body};font-weight:600">${ADD_PART}</summary>
    <form method="post" action="/p/${esc(projectId)}/film/add" style="margin:0;padding:0 16px 16px"><div style="font-size:${SIZE.meta};line-height:1.6;color:${C.ink45}">${ADD_WHAT}</div>
      <textarea name="script" required rows="8" aria-label="${ADD_PART}" style="display:block;box-sizing:border-box;width:100%;margin-top:10px;padding:12px 13px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.canvas};color:${C.ink};font-family:inherit;font-size:16px;line-height:1.55;resize:vertical">${esc(script)}</textarea>
      <button type="submit" style="margin-top:10px;font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};cursor:pointer">${ADD_GO}</button></form></details>`;
/** The same box on a page of its own, when what was pasted can't be laid out: the words kept, and why. */
export const renderAddPart = (d: { projectId: string; title: string; script: string; problem: string }): string =>
  `<div style="max-width:760px"><a href="/p/${esc(d.projectId)}/film" style="font-size:${SIZE.secondary};color:${C.ink70}">${esc(d.title)}</a><div data-content role="alert" style="margin:18px 0 12px;font-size:${SIZE.body};line-height:1.6">${esc(d.problem)}</div>${addPart(d.projectId, d.script, true)}</div>`;

/**
 * "MAKE THIS A SCENE" on a section (src/scene-write.ts): the press with what it does and costs; for one that has a scene, what should be
 * different and the way back. Not on a section with nothing said, and with no Claude key the way to add one.
 */
function sceneMaker(d: FilmPageData, s: ComputedSection): string {
  const m = d.sceneMaking;
  if (!m || !s.blocks.some((b) => hasWords(b) && b.sound.text.trim())) return "";
  const has = (d.scenes ?? []).some((x) => x.section === s.id), quiet = `flex:none;font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:8px 13px;border-radius:${RADIUS.button};border:none;cursor:pointer`;
  const says = (t: string, ink: string = C.ink45): string => `<div data-content style="margin-top:7px;font-size:${SIZE.meta};line-height:1.5;color:${ink}">${esc(t)}</div>`;
  const wrap = (inner: string): string => `<div class="scene-make" style="margin:2px 0 12px;padding:12px 14px;border-radius:10px;background:${C.canvas}">${inner}</div>`;
  const post = (inner: string): string => `<form method="post" action="/p/${esc(d.projectId)}/film/scene" style="margin:0;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input type="hidden" name="section" value="${esc(s.id)}">${inner}</form>`;
  const off = has ? `<div style="margin-top:8px">${post(`<input type="hidden" name="do" value="off"><button type="submit" style="${quiet};padding-left:0;background:transparent;color:${C.ink45}">${SCENE_OFF}</button>`)}</div>` : "";
  if (m.job.running) return wrap(says(m.job.step ?? "Waiting to start.", C.ink70).replace("margin-top:7px;", ""));
  if (!m.can) return wrap(`${says(SCENE_KEY).replace("margin-top:7px;", "")}<a href="/settings#claude-key" style="display:inline-block;margin-top:7px;font-size:${SIZE.meta};font-weight:600;color:${C.ink}">${SCENE_KEY_ADD}</a>${off}`);
  const press = `<button type="submit" style="${quiet};background:${C.ink};color:${C.canvas}">${has ? SCENE_AGAIN : SCENE_MAKE}</button>`;
  return wrap(`${post(has ? `<input name="note" maxlength="600" autocomplete="off" placeholder="${esc(SCENE_ASK)}" aria-label="${esc(SCENE_ASK)}" style="flex:1 1 240px;min-width:0;font-family:inherit;font-size:16px;padding:8px 11px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.surface};color:${C.ink}">${press}` : press)}${says(sceneSays())}${m.job.failed ? says(m.job.failed, C.ink) : ""}${off}`);
}

export interface FilmPageData {
  projectId: string;
  /** Today's sitting, as planned and kept (src/film-sitting.ts). Null or absent: no plan yet. */
  sitting?: SitItem[] | null;
  /** Empty shots a moment already in the library fits, as "section:index" (src/film-clips.ts, footageFits). Worked out for the To do lens only. */
  /** The film's music, when it has one (src/film-music.ts). */
  music?: FilmMusic | null;
  /** The sections told as one scene (src/film-staged.ts). */
  scenes?: FilmScene[];
  /** The time the page is drawn at, for a test that needs a listening to have gone stale. */
  now?: number;
  fits?: ReadonlyMap<string, ClipMoment & { more?: number }>;
  /** Which of those arrived since To do was last opened (`newFits`). */
  fresh?: ReadonlySet<string>;
  /** Lines the person said aren't claims, by shot (src/film-claim-looks.ts). */
  notClaims?: ReadonlyMap<string, ReadonlySet<string>>;
  /** While the film checks its facts, on To do: what a reading of the script said of each line (src/film-claim-read.ts), and what the press just made said. */
  claimReads?: ClaimReads;
  claimReadDone?: { says: string; problem: boolean } | null;
  /** Where sending Scout to source each claim stands, by "section:index" (src/claim-scout.ts). Loaded for the Argument lens. */
  searches?: ReadonlyMap<string, ClaimSearch>;
  /** The film's doubts, on and set aside (src/film-doubts.ts). Loaded for the Argument lens. */
  doubts?: Doubt[];
  /** Why the doubt form came back, as a sentence, when it did. */
  doubtWhy?: string | null;
  /** The Script lens: what the person last read of each line (src/film-review.ts) … */
  reads?: ReadonlyMap<string, string>;
  /** … and whether it is the read-through that is open. */
  reading?: boolean;
  /** The scenes watched through (film_watched): the sitting's "Watch it through" ticks off from these. */
  watched?: ReadonlySet<string>;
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
  /** Clips of the person's own on shots: a shot with one plays it (src/film-clips.ts). */
  clips?: FilmClip[];
  /** Shots whose newest drawing failed, and why. */
  drawFailed?: Array<{ ref: BlockRef; why: string }>;
  /** The conversation, newest last (src/film-talk-store.ts). */
  talk?: TalkLine[];
  /** Everything pinned as a note, each on its scene or on the film. */
  notes?: TalkLine[];
  /** The scene the conversation is about: it opens, and the conversation says so. */
  scope?: string | null;
  /** Who is at work on the film and the step each is on (src/job-steps.ts), said under the film's progress. */
  atWork?: Array<{ lead: string; job: JobNow }>;
  /** Whether this person can have a scene made (a Claude key of their own), and the one being made or why the last wasn't (src/scene-write.ts). */
  sceneMaking?: { can: boolean; job: JobNow };
  /** Now, for how long each has been at it. */
  at?: number;
  /** The direction under way, shown beside the conversation. */
  direction?: DirectionShown | null;
  /** Where the film-wide rules stand (src/film-wide.ts). */
  wide?: Wide;
  /** Whether the director is at work on the film, and why the last time stopped (src/film-direct-run.ts). */
  stage?: { running: boolean; failed: string | null };
  /** The look the film's generated pictures are made in (src/picture-look.ts). */
  look?: Look;
  /** The film's style in the person's words (src/film-style.ts), on Rules. Absent: the card isn't drawn (a film with no part told as a scene). */
  style?: string | null;
  /** The picture to go by, as where it is served from, or "" for none (src/film-style.ts): drawn in the style's card. */
  styleRef?: string;
  /** Why the last picture given wasn't taken, when it wasn't. */
  refWhy?: keyof typeof REF_PROBLEMS | null;
  /** Whether the conversation takes a picture of the look: where a scene can be made to it. */
  takesLook?: boolean;
  /** What the pictures can cost, for the card at the top of Rules (src/film-budget.ts). */
  money?: BudgetCard;
  /** The film's stamp as drawn, and whether anything is under way: the page keeps itself up to date (src/film-live.ts). */
  live?: { stamp: string; waiting: boolean };
  /** Which lens the middle column shows. */
  lens?: Lens;
}

/** The canvas's lens bar: the built lenses, the open one filled in. */
/** The lenses that are built, in the canvas's order (its fifth, Argument, waits for claims). */
export const LENSES = ["film", "todo", "script", "argument", "rules"] as const;
export type Lens = (typeof LENSES)[number];
export const isLens = (v: unknown): v is Lens => typeof v === "string" && (LENSES as readonly string[]).includes(v);
const LENS_TEXT: Record<Lens, [name: string, title: string]> = {
  film: ["Storyboard", "Every picture, with what is said over it"],
  todo: ["To do", "Everything left"],
  script: ["Script", "The whole film as words"],
  argument: ["Argument", "What the film stands on"],
  rules: ["Rules", "How the film is made"],
};
/** The two ways of seeing the film itself carry a small drawing of how they lay it out: pictures with lines beside them, and lines with pictures beside them. */
const drawn = (boxes: Array<[x: number, y: number, w: number, h: number, r: number]>): string =>
  `<span aria-hidden="true" style="position:relative;flex:none;display:inline-block;width:20px;height:14px">${boxes.map(([x, y, w, h, r]) => `<i style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${r}px;background:currentColor"></i>`).join("")}</span>`;
const LENS_GLYPH: Partial<Record<Lens, string>> = {
  film: drawn([[0, 0, 9, 6, 1.5], [11, 1, 9, 1.6, 0.8], [11, 3.8, 6, 1.6, 0.8], [0, 8, 9, 6, 1.5], [11, 9, 9, 1.6, 0.8], [11, 11.8, 5, 1.6, 0.8]]),
  script: drawn([[0, 0, 13, 1.8, 0.9], [0, 4, 13, 1.8, 0.9], [0, 8, 13, 1.8, 0.9], [0, 12, 8, 1.8, 0.9], [15, 0, 5, 5.8, 1.3], [15, 8, 5, 5.8, 1.3]]),
};
const LENS_ORDER: Lens[] = ["film", "script", "todo", "argument", "rules"];

function lensBar(projectId: string, open: Lens, facts: boolean): string {
  const one = (id: Lens) =>
    `<a href="/p/${esc(projectId)}/film${id === "film" ? "" : `?lens=${id}`}" title="${LENS_TEXT[id][1]}"${id === open ? ' aria-current="page"' : ""} style="display:inline-flex;align-items:center;gap:8px;height:32px;font-size:${SIZE.secondary};font-weight:${id === open ? 600 : 500};padding:0 12px;border-radius:8px;background:${id === open ? C.active : "transparent"};color:${id === open ? C.ink : C.ink45};${id === open ? "box-shadow:inset 0 1px 0 rgba(255,255,255,0.06),0 4px 14px rgba(0,0,0,0.35);" : ""}text-decoration:none;white-space:nowrap">${LENS_GLYPH[id] ?? ""}${LENS_TEXT[id][0]}</a>`;
  return `<div class="film-lenses" style="flex:none;max-width:100%;display:flex;gap:2px;padding:3px;border-radius:11px;background:${C.surface};box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06)">${LENS_ORDER.filter((l) => l !== "argument" || facts).map(one).join("")}</div>`;
}

/**
 * The Rules lens: each film-wide rule in the canvas's words, with its switch.
 * The switch is a form that posts where the rule should stand next.
 */
/**
 * WHAT THE PICTURES CAN COST — the canvas's card at the top of Rules
 * (src/film-budget.ts): the choices, each a press; under them the shots
 * still to make and what they come to at this budget, what Aldershot would
 * make each as, and the canvas's note on what money changes.
 */
export interface BudgetCard { budget: Budget; view: BudgetView; /** What one generated still costs for this account ("7¢", "on your key"), or null when none can be had. */ price: string | null }
function budgetCard(projectId: string, m: BudgetCard): string {
  const pick = (id: Budget) => {
    const on = m.budget === id;
    return `<button type="submit" name="budget" value="${id}" aria-pressed="${on}" style="display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;font-family:inherit;color:inherit;padding:10px 12px;border-radius:9px;border:none;cursor:pointer;background:${on ? "rgba(236,236,241,0.06)" : "transparent"};box-shadow:${on ? "inset 0 0 0 1.5px #ECECF1" : "none"}">
      <span style="flex:none;margin-top:3px;width:12px;height:12px;border-radius:50%;box-shadow:${on ? "inset 0 0 0 4px #ECECF1" : "inset 0 0 0 1.5px rgba(236,236,241,0.35)"}"></span>
      <span style="flex:1;min-width:0"><span style="display:block;font-size:13.5px;font-weight:600">${BUDGET_TEXT[id].name}</span><span style="display:block;margin-top:2px;font-size:12.5px;line-height:1.5;color:rgba(236,236,241,0.6)">${BUDGET_TEXT[id].line}${id === "little" ? (m.price ? ` <span data-content>— ${esc(m.price)}${m.price === "on your key" ? "" : " each"}.</span>` : ".") : ""}</span></span>
    </button>`;
  };
  return `<div id="budget" style="margin-top:22px;padding:14px;border-radius:10px;background:#141418">
      <div style="font-size:14.5px;font-weight:600">${BUDGET_HEAD}</div>
      <form method="post" action="/p/${esc(projectId)}/film/budget" style="margin:10px 0 0;display:flex;flex-direction:column;gap:6px">${BUDGETS.map(pick).join("")}</form>
      <div data-content style="margin-top:14px;font-size:13px;line-height:1.6;color:rgba(236,236,241,0.8)">${esc(m.view.sum)}</div>
      <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">${m.view.mix.map((x) => `<span data-content style="font-size:12px;padding:4px 10px;border-radius:99px;background:#1C1C22;color:rgba(236,236,241,0.8)">${esc(x)}</span>`).join("")}</div>
      <div data-content style="margin-top:10px;font-size:12px;line-height:1.5;color:rgba(236,236,241,0.45)">${esc(m.view.note)}</div>
    </div>`;
}

/** What the Rules page says before a film has music. */
export const MUSIC_ASK = "Upload music";
export const MUSIC_NONE = "One track of your own, under the whole film. It carries the shots with no words, plays low under every line, and stops for a shot planned as silence.";
export const MUSIC_LIMIT = "An audio file, up to 40 MB, that you’re allowed to use.";
const mmss = (ms: number): string => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/**
 * The film's music, on Rules: it is how the film is made, like the rules
 * beside it. Not in the canvas, whose film has music in its plan and no
 * track; the words are ours and say what the track will do before it is
 * chosen, and what it is doing once it is there (src/film-music.ts).
 */
/*
 * DIRECT THE FILM (src/film-director.ts): beside Fill, while any shot is
 * still the script's "A drawing for …". It decides what each of those shows;
 * Fill then makes them. While it works, the button says so; when it stopped,
 * the reason is said under it.
 */
/*
 * THE OTHER WAYS TO WORK ON A FILM, under its next move: each a quiet press
 * with a line saying what it does. They were three or four buttons in a row,
 * one of them solid, and nothing said how they differ. The next move is the
 * one solid button now (src/film-standing.ts).
 */
export const WAYS_HEAD = "Other ways to work on this film";
export const LOOK_WHY = "See what Scout and Sketch brought back, and keep or pass on each.";
export const FILL_WHY = "Aldershot finds or draws a picture for every shot that has none.";
export const SCENES_WHY = "One section at a time: the rough cut beside what it’s becoming.";
const wayPress = `flex:none;display:inline-block;font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:7px 14px;border-radius:${RADIUS.button};border:none;background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);text-decoration:none;cursor:pointer`;
const way = (press: string, says: string): string =>
  `<div class="film-way" style="margin-top:8px;display:flex;gap:6px 12px;align-items:center;flex-wrap:wrap">${press}${says ? `<span style="flex:1 1 220px;min-width:0;font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}">${says}</span>` : ""}</div>`;
export const DIRECT_PRESS = "Direct the film";
export const DIRECT_WHY = "Decides what’s on screen for every shot you haven’t changed: a graphic, something real to find, a depiction, or the words themselves.";
export const DIRECTING = "Directing the film.";
function directButton(d: FilmPageData, film: ComputedFilm): string {
  const left = stageShots(film).filter((s) => s.ask).length;
  if (d.stage?.running) return `<span id="direct" data-content style="display:inline-block;font-size:${SIZE.secondary};padding:9px 4px;color:${C.ink70}">${DIRECTING}</span>`;
  if (!left) return "";
  return `<form id="direct" method="post" action="/p/${esc(d.projectId)}/film/direct" style="margin:0;display:inline-block"><button type="submit" title="${esc(DIRECT_WHY)}" style="font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};border:none;background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px ${C.ink32};cursor:pointer">${DIRECT_PRESS}</button></form>${d.stage?.failed ? `<span data-content style="font-size:${SIZE.meta};color:${ACCENT.red};align-self:center">${esc(d.stage.failed)}</span>` : ""}`;
}

/** The press that listens for a track's beat again. */
export const TEMPO_AGAIN = "Listen for its beat";
function musicCard(projectId: string, music: FilmMusic | null, shots: PlayShot[], now = Date.now()): string {
  const quiet = `font-family:inherit;font-size:12px;font-weight:600;padding:6px 12px;border-radius:99px;border:1px solid ${C.hairline};background:transparent;color:${C.ink};cursor:pointer`;
  const pick = (label: string) =>
    `<label style="${quiet};display:inline-block">${label}<input class="music-file" type="file" accept="audio/*" data-project="${esc(projectId)}" hidden></label>`;
  const state = (t = "") => `<span class="music-state" role="status" style="font-size:${SIZE.meta};color:${C.ink45}">${t}</span>`;
  return `<div id="music" style="margin-top:2px;padding:13px 14px;border-radius:10px;background:#141418;scroll-margin-top:96px">
    <div style="font-size:13.5px;font-weight:600;color:${music ? C.ink : C.ink45}">Music</div>
    ${
      music
        ? `<div data-content style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink70}">${esc(music.name || "Your track")}${music.durMs ? ` · ${mmss(music.durMs)}` : ""}</div>
           <div data-content style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${musicSays(shots)}</div>
           <div id="tempo" data-content role="status" style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${tempoNow(music.tempo, now).state === "failed" ? C.ink : C.ink45}">${esc(tempoSays(tempoNow(music.tempo, now)))}</div>
           <div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
             ${["failed", "unasked"].includes(tempoNow(music.tempo, now).state) ? `<form method="post" action="/p/${esc(projectId)}/film/music/tempo" style="margin:0"><button type="submit" style="${quiet}">${TEMPO_AGAIN}</button></form>` : ""}
             ${pick("Upload another")}
             <form method="post" action="/p/${esc(projectId)}/film/music/off" style="margin:0"><button type="submit" style="${quiet}">Take it off</button></form>
             ${state()}
           </div>`
        : `<div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${MUSIC_NONE}</div>
           <div style="margin-top:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">${pick(MUSIC_ASK)}${state(MUSIC_LIMIT)}</div>`
    }
  </div>`;
}

/** The picture to go by, under the words: what is there, and the one control that gives or changes it. The page's script (LOOK_SCRIPT) makes it small and sends it; without a script the form sends it as it is. */
function refRow(projectId: string, ref: string, why: keyof typeof REF_PROBLEMS | null): string {
  const quiet = `flex:none;font-family:inherit;font-size:12.5px;font-weight:600;padding:9px 6px;border:none;cursor:pointer;background:transparent;color:${C.ink45}`;
  return `<div style="margin-top:14px;padding-top:13px;border-top:1px solid ${C.hairline}">
        <div style="font-size:13px;font-weight:600;color:${C.ink}">${REF_RULE.name}</div>
        <div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${REF_RULE.line}</div>
        <div style="margin-top:10px;display:flex;gap:12px;flex-wrap:wrap;align-items:center">
          ${ref ? `<img data-look-shown src="${esc(ref)}" alt="${REF_RULE.shown}" style="flex:none;display:block;width:168px;max-width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:6px;background:${C.surface}">` : ""}
          <form method="post" enctype="multipart/form-data" action="/p/${esc(projectId)}/film/style/picture" style="margin:0;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <label style="position:relative;flex:none;font-size:12.5px;font-weight:600;padding:9px 14px;border-radius:${RADIUS.button};cursor:pointer;${ref ? `box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);color:${C.ink}` : `background:${C.ink};color:${C.canvas}`}">${ref ? REF_RULE.change : REF_RULE.add}<input type="file" name="picture" accept="${REF_MIMES.join(",")}" data-look-pick="rules" data-look-to="/p/${esc(projectId)}/film/style/picture" aria-label="${ref ? REF_RULE.change : REF_RULE.add}" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer"></label>
            <noscript><button type="submit" style="${quiet};color:${C.ink}">Send it</button></noscript>
            ${ref ? `<button type="submit" name="do" value="clear" style="${quiet}">${REF_RULE.clear}</button>` : ""}
          </form>
          <span data-look-says data-content role="status" style="flex:1 1 200px;min-width:0;font-size:12.5px;line-height:1.5;color:${C.ink70}">${why ? REF_PROBLEMS[why] : ""}</span>
        </div>
      </div>`;
}

/**
 * The film's style, at the top of Rules (src/film-style.ts): what the person
 * said about how the scenes should look and move, to read, change or clear.
 * It is also said in the conversation; this is where it can be seen.
 */
function styleCard(projectId: string, style: string, ref = "", why: keyof typeof REF_PROBLEMS | null = null): string {
  return `<div id="style-rule" style="padding:13px 14px;border-radius:10px;background:#141418;scroll-margin-top:96px">
      <div style="font-size:13.5px;font-weight:600;color:${C.ink}">${STYLE_RULE.name}</div>
      <div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${STYLE_RULE.line}</div>
      <form method="post" action="/p/${esc(projectId)}/film/style" style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap;align-items:flex-start">
        <textarea name="style" rows="2" maxlength="${STYLE_MAX}" aria-label="${STYLE_RULE.name}" placeholder="${esc(STYLE_RULE.placeholder)}" style="flex:1 1 280px;min-width:0;box-sizing:border-box;resize:vertical;font-family:inherit;font-size:16px;line-height:1.5;padding:9px 11px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.surface};color:${C.ink}">${esc(style)}</textarea>
        <button type="submit" style="flex:none;font-family:inherit;font-size:12.5px;font-weight:600;padding:9px 14px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.ink};color:${C.canvas}">${STYLE_RULE.save}</button>
        ${style ? `<button type="submit" name="do" value="clear" style="flex:none;font-family:inherit;font-size:12.5px;font-weight:600;padding:9px 6px;border:none;cursor:pointer;background:transparent;color:${C.ink45}">${STYLE_RULE.clear}</button>` : ""}
      </form>
      ${refRow(projectId, ref, why)}
    </div>`;
}

function rulesLens(projectId: string, wide: Wide, look: Look, money: BudgetCard | null, music = "", style: string | null = null, ref = "", why: keyof typeof REF_PROBLEMS | null = null): string {
  const rows = WIDE_RULES.map((id) => {
    const on = wide[id];
    /* "Generated pictures and the facts" is a choice of two in the canvas, not something that is on or off: two buttons, the one it stands on marked. */
    if (id === "strict") {
      const pick = (strict: boolean) =>
        `<button type="submit" name="on" value="${strict ? "1" : "0"}" aria-pressed="${on === strict}" style="font-family:inherit;font-size:12px;font-weight:600;padding:6px 12px;border-radius:99px;border:none;cursor:pointer;background:${on === strict ? C.ink : "transparent"};color:${on === strict ? C.canvas : C.ink70};box-shadow:${on === strict ? "none" : "inset 0 0 0 1px rgba(236,236,241,0.2)"}">${STRICT_CHOICES[strict ? 1 : 0]}</button>`;
      /* And under it the canvas's next rule, which is a choice of five: how anything generated looks (src/picture-look.ts). */
      const style = (l: Look) =>
        `<button type="submit" name="look" value="${l}" aria-pressed="${look === l}" style="font-family:inherit;font-size:12px;font-weight:600;padding:6px 12px;border-radius:99px;border:none;cursor:pointer;background:${look === l ? C.ink : "transparent"};color:${look === l ? C.canvas : C.ink70};box-shadow:${look === l ? "none" : "inset 0 0 0 1px rgba(236,236,241,0.2)"}">${LOOK_NAME[l]}</button>`;
      return `<div style="padding:13px 14px;border-radius:10px;background:#141418">
        <div style="font-size:13.5px;font-weight:600;color:${C.ink}">${WIDE_TEXT[id].name}</div>
        <div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${WIDE_TEXT[id].line}</div>
        <form method="post" action="/p/${esc(projectId)}/film/wide/${id}" style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap">${pick(false)}${pick(true)}</form>
      </div>
      <div id="look-rule" style="padding:13px 14px;border-radius:10px;background:#141418">
        <div style="font-size:13.5px;font-weight:600;color:${C.ink}">${LOOK_RULE.name}</div>
        <div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${LOOK_RULE.line}</div>
        <form method="post" action="/p/${esc(projectId)}/film/look" style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap">${LOOKS.map(style).join("")}</form>
      </div>`;
    }
    return `<div style="display:flex;gap:12px;align-items:flex-start;padding:13px 14px;border-radius:10px;background:#141418">
      <div style="flex:1;min-width:0">
        <div style="font-size:13.5px;font-weight:600;color:${on ? C.ink : C.ink45}">${WIDE_TEXT[id].name}</div>
        <div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${WIDE_TEXT[id].line}</div>
      </div>
      <form method="post" action="/p/${esc(projectId)}/film/wide/${id}" style="flex:none;margin:0">
        <input type="hidden" name="on" value="${on ? "0" : "1"}">
        <button type="submit" role="switch" aria-checked="${on}" aria-label="${WIDE_TEXT[id].name}" title="${on ? "On — switch off" : "Off — switch on"}" style="display:block;width:36px;height:21px;border-radius:99px;border:none;padding:0;background:${on ? ACCENT.green : "rgba(236,236,241,0.18)"};position:relative;cursor:pointer"><span style="position:absolute;top:2.5px;left:${on ? "17.5px" : "2.5px"};width:16px;height:16px;border-radius:50%;background:#FFFFFF"></span></button>
      </form>
    </div>`;
  }).join("");
  return `<div style="margin-top:22px;font-size:22px;font-weight:600;letter-spacing:-0.02em">Rules</div>
    <div style="margin-top:6px;max-width:620px;font-size:13px;line-height:1.55;color:${C.ink45}">How this film is made. Change one and the film changes with it.</div>
    ${style !== null ? `<div style="margin-top:22px">${styleCard(projectId, style, ref, why)}</div>` : ""}
    ${money ? budgetCard(projectId, money) : ""}
    <div style="margin-top:22px;display:flex;flex-direction:column;gap:2px">${rows}${music}</div>`;
}

/**
 * STANDING IN WHERE SCOUT FOUND NOTHING (the upgrade list's fourth swing,
 * second half). Under "Scout came back without…", each shot he came back
 * without, and the two ways it can still have a picture: a library's — its
 * page, with the search already made from what the shot shows, NASA's, the
 * Archive's and Pixabay's on your key — or a drawing, the shot turned into
 * one (a rule like any other), which its page or Fill draws. A generated
 * depiction is chosen on the shot's page and labelled there; nothing here
 * picks one, or any picture, for you.
 */
export const MISSED_WAYS = "Each can still have a picture: one from the libraries, or a drawing.";
export const LOOK_IN_LIBRARIES = "Look in the libraries";
export const DRAW_INSTEAD = "Draw it instead";
export const MISSED_MOST = 6;

function missedWays(d: FilmPageData, film: ComputedFilm): string {
  const refs = d.missed ?? [];
  const rows = refs.slice(0, MISSED_MOST).map((ref) => {
    const sec = film.sections.find((s) => s.id === ref.section);
    const b = sec?.blocks[ref.i];
    if (!sec || !b) return "";
    const at = `${ref.section}:${ref.i}`;
    return `<li data-missed="${esc(at)}" style="margin-top:6px"><span data-content>“${esc(sec.title)}”, shot ${ref.i + 1}: ${esc(b.picture.what)}</span>
      <span style="display:inline-flex;gap:12px;margin-left:6px;white-space:nowrap"><a href="/p/${esc(d.projectId)}/film/shot?at=${encodeURIComponent(at)}&amp;stock=${encodeURIComponent(b.picture.what.slice(0, STOCK_Q_MAX))}#stock" style="color:${C.ink};text-decoration:underline">${LOOK_IN_LIBRARIES}</a><form method="post" action="/p/${esc(d.projectId)}/film/shot" style="display:inline;margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="kind" value="sketch"><input type="hidden" name="what" value="${esc(b.picture.what)}"><button type="submit" style="background:none;border:0;padding:0;font:inherit;color:${C.ink};text-decoration:underline;cursor:pointer">${DRAW_INSTEAD}</button></form></span></li>`;
  });
  if (!rows.some(Boolean)) return "";
  const more = refs.length - MISSED_MOST;
  return `<div style="margin-top:6px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${MISSED_WAYS}<ul style="margin:4px 0 0;padding-left:16px">${rows.join("")}${more > 0 ? `<li data-content style="margin-top:6px">${more === 1 ? "One more is on the board." : `${more} more are on the board.`}</li>` : ""}</ul></div>`;
}

/**
 * WHERE THE FILM STANDS, under the player (src/film-standing.ts): the three
 * levels as three stops with the film's own lit, why it is there, and the
 * moves left, each a press, the one that does the most first. A move's
 * small drawing is the thing it is about: the lines, a mark each, green for
 * the ones recorded; or a frame, dashed while it is missing.
 */
function standsOf(st: Standing, film: ComputedFilm, hrefOf: (k: MoveKind) => string): string {
  const lines = film.sections.flatMap((x) => x.blocks).filter((b) => b.sound.mode === "vo").map((b) => b.sound.status === "rec");
  const meter = lines.length <= 12
    ? `<span class="sb-pips">${lines.map((on) => `<i style="${on ? `background:${ACCENT.green}` : "box-shadow:inset 0 0 0 1px rgba(224,106,106,0.75)"}"></i>`).join("")}</span>`
    : `<span style="display:block;width:44px;height:6px;border-radius:3px;background:rgba(224,106,106,0.3);overflow:hidden"><span style="display:block;height:100%;width:${Math.round((st.counts.recorded / Math.max(st.counts.lines, 1)) * 44)}px;background:${ACCENT.green}"></span></span>`;
  const mini = (line: string) => `<span style="display:block;width:44px;height:26px;border-radius:5px;${line}"></span>`;
  const drawn: Record<MoveKind, string> = { record: meter, fill: mini("border:1.5px dashed rgba(236,236,241,0.34)"), clip: mini("border:1.5px dashed rgba(236,236,241,0.34)"), look: mini(`box-shadow:inset 0 0 0 1.5px ${ACCENT.cyan}`), footage: mini(`background:${C.active}`) };
  const press = (m: Move) => `<a href="${esc(hrefOf(m.kind))}" data-move="${m.kind}" style="display:grid;grid-template-columns:44px minmax(0,1fr) auto;align-items:center;gap:12px;padding:10px 12px;border-radius:10px;background:${C.raised};box-shadow:inset 0 0 0 1px ${C.hairline};color:${C.ink};text-decoration:none">${drawn[m.kind]}<span style="min-width:0"><span data-content style="display:block;font-size:${SIZE.secondary};font-weight:600;line-height:1.35">${esc(m.says)}</span><span data-content style="display:block;margin-top:2px;font-size:${SIZE.meta};line-height:1.4;color:${C.ink45}">${esc(m.worth)}</span></span><span aria-hidden="true" style="color:${C.ink32}">›</span></a>`;
  const at = LEVELS.indexOf(st.level);
  return `<section id="stands" data-level="${st.level}" class="sb-stands">
    <div class="sb-ladder">${LEVELS.map((l, i) => `<span${i === at ? ' class="on"' : i < at ? ' class="past"' : ""}>${l}</span>`).join("")}</div>
    <div data-content style="font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}">${esc(st.why)}</div>
    ${st.moves.slice(0, 2).map((m, i) => (i === 0 ? `<div id="next-move" data-move="${m.kind}" style="margin-top:12px">${press(m)}</div>` : `<div style="margin-top:8px">${press(m)}</div>`)).join("")}
  </section>`;
}

export function renderFilm(d: FilmPageData): string {
  const film = filmFrom(d.plan, d);
  const busy = d.busy ?? new Set<string>();
  const fill = planFill(film, null, busy);
  /* Where Fill has something to send: Scout's shots and Sketch's. */
  const sendable = [...fill.scout, ...fill.draw, ...fill.moods, ...fill.gen];
  const all = film.sections.flatMap((s) => s.blocks);
  const wait = waitingS(all);
  const minutes = Math.round(d.plan.targetS / 60);

  /* The scene the conversation is about opens. Otherwise the first scene with
     something to do opens, so the page starts on work rather than on a wall
     of closed cards — without scoping the conversation to it, which only
     opening a scene yourself does. */
  const scope = d.scope && film.sections.some((s) => s.id === d.scope) ? d.scope : null;
  const wide = d.wide ?? WIDE_DEFAULT;
  /* The Argument lens is the film's only while it checks its facts, as in the canvas. */
  const lens: Lens = isLens(d.lens) && (d.lens !== "argument" || wide.facts) ? d.lens : "film";
  const claims = wide.facts ? claimsOf(film, d.rules) : [];
  const open = unbacked(claims);
  const firstOpen = scope ?? film.sections.find((s) => sectionNeed(s, busy, open).kind !== "done")?.id;
  const notesOf = (id: string | null) => (d.notes ?? []).filter((n) => n.scene === id);

  const playing = shotsNow({ film, rules: d.rules, drawings: d.drawings, finds: d.finds, takes: d.takes, clips: d.clips, wide, beat: beatOf(d.music ?? null), scenes: d.scenes });
  /* Each shot as the film plays it, by where it is: its row in the list shows its frame. */
  const shotAt = new Map(playing.filter((x) => x.look !== "credits").map((x) => [`${x.section}:${x.shot - 1}`, x]));
  const acts = film.acts
    .map((a, i) => {
      const mine = film.sections.filter((s) => s.act === i);
      if (!mine.length) return "";
      return `<div style="margin-top:26px">
        <div${film.acts.filter((_, k) => film.sections.some((s) => s.act === k)).length < 2 ? " hidden" : ""} style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;margin-bottom:10px">
          <span style="font-size:${SIZE.meta};color:${C.ink45}">Act <span data-content>${i + 1}</span></span>
          <span data-content style="font-size:${SIZE.body};font-weight:600">${esc(a.name)}</span>
          <span data-content style="margin-left:auto;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45}">${fmt(a.startS)} to ${fmt(a.endS)}</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px">${mine.map((s) => scene(s, s.id === firstOpen, d.projectId, busy, new Set(sendable.filter((r) => r.section === s.id).map((r) => `${r.section}:${r.i}`)), notesOf(s.id), open, sceneMaker(d, s), shotAt, Boolean(d.music))).join("")}</div>
      </div>`;
    })
    .join("");

  /* Where the film stands (src/film-standing.ts): how finished, how strong and why, and the move that does the most. */
  const stands = standing(film, playing);
  const unrecIn = film.sections.find((x) => x.blocks.some((b) => b.sound.mode === "vo" && b.sound.status !== "rec"));
  const noClip = film.sections.flatMap((x) => x.blocks.map((b, i) => ({ b, at: `${x.id}:${i}` }))).find((x) => pictureNeed(x.b) === "empty" && x.b.sound.mode === "sync");
  const moveHref = (k: MoveKind): string => k === "look" ? `/p/${d.projectId}/film/look` : k === "fill" ? `/p/${d.projectId}/film/fill` : k === "footage" ? "/footage" : k === "clip" ? `/p/${d.projectId}/film/shot?at=${encodeURIComponent(noClip?.at ?? "")}` : `/p/${d.projectId}/film/booth?line=${encodeURIComponent(unrecIn ? firstUnrecorded(unrecIn) : "")}`;
  const standsCard = standsOf(stands, film, moveHref);
  const filmNotes = notesOf(null);
  /* Two rows: the film's name with Export at its end, then what it is with the ways of looking at it. They were one row that wrapped wherever the name's length put the break, and Export was usually alone on the second line. */
  const top = `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <h1 data-content style="flex:1 1 200px;min-width:0;margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em;text-wrap:balance">${esc(d.title)}</h1>
      <a href="/p/${esc(d.projectId)}/film/export" style="flex:none;font-size:12.5px;font-weight:600;padding:7px 14px;border-radius:5px;background:${C.ink};color:${C.canvas};text-decoration:none;white-space:nowrap">Export</a>
    </div>
    <div style="margin-top:10px;display:flex;gap:10px 12px;align-items:center;flex-wrap:wrap">
      <span${minutes === 1 ? " data-content" : ""} style="flex:1 1 auto;font-size:${SIZE.secondary};color:${C.ink45}">Video essay, ${minutes} ${minutes === 1 ? "minute" : "minutes"}</span>
      ${lensBar(d.projectId, lens, wide.facts)}
    </div>
    ${d.live ? liveMarker(d.projectId, d.live.stamp, d.live.waiting) : ""}
    ${
      /* Footage arrived that fits: said on every lens but To do, which is where it is shown. Opening To do is what stops it being said. */
      lens !== "todo" && d.fresh?.size
        ? `<div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}"><span data-content>${arrivedSays(d.fresh.size)}</span> <a href="/p/${esc(d.projectId)}/film?lens=todo" style="font-weight:600;color:${C.ink};text-decoration:none">See them in To do</a></div>`
        : ""
    }`;
  const now = renderNow(d.projectId, playing, film.totalS, { under: lens === "film" ? standsCard : "", music: d.music ? musicSrc(d.music) : null, house: wide.house, score: wide.score && !d.music });
  if (lens !== "film") {
    return `<div class="film-room">
  ${renderTalk({ projectId: d.projectId, film, busy, talk: d.talk ?? [], scope, direction: d.direction ?? null, wide, takesLook: d.takesLook ?? false })}
  ${now}
  <div class="film-main">
    ${top}
    ${lens === "rules" ? rulesLens(d.projectId, wide, d.look ?? LOOK_DEFAULT, d.money ?? null, musicCard(d.projectId, d.music ?? null, playing, d.now), d.style ?? null, d.styleRef ?? "", d.refWhy ?? null) : lens === "todo" ? todoLens(d.projectId, film, busy, open, { miles: milestones(film, open), sitting: d.sitting ? sittingView(d.sitting, film, busy, open, wide.facts, d.watched) : null }, d.fits, d.fresh, wide.facts ? maybeClaims(film, d.rules, d.notClaims, readWhys(d.claimReads ?? new Map())) : [], d.searches, wide.facts ? { unread: unreadCount(spokenLines(film, d.rules, d.notClaims ?? new Map(), d.claimReads ?? new Map())), done: d.claimReadDone ?? null } : null) : lens === "argument" ? argumentLens(d.projectId, claims, d.searches, argumentChecks(film, claims), { all: d.doubts ?? [], why: d.doubtWhy ?? null }) : d.reading && d.reads ? readLens(d.projectId, reviewQueue(film, claims, d.rules, d.reads), claims, wide.read && unreadNames(reviewQueue(film, claims, d.rules, d.reads)) ? heldSays(unreadNames(reviewQueue(film, claims, d.rules, d.reads))) : null) : scriptLens(d.projectId, film, d.reads ? reviewQueue(film, claims, d.rules, d.reads) : undefined, [...voiceLints(film, new Set((d.takes ?? []).filter((t) => t.voice).map((t) => `${t.ref.section}:${t.ref.i}`))), ...scriptLints(film)])}
  </div>
  </div>
  ${TALK_SCRIPT}
  ${LOOK_SCRIPT}
  ${playerScript()}
  ${d.live ? liveScript() : ""}`;
  }
  return `<div class="film-room film-board">
  ${renderTalk({ projectId: d.projectId, film, busy, talk: d.talk ?? [], scope, direction: d.direction ?? null, wide, takesLook: d.takesLook ?? false })}
  ${now}
  <div class="film-main">
    ${top}

    ${(d.atWork ?? []).map((w) => workLine(w.lead, w.job, d.at ?? Date.now(), "data-at-work")).join("")}
    ${
      /* The crew's news, never silent: a run that failed, and shots a
         finished run came back without (the board says what he tried). */
      d.failed || d.missed?.length
        ? `<div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${
            d.failed ? "Scout’s last look failed before he finished. Fill again to send him back." : ""
          }${d.failed && d.missed?.length ? " " : ""}${
            d.missed?.length ? `<span data-content>${d.missed.length === 1 ? "Scout came back without one shot." : `Scout came back without ${d.missed.length} shots.`}</span> <a href="/p/${esc(d.projectId)}/scout" style="color:${C.ink};text-decoration:underline">The board</a>` : ""
          }</div>${missedWays(d, film)}`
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
    <div style="margin-top:26px">${addPart(d.projectId)}</div>
    <div id="ways" style="margin-top:26px">
      <div style="font-size:${SIZE.meta};font-weight:600;color:${C.ink45}">${WAYS_HEAD}</div>
      ${[
        wait ? way(`<a href="/p/${esc(d.projectId)}/film/look" style="${wayPress}">Check the new pictures</a>`, LOOK_WHY) : "",
        sendable.length ? way(`<a href="/p/${esc(d.projectId)}/film/fill" style="${wayPress}">Find pictures for every shot</a>`, FILL_WHY) : "",
        ((b) => (b ? way(b, d.stage?.running ? "" : DIRECT_WHY) : ""))(directButton(d, film)),
        way(`<a href="/p/${esc(d.projectId)}/film/scenes" style="${wayPress}">Scene by scene</a>`, SCENES_WHY),
      ].join("")}
    </div>

  </div>
  </div>
  ${TALK_SCRIPT}
  ${LOOK_SCRIPT}
  ${playerScript()}
  ${d.live ? liveScript() : ""}`;
}
