/**
 * SKETCH'S DRAWINGS ON A FILM — what Fill sends Sketch for, and what the
 * film makes of what comes back (doc 22, row 9c).
 *
 * A DRAWN SHOT IS A GHOST UNTIL SKETCH HAS DRAWN IT. The canvas's rule
 * (Studio.dc.html, `DRAWN`): "every other drawing or card starts as a ghost:
 * described, not made." A plan can say a drawing is there, but the drawing
 * is a row in `film_drawings` or it is not anywhere — so for a sketch or a
 * card, what the plan's status says is replaced by what exists.
 *
 * DERIVED, LIKE FINDS AND TAKES. Nothing is written into the plan or the
 * person's rules. Each shot's newest finished drawing becomes a picture rule
 * ("drafted": back, waiting for your eye) placed among the person's rules by
 * time, so Keep after it holds, Draw another after it holds, and a newer
 * drawing after that holds again.
 *
 * NOTHING FAILS QUIETLY (invariant 7). A row exists from the moment Fill
 * sends Sketch, so a shot being drawn is a fact; it ends 'done' or 'failed'
 * with a sentence. A row still 'drawing' after `STALE_MS` belongs to a job
 * that died without saying so, and it is read as failed and said that way.
 *
 * A GENERATED PICTURE IS A ROW HERE TOO (the canvas's `gen` kind). A shot a
 * person has chosen to generate is a ghost until its picture is made, comes
 * back waiting for their eye, is kept or made again, and every one made is
 * kept — the same life as a drawing, so it is the same row: `picture` is
 * where its bytes are, in place of `drawing`. What differs is who makes it
 * (src/picture-makers.ts), that it can cost money — ours counts against the
 * monthly limit and is refused past it, the person's own key costs us
 * nothing (src/maker-keys.ts) — and that it is a file, kept in storage under
 * the person's own prefix.
 */

import { BY_LINK, postAt } from "./film-post-at.ts";
import { hasWords } from "./film-plan.ts";
import { countOf, quiet, type Say } from "./job-steps.ts";
import { plainWhy } from "./plain-why.ts";
import { ulid } from "./id.ts";
import type { ComputedFilm, FilmPlan, SectionRule } from "./film-plan.ts";
import type { BlockRef } from "./film-needs.ts";
import { isTitleCard } from "./film-title.ts";
import { cardDrawing, DESIGNS, FIELD_MAX, LONG_FIELD_MAX, parseDrawing, type DesignField, type Drawing } from "./sketch.ts";
import { mapSaid, mapWhy, placed } from "./geo-places.ts";
import { chooseDrawing, type ShotBrief } from "./sketch-draw.ts";
import type { Env } from "./env.ts";
import { cloudflareCost, makePicture, PictureError, type Maker, type PictureMade, type PictureMime, type PictureShape } from "./picture-makers.ts";
import { pictureMakerFor, pictureMakerSays, type PictureMaker } from "./maker-keys.ts";
import { CHARGE_MULTIPLE, underLimit } from "./spend.ts";
import { askDepth, depthNow, runDepth, type DepthNow, type DepthRow } from "./film-depth.ts";
import { needsDepth } from "./depth-move.ts";
import { getLook, isLook, LOOK_DEFAULT, type Look } from "./picture-look.ts";
import { meter } from "./usage.ts";

/** What a shot says when Sketch couldn't be asked at all (src/plain-why.ts). */
export const SKETCH_UNREACHED = "Sketch couldn't be reached. Try again in a minute.";

export type DrawState = "drawing" | "done" | "failed";

export interface FilmDrawing {
  id: string;
  ref: BlockRef;
  state: DrawState;
  drawing: Drawing | null;
  /** A generated picture: where its bytes are kept, what they are and who made them. Absent on a drawing. */
  picture?: ShotPicture | null;
  /** A generated picture's depth: whether it has been read, is being, or couldn't be (src/film-depth.ts). Absent on a drawing. */
  depth?: DepthRow;
  why: string | null;
  /** The post it is of, by its address, when it was read from one (src/film-posts.ts). */
  post?: string;
  at: number;
}

