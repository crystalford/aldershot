/**
 * PIXABAY, ON THE PERSON'S OWN KEY (Integrations, src/service-keys.ts; the
 * owner's call of 21 Dec that each library is connected per person). A third
 * library on a shot's page, under NASA's and the Internet Archive's: photos
 * and short videos from the same search box, each card with whose it is and
 * a link to its page, and "Use this", which copies it into the film.
 *
 * THE LICENCE. Everything Pixabay serves through its API is under the
 * Pixabay Content License: free to use and change, commercially too, with no
 * credit required. The credit is written beside the file anyway, as every
 * library's is, and the licence with it.
 *
 * WHAT IS COPIED, AND WHEN. Pixabay's terms ask that its files are not
 * linked from elsewhere for good: a search shows Pixabay's own previews, and
 * only what is used is copied, read again by its id first so what is kept is
 * what Pixabay says it is. A photo is its large copy (1280 px) under the
 * still's limit; a video is the largest copy a shot's clip may be.
 *
 * Servers copying from Pixabay sits inside invariant 9: its API serves these
 * files for exactly this use, to the person whose key asked.
 */
import { CLIP_MAX_BYTES, PHOTO_MAX_BYTES } from "./film-clips.ts";

type Fetcher = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; url?: string; headers: { get(name: string): string | null }; json(): Promise<unknown>; arrayBuffer(): Promise<ArrayBuffer>; body?: ReadableStream<Uint8Array> | null }>;

export const PIXABAY_API = "https://pixabay.com/api/";
export const PIXABAY_PHOTOS_SHOWN = 6;
export const PIXABAY_VIDEOS_SHOWN = 4;
export const PIXABAY_WAIT_MS = 10000;
export const PIXABAY_FILE_WAIT_MS = 120000;
export const PIXABAY_LICENCE = "Pixabay Content License (https://pixabay.com/service/license-summary/)";
export const PIXABAY_NOTE = "Pixabay · ";

export interface PixItem {
  id: string;
  kind: "photo" | "video";
  /** Pixabay's tags, which are the nearest thing a file there has to a title. */
  title: string;
  /** Pixabay gives no date for a file; kept so a card or a shot reads it as every library's. */
  year: null;
  credit: string;
  thumb: string;
  page: string;
}

export type PixProblem = keyof typeof PIXABAY_PROBLEMS;
export const PIXABAY_PROBLEMS = {
  paway: "Pixabay couldn’t be reached. Try again in a minute.",
  pkey: "Pixabay turned your key down. Test it in Settings, under Integrations.",
  pgone: "That isn’t on Pixabay any more.",
  pbig: "Pixabay has no copy of that small enough for a shot.",
} as const;

export type PixFound = { q: string; list: PixItem[] } | { q: string; problem: PixProblem };

const ID = /^\d{1,12}$/;
const tidy = (v: unknown, most: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, most) : "");
/* Pixabay's own hosts only: a file or a preview from anywhere else isn't taken or shown. */
const PIXABAY_HOST = /^https:\/\/([a-z0-9-]+\.)*pixabay\.com\//i;
const onPixabay = (u: unknown): string | null => (typeof u === "string" && PIXABAY_HOST.test(u) ? u : null);

interface PhotoHit { id?: unknown; pageURL?: unknown; tags?: unknown; previewURL?: unknown; webformatURL?: unknown; largeImageURL?: unknown; user?: unknown }
interface VideoCopy { url?: unknown; size?: unknown; thumbnail?: unknown }
interface VideoHit { id?: unknown; pageURL?: unknown; tags?: unknown; user?: unknown; videos?: Record<string, VideoCopy | undefined> }

const titleOf = (tags: unknown) => {
  const t = tidy(tags, 120);
  return t ? t[0].toUpperCase() + t.slice(1) : "Untitled";
};
const creditOf = (user: unknown) => `${tidy(user, 60) || "Somebody"} on Pixabay`;

