/**
 * A CLIP OF YOUR OWN ON A FILM'S SHOT — real footage that plays in the film.
 *
 * Until 9 Dec 2026 a film had no moving footage in it at all: a shot that
 * is you on camera was a line-drawn figure, a shot from your archive was a
 * card saying what it would show, and nothing could change either. The
 * canvas's way for both is a file: "Upload a take" on a shot of you,
 * "Upload a clip" on a shot of your archive (design/canvas/Studio.dc.html,
 * the ways under Yours).
 *
 * THE CLIP IS THE SHOT'S PICTURE. It plays from its start for the shot's
 * length. If it is shorter than the shot its last frame holds; if it is
 * longer the shot ends where the shot ends. The shot's length is still the
 * solver's (invariant 2): a clip never moves another shot.
 *
 * ITS OWN SOUND, WHEN YOU SAY SO. The picture plays under your recorded
 * line, or under silence, as every other picture does — until "Use its own
 * sound" is chosen on the shot's page (the canvas's words for it). Then the
 * shot's sound is the clip's: the film reads the shot as one heard in its
 * own words (`withClipSound`), so nothing asks for the line to be recorded,
 * a take of the line isn't played over it, and the shot keeps its length.
 * The choice is on the clip's row: a new clip on the shot starts without it,
 * unless the shot is told in somebody's own words, where there is nothing
 * else to hear.
 * Switching it back puts the line where it was; nothing was changed to lose.
 *
 * KEPT, NEVER DELETED (invariant 6). Every clip uploaded to a shot is a row.
 * The newest that hasn't been taken off is the one in the film. "Take it
 * off" marks the row; the file stays.
 *
 * TWO WAYS A CLIP GETS ON A SHOT.
 *
 *   - A FILE UPLOADED TO THE SHOT. It is not read: no words are taken from
 *     it and it isn't charged as footage. It plays from its start.
 *   - A MOMENT FROM THE LIBRARY. Footage already read, picked on the shot's
 *     page from the moments whose words match the shot's. The row names the
 *     video and where in it the moment starts; the file is the video's own
 *     (its editing copy when it has one), so nothing is copied and nothing
 *     is charged again (invariant 5). It plays from the moment's start for
 *     the shot's length, and on past the moment's end if the shot is longer:
 *     the moment says where to come in.
 */
import { type MeFile, ME_SQL, readMe } from "./screen-me.ts";
import { readPages, type PageKept } from "./page-words.ts";
import { readKeptLight, type KeptLight } from "./film-light.ts";
import { parseQuiet } from "./clip-quiet.ts";
import { ANY, quoteWords, readCut, type KeptCut } from "./clip-words.ts";
import { clipsOfFind, type Find } from "./film-crew.ts";
import { lookOf, type ClipLook, type ComputedFilm, type FilmPlan, type SectionRule } from "./film-plan.ts";
import { pictureNeed, type BlockRef } from "./film-needs.ts";
import { readFace, type KeptFace } from "./face-lock.ts";
import { readStays, type ScreenStays } from "./screen-zoom.ts";
import type { KeptCutout } from "./film-cutout.ts";
import type { KeptPoint } from "./film-follow.ts";
import { ulid } from "./id.ts";

/**
 * The kinds of shot a file can be the picture of: you on camera, your
 * archive — and a shot of SOMETHING REAL THAT LIVES SOMEWHERE ELSE, whether
 * the plan called it found or the person asked Scout for it ("wanted").
 *
 * Such a shot is a link and a card until the file is here: nothing in this
 * codebase fetches it (invariant 9). When the person has the file —
 * downloaded from an archive that allows it, or licensed — they upload it to
 * the shot and it plays like any clip. The shot is still what it was: where
 * it has a credit (the plan's, or the find's) the credit stays on it, on the
 * picture or in the roll. Bringing the file is the person's say that it is
 * theirs to use; nothing here checks that, and the page says so.
 */
export const CLIP_KINDS: readonly string[] = ["you", "archive", "found", "wanted"];
/** The two of those that are somebody else's footage. */
export const CLIP_REAL: readonly string[] = ["found", "wanted"];
/** What the upload is called on each: the canvas's words for the first two, ours for the others. */
export const CLIP_ASK: Record<string, string> = { you: "Upload a take", archive: "Upload a clip", found: "Upload the file", wanted: "Upload the file" };

/**
 * A PHOTO IS A CLIP THAT DOESN'T MOVE. Uploaded to the same shots, kept in
 * the same rows, taken off the same way; what differs is how it plays. It
 * is the shot's picture as a still, with the camera a still gets (a slow
 * push in unless the shot says otherwise), exactly as a generated picture
 * plays — and it is not one: it carries no "Made with AI" label and the
 * rule about generated pictures over claims doesn't apply to it. It has no
 * sound of its own.
 *
 * SMALL, ON PURPOSE. The render sets a still into every frame it draws, so
 * a phone's twelve megapixels would be decoded thirty times a second. The
 * page makes a copy no more than `PHOTO_EDGE` across before it uploads, and
 * the route refuses anything over `PHOTO_MAX_BYTES` that got past that.
 */
export const PHOTO_MIMES: readonly string[] = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;
export const PHOTO_EDGE = 1920;
export const isPhotoMime = (mime: string): boolean => PHOTO_MIMES.includes(mime);
/** What the upload is called: the canvas's words. */
export const PHOTO_ASK = "Upload a photo";
export const isPhoto = (c: Pick<FilmClip, "mime">): boolean => c.mime.startsWith("image/");