export interface ShotPicture {
  /** Its key in storage, under the person's own prefix. */
  key: string;
  mime: string;
  maker: string;
  model: string;
  /** The look it was made in (src/picture-look.ts). Absent on a picture made before there was a choice, which was Drawn. */
  look?: Look;
}

/** Longer than Sketch ever takes for one Fill. Past it, a row nobody finished is a failure. */
export const STALE_MS = 15 * 60 * 1000;

/** A drawn kind: what Sketch makes, and what is a ghost until he has. */
export const isDrawnKind = (kind: string): boolean => kind === "sketch" || kind === "card";

/** A generated kind: a picture a maker makes, and a ghost until it has. */
export const isGenKind = (kind: string): boolean => kind === "gen";

/** Made here, on the crew's side: drawn or generated. Described and not made until its row is done. */
export const isMadeKind = (kind: string): boolean => isDrawnKind(kind) || isGenKind(kind);

const key = (r: BlockRef) => `${r.section}:${r.i}`;

/** Every drawing of every shot, oldest first. */
export async function filmDrawings(db: D1Database, projectId: string): Promise<FilmDrawing[]> {
  const { results } = await db
    .prepare("SELECT id, section, block, state, drawing, why, model, picture, mime, maker, depth, depth_why, depth_at, look, created_at FROM film_drawings WHERE project_id = ? ORDER BY created_at, rowid")
    .bind(projectId)
    .all<{ id: string; section: string; block: number; state: string; drawing: string | null; why: string | null; model: string | null; picture: string | null; mime: string | null; maker: string | null; depth: string | null; depth_why: string | null; depth_at: number | null; look: string | null; created_at: number }>();
  return (results ?? []).map((r) => {
    let drawing: Drawing | null = null;
    try {
      drawing = r.drawing ? parseDrawing(JSON.parse(r.drawing)) : null;
    } catch {
      /* A stored drawing that no longer parses is read as not there, and its
         row as failed, rather than drawn wrong. */
    }
    /* A picture is its key and what it is; a row that says done with neither a drawing nor those is not done. */
    const picture: ShotPicture | null = r.picture && r.mime ? { key: r.picture, mime: r.mime, maker: r.maker ?? "", model: r.model ?? "", ...(isLook(r.look) ? { look: r.look } : {}) } : null;
    const state: DrawState = r.state === "done" && (drawing || picture) ? "done" : r.state === "drawing" ? "drawing" : "failed";
    const post = r.model === BY_LINK ? /https:\/\/x\.com\/\S+/.exec(r.why ?? "")?.[0] : undefined;
    const why = state === "failed" ? (r.why ? (post ? r.why.replace(post, "").trim() : r.why) : "Sketch's drawing couldn't be read back.") : null;
    return {
      id: r.id, ref: { section: r.section, i: r.block }, state, drawing: state === "done" ? drawing : null, picture: state === "done" ? picture : null, why, ...(post ? { post } : {}), at: r.created_at,
      ...(state === "done" && picture ? { depth: { depth: r.depth, depthWhy: r.depth_why, depthAt: r.depth_at } } : {}),
    };
  });
}

/** Write a 'drawing' row for each shot, before the job is sent. Returns the ids, in order. */
export async function startDrawings(db: D1Database, projectId: string, refs: BlockRef[], now = Date.now()): Promise<string[]> {
  const ids = refs.map((_, k) => ulid(now + k));
  for (const [k, r] of refs.entries()) {
    await db
      .prepare("INSERT INTO film_drawings (id, project_id, section, block, state, created_at) VALUES (?, ?, ?, ?, 'drawing', ?)")
      .bind(ids[k], projectId, r.section, r.i, now + k)
      .run();
  }
  return ids;
}

/** The newest row for each shot. */
function newestPerShot(drawings: FilmDrawing[]): Map<string, FilmDrawing> {
  const m = new Map<string, FilmDrawing>();
  for (const d of drawings) m.set(key(d.ref), d);
  return m;
}

/** A row still 'drawing' past its time is a job that died: read as failed. */
const settled = (d: FilmDrawing, now: number): FilmDrawing =>
  d.state === "drawing" && now - d.at > STALE_MS ? { ...d, state: "failed", why: "Sketch stopped before he finished this one." } : d;