/** One photo from a search or a read, as a card shows it; nothing that isn't on Pixabay's hosts. */
export function readPhoto(h: PhotoHit): PixItem | null {
  const id = String(h.id ?? "");
  const page = onPixabay(h.pageURL), thumb = onPixabay(h.webformatURL) ?? onPixabay(h.previewURL);
  if (!ID.test(id) || !page || !thumb) return null;
  return { id, kind: "photo", title: titleOf(h.tags), year: null, credit: creditOf(h.user), thumb, page };
}

/** The copies of a video Pixabay keeps, largest first. */
export const PIXABAY_VIDEO_SIZES = ["large", "medium", "small", "tiny"] as const;

export function readVideo(h: VideoHit): PixItem | null {
  const id = String(h.id ?? "");
  const page = onPixabay(h.pageURL);
  const thumb = PIXABAY_VIDEO_SIZES.map((s) => onPixabay(h.videos?.[s]?.thumbnail)).find(Boolean) ?? null;
  if (!ID.test(id) || !page || !thumb) return null;
  return { id, kind: "video", title: titleOf(h.tags), year: null, credit: creditOf(h.user), thumb, page };
}

/** The largest copy a shot's clip may be, by the size Pixabay gives. */
export function pickVideoCopy(h: VideoHit): { url: string; size: number } | null {
  for (const s of PIXABAY_VIDEO_SIZES) {
    const c = h.videos?.[s];
    const url = onPixabay(c?.url), size = Number(c?.size);
    if (url && Number.isFinite(size) && size > 0 && size <= CLIP_MAX_BYTES) return { url, size };
  }
  return null;
}

const hitsOf = (json: unknown): unknown[] | null => {
  const h = (json as { hits?: unknown } | null)?.hits;
  return Array.isArray(h) ? h : null;
};

export const photoSearchUrl = (key: string, q: string) =>
  `${PIXABAY_API}?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=photo&safesearch=true&per_page=${PIXABAY_PHOTOS_SHOWN * 2}`;
export const videoSearchUrl = (key: string, q: string) => `${PIXABAY_API}videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&safesearch=true&per_page=${PIXABAY_VIDEOS_SHOWN * 2}`;

/** Photos and videos for a search, side by side: photos first, then videos, as many as are shown. */
export async function pixabaySearch(get: Fetcher, key: string, q: string): Promise<PixFound> {
  const words = q.trim().slice(0, 100);
  try {
    const [p, v] = await Promise.all([get(photoSearchUrl(key, words), { signal: AbortSignal.timeout(PIXABAY_WAIT_MS) }), get(videoSearchUrl(key, words), { signal: AbortSignal.timeout(PIXABAY_WAIT_MS) })]);
    if (p.status === 400 || p.status === 401 || p.status === 403) return { q: words, problem: "pkey" };
    if (!p.ok || !v.ok) return { q: words, problem: "paway" };
    const photos = (hitsOf(await p.json()) ?? []).map((h) => readPhoto(h as PhotoHit)).filter((x): x is PixItem => Boolean(x)).slice(0, PIXABAY_PHOTOS_SHOWN);
    const videos = (hitsOf(await v.json()) ?? [])
      .filter((h) => pickVideoCopy(h as VideoHit))
      .map((h) => readVideo(h as VideoHit))
      .filter((x): x is PixItem => Boolean(x))
      .slice(0, PIXABAY_VIDEOS_SHOWN);
    return { q: words, list: [...photos, ...videos] };
  } catch {
    return { q: words, problem: "paway" };
  }
}

async function readById(get: Fetcher, key: string, kind: "photo" | "video", id: string): Promise<{ hit: unknown } | { problem: PixProblem }> {
  const url = `${PIXABAY_API}${kind === "video" ? "videos/" : ""}?key=${encodeURIComponent(key)}&id=${id}`;
  try {
    const res = await get(url, { signal: AbortSignal.timeout(PIXABAY_WAIT_MS) });
    if (res.status === 401 || res.status === 403) return { problem: "pkey" };
    /* Pixabay answers an id it doesn't have with 400. */
    if (res.status === 400 || res.status === 404) return { problem: "pgone" };
    if (!res.ok) return { problem: "paway" };
    const hit = (hitsOf(await res.json()) ?? []).find((h) => String((h as { id?: unknown }).id) === id);
    return hit ? { hit } : { problem: "pgone" };
  } catch {
    return { problem: "paway" };
  }
}

