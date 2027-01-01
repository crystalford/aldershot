/**
 * THE FILM'S CONVERSATION, KEPT (doc 22, row 9d).
 *
 * src/film-talk.ts says what to answer; this keeps what was said, both
 * sides, in order, each with the scene it was about. A thing said and pinned
 * is a note on its scene, read back from here by the film page — there is no
 * second copy of it anywhere.
 *
 * NOTHING IS DELETED (invariant 6). An offer that has been answered keeps its
 * row and gains the line it settled to (`done`), as the canvas's `resolve`
 * does.
 */

import { isEditish, isEditorPass } from "./film-edit.ts";
import { setFinish } from "./film-finish.ts";
import type { Still } from "./film-pitch.ts";
import { sceneDirection, setStyle, SCENE_OFFER, type SceneRoom } from "./film-style.ts";
import { isDirection } from "./film-direction.ts";
import { canonical, type Route } from "./film-route.ts";
import { setRoom, type Wide } from "./film-wide.ts";
import { addSpace, switchWide } from "./film-store.ts";
import { ulid } from "./id.ts";
import type { ComputedFilm } from "./film-plan.ts";
import type { GenRoom } from "./film-direction.ts";
import { answer, SAY_MAX, type TalkAnswer, type TalkGo, type TalkOffer } from "./film-talk.ts";
import { filmAnswerLead, type FilmAnswer, type FilmLine } from "./film-ask.ts";

export type TalkWho = "you" | "story";

export interface TalkLine {
  id: string;
  who: TalkWho;
  text: string;
  scene: string | null;
  pinned: boolean;
  offer: TalkOffer | null;
  done: string | null;
  /** What a question was answered with: the lines, and the nearest things when nothing says it. */
  answer: { lines: FilmLine[]; nearby: FilmLine[] } | null;
  at: number;
}

/** How much of the conversation the page shows: the newest, in order. */
export const TALK_SHOWN = 40;

const readOffer = (raw: string | null): TalkOffer | null => {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as TalkOffer;
    return (o.kind === "look" || o.kind === "fill" || o.kind === "direction" || o.kind === "note" || o.kind === "away" || o.kind === "scene") && typeof o.head === "string" ? o : null;
  } catch {
    return null;
  }
};

type Row = { id: string; who: string; text: string; scene: string | null; pinned: number; offer: string | null; done: string | null; answer?: string | null; created_at: number };

const readAnswer = (raw: string | null | undefined): TalkLine["answer"] => {
  if (!raw) return null;
  try {
    const a = JSON.parse(raw) as TalkLine["answer"];
    return a && Array.isArray(a.lines) && Array.isArray(a.nearby) ? a : null;
  } catch {
    return null;
  }
};
const toLine = (r: Row): TalkLine => ({
  id: r.id,
  who: r.who === "you" ? "you" : "story",
  text: r.text,
  scene: r.scene,
  pinned: !!r.pinned,
  offer: readOffer(r.offer),
  done: r.done,
  answer: readAnswer(r.answer),
  at: r.created_at,
});

/** The newest lines of the conversation, oldest first. */
export async function filmTalk(db: D1Database, projectId: string, limit = TALK_SHOWN): Promise<TalkLine[]> {
  const { results } = await db
    .prepare("SELECT id, who, text, scene, pinned, offer, done, answer, created_at FROM film_talk WHERE project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?")
    .bind(projectId, limit)
    .all<Row>();
  return (results ?? []).map(toLine).reverse();
}

/** Every note pinned on the film, oldest first: what the person said and kept. */
export async function filmNotes(db: D1Database, projectId: string): Promise<TalkLine[]> {
  const { results } = await db
    .prepare("SELECT id, who, text, scene, pinned, offer, done, answer, created_at FROM film_talk WHERE project_id = ? AND pinned = 1 ORDER BY created_at, rowid")
    .bind(projectId)
    .all<Row>();
  return (results ?? []).map(toLine);
}