/** The shots Sketch is drawing right now. */
export function drawingNow(drawings: FilmDrawing[], now = Date.now()): Set<string> {
  return new Set([...newestPerShot(drawings).values()].filter((d) => settled(d, now).state === "drawing").map((d) => key(d.ref)));
}

/** The shots whose newest drawing failed, with why — what the film page says. */
export function drawFailures(drawings: FilmDrawing[], now = Date.now()): Array<{ ref: BlockRef; why: string }> {
  return [...newestPerShot(drawings).values()].map((d) => settled(d, now)).filter((d) => d.state === "failed").map((d) => ({ ref: d.ref, why: d.why ?? "" }));
}

/** The drawing in use on a shot: its newest finished one. A generated picture of the shot is not a drawing of it. */
export function drawingOf(drawings: FilmDrawing[], ref: BlockRef): FilmDrawing | null {
  let out: FilmDrawing | null = null;
  for (const d of drawings) if (d.state === "done" && d.drawing && d.ref.section === ref.section && d.ref.i === ref.i) out = d;
  return out;
}

/** Who a drawing's words are by when a person changed them: said where a model's name would be. */
export const BY_HAND = "by hand";

/**
 * A DRAWING'S WORDS, CHANGED BY HAND (the canvas: drawn "in code, so they
 * can change later"). The design stays; its words are what the person typed.
 *
 * Written as a new finished drawing of the shot, so it is the one in the
 * film from now on and the one it replaces is kept among the shot's versions
 * (invariant 6). `from` is the drawing the page showed: words posted against
 * a drawing that isn't this shot's, or isn't finished, change nothing.
 *
 * What a person types isn't checked for numbers the script doesn't have, as
 * Sketch's own words are: that check is there because a model invents, and
 * these are the person's own words (invariant 10). It is still a drawing:
 * each field keeps to its length, a one-line field stays one line, and a
 * drawing with every word taken out is refused, since it would draw nothing.
 *
 * Answers the new drawing's id, "same" when nothing was changed, and null
 * when it was refused.
 */
export async function rewordDrawing(db: D1Database, projectId: string, ref: BlockRef, from: string, typed: Record<string, string>, now = Date.now(), /** Finds where a map's places are (src/geo-places.ts). */ find: (d: Drawing) => Promise<Drawing> = async (d) => d): Promise<string | "same" | null> {
  const row = await db
    .prepare("SELECT drawing FROM film_drawings WHERE id = ? AND project_id = ? AND section = ? AND block = ? AND state = 'done' AND drawing IS NOT NULL")
    .bind(from, projectId, ref.section, ref.i)
    .first<{ drawing: string }>();
  if (!row) return null;
  let was: Drawing, next: Drawing;
  try {
    was = parseDrawing(JSON.parse(row.drawing));
    const fields: readonly DesignField[] = DESIGNS[was.design].fields;
    const words: Record<string, string> = { ...was.words };
    for (const f of fields) {
      const v = typed[f.id];
      if (typeof v !== "string") continue;
      words[f.id] = f.long ? v.replace(/\r\n?/g, "\n").trim() : v.replace(/\s+/g, " ").trim();
    }
    next = parseDrawing({ design: was.design, words });
  } catch {
    return null;
  }
  if (!Object.values(next.words).some((w) => w.trim())) return null;
  if (Object.keys(next.words).every((k) => next.words[k] === was.words[k])) return "same";
  next = await find(next);
  const id = ulid();
  await db
    .prepare("INSERT INTO film_drawings (id, project_id, section, block, state, drawing, model, created_at) VALUES (?, ?, ?, ?, 'done', ?, ?, ?)")
    .bind(id, projectId, ref.section, ref.i, JSON.stringify(next), BY_HAND, now)
    .run();
  return id;
}

/**
 * THREE DESIGNS A PERSON CHOOSES (the canvas's ways "Receipt", "Side by
 * side" and "Just the words"). Sketch never picks them (src/sketch.ts,
 * SKETCH_PICKS): a receipt says what backs a claim, which is not his to
 * say, and the other two are a choice about how the shot is told. Each is
 * drawn in code from what the shot already has, with no model asked, so it
 * is there at once and free; the words can be changed afterwards like any
 * drawing's.
 */
