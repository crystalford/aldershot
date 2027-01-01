/**
 * A PICTURE FROM NASA'S LIBRARY, ON A FILM'S SHOT.
 *
 * Invariant 8's order for pictures is own footage, the person's documents,
 * the open world, then generated. Until now a film made from a script could
 * reach the first two by upload and the last by a maker, and nothing in
 * between: "the open world" was Scout's links to video that plays where it
 * lives. 12-DEFERRED's first section lists the stock sources to build
 * first, "they need no agreements"; of those, NASA's Image and Video
 * Library is the one that needs no key (docs/labs/SOURCES.md).
 *
 * WHAT IT DOES. The shot's page searches the library for stills by words,
 * shows what came back with whose it is, and "Use this picture" copies the
 * still into the film's storage and puts it on the shot as a photo, with
 * its credit, where it came from and the terms it is used under written on
 * the same row (SOURCES.md: "every stored asset carries licence, source URL
 * and attribution string next to its file"). From there it is a photo like
 * one the person uploaded: the camera moves on it, it renders, and it can
 * be taken off. The credit goes where the film's credits go.
 *
 * WHY THIS MAY BE COPIED WHERE A FIND MAY NOT (invariant 9). NASA's media
 * guidelines (nasa.gov/nasa-brand-center/images-and-media, read 11 Dec
 * 2026): its images are generally not subject to copyright in the United
 * States and may be used in published works when NASA is acknowledged as
 * the source and nothing implies it endorses anything. Three limits on
 * that, and what is done about each:
 *
 *   - Some items are somebody else's, published with permission and marked
 *     with the holder's name. An item whose own text says "©" or
 *     "copyright" is left out of the results, and refused if asked for by
 *     id. That is a filter on words, and it is the only check there is.
 *   - A picture of an identifiable person can need that person's
 *     permission in a commercial work. Nothing here can see who is in a
 *     picture; the page says so beside the results.
 *   - The logos are protected. Nothing here uses them.
 *
 * VIDEO, SINCE 11 DEC 2026. This used to say "Stills only. The library's
 * video is the same terms and a different job: a file to read, cut and
 * trim, which is footage and comes in the front door." The counter-argument
 * that changed it: a file uploaded to a shot is already not read
 * (src/film-clips.ts: "it is a picture that moves"), plays from a start the
 * person can move, and is capped at a size one request can carry. A clip
 * from this library copied to a shot is the same thing done without the
 * person downloading it and uploading it again. So "Use this clip" copies
 * the largest MP4 the library keeps for the item that a shot's clip may be
 * (`CLIP_MAX_BYTES`), and it is a clip like one the person brought, with
 * its credit, source and terms on its row. A broadcast an hour long has no
 * copy that small; the page says so, and that one is still footage for the
 * front door. Nothing is read from it either way.
 *
 * NOTHING HERE IS A MODEL. The search is the library's own, by the words
 * typed. Every address fetched is built here or checked to be on one of the
 * library's two hosts before it is asked for, and every call has a
 * deadline.
 */

import { CLIP_MAX_BYTES, PHOTO_EDGE, PHOTO_MAX_BYTES } from "./film-clips.ts";

export const NASA_API = "images-api.nasa.gov";
export const NASA_FILES = "images-assets.nasa.gov";
/** What a row says the picture is used under, and where that is written. */
export const NASA_TERMS = "NASA media usage guidelines: credit NASA, imply no endorsement";
export const NASA_TERMS_URL = "https://www.nasa.gov/nasa-brand-center/images-and-media/";
/** How many results a search shows, and how many it asks for to have that many left after the filter. */
export const STOCK_SHOWN = 8;
export const STOCK_ASKED = 24;
/** How many videos are offered beside them. */
export const STOCK_VIDEOS_SHOWN = 4;
/** How many of the library's answers are asked whether they have a copy small enough, to find those. */
export const STOCK_VIDEOS_TRIED = 8;
/** How long one of those questions may take before the video is offered unasked. */
export const STOCK_FITS_WAIT_MS = 5000;
/** How long the copy of a video may take: it is tens of megabytes from the library's file host. */
export const STOCK_VIDEO_WAIT_MS = 120000;
/** The library's two kinds this uses. */
export type StockMedia = "image" | "video";
/** How long the library is given to answer, and to send a file. */
export const STOCK_WAIT_MS = 12000;
export const STOCK_FILE_WAIT_MS = 25000;
/** The longest search taken. */
export const STOCK_Q_MAX = 100;