/** One exchange: what was said and the reply, written together, the reply a millisecond later so the order holds. */
export async function addExchange(
  db: D1Database,
  projectId: string,
  said: { text: string; scene: string | null; pinned: boolean },
  reply: { text: string; scene: string | null; offer: TalkOffer | null; answer?: TalkLine["answer"] },
  now = Date.now(),
): Promise<{ said: string; reply: string }> {
  const ids = { said: ulid(now), reply: ulid(now + 1) };
  await db
    .prepare("INSERT INTO film_talk (id, project_id, who, text, scene, pinned, created_at) VALUES (?, ?, 'you', ?, ?, ?, ?)")
    .bind(ids.said, projectId, said.text, said.scene, said.pinned ? 1 : 0, now)
    .run();
  await db
    .prepare("INSERT INTO film_talk (id, project_id, who, text, scene, offer, answer, created_at) VALUES (?, ?, 'story', ?, ?, ?, ?, ?)")
    .bind(ids.reply, projectId, reply.text, reply.scene, reply.offer ? JSON.stringify(reply.offer) : null, reply.answer ? JSON.stringify(reply.answer) : null, now + 1)
    .run();
  return ids;
}

/** One line, if it belongs to this film. */
export async function talkLine(db: D1Database, projectId: string, id: string): Promise<TalkLine | null> {
  const r = await db
    .prepare("SELECT id, who, text, scene, pinned, offer, done, answer, created_at FROM film_talk WHERE project_id = ? AND id = ?")
    .bind(projectId, id)
    .first<Row>();
  return r ? toLine(r) : null;
}