export const HAND_DESIGNS = ["receipt", "compare", "captions"] as const;
export type HandDesign = (typeof HAND_DESIGNS)[number];
export const isHandDesign = (v: unknown): v is HandDesign => typeof v === "string" && (HAND_DESIGNS as readonly string[]).includes(v);

/**
 * What backs a claim, as a receipt's verdict field reads it (src/sketch.ts
 * draws "Checked", "Attributed", "One source", "Nothing backs this"). Scout
 * checked a find's words; a source said to be only somebody's say-so is
 * attributed; any other source of the person's is one source, unchecked —
 * "Confirmed" by their own word is not "Checked" on a viewer's screen.
 */
export const verdictOf = (receipt: { find?: string; standing?: string } | null): "Checked" | "Attributed" | "Single" | "Unsourced" =>
  receipt ? (receipt.find ? "Checked" : receipt.standing === "attributed" ? "Attributed" : "Single") : "Unsourced";

const fit = (text: string, max: number): string => {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
};

/** The words a chosen design starts with: the shot's line where it has one, what it shows where it hasn't, and for a receipt what backs the line now. */
export function seedWords(design: HandDesign, line: string, what: string, receipt: { from: string; find?: string; standing?: string } | null): Record<string, string> {
  const said = line.trim() || what.trim();
  if (design === "captions") return { text: fit(said, LONG_FIELD_MAX) };
  if (design === "compare") return { left: "", right: "", caption: fit(said, FIELD_MAX) };
  return { claim: fit(said, LONG_FIELD_MAX), source: fit(receipt?.from ?? "", FIELD_MAX), verdict: verdictOf(receipt) };
}

/** Draw a shot in a chosen design, now: a finished drawing by hand, the one before it kept. Null when the words don't make a drawing. */
export async function designDrawing(db: D1Database, projectId: string, ref: BlockRef, design: Drawing["design"], words: Record<string, string>, now = Date.now()): Promise<string | null> {
  let next: Drawing;
  try { next = parseDrawing({ design, words }); } catch { return null; }
  if (!Object.values(next.words).some((w) => w.trim())) return null;
  const id = ulid();
  await db
    .prepare("INSERT INTO film_drawings (id, project_id, section, block, state, drawing, model, created_at) VALUES (?, ?, ?, ?, 'done', ?, ?, ?)")
    .bind(id, projectId, ref.section, ref.i, JSON.stringify(next), BY_HAND, now)
    .run();
  return id;
}

/** A receipt on screen that no longer says what backs its claim: the verdict it was drawn with, when that isn't the claim's now. Null when it agrees, or isn't a receipt. */
export function receiptStale(drawing: Drawing | null | undefined, receipt: { find?: string; standing?: string } | null): { says: string; now: string } | null {
  if (!drawing || drawing.design !== "receipt") return null;
  const says = String(drawing.words.verdict ?? "").trim().toLowerCase().split(" ")[0];
  const now = verdictOf(receipt).toLowerCase();
  /* "attributed" is a word only a person types, about who said it: it isn't measured here, so it isn't contradicted here. */
  if (says === "attributed") return null;
  return (says || "checked") === now ? null : { says: says || "checked", now };
}

/** The row of the generated picture in use on a shot: its newest finished one. */
export function madeOf(drawings: FilmDrawing[], ref: BlockRef): FilmDrawing | null {
  let out: FilmDrawing | null = null;
  for (const d of drawings) if (d.state === "done" && d.picture && d.ref.section === ref.section && d.ref.i === ref.i) out = d;
  return out;
}

/** The generated picture in use on a shot: its newest finished one. */
export const pictureOf = (drawings: FilmDrawing[], ref: BlockRef): ShotPicture | null => madeOf(drawings, ref)?.picture ?? null;

/** Where the depth of the picture in use on a shot stands: read, being read, failed with why, or never asked for. */
export const depthOfShot = (drawings: FilmDrawing[], ref: BlockRef, now = Date.now()): DepthNow => {
  const row = madeOf(drawings, ref);
  return row?.depth ? depthNow(row.depth, now) : { state: "none" };
};