/** The largest clip taken in one upload. A longer shot than this is footage to read, and goes in the library. */
export const CLIP_MAX_BYTES = 95 * 1024 * 1024;
/** What a clip can be. */
export const CLIP_MIMES: readonly string[] = ["video/mp4", "video/quicktime", "video/webm"];

export interface FilmClip {
  /** It is a recording of a screen, and this is where things happened on it (src/screen-zoom.ts). */
  screen?: ScreenStays; /** Them, filmed while they recorded that screen (src/screen-me.ts). */ me?: MeFile;
  id: string;
  ref: BlockRef;
  /** Where the file is kept. */
  key: string;
  mime: string;
  /** How long it runs from where it starts: the browser's word for an upload, the rest of the video for a moment. Used to show it; the render holds or trims by what the file really is. */
  durMs: number | null;
  at: number;
  /** Where in the file the shot starts playing. 0 for an upload. */
  fromMs: number;
  /** For a moment from the library: the video it is in, and what the page calls it ("Tuesday · 12:04"). */
  sourceId: string | null;
  note: string | null;
  /** Where in the file the shot it was taken from ends, for a shot found in an old film (src/film-reels.ts): the file goes on into the next one, and this clip doesn't. Null on everything else. */
  tillMs?: number | null;
  /** For a shot of an old film: where the picture is in that film's frame, left, top, right, bottom as parts of it (src/film-reels.ts, `box`), so it can fill the film's (src/film-player.ts, `reelView`). */
  box?: [number, number, number, number] | null;
  /** Which of the clips under its line this is, from 0, where the line has several (decision 99). */
  cut?: number;
  /** How it is shown: where on a black screen, how fast, and what is in its corner (decision 101). */
  look?: ClipLook;
  /** Where its sound goes quiet, in seconds into the file (src/clip-quiet.ts). Absent until somebody's browser has measured it; empty when it never does. */
  quiet?: Array<[number, number]>;
  /** It is heard from its first word to its last (src/clip-words.ts): `fromMs` and `look.stop` are then where the words are, and this is what was told and when that was worked out. */
  words?: { at: number; toldMs: number; toldStop: number | null; mid: boolean; /** When each word starts, in seconds into its file. */ heard?: Array<number | null>; /** Somebody has given the shot a length since: it goes out where they said. */ hand?: true; /** Nobody has found them yet: about where they should be (src/film-again.ts). */ guess?: true };
  /** It starts on the best moment of their face, and this is where it was told to (src/face-best.ts). */
  picked?: { toldMs: number };
  /** What its words were last looked for with (`cutKey`). */
  lookedFor?: string;
  /** The words of its line weren't found in it, so it plays as it was told. */
  unheard?: true;
  /** How bright and how coloured the part that plays is, once measured (src/film-light.ts). */
  light?: KeptLight;
  /** Where the face is in the part of it that plays, once it has been looked for (src/film-faces.ts). */
  face?: KeptFace;
  /** Where things pointed at in its file are (src/film-follow.ts), in a film that points at any. */
  points?: KeptPoint[];
  /** What has been cut out of its file (src/film-cutout.ts), in a film that asks for any. */
  cutouts?: KeptCutout[];
  /** Words looked for on it, for a photo of a page, and where they are (src/page-words.ts). */
  pages?: PageKept[];
  /** The part of a photo that is shown (src/photo-frame.ts), once it has been chosen: its copy, or none where the photo is shown as it is. */
  framed?: { copy: string | null; box: [number, number, number, number] | null; hand: boolean };
  /** Its own sound is the shot's sound ("Use its own sound"). */
  ownSound: boolean;
  /** For a still copied from a stock library (src/stock-nasa.ts): who it is credited to, where it was copied from, and the terms it is used under. Null on everything the person brought. */
  stock?: { credit: string; url: string; licence: string } | null;
}

/**
 * An old film's own edge, left out as well. Where its picture is was measured
 * in the dark round it (container/shots.mjs), and a scan has a bright line of
 * its own down the side of the picture, yellow or green, that isn't dark: it
 * stood at the right of nineteen shots of one film (30 Dec 2026). A film was
 * shown with its edges behind the frame of the screen; so is this.
 */
export const FILM_EDGE = 0.025;
export const insideEdge = ([l, t, r, b]: [number, number, number, number]): [number, number, number, number] => { const w = (r - l) * FILM_EDGE, h = (b - t) * FILM_EDGE, n = (v: number): number => Math.round(v * 10000) / 10000; return [n(l + w), n(t + h), n(r - w), n(b - h)]; };

/** A picture box as kept: four parts of the frame, left before right and top before bottom. Anything else is the whole frame. */
export function readBox(v: string | null | undefined): [number, number, number, number] {
  try {
    const b = JSON.parse(v ?? "null") as unknown;
    if (Array.isArray(b) && b.length === 4 && b.every((k) => typeof k === "number" && k >= 0 && k <= 1) && b[0] < b[2] && b[1] < b[3]) return b as [number, number, number, number];
  } catch {
    /* Not a box: the whole frame. */
  }
  return [0, 0, 1, 1];
}