export type PixPhotoFile = { item: PixItem; bytes: ArrayBuffer; mime: "image/jpeg" | "image/png" } | { problem: PixProblem };

/** A photo, read again by its id, and its large copy fetched from Pixabay's own host. */
export async function pixabayPhoto(get: Fetcher, key: string, id: string): Promise<PixPhotoFile> {
  if (!ID.test(id)) return { problem: "pgone" };
  const read = await readById(get, key, "photo", id);
  if ("problem" in read) return read;
  const h = read.hit as PhotoHit;
  const item = readPhoto(h);
  if (!item) return { problem: "pgone" };
  for (const from of [onPixabay(h.largeImageURL), onPixabay(h.webformatURL)].filter((x): x is string => Boolean(x))) {
    try {
      const res = await get(from, { signal: AbortSignal.timeout(PIXABAY_WAIT_MS) });
      if (!res.ok) return { problem: "paway" };
      const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      const mime = type === "image/jpeg" || type === "image/jpg" ? "image/jpeg" : type === "image/png" ? "image/png" : null;
      if (!mime) return { problem: "pgone" };
      if (Number(res.headers.get("content-length")) > PHOTO_MAX_BYTES) continue;
      const bytes = await res.arrayBuffer();
      if (!bytes.byteLength) return { problem: "paway" };
      if (bytes.byteLength > PHOTO_MAX_BYTES) continue;
      return { item, bytes, mime };
    } catch {
      return { problem: "paway" };
    }
  }
  return { problem: "pbig" };
}

export type PixVideoFile = { item: PixItem; body: ReadableStream<Uint8Array>; size: number } | { problem: PixProblem };

/** A video, read again by its id, and the largest copy a clip may be, as it arrives, at the length Pixabay's host says. */
export async function pixabayVideo(get: Fetcher, key: string, id: string): Promise<PixVideoFile> {
  if (!ID.test(id)) return { problem: "pgone" };
  const read = await readById(get, key, "video", id);
  if ("problem" in read) return read;
  const h = read.hit as VideoHit;
  const item = readVideo(h);
  const copy = pickVideoCopy(h);
  if (!item) return { problem: "pgone" };
  if (!copy) return { problem: "pbig" };
  try {
    const res = await get(copy.url, { signal: AbortSignal.timeout(PIXABAY_FILE_WAIT_MS) });
    const size = Number(res.headers.get("content-length"));
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!res.ok || !res.body || type !== "video/mp4" || !(size > 0)) return { problem: "paway" };
    if (size > CLIP_MAX_BYTES) return { problem: "pbig" };
    if (res.url && !onPixabay(res.url)) return { problem: "paway" };
    return { item, body: res.body, size };
  } catch {
    return { problem: "paway" };
  }
}

/** What is written beside the file (`addFilmClip`'s `stock`): the credit, the page, the licence, and what the shot's page calls it. */
export const pixabayRow = (p: PixItem): { credit: string; url: string; licence: string; note: string } => ({
  credit: p.credit,
  url: p.page,
  licence: PIXABAY_LICENCE,
  note: `${PIXABAY_NOTE}${p.title}`,
});

/** What the page says. */
export const PIXABAY_HEAD = "Photos and video from Pixabay";
export const PIXABAY_SAYS = "On your own Pixabay key. Free to use in a film, credit or not; the credit is kept beside it anyway. Only what you use is copied.";
export const PIXABAY_USE = "Use this";
export const PIXABAY_NONE = "Pixabay has nothing for that. Try fewer words.";
export const PIXABAY_NO_KEY = "Pixabay’s photos and videos come with your own key, in Settings under Integrations.";