/**
 * THE PICTURE WHOSE DEPTH A SHOT IS WAITING ON: the row of the picture in
 * use, when the shot is a generated picture shown flat, its camera needs the
 * picture's depth, and the depth isn't read or being read. Null otherwise —
 * so asking twice, or asking for a shot that has no use for it, reads
 * nothing.
 */
export function depthToRead(film: ComputedFilm, drawings: FilmDrawing[], ref: BlockRef, now = Date.now()): string | null {
  const b = film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  if (!b || !isGenKind(b.picture.kind) || b.shape === "globe" || !needsDepth(b.camera?.move ?? "in")) return null;
  const row = madeOf(drawings, ref);
  if (!row?.depth) return null;
  const at = depthNow(row.depth, now).state;
  return at === "read" || at === "reading" ? null : row.id;
}

/** Where a generated picture is read from by the page: the media route, which checks whose it is. */
export const pictureSrc = (p: ShotPicture): string => `/media/${p.key}`;

/**
 * What the drawings make true, as rules. Every drawn shot is a ghost until it
 * has a drawing; each finished drawing puts its shot back, waiting for your
 * eye, at the time it was made. Order them among the person's rules by `at`
 * (src/film-crew.ts, `withFinds`).
 */
export function drawingRules(plan: FilmPlan, drawings: FilmDrawing[]): SectionRule[] {
  const out: SectionRule[] = [];
  for (const s of plan.sections) {
    s.blocks.forEach((b, i) => {
      if (!isMadeKind(b.picture.kind)) return;
      /* A title card nobody talks over is made of its own words, and is finished when they are written (src/film-title.ts). */
      if (isTitleCard(b)) return;
      /* A post is read from where it was posted, by nobody (src/film-posts.ts): on its way, and never Sketch's to make up. */
      const post = postAt(b.picture.what);
      out.push({ id: `ghost:${s.id}:${i}`, on: true, kind: "picture", section: s.id, block: i, ...(post ? { status: "found" as const, yours: true as const } : { status: "ghost" as const }), at: 0 });
    });
  }
  /* What was made counts for the shot as it is now: a drawing for a drawn
     shot, a picture for a generated one. A shot put back as planned keeps
     the rows made while it was the other kind, and they are not its picture. */
  const kindOf = new Map<string, string>(plan.sections.flatMap((s) => s.blocks.map((b, i) => [`${s.id}:${i}`, b.picture.kind] as [string, string])));
  for (const d of drawings) {
    if (d.state !== "done") continue;
    const kind = kindOf.get(key(d.ref));
    if (kind === undefined || (isGenKind(kind) ? !d.picture : !d.drawing)) continue;
    /* What somebody posted, in their words, isn't a draft to look over. */
    out.push({ id: `drawn:${d.id}`, on: true, kind: "picture", section: d.ref.section, block: d.ref.i, status: d.post ? "approved" : "drafted", at: d.at });
  }
  return out;
}

/** What Sketch is told about one shot, read off the film as it stands. */
export function briefFor(film: ComputedFilm, ref: BlockRef, drawings: FilmDrawing[]): ShotBrief | null {
  const s = film.sections.find((x) => x.id === ref.section);
  const b = s?.blocks[ref.i];
  if (!s || !b) return null;
  const tried = drawings.filter((d) => d.state === "done" && d.drawing && key(d.ref) === key(ref)).map((d) => d.drawing!);
  return { what: b.picture.what, line: hasWords(b) ? b.sound.text : "", scene: s.title, ...(tried.length ? { tried } : {}) };
}

/** `choose` is the model call, passed in so a test can stand in for it. */
export type Choose = (env: Env, s: ShotBrief) => Promise<{ drawing: Drawing; model: string } | { why: string; model: string }>;

/**
 * WHAT A GENERATED PICTURE WOULD TAKE, said before anything is made (Fill,
 * and the shot's own page): who makes them for this account, whether one can
 * be made right now, and its price. Ours is priced the way the limit counts
 * it — what it costs to run, times `CHARGE_MULTIPLE` — and is refused, with
 * the limit's own sentence, once the month's limit is reached. On the
 * person's own key it costs us nothing, and says whose key.
 */