/** The clips under one line that has several, in the script's order: the newest file for each that is in. Null when the shot has one clip, or a file put on it since. */
export function cutsOn(clips: FilmClip[], ref: BlockRef, find: Find | null | undefined): FilmClip[] | null {
  const all = find?.then ? clipsOfFind(find) : null, last = clipOf(clips, ref);
  if (!all || !last || last.cut === undefined) return null;
  const here = clips.filter((c) => c.ref.section === ref.section && c.ref.i === ref.i);
  return all.flatMap((f, k) => here.filter((c) => c.cut === k && c.stock?.url === f.url).slice(-1));
}

/** The words of a clip's quote that it starts after or stops before, by where each was found in its sound; null where it plays them all, or nobody has found them. */
export function lostWords(c: FilmClip, text: string, durS: number): string | null {
  const heard = c.words?.heard, all = quoteWords(text);
  if (!heard || c.words!.guess || heard.length !== all.length) return null;
  const from = c.fromMs / 1000, till = from + (c.look?.stop ?? durS), out = all.filter((w, k) => w !== ANY && heard[k] !== null && (heard[k]! > till - 0.05 || heard[k]! < from - 0.15));
  return out.length ? out.join(" ") : null;
}

/** How the script says a clip is shown now: by the link it came by, or as it was put on where it came by none. */
export const toldLook = (c: FilmClip, find: Find | null | undefined): ClipLook | null | undefined => { const by = find?.yours && c.stock ? clipsOfFind(find)[c.cut ?? 0] : null; return by && by.url === c.stock!.url ? by.look : c.look; };
/** Whether the clips under a line are all on at once (decision 119). */
export const allBeside = (on: readonly FilmClip[], find: Find | null | undefined): boolean => on.length > 1 && on.every((c) => Boolean(toldLook(c, find)?.beside) && !c.look?.place && !c.look?.cover && !c.look?.freeze);

/** Whether a clip is marked for Face Lock (decision 114): by the link it came by, which is what the script says, or on the clip itself where it came by none. One that is stopped, or in one part of the screen, isn't. */
export function faceMarked(c: FilmClip, find: Find | null | undefined): boolean {
  const look = toldLook(c, find);
  return Boolean(look?.face) && !look?.freeze && !look?.place && !c.look?.freeze && !c.look?.place;
}

/** Which of the best moments of their face a clip is to start on, from 1, or null: it isn't asked for, or can't be (one that is heard starts on its words). */
export function bestAsked(c: FilmClip, find: Find | null | undefined): number | null {
  const look = toldLook(c, find);
  return look?.best && !look.freeze && !c.look?.freeze && !c.ownSound && !isPhoto(c) ? look.best : null;
}
/** Where a clip was told to start, whatever has been found in it since. */
export const toldStartMs = (c: Pick<FilmClip, "words" | "picked" | "fromMs">): number => c.words?.toldMs ?? c.picked?.toldMs ?? c.fromMs;
/** Every clip that asks for it started on the best moment of its face, where one has been found. */
export function ontoBest(clips: FilmClip[], finds: readonly Find[]): FilmClip[] {
  return clips.map((c) => {
    const n = c.face?.picks?.length ? bestAsked(c, finds.filter((f) => f.ref.section === c.ref.section && f.ref.i === c.ref.i).at(-1)) : null;
    if (!n || c.words) return c;
    return { ...c, fromMs: Math.round(c.face!.picks![Math.min(n, c.face!.picks!.length) - 1].s * 1000), picked: { toldMs: c.fromMs } };
  });
}

/** A clip as it is heard: from its first word to its last, where they have been found for the start and length it has now. */
export function onWords(cut: KeptCut | null, c: FilmClip): FilmClip {
  if (!cut || !c.ownSound) return c;
  c = { ...c, lookedFor: cut.key };
  if (cut.from !== c.fromMs || cut.stop !== (c.look?.stop ?? null)) return c;
  if (cut.unheard) return { ...c, unheard: true };
  /* Told to be exactly there: the times stand, and the words are only for what lands on one of them. */
  if (c.look?.exact) return cut.heard ? { ...c, words: { at: cut.at, toldMs: c.fromMs, toldStop: c.look.stop ?? null, mid: true, heard: cut.heard } } : c;
  const from = cut.in ?? c.fromMs / 1000, told = c.look?.stop ? c.fromMs / 1000 + c.look.stop : null, out = cut.out ?? told;
  const moved = from - c.fromMs / 1000, { stop: _stop, bleep, ...look } = c.look ?? {};
  /* A bleep is told from where the clip comes in: it stays on its word. */
  const beeps = bleep?.map(([a, b]): [number, number] => [Math.max(0, ms(a - moved)), Math.max(0, ms(b - moved))]).filter(([a, b]) => b > a);
  return { ...c, fromMs: Math.round(from * 1000), look: { ...look, ...(out !== null && out > from ? { stop: ms(out - from) } : {}), ...(beeps?.length ? { bleep: beeps } : {}) }, words: { at: cut.at, toldMs: c.fromMs, toldStop: c.look?.stop ?? null, mid: Boolean(cut.mid), ...(cut.heard ? { heard: cut.heard } : {}) } };
}
const ms = (n: number): number => Math.round(n * 1000) / 1000;

/** Where a clip's words are in its file, kept. */
export async function setWordCut(db: D1Database, projectId: string, id: string, cut: KeptCut): Promise<boolean> {
  return Number((await db.prepare("UPDATE film_clips SET word_cut = ? WHERE id = ? AND project_id = ?").bind(JSON.stringify(cut), id, projectId).run()).meta?.changes ?? 0) > 0;
}

