/**
 * MATERIAL MEETS THE SCRIPT (decision 91): which pieces fit a line, which are
 * in the film, and putting one on a shot.
 *
 * Fitting is counted, never asked of a model and never scored for the person
 * (invariant 3): a piece fits a line when it says at least two of the line's
 * own words, or when the group the person put it in is named in the line,
 * which is their own say of what it is about. It is an offer; nothing goes on
 * a shot until it is pressed.
 *
 * A piece used is not used up. It stays in the material, says it is in the
 * film, and can go on another line too.
 */
import { MATERIAL_USABLE, fileOf, graphicOf, type Piece } from "./material.ts";
import { FETCHED_TERMS, type FetchJob } from "./home-fetch.ts";
import { addFilmClip, CLIP_KINDS, isPhotoMime, wordsOf } from "./film-clips.ts";
import { designDrawing } from "./film-drawings.ts";
import { addFilmRule, editShot, filmNow, getFilmPlan, pasteLink, type FilmNow } from "./film-store.ts";
import { pictureNeed, type PictureNeed } from "./film-needs.ts";
import { shotsNow } from "./film-player.ts";
import type { BlockRef } from "./film-needs.ts";

/* "robots" and "robot" are one word here; and what every drawing's plan is called says nothing of what it is of. */
const PLAN_WORDS = new Set(["drawing", "picture", "clip", "photo", "shot", "footage"]);
const stem = (w: string): string => w.replace(/['’]s?$/, "").replace(/(?<=[a-z]{3})s$/, "");
const words = (t: string | null | undefined): Set<string> => new Set(wordsOf(t ?? "").map(stem).filter((w) => !PLAN_WORDS.has(w)));

/** The pieces that fit some words, best first. */
export function fitting(text: string, pieces: readonly Piece[]): Piece[] {
  const line = words(text);
  if (!line.size) return [];
  const shares = (t: string | null) => [...words(t)].filter((w) => line.has(w)).length;
  return pieces
    .map((p) => ({ p, n: shares([p.words, p.who, p.note, p.title].filter(Boolean).join(" ")), named: shares(p.part_of) }))
    .filter((x) => x.n >= 2 || x.named > 0)
    .sort((a, b) => b.n + b.named * 2 - (a.n + a.named * 2) || b.p.created_at - a.p.created_at)
    .map((x) => x.p);
}

/** One line of the script, as the Material page shows it. */
export interface MaterialLine {
  at: string;
  part: string;
  words: string;
  need: PictureNeed;
  /** The pieces that fit it, by id, best first. Only for a line with no picture yet. */
  fits: string[];
}

/** Whether a piece can be a shot's picture: a photo, a clip, or a graphic that is drawn. */
export const usable = (p: Piece): boolean => {
  if (!MATERIAL_USABLE.includes(p.kind)) return false;
  const g = graphicOf(p);
  return g ? "drawing" in g : p.kind === "photo" ? !!p.r2_key : !!(p.r2_key || p.url);
};

/** The script's lines beside the material: what each still needs, what fits it, and which pieces are in the film. */
export function meet(now: FilmNow, all: readonly Piece[], jobs: ReadonlyMap<string, FetchJob>): { lines: MaterialLine[]; used: Set<string> } {
  const pieces = all.filter((p) => !p.off_at), can = pieces.filter(usable), shots = shotsNow(now);
  const playing = new Set(shots.flatMap((s) => [s.clip?.src, s.image].filter((x): x is string => !!x).map((x) => x.split("#")[0]))), drawn = new Set(shots.flatMap((s) => (s.drawing && !s.bare ? [s.drawing.words.text, s.drawing.words.items].filter(Boolean) : [])));
  const linked = new Set(now.finds.filter((f) => f.yours).map((f) => `${f.url} ${Math.round(f.startS)}`));
  const used = new Set(
    pieces
      .filter((p) => {
        const file = fileOf(p, jobs.get(p.id)), g = graphicOf(p);
        if (g && "drawing" in g) return drawn.has(g.drawing.words.text ?? g.drawing.words.items);
        return (!!file && playing.has(`/media/${file.key}`)) || (p.kind === "clip" && !!p.url && linked.has(`${p.url} ${Math.round(p.from_s ?? 0)}`));
      })
      .map((p) => p.id),
  );
  const lines = now.film.sections.flatMap((s) =>
    s.blocks.map((b, i): MaterialLine => {
      const need = pictureNeed(b), said = b.sound.text?.trim() || b.sound.said?.trim() || b.sound.under?.trim() || b.picture.what;
      return { at: `${s.id}:${i}`, part: s.title, words: said, need, fits: need === "empty" ? fitting(`${said} ${b.picture.what}`, can).map((p) => p.id) : [] };
    }),
  );
  return { lines, used };
}

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "its page";
  }
};