export interface PictureOffer {
  can: boolean;
  says: string;
  /** "$0.07 each", "on your key", or nothing when none can be made. */
  price: string;
  /** What one costs against the limit, in dollars; 0 on the person's own key. */
  eachUsd: number;
  /** What is left of the month's limit, in dollars, when the limit is what pays; null on the person's own key, which no limit of ours holds. */
  leftUsd: number | null;
}

/** How many of `n` pictures the offer has room for: all of them on the person's own key, as many as the limit has left when it is ours. */
export const offerFits = (o: PictureOffer, n: number): boolean => o.can && (o.leftUsd === null || o.eachUsd * n <= o.leftUsd + 1e-9);

export async function pictureOffer(env: Env, userId: string, plan: string | null | undefined): Promise<PictureOffer> {
  const who = await pictureMakerSays(env, userId, plan);
  if (!who.maker) return { can: false, says: who.says, price: "", eachUsd: 0, leftUsd: 0 };
  if (who.maker !== "cloudflare") return { can: true, says: who.says, price: "on your key", eachUsd: 0, leftUsd: null };
  const v = await underLimit(env.DB, userId);
  if (!v.allowed) return { can: false, says: v.says, price: "", eachUsd: 0, leftUsd: 0 };
  const eachUsd = cloudflareCost() * CHARGE_MULTIPLE;
  return { can: true, says: `${who.says} ${v.says}`, price: `$${eachUsd.toFixed(2)} each`, eachUsd, leftUsd: Math.max(0, v.capUsd - v.spentUsd) };
}

/** Who makes a generated picture and the call that makes it, passed in so a test can stand in for both. */
export interface GenDeps {
  makerFor: (env: Env, userId: string) => Promise<PictureMaker>;
  make: (env: Env, maker: Maker, what: string, opts: { key?: string; shape?: PictureShape; look?: Look }) => Promise<PictureMade>;
  /** Read a finished picture's depth (src/film-depth.ts): asked for, then read, here in the job that made the picture. */
  depth?: (env: Pick<Env, "DB"> & Partial<Env>, userId: string, projectId: string, id: string) => Promise<boolean>;
}

const GEN: GenDeps = {
  makerFor: async (env, userId) => {
    const row = await env.DB.prepare("SELECT plan FROM v2_users WHERE id = ?").bind(userId).first<{ plan: string | null }>();
    return pictureMakerFor(env, userId, row?.plan);
  },
  make: (env, maker, what, opts) => makePicture(env, maker, what, opts),
  depth: async (env, userId, projectId, id) => ((await askDepth(env.DB, id)) ? runDepth(env, userId, projectId, id) : false),
};

const EXT: Record<PictureMime, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Where a generated picture is kept: under the person's own prefix, which is what lets them — and nobody else — read it (src/media-auth.ts). */
export const pictureKey = (userId: string, projectId: string, id: string, mime: PictureMime): string => `u/${userId}/films/${projectId}/pictures/${id}.${EXT[mime]}`;

/**
 * ONE GENERATED PICTURE for one shot: who makes it for this account, the
 * limit when it is ours to pay for, the maker, and the file kept. Every way
 * it can not happen comes back as a sentence for the shot's row — nobody
 * makes them for this account, the month's limit is reached, the maker
 * refused or didn't answer — and never as the maker's own words, which can
 * quote a key (src/picture-makers.ts).
 *
 * OURS IS CHECKED AGAINST THE LIMIT BEFORE EACH ONE, and metered as soon as
 * it is made, so a Fill of forty pictures stops at the one that reaches the
 * limit rather than after all forty. A picture on the person's own key is
 * metered at nothing: it is counted, and it costs us nothing.
 */
