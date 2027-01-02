/**
 * THE INTERNET ARCHIVE AND PRELINGER, PUBLIC DOMAIN AND CREATIVE COMMONS ONLY
 * (the checklist's "Places to pull from"; 12-DEFERRED). A second library
 * beside NASA's (src/stock-nasa.ts), for video: the Archive's films,
 * newsreels and home movies, Prelinger's industrial and educational films
 * among them, that the item itself marks as public domain or under a
 * Creative Commons licence that lets a film use and change it.
 *
 * WHICH LICENCES. Public domain (the Public Domain Mark, CC0) and CC BY, as
 * 12-DEFERRED's list decided. Not BY-SA: it asks that the whole film be shared
 * under the same licence, which a film sold or kept as yours isn't. Not NC: a
 * film that earns money is commercial, and nothing here knows whether yours
 * will. Not ND: a clip trimmed to a shot is a change. An
 * item that says nothing about its licence is not offered — most of the
 * Archive is uploads whose rights nobody has stated, and "it was online" is
 * not a licence. The search asks the Archive for these licences only, and
 * every item is read again by its id before anything is copied, so what is
 * kept is what the item says it is, not what the page sent.
 *
 * WHAT IS COPIED. The largest MP4 the item keeps that a shot's clip may be
 * (`CLIP_MAX_BYTES`), passed to storage as it arrives at the length the
 * Archive said it has, as NASA's video is. From there it is a clip like one
 * the person brought. Its credit, its page and its licence are written
 * beside it, and an attribution licence's credit goes where the film's
 * credits go.
 *
 * Servers copying from the Archive sits inside invariant 9: the Archive lets
 * anyone download these items, and only items whose licence allows reuse are
 * taken.
 */
import { CLIP_MAX_BYTES } from "./film-clips.ts";
import type { StockPicture } from "./stock-nasa.ts";

export const ARCHIVE_HOST = "archive.org";
export const ARCHIVE_SHOWN = 8;
/* Asked for more than are shown: the index is asked for anything under a Creative Commons address, and those this can't use (NC, ND, BY-SA) are left out here. */
const ARCHIVE_ASKED = 100;
export const ARCHIVE_WAIT_MS = 12000;
export const ARCHIVE_VIDEO_WAIT_MS = 120000;
export const ARCHIVE_Q_MAX = 100;

/** An item from the Archive: a picture-shaped find with the licence that lets it be used. */
export interface ArchiveItem extends StockPicture {
  /** The licence in words: "Public domain", "CC BY 4.0". */
  licence: string;
  licenceUrl: string;
}

export type Fetcher = (url: string, init?: { signal?: AbortSignal; method?: string }) => Promise<{ ok: boolean; status: number; url?: string; headers: { get(name: string): string | null }; json(): Promise<unknown>; body?: ReadableStream<Uint8Array> | null }>;

/** An Archive identifier: letters, digits, dots, dashes and underscores. */
const ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/;
const first = (v: unknown): unknown => (Array.isArray(v) ? v[0] : v);
const tidy = (v: unknown, max: number): string => {
  const s = first(v);
  return typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "";
};

/**
 * A licence an item may be used under, from the address the item gives for
 * it; null for anything else, NC and ND included. Read from the address
 * because that is what the Archive keeps, and what the item's own page
 * links to.
 */