/**
 * A piece put on a shot, as the shot's page would have done it: a quote or
 * figures as a drawing of the person's own, a photo or a clip as its file, and
 * a clip whose file isn't here yet as a link, which the home downloader then
 * fetches for that shot. The shot becomes one that kind of thing can be the
 * picture of. Each step is a rule or a row that can be taken off again.
 * Returns what it went on as, or null when it can't.
 */
export async function usePiece(db: D1Database, projectId: string, ref: BlockRef, p: Piece, job: FetchJob | undefined, at = Date.now()): Promise<"drawn" | "file" | "linked" | null> {
  const plan = await getFilmPlan(db, projectId);
  if (!plan || p.off_at || !usable(p)) return null;
  const section = (await filmNow(db, projectId, plan)).film.sections.find((s) => s.id === ref.section), b = section?.blocks[ref.i];
  if (!section || !b) return null;
  const change = (to: { kind: string; what: string }) => editShot(db, projectId, plan, ref, to, at), name = `“${section.title}”, shot ${ref.i + 1}`;
  const g = graphicOf(p);
  if (g) {
    if (!("drawing" in g)) return null;
    await change({ kind: "sketch", what: (p.kind === "quote" ? `${p.who ? `${p.who}: ` : ""}“${p.words}”` : p.who || "Figures").slice(0, 400) });
    const id = await designDrawing(db, projectId, ref, g.drawing.design, g.drawing.words, at + 5);
    if (!id) return null;
    /* The person chose it, words and all, so it isn't put in front of them to be looked at. */
    await addFilmRule(db, projectId, { kind: "pick", section: ref.section, block: ref.i, drawing: id, text: `${name}: ${p.kind === "quote" ? "a quote" : "figures"} from your material.` }, plan.acts.length, at + 6);
    return "drawn";
  }
  const file = fileOf(p, job), what = (p.note || p.title || p.who || (p.url ? hostOf(p.url) : p.kind === "photo" ? "A photo" : "A clip")).replace(/\s+/g, " ").slice(0, 400);
  if (!file && !p.url) return null;
  /* A shot of the person themselves isn't one somebody else's footage can stand in for: it is a real thing now, credited as one. */
  if (!CLIP_KINDS.includes(b.picture.kind) || (b.picture.kind === "you" && p.url)) await change({ kind: "wanted", what });
  if (file) {
    const credit = p.who || p.title || (p.url ? hostOf(p.url) : null), photo = isPhotoMime(file.mime);
    const id = await addFilmClip(
      db,
      {
        projectId, ref, key: file.key, mime: file.mime, durMs: photo || p.from_s === null || p.to_s === null ? null : Math.round((p.to_s - p.from_s) * 1000),
        startMs: photo ? 0 : Math.max(0, Math.round(((p.from_s ?? 0) - file.startsAt) * 1000)),
        ...(credit && p.url ? { stock: { credit, url: p.url, licence: FETCHED_TERMS, note: [p.who, p.title].filter(Boolean).join(" · ") || credit } } : {}),
      },
      at + 5,
    );
    if (!photo && b.sound.mode === "sync") await db.prepare("UPDATE film_clips SET own_sound = 1 WHERE id = ?").bind(id).run();
    return "file";
  }
  /* The plan as it now stands, since the line above may have made the shot one a link can be on. */
  const n = await pasteLink(db, projectId, (await getFilmPlan(db, projectId))!, ref, { url: p.url!, ...(p.from_s !== null ? { atS: p.from_s } : {}) }, at + 5);
  return n ? "linked" : null;
}