async function generate(env: Pick<Env, "DB"> & Partial<Env>, userId: string, projectId: string, id: string, what: string, shape: PictureShape, look: Look, deps: GenDeps): Promise<{ picture: ShotPicture } | { why: string; model: string }> {
  const who = await deps.makerFor(env as Env, userId);
  if (!who.maker) return { why: who.says, model: "" };
  if (who.maker === "cloudflare") {
    const v = await underLimit(env.DB, userId);
    if (!v.allowed) return { why: v.says, model: "" };
  }
  let made: PictureMade;
  try {
    /* What the picture is for goes with what it shows: a globe's maker is asked for a surface (src/picture-makers.ts). */
    /* And the look: the film's, or the shot's own. Drawn is what a maker is sent when nothing is said, so it isn't said. */
    made = await deps.make(env as Env, who.maker, what, { ...("key" in who ? { key: who.key } : {}), ...(shape === "globe" ? { shape } : {}), ...(look !== LOOK_DEFAULT ? { look } : {}) });
  } catch (e) {
    await meter(env.DB, { user_id: userId, job_type: "picture", outcome: "failed" }).catch(() => undefined);
    return { why: e instanceof PictureError ? e.says : "The picture couldn’t be made. Try again in a minute.", model: "" };
  }
  /* Paid for the moment it exists, whether or not it can then be kept. */
  await meter(env.DB, { user_id: userId, job_type: "picture", usd: made.paidBy === "us" ? made.costUsd ?? 0 : 0, bytes_stored: made.bytes.length, outcome: "found" }).catch(() => undefined);
  const key = pictureKey(userId, projectId, id, made.mime);
  try {
    if (!env.MEDIA) throw new Error("no storage");
    await env.MEDIA.put(key, made.bytes, { httpMetadata: { contentType: made.mime } });
  } catch {
    return { why: "The picture was made, and couldn’t be kept. Make it again.", model: made.model };
  }
  return { picture: { key, mime: made.mime, maker: made.maker, model: made.model, look } };
}

/** The maps a script says outright that haven't been drawn, or tried: one that failed says why on its shot, and waits to be asked. */
export const mapsToDraw = (film: ComputedFilm, drawings: readonly FilmDrawing[]): BlockRef[] =>
  film.sections.flatMap((s) => s.blocks.flatMap((b, i) => (b.picture.kind === "sketch" && mapSaid(b.picture.what) && !drawings.some((d) => d.ref.section === s.id && d.ref.i === i) ? [{ section: s.id, i }] : [])));

/** How many shots Sketch draws at once. */
export const DRAW_AT_ONCE = 4;

/** The step a drawing job says as it goes. */
export const DRAW_STEPS = {
  drawing: (done: number, total: number) => `Drawing: ${countOf(done, total)} shots done.`,
};

/**
 * THE JOB: draw every shot whose row is waiting, one at a time, and leave
 * each row 'done' or 'failed'. A card's words are its own and need no model;
 * a generated shot's picture is made by a picture maker (`generate`).
 * One shot failing — a refusal, a provider that is down — is that shot's
 * failure, said on its row; the others are still drawn.
 */