/** Settle an offer to the line the canvas says once it is answered. Only once: a second answer changes nothing. */
export async function settleOffer(db: D1Database, projectId: string, id: string, done: string): Promise<boolean> {
  const r = await db
    .prepare("UPDATE film_talk SET done = ? WHERE project_id = ? AND id = ? AND offer IS NOT NULL AND done IS NULL")
    .bind(done, projectId, id)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

/**
 * SOMETHING SAID TO THE FILM, from the box or a suggestion: answered from the
 * film as it stands and kept, both sides. Returns where to go next — a page
 * the answer opens, or back to the film with the conversation where it was.
 *
 * A scene the film doesn't have is no scope. Empty words say nothing and
 * keep nothing. Both lines carry the scene the answer is about, so a note is
 * pinned where the reply says it is: on the open scene, or on the film when
 * what was said was about the whole film.
 */
export async function sayToFilm(
  db: D1Database,
  projectId: string,
  film: {
    film: ComputedFilm;
    targetS: number;
    ceilingUsd: number;
    busy: ReadonlySet<string>;
    /** Where the film-wide rules stand (src/film-wide.ts). */
    wide?: Wide;
    /** What generated pictures would take for this account, and where they can't go — so a direction can plan them (src/film-direction.ts, `GenRoom`). */
    gen?: GenRoom | null;
    /** Which of a scene's shots have a photo of the person's own (src/film-clips.ts, `photoOn`): what a direction needs to pitch the camera's ways of telling. */
    stills?: (s: import("./film-plan.ts").ComputedSection) => Still;
    /** Asking the film and the footage (src/film-ask.ts, askFilm) — passed in, as it calls the models. */
    ask?: (question: string) => Promise<FilmAnswer>;
    /** Reading what was meant when the patterns don't (src/film-route.ts) — passed in, as it calls a model. */
    route?: (text: string, scope: string | null) => Promise<Route | null>;
    /** The parts told as one scene and whether one can be made (src/film-style.ts): where there are some, a direction about look or feel is theirs. */
    scenes?: SceneRoom;
    /**
     * Leave what nothing caught to be answered in conversation (src/talk-stream.ts):
     * a remark or something not followed is handed back unwritten, with whether
     * it would be kept as a note, for the caller to stream a reply to and write.
     */
    defer?: boolean;
    /** Doing an edit that was said (src/film-edit-run.ts): by rule alone, or with a model reading it. Null where it isn't one. Passed in, as it changes the film and may call a model. */
    edit?: (text: string, how: "rule" | "read") => Promise<{ says: string; did: boolean } | null>;
  },
  said: string,
  asked: string | null,
  now = Date.now(),
): Promise<{ go: TalkGo | null; scope: string | null; chat?: { text: string; about: string | null; pin: boolean } }> {
  const text = said.trim().slice(0, SAY_MAX);
  const scope = asked && film.film.sections.some((s) => s.id === asked) ? asked : null;
  if (!text) return { go: null, scope };
  /* AN EDIT, before anything else reads it (decision 143): one that can be read by rule is done at once. */
  const edited = async (how: "rule" | "read"): Promise<boolean> => {
    const e = film.edit ? await film.edit(text, how).catch((x) => { console.log(`[edit] ${projectId}: ${x instanceof Error ? x.message : String(x)}`); return null; }) : null;
    if (!e) return false;
    await addExchange(db, projectId, { text, scene: scope, pinned: false }, { text: e.says, scene: scope, offer: null }, now);
    return true;
  };
  if (await edited("rule")) return { go: null, scope };
  if (isEditorPass(text) && (await edited("read"))) return { go: null, scope };
  let a: TalkAnswer & { style?: string } = answer(film.film, film.targetS, text, scope, film.busy, film.ceilingUsd, film.wide, undefined, film.gen, film.stills);
  /* Said like an edit, and not one of the conversation's own things to do: read by a model, and done. What it can't make an edit of is answered as it always was. */
  if (!a.rule && !a.finish && !a.room && !a.space && !a.go && !a.ask && isEditish(text) && (await edited("read"))) return { go: null, scope };
  /* A direction, in a film told as scenes, is about the scenes (src/film-style.ts): the open one made again that way, or the whole film's style. Where a part it covers is told as shots, it is planned as it always was. */
  const staged = (words: string, sc: string | null): void => {
    const s = film.scenes?.told.size ? sceneDirection(film.film, words, sc, film.scenes) : null;
    if (s) a = s;
  };
  if (isDirection(text)) staged(text, scope);
  /*
   * WHAT THE PATTERNS DIDN'T CATCH, READ BY A MODEL (src/film-route.ts). It
   * picks one of the conversation's own actions; the conversation answers
   * that exactly as it would the canonical words. The person's own words are
   * what is kept as theirs. Unreachable or unsure, it is as it was.
   */
  if (a.unrouted && film.route) {
    const r = await film.route(text, scope).catch(() => null);
    /* Wanting to talk it over, or a remark, is the conversation's to answer in words where it can stream one. A remark is still kept as a note. */
    if (film.defer && (r?.intent === "talk" || r?.intent === "note")) return { go: null, scope, chat: { text, about: r.scene ?? a.about, pin: r.intent === "note" } };
    const sc = r?.scene ?? scope;
    const again = (words: string, force?: "direction" | "note") => answer(film.film, film.targetS, words, sc, film.busy, film.ceilingUsd, film.wide, force, film.gen, film.stills);
    if (!r || r.intent === "unclear" || r.intent === "talk") { /* as it was */ }
    else if (r.intent === "question") a = { ...again(text), ask: true, offer: null, pin: false, says: "" };
    else if (r.intent === "direction") { a = again(text, "direction"); staged(text, sc); }
    else if (r.intent === "note") a = again(text, "note");
    else if (canonical(r)) a = again(canonical(r)!);
  }
  /* Still not caught, and not a question: the conversation's to answer, in words (src/talk-stream.ts). A remark is still kept as a note. */
  if (film.defer && a.unrouted && !a.ask) return { go: null, scope, chat: { text, about: a.about, pin: a.pin } };
  /* A rule asked for is switched before it is said to be. */
  if (a.rule) await switchWide(db, projectId, a.rule.rule, a.rule.on, now);
  if (a.finish) await setFinish(db, projectId, a.finish.to, a.finish.was, now);
  if (a.room) await setRoom(db, projectId, a.room, now);
  if (a.space) await addSpace(db, projectId, a.space.section, a.space.by, now);
  /* And the film's style is kept before it is said to be. */
  if (a.style) await setStyle(db, projectId, a.style, now);
  if (a.ask) {
    /* A question: answered with the lines and their receipts, the lead
       sentence above them. With nothing to ask it with, it is "couldn't
       check" — never "nothing says that" (invariant 4). */
    const got: FilmAnswer = film.ask
      ? await film.ask(text).catch(() => ({ question: text, lines: [], nearby: [], unchecked: true }))
      : { question: text, lines: [], nearby: [], unchecked: true };
    await addExchange(db, projectId, { text, scene: a.about, pinned: false }, { text: filmAnswerLead(got), scene: a.about, offer: null, answer: { lines: got.lines, nearby: got.nearby } }, now);
    return { go: null, scope };
  }
  await addExchange(db, projectId, { text, scene: a.about, pinned: a.pin }, { text: a.says, scene: a.about, offer: a.offer }, now);
  return { go: a.go, scope };
}

/**
 * An offer answered. Yes opens what it offered; Not now leaves the film as it
 * was. Either way it settles to the canvas's line and is never offered again.
 * A direction's Go is handed back unsettled, with its plan: it sends the
 * crew, which needs the worker, and settles once it knows what it sent
 * (src/index.ts). Null when there is no such offer on this film.
 */
export async function answerOffer(
  db: D1Database,
  projectId: string,
  id: string,
  yes: boolean,
): Promise<{ go: TalkGo | null; scope: string | null; direction?: { talkId: string; plan: NonNullable<TalkOffer["plan"]> }; scene?: { sections: string[]; note: string } } | null> {
  const line = await talkLine(db, projectId, id);
  if (!line || !line.offer) return null;
  const o = line.offer;
  if (o.kind === "scene") {
    /* Made again by the caller, which has the worker (src/index.ts): once, however often it is pressed. */
    const go = yes && !line.done && (o.sections?.length ?? 0) > 0;
    await settleOffer(db, projectId, line.id, yes ? SCENE_OFFER.going : SCENE_OFFER.left);
    return { go: null, scope: o.scene, ...(go ? { scene: { sections: o.sections!, note: o.note ?? "" } } : {}) };
  }
  if (o.kind === "direction") {
    if (!yes) {
      await settleOffer(db, projectId, line.id, "Not now. The plan stays here if you change your mind — or say it differently.");
      return { go: null, scope: o.scene };
    }
    if (line.done || !o.plan) return { go: null, scope: o.scene };
    return { go: null, scope: o.scene, direction: { talkId: line.id, plan: o.plan } };
  }
  if (o.kind === "note") {
    /* Kept after all: the note is what was said, the line just before this one. Pinned, nothing rewritten. */
    if (yes && !line.done) {
      await db
        .prepare("UPDATE film_talk SET pinned = 1 WHERE id = (SELECT id FROM film_talk WHERE project_id = ? AND who = 'you' AND created_at < ? ORDER BY created_at DESC LIMIT 1)")
        .bind(projectId, line.at)
        .run();
    }
    await settleOffer(db, projectId, line.id, yes ? (o.scene ? "Kept. It’s pinned on the scene." : "Kept. It’s pinned on the video.") : "Left it.");
    return { go: null, scope: o.scene };
  }
  await settleOffer(db, projectId, line.id, yes ? (o.kind === "look" ? "One at a time, then." : "Here’s the plan.") : "Left as it was.");
  return { go: yes ? (o.kind === "look" ? { to: "look", scene: o.scene } : { to: "fill", scene: o.scene }) : null, scope: o.scene };
}