/** Where the face in a clip is, kept. */
export async function setClipFaceTrack(db: D1Database, projectId: string, id: string, face: KeptFace): Promise<boolean> {
  return Number((await db.prepare("UPDATE film_clips SET face = ? WHERE id = ? AND project_id = ?").bind(JSON.stringify(face), id, projectId).run()).meta?.changes ?? 0) > 0;
}

/** Every clip still on a shot, oldest first: the last of a shot's is the one in the film. */
export async function filmClips(db: D1Database, projectId: string): Promise<FilmClip[]> {
  const { results } = await db
    .prepare(`SELECT c.id, c.section, c.block, c.r2_key, c.mime, c.dur_ms, c.created_at, c.source_id, c.start_ms, c.note, c.own_sound, c.credit, c.from_url, c.licence, c.reel_id, c.cut, c.crop, c.look, c.quiet, c.word_cut, c.face, c.light, (SELECT s.screen FROM sources s WHERE s.id = c.source_id) AS screen, ${ME_SQL} AS me, r.box AS box, p.r2_key AS seen, p.copy_key AS copy, p.box AS part, p.hand AS hand, (SELECT json_group_array(json_object('say', w.say, 'hand', w.hand, 'w', w.w, 'h', w.h, 'lines', w.lines)) FROM (SELECT * FROM page_words x WHERE x.project_id = c.project_id AND x.r2_key = c.r2_key ORDER BY x.created_at) w) AS pages FROM film_clips c LEFT JOIN photo_frames p ON p.project_id = c.project_id AND p.r2_key = c.r2_key LEFT JOIN film_reels r ON r.id = c.reel_id WHERE c.project_id = ? AND c.off = 0 ORDER BY c.created_at, c.rowid`)
    .bind(projectId)
    .all<{ id: string; section: string; block: number; r2_key: string; mime: string; dur_ms: number | null; created_at: number; source_id: string | null; start_ms: number | null; note: string | null; own_sound: number | null; credit: string | null; from_url: string | null; licence: string | null; reel_id: string | null; box: string | null; cut: number | null; crop: string | null; look: string | null; quiet: string | null; word_cut: string | null; face: string | null; light: string | null; screen: string | null; me: string | null; seen: string | null; copy: string | null; part: string | null; hand: number | null; pages: string | null }>();
  return (results ?? []).map((r) => onWords(readCut(r.word_cut), { id: r.id, ref: { section: r.section, i: r.block }, key: r.r2_key, mime: r.mime, durMs: r.dur_ms, at: r.created_at, fromMs: r.start_ms ?? 0, sourceId: r.source_id ?? null, ...(r.screen ? { screen: readStays(r.screen) } : {}), ...(r.me ? { me: readMe(r.me) } : {}), note: r.note ?? null, ownSound: !!r.own_sound, tillMs: r.reel_id && r.dur_ms && r.dur_ms > (r.start_ms ?? 0) ? r.dur_ms : null, ...(r.reel_id ? { box: insideEdge(readBox(r.box)) } : r.crop ? { box: readBox(r.crop) } : {}), ...(r.cut !== null && r.cut !== undefined ? { cut: r.cut } : {}), ...(r.look ? { look: lookOf(JSON.parse(r.look)) ?? {} } : {}), ...(r.quiet ? { quiet: parseQuiet(r.quiet) ?? [] } : {}), ...(readFace(r.face) ? { face: readFace(r.face)! } : {}), ...(r.pages && r.pages !== "[]" ? { pages: readPages(r.pages) } : {}), ...(r.seen ? { framed: { copy: r.copy, box: r.part ? readBox(r.part) : null, hand: !!r.hand } } : {}), ...(readKeptLight(r.light) ? { light: readKeptLight(r.light)! } : {}), stock: r.credit && r.from_url ? { credit: r.credit, url: r.from_url, licence: r.licence ?? "" } : null }));
}

/** A clip, put on a shot: the file is already stored when this is written, so a row never points at nothing. */
export async function addFilmClip(
  db: D1Database,
  c: { projectId: string; ref: BlockRef; key: string; mime: string; durMs: number | null; from?: { sourceId: string; startMs: number; note: string }; stock?: { credit: string; url: string; licence: string; note: string }; /** Where in the file the shot starts, for a file that isn't a moment of the library (src/home-fetch.ts: the stretch begins before the words). */ startMs?: number; /** Which of the clips under its line this is, and the part of its frame to show (decision 99). */ cut?: number; crop?: [number, number, number, number]; look?: ClipLook; /** The old film it is a shot of (src/film-reels.ts). `durMs` is then where in the file that shot ends. */ reelId?: string },
  now = Date.now(),
): Promise<string> {
  const id = ulid(now);
  await db
    .prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, source_id, start_ms, note, credit, from_url, licence, reel_id, cut, crop, look) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, c.projectId, c.ref.section, c.ref.i, c.key, c.mime, c.durMs, now, c.from?.sourceId ?? null, Math.max(0, Math.round(c.from?.startMs ?? c.startMs ?? 0)), c.from?.note ?? c.stock?.note ?? null, c.stock?.credit ?? null, c.stock?.url ?? null, c.stock?.licence ?? null, c.reelId ?? null, c.cut ?? null, c.crop ? JSON.stringify(c.crop) : null, c.look ? JSON.stringify(c.look) : null)
    .run();
  return id;
}