export async function runFilmDraw(
  env: Pick<Env, "DB"> & Partial<Env>,
  userId: string,
  projectId: string,
  ids: string[],
  film: ComputedFilm,
  choose: Choose = chooseDrawing,
  gen: GenDeps = GEN,
  say: Say = quiet,
  find: (d: Drawing) => Promise<Drawing> = placed,
): Promise<{ drawn: number; failed: number }> {
  const owned = await env.DB.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first();
  if (!owned) throw new Error("that video isn't here any more");
  const all = await filmDrawings(env.DB, projectId);
  /* The look the film's generated pictures are made in, read once; a shot with its own is made in that. */
  const filmLook = await getLook(env.DB, projectId);
  let drawn = 0, failed = 0;
  /*
   * SEVERAL AT ONCE, EXCEPT WHAT IS PAID FOR. One at a time, a film of forty
   * drawings was minutes of Sketch working through a queue while the page
   * waited; each shot's brief is read from the rows as they stood when the
   * job began, so no shot waits on another. Drawings go a few at a time.
   * Generated pictures stay one at a time in their own lane: the month's
   * limit is checked before each is made and metered after, so two made at
   * once could both pass a check that only one of them should
   * (test/film-generated.test.ts, "the limit is checked before each").
   */
  const todo = ids.filter((id) => all.find((d) => d.id === id)?.state === "drawing");
  const paid = (id: string) => {
    const row = all.find((d) => d.id === id)!;
    const b = film.sections.find((s) => s.id === row.ref.section)?.blocks[row.ref.i];
    return Boolean(b && isMadeKind(b.picture.kind) && isGenKind(b.picture.kind));
  };
  const lanes = [todo.filter(paid), todo.filter((id) => !paid(id))];
  const tell = () => say(DRAW_STEPS.drawing(drawn + failed, todo.length), drawn + failed, todo.length);
  await tell();
  const lane = (queue: string[]) => async () => {
    while (queue.length) {
      await drawOne(queue.shift()!);
      await tell();
    }
  };
  const drawOne = async (id: string) => {
    const row = all.find((d) => d.id === id);
    if (!row || row.state !== "drawing") return;
    const b = film.sections.find((s) => s.id === row.ref.section)?.blocks[row.ref.i];
    let out: { drawing: Drawing; model: string } | { picture: ShotPicture } | { why: string; model: string };
    if (!b || !isMadeKind(b.picture.kind)) out = { why: "That shot isn't a drawing any more.", model: "" };
    else if (isGenKind(b.picture.kind)) {
      try {
        out = await generate(env, userId, projectId, id, b.picture.what, b.shape === "globe" ? "globe" : "flat", b.look ?? filmLook, gen);
      } catch {
        /* Anything not already a sentence: said plainly, with nothing of the maker's in it. */
        out = { why: "The picture couldn’t be made. Try again in a minute.", model: "" };
      }
    } else if (b.picture.kind === "card") out = { drawing: cardDrawing(b.picture.what), model: "" };
    else {
      const brief = briefFor(film, row.ref, all)!, said = mapSaid(b.picture.what);
      if (said) out = { drawing: said, model: "" };
      else try {
        out = await choose(env as Env, brief);
        /*
         * ASKED ONCE MORE when what came back can't be used. On the real
         * models about one shot in eight comes back with no words in it, or
         * with a number of the model's own (scripts/first-run.cjs, 9 Dec
         * 2026), and a second asking usually draws it. Without this the film
         * is left with an empty shot until the person presses Draw another,
         * for a fault that isn't theirs. Once, so a shot that can't be drawn
         * costs two calls and then says why; the reason kept is the first.
         * A model that can't be reached isn't asked again here: that is an
         * outage, and the next shot would meet it too.
         */
        if ("why" in out) {
          const again = await choose(env as Env, brief).catch(() => null);
          if (again && "drawing" in again) out = again;
        }
      } catch (e) {
        out = { why: plainWhy(e, SKETCH_UNREACHED, "Sketch"), model: "" };
      }
    }
    /* A map's places are found before it is drawn, and one with nothing on it isn't one. */
    if ("drawing" in out && (out.drawing.design === "atlas" || out.drawing.design === "scale")) {
      const map = await find(out.drawing).catch(() => (out as { drawing: Drawing }).drawing), why = mapWhy(map);
      out = why ? { why, model: out.model } : { ...out, drawing: map };
    }
    if ("picture" in out) {
      const p = out.picture;
      await env.DB.prepare("UPDATE film_drawings SET state = 'done', picture = ?, mime = ?, maker = ?, model = ?, look = ? WHERE id = ?").bind(p.key, p.mime, p.maker || null, p.model || null, p.look ?? null, id).run();
      drawn += 1;
      /* A shot whose camera already needs the picture's depth has it read now, in the same job: the new picture is a
         different picture, and the old one's depth isn't its. A reading that fails is said on the row and is not the
         picture's failure: the picture is made, and plays with the slow push until its depth is read. */
      if (b && b.shape !== "globe" && needsDepth(b.camera?.move ?? "in")) await (gen.depth ?? GEN.depth!)(env, userId, projectId, id).catch(() => false);
    } else if ("drawing" in out) {
      await env.DB.prepare("UPDATE film_drawings SET state = 'done', drawing = ?, model = ? WHERE id = ?").bind(JSON.stringify(out.drawing), out.model || null, id).run();
      drawn += 1;
    } else {
      await env.DB.prepare("UPDATE film_drawings SET state = 'failed', why = ?, model = ? WHERE id = ?").bind(out.why, out.model || null, id).run();
      failed += 1;
    }
  };
  await Promise.all([lane(lanes[0])(), ...Array.from({ length: Math.min(DRAW_AT_ONCE, lanes[1].length) }, () => lane(lanes[1])())]);
  return { drawn, failed };
}
