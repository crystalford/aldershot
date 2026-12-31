/**
 * THE STORYBOARD'S PARTS (decision 70): a picture, what is heard over it, and
 * the card that holds both. The film page lays the cards out picture first
 * (src/ui/pages/film.ts, the Storyboard lens) and the Script lens lays the
 * same cards out words first (src/ui/pages/film-lenses.ts), so a line, a
 * picture and a missing one look and work the same in both.
 */
import { mapReads } from "../../geo-places.ts";
import { postAt } from "../../film-post-at.ts";
import type { Stage } from "../../film-staged.ts";
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";
import { COMING } from "../../film-scenes.ts";
import { dataWords, isTitleCard } from "../../film-title.ts";
import type { OnItsWay } from "../../home-arriving.ts";
import { wayFrame, wayLine } from "./film-arriving.ts";
import { iconPlay } from "../icons.ts";
import { esc } from "../shell.ts";
import type { ComputedBlock, ComputedSection } from "../../film-plan.ts";
import { pictureNeed, whoFills } from "../../film-needs.ts";
import { SEND_SCOUT } from "../../claim-scout.ts";
import { FIND_ON_YOUTUBE } from "../../film-hunt-send.ts";
import type { PlayShot } from "../../film-player.ts";
import { shotFrame } from "../../film-render.ts";
import { fmt } from "../../rules.ts";

/** Your own line, not yet in your voice: the shot is pictured and still not finished. */
export const unvoiced = (b: ComputedBlock) => b.sound.mode === "vo" && b.sound.status !== "rec";


/** What a shot still needs, in words, where it needs something. */
export const NEEDS_PICTURE = "No picture yet", NEEDS_CLIP = "A clip plays here", NEEDS_LOOK = "A new picture, waiting for you to check", IN_SCENE = "One scene";

/**
 * The part of the file a clip shows, for its small picture to show as well: a
 * card held the whole frame of a clip the film crops, names in a live chat
 * and all (26 Dec). The page cuts it out as the film does (src/ui/client.ts).
 */
const part = (view: { box: readonly number[] } | undefined): string => (view ? ` data-part="${view.box.join(",")}"` : "");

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
  /* A clip's file is asked for as its card comes near the screen (src/ui/client.ts): a long film's page asked for eighty at once, and the browser dropped half of them. */
  /* A clip in a scene's window: the clip itself, a little way in, so its first frame's fade isn't its picture. */
  if (p.scene && p.clip && !p.montage) return `<video muted playsinline preload="none" tabindex="-1" aria-hidden="true" data-thumb="${esc(p.clip.src)}#t=${(p.clip.fromS + Math.max(0.1, Math.min(p.dur, p.clip.durS ?? p.dur) * 0.4)).toFixed(1)}"></video>`;
  /* A title card over a clip: the clip, with its words on it (src/film-title.ts). */
  if (p.clip && p.title) return `<video muted playsinline preload="none" tabindex="-1" aria-hidden="true" data-thumb="${esc(p.clip.src)}#t=${(p.clip.fromS + 0.1).toFixed(1)}"${part(p.clip.view)}></video><span style="position:absolute;inset:0">${dataWords(p.title)}</span>`;
  if (p.clip && !p.montage) return `<video muted playsinline preload="none" tabindex="-1" aria-hidden="true" data-thumb="${esc(p.clip.src)}#t=${Math.max(0.1, p.clip.fromS)}"${part(p.clip.view)}></video>`;
  /* Several clips under one line: the first of them. */
  const cut = p.montage?.cuts[0];
  /* On at once: each in its part of the frame. */
  if (p.montage?.together) return `<span style="display:block;position:absolute;inset:0;background:#000">${p.montage.cuts.map((c) => { const t = c.place!, at = `position:absolute;left:${(t[0] * 100).toFixed(2)}%;top:${(t[1] * 100).toFixed(2)}%;width:${((t[2] - t[0]) * 100).toFixed(2)}%;height:${((t[3] - t[1]) * 100).toFixed(2)}%;object-fit:cover`; return c.video ? `<video muted playsinline preload="none" tabindex="-1" aria-hidden="true" data-thumb="${esc(c.image)}#t=${Math.max(0.1, c.from ?? 0)}" style="${at}"></video>` : `<img src="${esc(c.image)}" alt="" loading="lazy" decoding="async" style="${at}">`; }).join("")}</span>`;
  if (cut?.video) return `<video muted playsinline preload="none" tabindex="-1" aria-hidden="true" data-thumb="${esc(cut.image)}#t=${Math.max(0.1, cut.from ?? 0)}"${part(cut.view)}></video>`;
  const pics: Record<string, string> = {};
  if (p.image) pics[p.image] = p.image;
  for (const c of p.montage?.cuts ?? []) if (c.image) pics[c.image] = c.image;
  /* The words in a frame are the film's own (its lines, its drawings' words), not the page's copy: each is marked as such, as every other piece of the film on a page is. */
  return dataWords(shotFrame(p, pics));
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
export const RECORD = "Record", FIND_IT = "Find it for me", ADD_CLIP = "Add the clip", ADD_PICTURE = "Add a picture", IN_CLIP = "Said in the clip", A_RECORDING = "A recording", CLIP_SOUND = "The clip’s own sound", ON_SCREEN = "Text on screen", CHANGE_PICTURE = "Change the picture", CHANGE_WORDS = "Change the words", EDIT = "Edit";
const secs = (d: number): string => { const n = Math.max(1, Math.round(d)); return `${n} ${n === 1 ? "second" : "seconds"}`; };
/** A stretch nobody speaks over, as what is heard instead. */
export const quietSays = (d: number, mode: string, music: boolean): string => (mode === "silence" ? `Silence for ${secs(d)}` : music ? `Music, no talking, for ${secs(d)}` : `No talking for ${secs(d)}`);