export interface StockPicture {
  id: string;
  title: string;
  /** The year it is dated, when it has a date. */
  year: string | null;
  /** Who it is credited to: the library's own credit line when it names NASA, and "NASA" when it doesn't. */
  credit: string;
  /** A small copy, on the library's file host, for the page to show. */
  thumb: string;
  /** The item's own page in the library. */
  page: string;
  /** What the library says of it, shortened. */
  about?: string;
  /** The size of the copy that would be taken, when the library says. */
  size?: [number, number];
}

type Fetcher = (url: string, init?: { signal?: AbortSignal; method?: string }) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null }; json(): Promise<unknown>; arrayBuffer(): Promise<ArrayBuffer>; body?: ReadableStream<Uint8Array> | null }>;

const ID = /^[A-Za-z0-9][A-Za-z0-9_.~ -]{0,119}$/;
const tidy = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** An address on one of the library's two hosts, over https; null for anything else. */
export function nasaUrl(v: unknown, host: string): string | null {
  if (typeof v !== "string") return null;
  try {
    /* The library still writes some of its own addresses as http; they are asked for over https or not at all. */
    const u = new URL(v.replace(/^http:\/\//i, "https://"));
    return u.protocol === "https:" && u.hostname === host && !u.username && !u.port ? u.toString() : null;
  } catch {
    return null;
  }
}

export const nasaSearchUrl = (q: string, media: StockMedia = "image"): string => `https://${NASA_API}/search?q=${encodeURIComponent(q.replace(/\s+/g, " ").trim().slice(0, STOCK_Q_MAX))}&media_type=${media}&page_size=${STOCK_ASKED}`;
export const nasaItemUrl = (id: string, media: StockMedia = "image"): string => `https://${NASA_API}/search?nasa_id=${encodeURIComponent(id)}&media_type=${media}`;
/** The list of files the library keeps for one item. */
export const nasaAssetUrl = (id: string): string => `https://${NASA_API}/asset/${encodeURIComponent(id)}`;
export const nasaPage = (id: string): string => `https://images.nasa.gov/details/${encodeURIComponent(id)}`;

/** The item's own words say it is somebody else's: "©", or "copyright". */
export function marked(data: Record<string, unknown>): boolean {
  return ["title", "description", "description_508", "photographer", "secondary_creator", "location"].some((k) => typeof data[k] === "string" && /©|\bcopyright/i.test(data[k] as string));
}

interface Item {
  picture: StockPicture;
  /** The files the library lists for it, as it listed them. */
  links: Array<{ href: string; width: number | null; size: number | null; height?: number | null }>;
}

/** One item of the library's answer, or why it isn't offered: "theirs" for one marked as somebody else's, null for one that isn't a still this can use. */
function readItem(v: unknown, media: StockMedia = "image"): Item | "theirs" | null {
  const o = v as { data?: unknown; links?: unknown } | null;
  const data = o && Array.isArray(o.data) ? (o.data[0] as Record<string, unknown> | undefined) : undefined;
  if (!data || typeof data !== "object") return null;
  const id = typeof data.nasa_id === "string" ? data.nasa_id : "";
  /* The library files some video under its own id ("KSC_69-71212-sRGB"); what it is, is in its description. */
  const named = tidy(data.title, 140);
  const title = media === "video" && named === id ? tidy(data.description, 140) || named : named;
  if (!ID.test(id) || data.media_type !== media || !title) return null;
  if (marked(data)) return "theirs";
  const links = (Array.isArray(o!.links) ? (o!.links as Array<Record<string, unknown>>) : [])
    .filter((l) => l && typeof l === "object" && (l.render === undefined || l.render === "image"))
    .map((l) => ({ href: nasaUrl(l.href, NASA_FILES), rel: l.rel, width: typeof l.width === "number" ? l.width : null, height: typeof l.height === "number" ? l.height : null, size: typeof l.size === "number" ? l.size : null }))
    .filter((l): l is { href: string; rel: unknown; width: number | null; height: number | null; size: number | null } => l.href !== null && /\.(jpe?g|png)$/i.test(new URL(l.href).pathname));
  const thumb = links.find((l) => l.rel === "preview") ?? links.find((l) => /~thumb\./.test(l.href)) ?? links.find((l) => /~small\./.test(l.href));
  if (!thumb) return null;
  const made = tidy(data.secondary_creator, 80);
  const year = /^(\d{4})-/.exec(typeof data.date_created === "string" ? data.date_created : "")?.[1] ?? null;
  const taken = pickFile(links.map(({ href, width, size }) => ({ href, width, size }))), of = links.find((l) => l.href === taken);
  return { picture: { id, title, year, credit: /\bNASA\b/.test(made) ? made : "NASA", thumb: thumb.href, page: nasaPage(id), ...(tidy(data.description, 240) ? { about: tidy(data.description, 240) } : {}), ...(of?.width && of.height ? { size: [of.width, of.height] as [number, number] } : {}) }, links: links.map(({ href, width, size }) => ({ href, width, size })) };
}

const itemsOf = (json: unknown): unknown[] | null => {
  const items = (json as { collection?: { items?: unknown } } | null)?.collection?.items;
  return Array.isArray(items) ? items : null;
};

/** A search's answer: the stills on offer, and how many were left out for being marked as somebody else's. Null when the answer isn't the library's shape. */
export function readNasaSearch(json: unknown, media: StockMedia = "image", most = media === "video" ? STOCK_VIDEOS_SHOWN : STOCK_SHOWN): { list: StockPicture[]; theirs: number } | null {
  const items = itemsOf(json);
  if (!items) return null;
  const list: StockPicture[] = [];
  let theirs = 0;
  for (const it of items) {
    const r = readItem(it, media);
    if (r === "theirs") theirs++;
    else if (r && !list.some((x) => x.id === r.picture.id) && list.length < most) list.push(r.picture);
  }
  return { list, theirs };
}

/**
 * The file to copy for an item: the widest the library lists that a film's
 * photo may be (no wider than `PHOTO_EDGE`, no bigger than
 * `PHOTO_MAX_BYTES`). Where it gives no sizes, its "medium" copy by name,
 * then its "small". Its original is never taken blind: they run to tens of
 * megabytes.
 */
export function pickFile(links: Item["links"]): string | null {
  const sized = links.filter((l) => l.width !== null && l.size !== null && l.width <= PHOTO_EDGE && l.size <= PHOTO_MAX_BYTES && !/~thumb\./.test(l.href)).sort((a, b) => (b.width as number) - (a.width as number));
  if (sized[0]) return sized[0].href;
  return links.find((l) => /~medium\./.test(l.href))?.href ?? links.find((l) => /~small\./.test(l.href))?.href ?? null;
}

export type StockFound = { q: string; list: StockPicture[]; theirs: number; /** Videos left out because the library keeps no copy a shot's clip may be. */ long?: number } | { q: string; problem: StockProblem };
export type StockProblem = keyof typeof STOCK_PROBLEMS;
export const STOCK_PROBLEMS = {
  away: "NASA’s library couldn’t be reached. Try again in a minute.",
  gone: "That picture isn’t in NASA’s library any more, or isn’t a still this can use.",
  theirs: "That picture is marked as somebody else’s copyright, so it isn’t copied.",
  big: "The library has no copy of that picture small enough for a video’s still.",
  vgone: "That video isn’t in NASA’s library any more, or it has no MP4 this can play.",
  vtheirs: "That video is marked as somebody else’s copyright, so it isn’t copied.",
  vbig: "NASA keeps no copy of that video under 95 MB. One that long is footage to read: download it from NASA and add it from the front door.",
} as const;

/** Search the library for stills, or for video. */
export async function nasaSearch(get: Fetcher, q: string, media: StockMedia = "image"): Promise<StockFound> {
  const said = q.replace(/\s+/g, " ").trim().slice(0, STOCK_Q_MAX);
  if (!said) return { q: said, list: [], theirs: 0 };
  try {
    const res = await get(nasaSearchUrl(said, media), { signal: AbortSignal.timeout(STOCK_WAIT_MS) });
    const read = res.ok ? readNasaSearch(await res.json(), media) : null;
    return read ? { q: said, ...read } : { q: said, problem: "away" };
  } catch {
    return { q: said, problem: "away" };
  }
}

export type StockFile = { picture: StockPicture; bytes: ArrayBuffer; mime: "image/jpeg" | "image/png"; from: string } | { problem: StockProblem };

/**
 * One still, fetched to be kept: the item is asked for again by its id, so
 * what is stored is what the library says it is and nothing the page sent;
 * then its file. A file that isn't a JPEG or a PNG, or is bigger than a
 * film's photo may be, is not kept.
 */
export async function nasaFetch(get: Fetcher, id: string): Promise<StockFile> {
  if (!ID.test(id)) return { problem: "gone" };
  let item: Item | "theirs" | null;
  try {
    const res = await get(nasaItemUrl(id), { signal: AbortSignal.timeout(STOCK_WAIT_MS) });
    if (!res.ok) return { problem: res.status === 404 ? "gone" : "away" };
    const items = itemsOf(await res.json());
    if (!items) return { problem: "away" };
    /* Only the one asked for is taken, whatever else the library answers with. */
    const exact = items.find((it) => ((it as { data?: Array<{ nasa_id?: unknown }> })?.data?.[0]?.nasa_id ?? null) === id);
    item = exact ? readItem(exact) : null;
  } catch {
    return { problem: "away" };
  }
  if (item === "theirs") return { problem: "theirs" };
  if (!item) return { problem: "gone" };
  const from = pickFile(item.links);
  if (!from) return { problem: "big" };
  try {
    const res = await get(from, { signal: AbortSignal.timeout(STOCK_FILE_WAIT_MS) });
    if (!res.ok) return { problem: "away" };
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const mime = type === "image/jpeg" || type === "image/jpg" ? "image/jpeg" : type === "image/png" ? "image/png" : null;
    if (!mime) return { problem: "gone" };
    if (Number(res.headers.get("content-length")) > PHOTO_MAX_BYTES) return { problem: "big" };
    const bytes = await res.arrayBuffer();
    if (!bytes.byteLength) return { problem: "away" };
    if (bytes.byteLength > PHOTO_MAX_BYTES) return { problem: "big" };
    return { picture: item.picture, bytes, mime, from };
  } catch {
    return { problem: "away" };
  }
}

/** The copies of a video the library keeps, largest first, that are tried. Its original is left: they run to gigabytes and to formats a browser won't play. */
export const VIDEO_SIZES = ["large", "medium", "small", "mobile"] as const;

/** The MP4s on the library's file host that an item's list of files names, largest kind first. */
export function videoFiles(json: unknown): string[] {
  const hrefs = (itemsOf(json) ?? []).map((it) => nasaUrl((it as { href?: unknown } | null)?.href, NASA_FILES)).filter((h): h is string => h !== null);
  return VIDEO_SIZES.flatMap((size) => hrefs.filter((h) => new RegExp(`~${size}\\.mp4$`, "i").test(new URL(h).pathname)).slice(0, 1));
}

const isMp4 = (h: { get(name: string): string | null }): boolean => (h.get("content-type") ?? "").split(";")[0].trim().toLowerCase() === "video/mp4";

/**
 * Whether the library keeps a copy of a video that a shot's clip may be:
 * its smallest MP4 is asked how big it is. True, false, or null when the
 * library didn't say in time — which is not a no.
 */
export async function nasaVideoFits(get: Fetcher, id: string, waitMs = STOCK_FITS_WAIT_MS): Promise<boolean | null> {
  try {
    const signal = AbortSignal.timeout(waitMs);
    const list = await get(nasaAssetUrl(id), { signal });
    if (!list.ok) return null;
    const smallest = videoFiles(await list.json()).at(-1);
    if (!smallest) return false;
    const head = await get(smallest, { method: "HEAD", signal });
    if (!head.ok) return null;
    const size = Number(head.headers.get("content-length"));
    return Number.isFinite(size) && size > 0 ? isMp4(head.headers) && size <= CLIP_MAX_BYTES : null;
  } catch {
    return null;
  }
}

/**
 * Search the library for video a shot can carry. The first few answers are
 * each asked whether they have a copy small enough, side by side; the ones
 * that have none are left out and counted, because a press that can only
 * answer "too long" is not an offer. One the library wouldn't say of in
 * time is still offered, and finds out when it is pressed.
 */
export async function nasaVideoSearch(get: Fetcher, q: string): Promise<StockFound> {
  const said = q.replace(/\s+/g, " ").trim().slice(0, STOCK_Q_MAX);
  if (!said) return { q: said, list: [], theirs: 0 };
  try {
    const res = await get(nasaSearchUrl(said, "video"), { signal: AbortSignal.timeout(STOCK_WAIT_MS) });
    const read = res.ok ? readNasaSearch(await res.json(), "video", STOCK_VIDEOS_TRIED) : null;
    if (!read) return { q: said, problem: "away" };
    const fits = await Promise.all(read.list.map((p) => nasaVideoFits(get, p.id)));
    const list = read.list.filter((_, k) => fits[k] !== false);
    return { q: said, list: list.slice(0, STOCK_VIDEOS_SHOWN), theirs: read.theirs, long: fits.filter((f) => f === false).length };
  } catch {
    return { q: said, problem: "away" };
  }
}

export type StockClipFile = { picture: StockPicture; body: ReadableStream<Uint8Array>; size: number; from: string } | { problem: StockProblem };

/**
 * One video, fetched to be kept. The item is asked for again by its id, as
 * a still is; then the list of its files; then each MP4 on that list is
 * asked how big it is, largest kind first, and the first a shot's clip may
 * be is the one copied. What comes back is the file as a stream and its
 * length: tens of megabytes are passed to storage as they arrive and never
 * held whole.
 */
export async function nasaVideo(get: Fetcher, id: string): Promise<StockClipFile> {
  if (!ID.test(id)) return { problem: "vgone" };
  let item: Item | "theirs" | null;
  let files: string[];
  try {
    const res = await get(nasaItemUrl(id, "video"), { signal: AbortSignal.timeout(STOCK_WAIT_MS) });
    if (!res.ok) return { problem: res.status === 404 ? "vgone" : "away" };
    const items = itemsOf(await res.json());
    if (!items) return { problem: "away" };
    const exact = items.find((it) => ((it as { data?: Array<{ nasa_id?: unknown }> })?.data?.[0]?.nasa_id ?? null) === id);
    item = exact ? readItem(exact, "video") : null;
    if (item === "theirs") return { problem: "vtheirs" };
    if (!item) return { problem: "vgone" };
    const list = await get(nasaAssetUrl(id), { signal: AbortSignal.timeout(STOCK_WAIT_MS) });
    if (!list.ok) return { problem: list.status === 404 ? "vgone" : "away" };
    files = videoFiles(await list.json());
  } catch {
    return { problem: "away" };
  }
  if (!files.length) return { problem: "vgone" };
  let reached = false;
  for (const from of files) {
    try {
      const head = await get(from, { method: "HEAD", signal: AbortSignal.timeout(STOCK_WAIT_MS) });
      if (!head.ok) continue;
      reached = true;
      const size = Number(head.headers.get("content-length"));
      if (!isMp4(head.headers) || !Number.isFinite(size) || size <= 0 || size > CLIP_MAX_BYTES) continue;
      const res = await get(from, { signal: AbortSignal.timeout(STOCK_VIDEO_WAIT_MS) });
      /* What is sent has to be what was promised: the same kind and the same length. */
      if (!res.ok || !res.body || !isMp4(res.headers) || Number(res.headers.get("content-length")) !== size) return { problem: "away" };
      return { picture: item.picture, body: res.body, size, from };
    } catch {
      return { problem: "away" };
    }
  }
  return { problem: reached ? "vbig" : "away" };
}

/** The kinds of shot a still from the library can be the picture of: a drawing or a generated picture it replaces, and a shot of something real. Not you, a title card or a hold. */
export const STOCK_KINDS: readonly string[] = ["sketch", "gen", "wanted", "found", "archive"];

/**
 * What a drawn or generated shot becomes when a still from the library is
 * put on it (`editShot`'s fields): a shot of something real, showing what
 * the still is called. What it was described as was a drawing nobody will
 * see now.
 */
export const stockEdit = (p: StockPicture): { kind: "wanted"; what: string } => ({ kind: "wanted", what: p.title });
/** What is written beside the file (`addFilmClip`'s `stock`): the credit, the item's own page, the terms, and what the shot's page calls it. */
export const stockRow = (p: StockPicture): { credit: string; url: string; licence: string; note: string } => ({ credit: p.credit, url: p.page, licence: NASA_TERMS, note: `NASA’s library · ${p.title}` });

/** What the page says. */
export const STOCK_HEAD = "A picture from NASA’s library";
export const STOCK_SAYS = "Stills NASA has published, free to use in a video when NASA is credited. Use one and it is copied into this video and credited where the video’s credits go.";
export const STOCK_CARE = "NASA asks that nothing suggest it endorses the video. A picture of a person you can recognise can need that person’s permission in a video that earns money; nothing here can tell who is in a picture.";
export const STOCK_NONE = "NASA’s library has no still for those words. Try others.";
export const STOCK_USE = "Use this picture";
export const STOCK_VIDEO_HEAD = "Video from NASA’s library";
export const STOCK_VIDEO_SAYS = "On the same terms. Use a clip and it is copied into this video and plays from its start for the shot’s length; where it starts can be moved once it is on the shot. Its own sound is off until you say.";
export const STOCK_USE_VIDEO = "Use this clip";
export const STOCK_VIDEO_NONE = "No video for those words.";
export const longSays = (n: number): string => `${n} ${n === 1 ? "was" : "were"} left out for being too long to copy: NASA keeps no copy of ${n === 1 ? "it" : "them"} under 95 MB.`;
/** Whether a shot is still called what a clip from the library called it (`stockRow`'s note): then a new clip renames it, and a shot the plan or the person described keeps its words. */
export const namedByStock = (what: string, notes: ReadonlyArray<string | null>): boolean => notes.some((n) => n === `NASA’s library · ${what}` || n === `Internet Archive · ${what}`);
export const theirsSays = (n: number): string => `${n} ${n === 1 ? "was" : "were"} left out for being marked as somebody else’s copyright.`;