export function archiveLicence(url: unknown): { licence: string; licenceUrl: string } | null {
  const raw = tidy(url, 200);
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw.replace(/^http:\/\//i, "https://"));
  } catch {
    return null;
  }
  if (u.hostname !== "creativecommons.org" && u.hostname !== "www.creativecommons.org") return null;
  const p = u.pathname.toLowerCase();
  const licenceUrl = `https://creativecommons.org${u.pathname.endsWith("/") ? u.pathname : u.pathname + "/"}`;
  if (/^\/publicdomain\/(mark|zero)\//.test(p)) return { licence: "Public domain", licenceUrl };
  const m = /^\/licenses\/(by)\/(\d(?:\.\d)?)\/?/.exec(p);
  return m ? { licence: `CC ${m[1].toUpperCase()} ${m[2]}`, licenceUrl } : null;
}

/**
 * THE GOVERNMENT'S OWN FILMS (FedFlix, decision 281): over thirteen thousand
 * made for the United States, its Ford and Bureau of Mines films among them.
 * The collection says of itself "This collection is public domain", and more
 * than half of its items carry no licence address of their own, so a search
 * that asked for one never found them: 213 of its 230 films with Detroit in
 * them, on 2 January 2027.
 */
export const GOV_COLLECTION = "FedFlix";
export const GOV_FILMS = { licence: "Public domain", licenceUrl: "https://archive.org/details/FedFlix" };
export const govFilm = (collection: unknown): boolean => (Array.isArray(collection) ? collection : [collection]).includes(GOV_COLLECTION);

/**
 * The search, asked of the Archive's own index for moving pictures with a
 * Creative Commons address for a licence; which of those a film may use is
 * read here, item by item (`archiveLicence`). The index is not asked for the
 * exact licences: its query language reads a slash as the start of a
 * pattern, and the first real run found the narrower query answering nothing.
 */
/** Words that are in every search and say nothing about it. */
const SMALL = new Set("a an and at by film footage for from in into of on or the to video with".split(" "));
/** `some`: any of its words will do, where nothing has all of them. */
export function archiveSearchUrl(q: string, some = false, gov = false): string {
  const said = q.replace(/["\\/:()*?^~[\]{}!]/g, " ").replace(/\s+/g, " ").trim().slice(0, ARCHIVE_Q_MAX);
  const words = some ? said.split(" ").filter((w) => !SMALL.has(w.toLowerCase())).join(" OR ") : said;
  const query = `(${words}) AND mediatype:movies AND ${gov ? `collection:${GOV_COLLECTION}` : "licenseurl:*creativecommons*"}`;
  const fl = ["identifier", "title", "year", "creator", "licenseurl", "collection"].map((f) => `fl[]=${f}`).join("&");
  return `https://${ARCHIVE_HOST}/advancedsearch.php?q=${encodeURIComponent(query)}&${fl}&rows=${ARCHIVE_ASKED}&output=json`;
}
const archiveMetaUrl = (id: string): string => `https://${ARCHIVE_HOST}/metadata/${encodeURIComponent(id)}`;
const archivePage = (id: string): string => `https://${ARCHIVE_HOST}/details/${encodeURIComponent(id)}`;
const archiveThumb = (id: string): string => `https://${ARCHIVE_HOST}/services/img/${encodeURIComponent(id)}`;
const archiveFile = (id: string, name: string): string => `https://${ARCHIVE_HOST}/download/${encodeURIComponent(id)}/${name.split("/").map(encodeURIComponent).join("/")}`;

/** One item as the Archive describes it, or null when it isn't one this can offer. */
function readItem(o: Record<string, unknown> | null | undefined): ArchiveItem | null {
  if (!o || typeof o !== "object") return null;
  const id = tidy(o.identifier, 100);
  const title = tidy(o.title, 140);
  const lic = archiveLicence(o.licenseurl) ?? (govFilm(o.collection) ? GOV_FILMS : null);
  if (!ID.test(id) || !title || !lic) return null;
  const year = /\b(1[89]\d\d|20\d\d)\b/.exec(typeof o.year === "number" ? String(o.year) : tidy(o.year, 20) || tidy(o.date, 20))?.[1] ?? null;
  const made = tidy(o.creator, 80);
  return { id, title, year, credit: made || "Internet Archive", thumb: archiveThumb(id), page: archivePage(id), ...lic };
}

/** A search's answer: the items on offer. Null when the answer isn't the Archive's shape. */
export function readArchiveSearch(json: unknown, most = ARCHIVE_SHOWN): ArchiveItem[] | null {
  const docs = (json as { response?: { docs?: unknown } } | null)?.response?.docs;
  if (!Array.isArray(docs)) return null;
  const out: ArchiveItem[] = [];
  for (const d of docs) {
    const it = readItem(d as Record<string, unknown>);
    if (it && !out.some((x) => x.id === it.id) && out.length < most) out.push(it);
  }
  return out;
}

export type ArchiveProblem = keyof typeof ARCHIVE_PROBLEMS;
export const ARCHIVE_SOME = "Nothing there has all of those words. These have some of them.";
export const ARCHIVE_PROBLEMS = {
  aaway: "The Internet Archive couldn’t be reached. Try again in a minute.",
  agone: "That item isn’t on the Internet Archive any more, or it has no MP4 this can play.",
  anot: "That item doesn’t say it is public domain or under a Creative Commons licence a video may use, so it isn’t copied.",
  abig: "The Archive keeps no MP4 of that item under 95 MB. Press “Find its shots” to go through a longer one.",
  ahuge: "The Archive keeps no MP4 of that film under 700 MB, so it can’t be gone through here.",
  aroom: "There isn’t room for that film in your storage. Delete something for good first.",
} as const;

export type ArchiveFound = { q: string; list: ArchiveItem[]; /** Nothing had all of the words, and these have some. */ some?: true } | { q: string; problem: ArchiveProblem };

/** One of each until there are enough, and none twice. */
function inTurns(a: ArchiveItem[], b: ArchiveItem[], most: number): ArchiveItem[] {
  const out: ArchiveItem[] = [];
  for (let k = 0; k < Math.max(a.length, b.length) && out.length < most; k++) for (const x of [a[k], b[k]]) if (x && out.length < most && !out.some((y) => y.id === x.id)) out.push(x);
  return out;
}
export async function archiveSearch(get: Fetcher, q: string, most = ARCHIVE_SHOWN): Promise<ArchiveFound> {
  const said = q.replace(/\s+/g, " ").trim().slice(0, ARCHIVE_Q_MAX);
  if (!said) return { q: said, list: [] };
  try {
    /* Two questions, answered side by side: what carries a licence, and the government's films, which mostly don't. */
    const [theirs, gov] = await Promise.all([false, true].map((g) => get(archiveSearchUrl(said, false, g), { signal: AbortSignal.timeout(ARCHIVE_WAIT_MS) }).then(async (r) => (r.ok ? readArchiveSearch(await r.json(), most) : null)).catch(() => null)));
    const list = theirs || gov ? inTurns(gov ?? [], theirs ?? [], most) : null;
    if (!list) return { q: said, problem: "aaway" };
    if (list.length || said.split(" ").filter((w) => !SMALL.has(w.toLowerCase())).length < 2) return { q: said, list };
    /* Its index wants every word, and a line of somebody's has more in it than any title does. The ones with the most of them come first. Nothing is made of this one not answering: the answer to what was asked is known. */
    const again = await get(archiveSearchUrl(said, true), { signal: AbortSignal.timeout(ARCHIVE_WAIT_MS) }).then(async (r) => (r.ok ? readArchiveSearch(await r.json(), most) : null)).catch(() => null);
    return again?.length ? { q: said, list: again, some: true } : { q: said, list };
  } catch {
    return { q: said, problem: "aaway" };
  }
}

/**
 * The MP4 to copy from an item's list of files: the largest a shot's clip may
 * be. The Archive lists its own copies ("h.264", "MPEG4", "512Kb MPEG4") beside
 * what was uploaded; any MP4 with a size it states will do.
 */
export function pickArchiveFile(files: unknown, most = CLIP_MAX_BYTES): { name: string; size: number } | null {
  if (!Array.isArray(files)) return null;
  const mp4 = files
    .map((f) => f as { name?: unknown; size?: unknown; format?: unknown })
    .map((f) => ({ name: typeof f.name === "string" ? f.name : "", size: Number(f.size), format: typeof f.format === "string" ? f.format : "" }))
    .filter((f) => /\.mp4$/i.test(f.name) && !f.name.includes("..") && Number.isFinite(f.size) && f.size > 0 && f.size <= most)
    .sort((a, b) => b.size - a.size);
  return mp4[0] ? { name: mp4[0].name, size: mp4[0].size } : null;
}

/** Whether any MP4 the item keeps has a size at all: the difference between "too long" and "none". */
const anyMp4 = (files: unknown): boolean => Array.isArray(files) && files.some((f) => /\.mp4$/i.test(String((f as { name?: unknown })?.name ?? "")));

export type ArchiveClipFile = { item: ArchiveItem; body: ReadableStream<Uint8Array>; size: number; from: string } | { problem: ArchiveProblem };

/**
 * One item's video, fetched to be kept: its description read again by its id
 * (licence and all), its file picked from its own list, and the file asked
 * for. The download is passed on as a stream with the length the list gave;
 * a file that comes from anywhere but the Archive, isn't an MP4, or isn't
 * that length is not kept.
 */
export const archiveVideo = (get: Fetcher, id: string): Promise<ArchiveClipFile> => archiveOpen(get, id, CLIP_MAX_BYTES);

/** One item read again by its id: what it is, its licence, and the largest MP4 of it no bigger than `most`. Nothing is copied. */
export async function archiveItem(get: Fetcher, id: string, most: number): Promise<{ item: ArchiveItem; name: string; size: number } | { problem: ArchiveProblem }> {
  if (!ID.test(id)) return { problem: "agone" };
  let item: ArchiveItem | null;
  let file: { name: string; size: number } | null;
  let files: unknown;
  try {
    const res = await get(archiveMetaUrl(id), { signal: AbortSignal.timeout(ARCHIVE_WAIT_MS) });
    if (!res.ok) return { problem: res.status === 404 ? "agone" : "aaway" };
    const json = (await res.json()) as { metadata?: Record<string, unknown>; files?: unknown } | null;
    if (!json || !json.metadata || tidy(json.metadata.identifier, 100) !== id) return { problem: "agone" };
    if (!archiveLicence(json.metadata.licenseurl) && !govFilm(json.metadata.collection)) return { problem: "anot" };
    item = readItem(json.metadata);
    files = json.files;
    file = pickArchiveFile(files, most);
  } catch {
    return { problem: "aaway" };
  }
  if (!item) return { problem: "agone" };
  if (!file) return { problem: anyMp4(files) ? "abig" : "agone" };
  return { item, ...file };
}

/** The same, opened to be copied: a whole film to go through (src/film-reels.ts) is the clip's copy with a higher ceiling. */
export async function archiveOpen(get: Fetcher, id: string, most: number): Promise<ArchiveClipFile> {
  const file = await archiveItem(get, id, most);
  if ("problem" in file) return file;
  const { item } = file;
  const from = archiveFile(id, file.name);
  try {
    const res = await get(from, { signal: AbortSignal.timeout(ARCHIVE_VIDEO_WAIT_MS) });
    const landed = res.url ? new URL(res.url).hostname : ARCHIVE_HOST;
    const ours = landed === ARCHIVE_HOST || landed.endsWith(`.${ARCHIVE_HOST}`);
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!res.ok || !res.body || !ours || type !== "video/mp4" || Number(res.headers.get("content-length")) !== file.size) return { problem: "aaway" };
    return { item, body: res.body, size: file.size, from };
  } catch {
    return { problem: "aaway" };
  }
}

/** What is written beside the file (`addFilmClip`'s `stock`): the credit, the item's page, its licence, and what the shot's page calls it. */
export const archiveRow = (p: ArchiveItem): { credit: string; url: string; licence: string; note: string } => ({
  credit: p.credit,
  url: p.page,
  licence: `${p.licence} (${p.licenceUrl})`,
  note: `${ARCHIVE_NOTE}${p.title}`,
});
export const ARCHIVE_NOTE = "Internet Archive · ";

/** What the page says. */
export const ARCHIVE_HEAD = "Film from the Internet Archive";
export const ARCHIVE_SAYS = "Old films, newsreels and home movies, Prelinger’s among them, marked public domain or under a Creative Commons licence a video may use. Use a clip and it is copied into your video and credited where your video’s credits go.";
export const ARCHIVE_CARE = "Only items that say their licence are offered; one marked for non-commercial use, for no changes, or to share alike is left out. The Archive’s word is the item’s uploader’s: a video that earns money is worth a look at the item’s page first.";
export const ARCHIVE_NONE = "Nothing on the Archive under those licences for those words.";
export const ARCHIVE_USE = "Use this clip";
/** The other press on an item: the whole film copied in and gone through shot by shot (src/film-reels.ts). */
export const ARCHIVE_FIND = "Find its shots";
export const ARCHIVE_FIND_SAYS = "A clip plays from the start of the film. To use a shot from the middle of one, find its shots first.";