/** Where a clip's sound goes quiet, as measured. Once: a file doesn't change. True when it was written. */
export async function setQuiet(db: D1Database, projectId: string, id: string, quiet: Array<[number, number]>): Promise<boolean> {
  const r = await db.prepare("UPDATE film_clips SET quiet = ? WHERE id = ? AND project_id = ? AND quiet IS NULL").bind(JSON.stringify(quiet), id, projectId).run();
  return Number(r.meta?.changes ?? 0) > 0;
}

/** The clips heard in their own sound that nobody has measured yet, a few at a time: what a page asks its browser to listen to. */
export const toListen = (film: ComputedFilm, clips: FilmClip[], most = 6): FilmClip[] =>
  film.sections.flatMap((s) => s.blocks.flatMap((b, i) => (b.sound.mode === "sync" ? [clipOf(clips, { section: s.id, i })] : [])).filter((c): c is FilmClip => Boolean(c && c.ownSound && !c.quiet && !isPhoto(c)))).slice(0, most);

// ── a moment from the library ───────────────────────────────────────────

/** How many of the library's moments are looked through for a shot, newest first. */
export const CLIP_POOL = 600;

/** A moment as the shot's page lists it. */
export interface ClipMoment {
  id: string;
  source_id: string;
  source_title: string;
  start_ms: number;
  end_ms: number;
  quote: string;
  /** When it was laid down. Absent on a moment built by hand in a test; such a moment is never new. */
  created_at?: number;
}