/**
 * WHAT A SHOT IS, in the words somebody would use for it, said on every card
 * of the storyboard (decision 97). A picture and a caption didn't say whether
 * it was a clip, a title or something still to come.
 */
export function kindName(b: ComputedBlock, p: PlayShot | undefined): string {
  if (isTitleCard(b)) return "Title card";
  if (b.picture.kind === "sketch" && postAt(b.picture.what)) return "A post on X";
  if (pictureNeed(b) === "empty") return b.sound.mode === "sync" ? "Clip needed" : b.picture.kind === "you" ? "You on camera, to film" : b.picture.kind === "wanted" || b.picture.kind === "found" || b.picture.kind === "archive" ? "Clip or photo needed" : b.picture.kind === "gen" ? "Picture to make" : b.picture.kind === "card" ? "Title card to make" : "Drawing to make";
  if (p?.montage?.together) return "Clips, side by side";
  if (p?.montage) return p.montage.cuts.every((c) => c.video) ? "Clips, cut together" : "Pictures, cut together";
  if (p?.look === "clip") return b.picture.kind === "you" ? "You on camera" : "Clip";
  if (p?.photo) return "Photo";
  if (p?.bare && p.find) return "Clip, on its way";
  const names: Record<string, string> = { you: "You on camera", card: "Text card", sketch: "Drawing", gen: "Generated picture", hold: "The last picture, held", found: "Clip", wanted: "Clip", archive: "Your footage" };
  return names[b.picture.kind] ?? "Picture";
}
/** Before what somebody wrote to themselves about a shot. */
export const NOTE_IS = "Note:";
/** Said under a shot with no picture that nobody has been sent for, so nothing reads as on its way when it isn't. */
export const NOBODY_LOOKING = "Nothing is looking for this yet.";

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
export const isSaid = (b: ComputedBlock): boolean => HEARD.has(b.sound.mode) && b.sound.text.trim().length > 0;

const quietLink = `font-size:${SIZE.meta};color:${C.ink45};text-decoration:none`;

/** What somebody says in a clip, whether the clip is here or not. */
const clipSays = (words: string, end: string): string => `<span class="sb-mark" aria-hidden="true" style="box-shadow:inset 0 0 0 1.5px rgba(94,184,201,0.55);color:${ACCENT.cyan};font-size:22px;line-height:1;padding-top:7px">“</span>
      <div class="sb-words film-shot-says" data-content style="color:rgba(236,236,241,0.86)">“${esc(words)}”</div>
      <div class="sb-under"><span style="font-size:${SIZE.meta};color:${C.ink45}">${IN_CLIP}</span>${end}</div>`;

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
    if (mode === "sync" && b.sound.said) return row("clip", clipSays(b.sound.said, end));
    const says = mode === "sync" ? CLIP_SOUND : mode === "words" ? `${secs(b.dur)}, ${ON_SCREEN.toLowerCase()}` : quietSays(b.dur, mode, music);
    return row(mode === "sync" ? "clip" : "quiet", `<span class="sb-mark" aria-hidden="true"><span style="width:22px;height:2px;border-radius:1px;background:${C.ink32}"></span></span><div class="sb-under film-shot-says" style="min-height:34px"><span data-content style="font-size:${SIZE.meta};color:${C.ink45}">${says}</span>${end}</div>`);
  }
  if (mode === "sync") return row("clip", clipSays(text, end));
  if (b.sound.voiced)
    return row("recording", `<span class="sb-mark" aria-hidden="true" style="box-shadow:inset 0 0 0 1.5px rgba(94,184,201,0.55);color:${ACCENT.cyan};font-size:22px;line-height:1;padding-top:7px">“</span>
      <div class="sb-words film-shot-says" data-content style="color:rgba(236,236,241,0.86)">“${esc(text)}”</div>
      <div class="sb-under"><span style="font-size:${SIZE.meta};color:${C.ink45}">${A_RECORDING}</span>${end}</div>`);
  return row(toRecord ? "line" : "recorded", `${toRecord
      ? `<a data-record href="/p/${esc(projectId)}/film/booth?line=${encodeURIComponent(at)}" title="Record this line" aria-label="Record this line" style="display:grid;place-items:center;width:34px;height:34px;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(224,106,106,0.8)"><span style="width:12px;height:12px;border-radius:50%;background:${ACCENT.red}"></span></a>`
      : `<span class="sb-mark" aria-hidden="true" style="background:${C.ink}">${iconPlay(13, C.canvas)}</span>`}
      <div class="sb-words film-shot-says" data-content>${esc(text)}</div>
      <div class="sb-under" style="color:${toRecord ? C.ink32 : ACCENT.green}">${voiceStrip(text, !toRecord)}${toRecord ? `<a data-record href="/p/${esc(projectId)}/film/booth?line=${encodeURIComponent(at)}" style="flex:none;font-size:${SIZE.meta};font-weight:600;color:${ACCENT.red};text-decoration:none">${RECORD}</a>` : ""}${end}</div>`);
}