/* Words that say nothing about what a shot is of. */
const SMALL = new Set("the and that this with from have has had was were are for not but you your they them their his her its our out into over under about what when where which who why how then than there here just like very been being will would could should can did does doing done all any some more most much many one two too also only even still said says say get got going goes went come came make made take took know think thing things way really".split(" "));
export const wordsOf = (t: string): string[] => (t.toLowerCase().match(/[a-z0-9']+/g) ?? []).filter((w) => w.length > 2 && !SMALL.has(w));

/**
 * THE MOMENTS TO OFFER FOR A SHOT, best first, at most `limit`.
 *
 * Counting words, not asking a model (deterministic first): a moment is
 * offered for how many of the shot's own words it says. With `q`, what the
 * person typed is what is looked for, in the moment's words and its video's
 * title, and the shot's words only break ties. A moment that shares nothing
 * isn't offered; when nothing shares anything the list is empty and the page
 * says so, rather than showing six moments that have nothing to do with it.
 * Ties go to the earlier video, then the earlier moment, so the list is the
 * same every time it is asked for.
 */
export function matchMoments(moments: ClipMoment[], shotText: string, q = "", limit = 6, min = 1): ClipMoment[] {
  const want = new Set(wordsOf(shotText));
  const asked = wordsOf(q);
  const scored = moments.map((m) => {
    const said = new Set(wordsOf(m.quote));
    const titled = new Set(wordsOf(m.source_title));
    const shot = [...want].filter((w) => said.has(w)).length;
    const hit = asked.filter((w) => said.has(w) || titled.has(w)).length;
    return { m, shot, hit };
  });
  return scored
    .filter((x) => (asked.length ? x.hit > 0 : x.shot >= Math.max(1, min)))
    .sort((a, b) => b.hit - a.hit || b.shot - a.shot || a.m.source_title.localeCompare(b.m.source_title) || a.m.start_ms - b.m.start_ms || a.m.id.localeCompare(b.m.id))
    .slice(0, limit)
    .map((x) => x.m);
}

/**
 * WHAT THE LIBRARY ALREADY HAS FOR THE FILM'S EMPTY SHOTS — the first piece
 * of the collector: footage keeps arriving, and each time the film is
 * opened its open shots are looked at against everything read so far.
 *
 * A shot is looked at when a clip could be its picture, it has none, and
 * the film is still asking for one. It has a fit when a moment says at
 * least `FIT_WORDS` of the shot's own words: one shared word offers a
 * moment on the shot's page, where the person went looking, but it isn't
 * enough to tell them unasked. The best moment for each such shot, keyed
 * "section:index". Counted, never scored for the person (invariant 3).
 */
export const FIT_WORDS = 2;

/**
 * "NOT THIS": a fit the person looked at and said is wrong. A shared word
 * or a near meaning is a guess, and a wrong guess left at the top of To do
 * every day teaches a person to stop reading the list. So one press says a
 * moment isn't a shot's, and it isn't offered for that shot again — for
 * that shot only: the same moment can still fit another. Kept as rows,
 * never deleted, keyed by the shot's place ("section:index").
 */
export type Refused = ReadonlyMap<string, ReadonlySet<string>>;
export async function fitRefusals(db: D1Database, projectId: string): Promise<Map<string, Set<string>>> {
  const { results } = await db.prepare("SELECT shot, clip_id FROM film_fit_no WHERE project_id = ?").bind(projectId).all<{ shot: string; clip_id: string }>();
  const out = new Map<string, Set<string>>();
  for (const r of results ?? []) (out.get(r.shot) ?? out.set(r.shot, new Set()).get(r.shot)!).add(r.clip_id);
  return out;
}
export async function refuseFit(db: D1Database, projectId: string, shot: string, clipId: string, now = Date.now()): Promise<void> {
  await db.prepare("INSERT OR IGNORE INTO film_fit_no (project_id, shot, clip_id, at) VALUES (?, ?, ?, ?)").bind(projectId, shot, clipId, now).run();
}
/**
 * MORE THAN ONE: a shot is offered up to `FIT_CHOICES` moments, best first.
 * One guess is a yes or a no; two or three is a choice, and the second-best
 * by a count of words is often the one a person would pick by eye.
 */
export const FIT_CHOICES = 3;
export function footageChoices(film: ComputedFilm, clips: FilmClip[], moments: ClipMoment[], refused: Refused = new Map(), n = FIT_CHOICES): Map<string, ClipMoment[]> {
  const out = new Map<string, ClipMoment[]>();
  if (!moments.length) return out;
  for (const s of film.sections)
    s.blocks.forEach((b, i) => {
      if (!CLIP_KINDS.includes(b.picture.kind) || pictureNeed(b) !== "empty") return;
      if (clipOf(clips, { section: s.id, i })) return;
      /* A moment the person said isn't this shot's is not offered for it again; the next best is. */
      const no = refused.get(`${s.id}:${i}`);
      const best = matchMoments(no ? moments.filter((m) => !no.has(m.id)) : moments, `${b.picture.what} ${b.sound.text ?? ""}`, "", n, FIT_WORDS);
      if (best.length) out.set(`${s.id}:${i}`, best);
    });
  return out;
}
/** The best moment for each shot: the first of its choices. */
export function firstOf(choices: ReadonlyMap<string, ClipMoment[]>): Map<string, ClipMoment> {
  const out = new Map<string, ClipMoment>();
  for (const [at, list] of choices) if (list[0]) out.set(at, list[0]);
  return out;
}
export function footageFits(film: ComputedFilm, clips: FilmClip[], moments: ClipMoment[], refused: Refused = new Map()): Map<string, ClipMoment> {
  return firstOf(footageChoices(film, clips, moments, refused, 1));
}

/**
 * WHICH FITS ARE NEW: the ones whose moment was laid down after `since` —
 * the last time this film's To do was opened, or when the film was made if
 * it never has been. So a film says "footage arrived that fits" about
 * footage the person hasn't been shown against it yet, and says it once.
 */
export function newFits(fits: ReadonlyMap<string, ClipMoment>, since: number): Set<string> {
  const out = new Set<string>();
  for (const [at, m] of fits) if ((m.created_at ?? 0) > since) out.add(at);
  return out;
}

/** When the film's To do was last opened, or null if it never has been. */
export async function fitsSeenAt(db: D1Database, projectId: string): Promise<number | null> {
  const row = await db.prepare("SELECT at FROM film_fits_seen WHERE project_id = ?").bind(projectId).first<{ at: number }>();
  return row ? Number(row.at) : null;
}

/** To do has been opened: what arrives after this is new. Only ever moved forward. */
export async function markFitsSeen(db: D1Database, projectId: string, now = Date.now()): Promise<void> {
  await db
    .prepare("INSERT INTO film_fits_seen (project_id, at) VALUES (?, ?) ON CONFLICT(project_id) DO UPDATE SET at = MAX(at, excluded.at)")
    .bind(projectId, now)
    .run();
}

/** Whether any footage of the person's has been laid down since `since`: one cheap question, so a film page doesn't read the library when nothing has arrived. */
export async function footageSince(db: D1Database, userId: string, since: number): Promise<boolean> {
  const row = await db.prepare("SELECT 1 AS one FROM v2_clips WHERE user_id = ? AND created_at > ? AND deleted_at IS NULL LIMIT 1").bind(userId, since).first<{ one: number }>();
  return !!row;
}

/** What a film says when footage that arrived fits its empty shots: counted in shots. */
export const arrivedSays = (n: number): string => `New footage fits ${n} empty ${n === 1 ? "shot" : "shots"}.`;

/** Minutes and seconds into a video: "12:04". */
export const clipWhen = (ms: number): string => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/** Take a shot's clips off it: every one still on, so an older one doesn't come back in its place. Answers how many. */
export async function dropFilmClips(db: D1Database, projectId: string, ref: BlockRef): Promise<number> {
  const out = await db.prepare("UPDATE film_clips SET off = 1 WHERE project_id = ? AND section = ? AND block = ? AND off = 0").bind(projectId, ref.section, ref.i).run();
  return Number(out.meta?.changes ?? 0);
}

/** Say whose sound the shot's clip in the film has: its own, or the film's. Answers whether there was a clip to say it of. */
export async function setClipSound(db: D1Database, projectId: string, ref: BlockRef, own: boolean): Promise<boolean> {
  const clip = clipOf(await filmClips(db, projectId), ref);
  /* A photo has no sound to use. */
  if (!clip || isPhoto(clip)) return false;
  await db.prepare("UPDATE film_clips SET own_sound = ? WHERE id = ? AND project_id = ?").bind(own ? 1 : 0, clip.id, projectId).run();
  return true;
}

/**
 * WHERE IN THE CLIP THE SHOT STARTS. A clip plays from its start unless the
 * person says otherwise; a moment picked from the library starts where the
 * moment does. Either can be moved: what is typed is seconds ("83", "83.5")
 * or minutes and seconds ("1:23"), read here and nowhere else. Null for
 * anything that isn't a time.
 */
export function clipStartMs(text: string): number | null {
  const t = text.trim();
  const m = /^(?:(\d{1,3}):)?(\d{1,5})(?:[.,](\d))?$/.exec(t);
  if (!m) return null;
  const mins = m[1] ? Number(m[1]) : 0, secs = Number(m[2]);
  if (m[1] && secs > 59) return null;
  return (mins * 60 + secs) * 1000 + (m[3] ? Number(m[3]) * 100 : 0);
}

/** A start as the box shows it, and as `clipStartMs` reads it back: "0:03", or "0:03.5" when it isn't on the second. */
export const clipStartText = (ms: number): string => {
  const tenths = Math.round(ms / 100), t = tenths % 10, s = Math.floor(tenths / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}${t ? `.${t}` : ""}`;
};

/**
 * WHERE THE CLIP STOPS. A clip has no out-point of its own: it plays for as
 * long as its shot runs, so choosing where it stops is choosing the shot's
 * length. Given where the clip starts and the moment picked to end on, this
 * is that length in whole seconds (a shot is whole seconds long), inside
 * what a shot can be. Null when the end isn't at least a second after the
 * start: that isn't an end, it is a slip of the hand.
 */
export function clipEndSecs(fromMs: number, endMs: number, durMs: number | null = null, min = 2, max = 120): number | null {
  if (!Number.isFinite(fromMs) || !Number.isFinite(endMs)) return null;
  const end = durMs && durMs > 0 ? Math.min(endMs, durMs) : endMs;
  if (end - fromMs < 1000) return null;
  return Math.max(min, Math.min(max, Math.round((end - fromMs) / 1000)));
}
/** The clip is over before its shot is: by more than half a second, when its length is known. */
export const clipRunsOut = (fromMs: number, shotS: number, durMs: number | null): boolean => !!durMs && durMs > 0 && fromMs + shotS * 1000 > durMs + 500;
/** Where a clip stops, as the page shows it: its start and the shot's length. */
export const clipEndText = (fromMs: number, shotS: number): string => clipStartText(fromMs + shotS * 1000);

/**
 * Set where the shot's clip starts. Kept inside the clip when its length is
 * known: at least half a second of it is left to play. Answers the start it
 * was given, or null when there is no video clip on the shot to say it of.
 */
export async function setClipStart(db: D1Database, projectId: string, ref: BlockRef, startMs: number): Promise<number | null> {
  const clip = clipOf(await filmClips(db, projectId), ref);
  if (!clip || isPhoto(clip) || !Number.isFinite(startMs)) return null;
  const top = clip.durMs && clip.durMs > 500 ? clip.durMs - 500 : Number.MAX_SAFE_INTEGER;
  const at = Math.max(0, Math.min(top, Math.round(startMs)));
  /* Cut on its words: the start is theirs now, and it still stops after the last one. The box shows a tenth, so the same tenth back is no change. */
  if (clip.words && clipStartText(at) === clipStartText(clip.fromMs)) return clip.fromMs;
  if (clip.words) await db.prepare("UPDATE film_clips SET word_cut = json_set(word_cut, '$.in', ?) WHERE id = ? AND project_id = ?").bind(at / 1000, clip.id, projectId).run();
  else await db.prepare("UPDATE film_clips SET start_ms = ? WHERE id = ? AND project_id = ?").bind(at, clip.id, projectId).run();
  return at;
}

/** The clip in the film on a shot: its newest. */
export function clipOf(clips: FilmClip[], ref: BlockRef): FilmClip | null {
  let out: FilmClip | null = null;
  for (const c of clips) if (c.ref.section === ref.section && c.ref.i === ref.i) out = c;
  return out;
}

/**
 * The stills on a shot, oldest first: every photo put on it and not taken
 * off, the newest `most` of them. Held, the shot shows the last; told as a
 * montage it cuts through all of them in this order (src/film-montage.ts).
 */
export function stillsOn(clips: FilmClip[], ref: BlockRef, most = 8): FilmClip[] {
  return clips.filter((c) => c.ref.section === ref.section && c.ref.i === ref.i && isPhoto(c)).slice(-most);
}

/**
 * Every file on a shot, pictures and videos, oldest first, the newest
 * `most`: what a montage cuts through since 18 Dec, when a video became a
 * cut a montage can have. Held, the shot still shows only its newest.
 */
export function piecesOn(clips: FilmClip[], ref: BlockRef, most = 8): FilmClip[] {
  return clips.filter((c) => c.ref.section === ref.section && c.ref.i === ref.i).slice(-most);
}

/**
 * Move one still a place earlier or later among the shot's stills. The order
 * is the order they were put on, so the stills trade the times they were put
 * on: the same times, handed out in the new order (made a millisecond apart
 * where two were the same). Nothing else on the shot moves. Answers whether
 * anything changed: the first can't go earlier, nor the last later.
 */
export async function moveStill(db: D1Database, projectId: string, ref: BlockRef, clipId: string, to: "earlier" | "later"): Promise<boolean> {
  /* Pictures and videos alike: the order is the montage's, and a video is one of its cuts. */
  const stills = (await filmClips(db, projectId)).filter((c) => c.ref.section === ref.section && c.ref.i === ref.i);
  const at = stills.findIndex((c) => c.id === clipId), swap = to === "earlier" ? at - 1 : at + 1;
  if (at < 0 || swap < 0 || swap >= stills.length) return false;
  const times = stills.map((c) => c.at);
  for (let k = 1; k < times.length; k++) if (times[k] <= times[k - 1]) times[k] = times[k - 1] + 1;
  const order = stills.map((c) => c.id);
  [order[at], order[swap]] = [order[swap], order[at]];
  await db.batch(order.map((id, k) => db.prepare("UPDATE film_clips SET created_at = ? WHERE project_id = ? AND id = ?").bind(times[k], projectId, id)));
  return true;
}

/** Take one file off a shot, by its row: the others stay where they are. Answers whether there was one. */
export async function dropFilmClip(db: D1Database, projectId: string, ref: BlockRef, clipId: string): Promise<boolean> {
  const out = await db.prepare("UPDATE film_clips SET off = 1 WHERE project_id = ? AND section = ? AND block = ? AND id = ? AND off = 0").bind(projectId, ref.section, ref.i, clipId).run();
  return Number(out.meta?.changes ?? 0) > 0;
}

/**
 * Which of a scene's shots have a photo of the person's own as their
 * picture: the newest file on the shot is an image, and the shot is of a
 * kind a file of theirs fills. The same test the player makes before it
 * shows one (src/film-player.ts).
 */
export function photoOn(clips: FilmClip[], s: { id: string; blocks: Array<{ picture: { kind: string } }> }): ((i: number) => boolean) & { stills: (i: number) => number } {
  const has = (i: number) => {
    const b = s.blocks[i];
    const c = b && CLIP_KINDS.includes(b.picture.kind) ? clipOf(clips, { section: s.id, i }) : null;
    return !!c && isPhoto(c);
  };
  /* And how many files it has, pictures and videos, for the way that cuts through them (src/film-pitch.ts). */
  const any = (i: number) => {
    const b = s.blocks[i];
    return Boolean(b && CLIP_KINDS.includes(b.picture.kind) && clipOf(clips, { section: s.id, i }));
  };
  return Object.assign(has, { stills: (i: number) => (any(i) ? piecesOn(clips, { section: s.id, i }).length : 0) });
}

/** Where the page reads a clip from: the media route, which checks whose it is. */
export const clipSrc = (c: FilmClip): string => `/media/${c.framed?.copy ?? c.key}`;
/** The whole of a photo, whatever part of it is shown. */
export const wholeSrc = (c: FilmClip): string => `/media/${c.key}`;

/**
 * A SHOT WITH A CLIP HAS ITS PICTURE. Said as a rule, the way a drawing
 * Sketch finished is (src/film-drawings.ts, `drawingRules`), so everything
 * that asks what the film needs — the To do list, Fill, the milestones, the
 * check before it goes out — reads the shot as filled without knowing what
 * a clip is. Only on a shot that is still one a clip can fill: `film` is
 * the film as it stands without clips, so a shot since turned into a drawing
 * isn't called filled by a clip it no longer shows.
 */
export function clipRules(film: ComputedFilm, clips: FilmClip[]): SectionRule[] {
  const out = new Map<string, SectionRule>();
  for (const c of clips) {
    const b = film.sections.find((s) => s.id === c.ref.section)?.blocks[c.ref.i];
    if (!b || !CLIP_KINDS.includes(b.picture.kind)) continue;
    out.set(`${c.ref.section}:${c.ref.i}`, { id: `clip:${c.id}`, on: true, kind: "picture", section: c.ref.section, block: c.ref.i, status: "have", at: c.at });
  }
  return [...out.values()];
}

/** The shots whose sound is their clip's own, as "section:index": the clip in the film says so, and the shot is still one a clip can fill. */
export function clipSoundAt(plan: FilmPlan, clips: FilmClip[]): Set<string> {
  const out = new Set<string>();
  for (const s of plan.sections)
    s.blocks.forEach((b, i) => {
      const c = CLIP_KINDS.includes(b.picture.kind) ? clipOf(clips, { section: s.id, i }) : null;
      if (c?.ownSound && !isPhoto(c)) out.add(`${s.id}:${i}`);
    });
  return out;
}

/** A shot heard on its words is on for as long as they take, in whole seconds as every shot is planned; what is over is taken off as it is timed (src/film-pace.ts, `exactIn`). Not one somebody has given a length since. */
const asLong = (c: FilmClip | null): { dur?: number } => (c?.words && !c.words.hand && c.look?.stop ? { dur: Math.max(1, Math.ceil(c.look.stop - 0.05)) } : {});

/**
 * THE PLAN, WITH THOSE SHOTS HEARD IN THEIR CLIP'S OWN SOUND. Such a shot
 * is "sync" — sound that comes with its picture — and has it. So everything
 * that asks about the film's voice (what is left to record, how much of it
 * is recorded, the booth) leaves the shot alone, and a re-fit keeps its
 * length, without any of them knowing what a clip is. The line's words go
 * with the line: the words heard are the clip's, and nobody has read them.
 * Worked out each time from the clips (invariant 1), so taking the clip off
 * or switching its sound back is the plan as it was.
 */
export function withClipSound(plan: FilmPlan, clips: FilmClip[]): FilmPlan {
  const at = clipSoundAt(plan, clips);
  if (!at.size) return plan;
  return {
    ...plan,
    sections: plan.sections.map((s) => ({
      ...s,
      blocks: s.blocks.map((b, i) => (at.has(`${s.id}:${i}`) ? { ...b, ...asLong(clipOf(clips, { section: s.id, i })), sound: { mode: "sync" as const, text: "", status: "have" as const, ...(b.sound.text.trim() ? { under: b.sound.text, ...(b.sound.mode === "sync" ? { said: b.sound.text } : {}) } : {}) } } : b)),
    })),
  };
}