/** Whether a shot has a picture or footage of its own, the words a frame is filled with until then not counted. */
export const shows = (p: PlayShot | undefined): boolean => Boolean(p && (p.clip || p.image || p.montage?.cuts.some((c) => c.image || c.video)));

/** One picture and what is heard over it. */
/** The shots Scout can be sent for, and whether he looks on YouTube with the person's own computer (src/film-hunt-send.ts). */
export type Findable = ReadonlySet<string> & { youtube?: boolean };
export function card(s: ComputedSection, idx: number[], projectId: string, shots: ReadonlyMap<string, PlayShot>, music: boolean, findable: Findable, ways: ReadonlyMap<string, OnItsWay> = new Map()): string {
  const at = (i: number) => `${s.id}:${i}`;
  const first = s.blocks[idx[0]], p = shots.get(at(idx[0])), stage = shots.get(at(0))?.stage;
  const dur = idx.reduce((a, i) => a + s.blocks[i].dur, 0);
  /* The shot whose picture the card's is: a clip's shot, where the card has one. */
  const clipI = idx.find((i) => s.blocks[i].sound.mode === "sync"), lead = clipI ?? idx[0], leadB = s.blocks[lead], leadP = shots.get(at(lead));
  const frame = sceneFrameAt(stage, leadP);
  const need = pictureNeed(leadB);
  /* Where its clip is, while the home downloader has it to get (src/home-arriving.ts). */
  const way = ways.get(at(lead));
  /* Nothing of its own to show yet: the picture's place says where its clip is (decision 104). */
  const coming = way?.clip && !shows(leadP) && !p?.scene ? way : undefined;
  const shotHref = `/p/${esc(projectId)}/film/shot?at=${encodeURIComponent(at(lead))}`;
  /* In a told section only the shot whose clip the scene has a window for can be without its picture (src/film-store.ts, scenesMade). */
  const missing = need === "empty";
  /* A told section's own words for its clip's empty window, where it wrote some ("McLuhan’s clip plays here"). */
  const wants = leadB.sound.mode === "sync" ? frame?.empty ?? NEEDS_CLIP : mapReads(leadB.picture.what.trim()) || NEEDS_PICTURE;
  const lenTag = `<span data-content class="sb-len">${fmt(dur)}</span>`;
  const pic = coming
    ? `<div class="sb-frame" data-content${coming.state === "failed" ? "" : ` data-play-from="${first.startS}" title="Play from here"`}>${wayFrame(coming, projectId, at(lead))}${lenTag}</div>`
    : missing
    ? `<div class="sb-slot"><span data-content style="font-size:${SIZE.secondary};line-height:1.45;color:${C.ink70};text-wrap:balance">${esc(wants)}</span><span style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><a href="${shotHref}" style="flex:none;font-size:${SIZE.secondary};font-weight:600;padding:8px 15px;border-radius:${RADIUS.button};${
        /* A clip somebody speaks in is the person's to bring, so its press is the solid one. Any other missing picture can be found or drawn, and the section's own press sends for all of them: a new film is every shot missing, and a solid button on each would be a wall of them. */
        leadB.sound.mode === "sync" ? `background:${C.ink};color:${C.canvas}` : `color:${C.ink};box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2)`
      };text-decoration:none">${leadB.sound.mode === "sync" ? ADD_CLIP : ADD_PICTURE}</a>${
        /* Where this is the one shot in its section that can be looked for, the look is for it. With several, the section's own press sends for all of them. */
        findable.has(at(lead)) && [...findable].filter((k) => k.startsWith(`${s.id}:`)).length === 1 ? (whoFills(leadB) === "scout" ? `<form data-scout method="post" action="/p/${esc(projectId)}/film/shot/scout" style="margin:0"><input type="hidden" name="at" value="${esc(at(lead))}"><button type="submit" style="flex:none;font-size:${SIZE.secondary};font-weight:600;padding:8px 15px;border-radius:${RADIUS.button};color:${C.ink};box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);border:none;background:transparent;font-family:inherit;cursor:pointer">${findable.youtube ? FIND_ON_YOUTUBE : SEND_SCOUT}</button></form>` : `<a href="/p/${esc(projectId)}/film/fill?scene=${encodeURIComponent(s.id)}" style="flex:none;font-size:${SIZE.secondary};font-weight:600;padding:8px 15px;border-radius:${RADIUS.button};color:${C.ink};box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);text-decoration:none">${FIND_IT}</a>`) : ""
      }</span></div>`
    : `<div class="sb-frame film-thumb" data-content data-play-from="${first.startS}" title="Play from here">${shotThumb(leadP, frame)}${
        /* A told section's own frame, drawn by the engine that plays it (src/scene.ts) once its pictures are in; what is under it shows until then. Not over a clip that is in: drawn here the scene's window is empty, and it covered the clip (decision 87). */
        p?.scene && !(frame?.clip && leadP?.clip) ? `<canvas data-scene-frame data-key="${esc(p.scene.key)}" data-at="${(p.scene.at + dur * 0.6).toFixed(2)}" width="640" height="360" hidden></canvas>` : ""
      }${lenTag}</div>`;
  /* What is seen, in words, for a shot with a picture of its own: one nobody speaks over carries its description as its text. A told section's picture is the frame itself, drawn; the plan's words for its quiet stretches belong to moments, and under a picture held across several they would name the wrong one. */
  const t0 = first.sound.text.trim(), spoken0 = isSaid(first);
  const kind = p?.scene ? "" : kindName(leadB, leadP), titled = isTitleCard(leadB);
  const cap = titled && leadP?.title ? "Set over the clip beside it." : titled ? "" : missing || p?.scene ? "" : first.sound.mode === "words" ? ON_SCREEN : !spoken0 && t0 && !p?.bare ? t0 : mapReads(first.picture.what).trim();
  return `<div class="sb-card" data-card="${esc(at(idx[0]))}"${way ? ` data-way="${esc(way.says)}"` : ""}${coming ? " data-way-clip" : ""}>
    <div class="sb-at" data-content>${fmt(first.startS)}</div>
    <div class="sb-pic">
      ${pic}
      ${kind ? `<div data-content class="sb-kind" style="margin-top:9px;font-size:${SIZE.meta};font-weight:600;color:${C.ink70}">${kind}</div>` : ""}
      ${missing && !way ? `<div style="margin-top:3px;font-size:${SIZE.meta};line-height:1.45;color:${C.ink45}">${NOBODY_LOOKING}</div>` : ""}
      ${idx.map((i) => s.blocks[i].own?.over?.note).filter(Boolean).map((t) => `<div data-content class="sb-note" style="margin-top:8px;padding:7px 10px;border-radius:7px;background:rgba(236,236,241,0.07);font-size:${SIZE.meta};line-height:1.45;color:${C.ink70};overflow-wrap:anywhere">${NOTE_IS} ${esc(t!)}</div>`).join("")}
      ${cap ? `<div data-content class="sb-cap" style="margin-top:${kind ? 3 : 9}px;font-size:${SIZE.meta};line-height:1.45;color:${C.ink45};text-wrap:pretty">${esc(cap)}</div>` : ""}
      ${need === "waiting" ? `<div style="margin-top:6px;font-size:${SIZE.meta};color:${ACCENT.cyan}">${NEEDS_LOOK}</div>` : ""}
      ${coming ? "" : way ? wayLine(way) : need === "coming" ? `<div style="margin-top:6px;font-size:${SIZE.meta};color:${C.ink45}">${COMING}</div>` : ""}
      ${missing ? "" : `<a href="${shotHref}" style="display:inline-block;margin-top:8px;${quietLink}">${titled ? CHANGE_WORDS : CHANGE_PICTURE}</a>`}
    </div>
    <div class="sb-says">${idx.map((i) => heard(s.blocks[i], projectId, at(i), music)).join("")}</div>
  </div>`;
}

