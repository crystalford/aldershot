/**
 * THE OPEN PLACES: libraries that let anybody copy what they hold (decision
 * 281). A link to something there is ours to bring in, and never waits for
 * the person's own computer.
 *
 * WHY. Every Wikimedia link a film was given on 1 and 2 January 2027 failed,
 * eleven of them, three tries each, and the page said a connection had
 * dropped. They were photographs. Everything linked went to the program that
 * downloads videos, and there is no video in a photograph.
 *
 * WHICH: Wikimedia Commons (photographs and video), the Internet Archive and
 * the Library of Congress's films, and only an item that says it is free: in
 * the public domain or under a Creative Commons licence. One that doesn't say
 * is left to the person's computer, as a link to anywhere else is
 * (invariant 9).
 *
 * PURE but for `get`, which a test stands in for.
 */
import { archiveLicence, govFilm, GOV_FILMS } from "./stock-archive.ts";
import { COMMONS_AGENT, commonsTerms, FREE } from "./stock-commons.ts";

export type OpenPlace = { at: "commons"; name: string; photo: boolean } | { at: "archive"; id: string; file: string | null } | { at: "loc"; id: string };
export const PLACE_NAMES: Record<OpenPlace["at"], string> = { commons: "Wikimedia Commons", archive: "the Internet Archive", loc: "the Library of Congress" };

const PHOTO = /\.(jpe?g|png|gif|tiff?|webp|svg)$/i, VIDEO = /\.(webm|ogv|ogg|mpg|mpeg|mp4)$/i;
/** Which of them a link is to, and what there; null for a link to anywhere else, or to something there that is neither a picture nor a video. */
export function openPlace(url: string): OpenPlace | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^www\./, ""), part = (s: string): string => { try { return decodeURIComponent(s); } catch { return s; } };
  if (/^(commons(\.m)?\.wikimedia|[a-z-]+(\.m)?\.wikipedia)\.org$/.test(host)) {
    /* The page of a file, here or on a Wikipedia; or an article with the file open over it. */
    const said = /^\/wiki\/(?:File|Image):(.+)$/.exec(part(u.pathname)) ?? /^#\/media\/(?:File|Image):(.+)$/.exec(part(u.hash));
    return said ? named(said[1]!) : null;
  }
  if (host === "upload.wikimedia.org" || host === "thumb.wikimedia.org") {
    const p = part(u.pathname).split("/"), k = p.indexOf("thumb");
    if (p[1] !== "wikipedia" || p[2] !== "commons") return null;
    return named((k > 0 ? p[k + 3] : p.at(-1)) ?? "");
  }
  if (host === "archive.org") {
    const m = /^\/(?:details|download|embed)\/([A-Za-z0-9][\w.-]{0,119})(?:\/(.+))?$/.exec(part(u.pathname).replace(/\/$/, ""));
    return m ? { at: "archive", id: m[1]!, file: m[2] && /\.mp4$/i.test(m[2]) && !m[2].includes("..") ? m[2] : null } : null;
  }
  if (host === "loc.gov") {
    const m = /^\/item\/([A-Za-z0-9-]{3,40})\/?$/.exec(u.pathname);
    return m ? { at: "loc", id: m[1]! } : null;
  }
  return null;
}
function named(raw: string): OpenPlace | null {
  const name = raw.replace(/_/g, " ").trim();
  return !name || /[|#<>\[\]{}\n]/.test(name) || name.length > 240 || (!PHOTO.test(name) && !VIDEO.test(name)) ? null : { at: "commons", name: `File:${name}`, photo: PHOTO.test(name) };
}

/** A video there that is free to use: where its file is, and what is written beside it. */
export interface OpenVideo { from: string; credit: string; licence: string; note: string }
/** `theirs`: it doesn't say it is free, so it isn't ours to copy. `away`: nobody answered, and it is worth asking again. `gone`: there is nothing there. */
export type OpenProblem = "theirs" | "away" | "gone";
type Get = (url: string, init?: RequestInit) => Promise<Response>;
const WAIT_MS = 15_000;
async function asked(get: Get, url: string): Promise<unknown | OpenProblem> {
  const r = await get(url, { headers: { "user-agent": COMMONS_AGENT, "api-user-agent": COMMONS_AGENT, accept: "application/json" }, signal: AbortSignal.timeout(WAIT_MS) }).catch((e) => { console.error("[open] no answer", e); return null; });
  if (!r) return "away";
  if (r.status === 404) return "gone";
  if (!r.ok) { console.error(`[open] ${new URL(url).hostname} answered ${r.status}`); return "away"; }
  return (await r.json().catch(() => null)) ?? "away";
}
const words = (v: unknown, most: number): string => { const s = Array.isArray(v) ? v[0] : v; return typeof s === "string" ? s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, most) : ""; };

export const commonsVideoUrl = (name: string): string =>
  `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", titles: name, prop: "videoinfo", viprop: "url|size|mime|extmetadata|derivatives" })}`;
/** No larger than a film is. */
const TALLEST = 1080;
const MEDIA = /^https:\/\/(upload|thumb)\.wikimedia\.org\//;
interface Derived { src?: unknown; type?: unknown; width?: unknown; height?: unknown }
/** The copy of a Commons video to cut from: the largest no taller than a film, its original where that is one. */
export function bestCopy(info: { url?: unknown; height?: unknown; derivatives?: unknown }): string | null {
  const all = [{ src: info.url, height: info.height }, ...((Array.isArray(info.derivatives) ? info.derivatives : []) as Derived[])].flatMap((d) => {
    const src = typeof d.src === "string" ? d.src.replace(/^\/\//, "https://") : "", h = Number(d.height);
    return MEDIA.test(src) && h > 0 && !/\.(m3u8|mpd)(\?|$)/.test(src) ? [{ src, h }] : [];
  });
  const fits = all.filter((d) => d.h <= TALLEST).sort((a, b) => b.h - a.h);
  return (fits[0] ?? all.sort((a, b) => a.h - b.h)[0])?.src ?? null;
}

/** Published before this year, a film is in the public domain in the United States: ninety-five years, to the end of the last of them. */
export const openBefore = (now = Date.now()): number => new Date(now).getUTCFullYear() - 95;
const LOC_FILE = /^https:\/\/tile\.loc\.gov\/.+\.mp4$/;
/** What the Library of Congress's own record of a film comes to: null for one that isn't plainly free. */
export function locFilm(item: Record<string, unknown>, now = Date.now()): { licence: string; year: string | null; credit: string } | null {
  const date = /\b(18|19|20)\d\d\b/.exec(words(item.date, 40))?.[0] ?? null, by = [item.contributor, item.contributors, item.contributor_names].flatMap((v) => (Array.isArray(v) ? v : [])).map((v) => (typeof v === "string" ? v : v && typeof v === "object" ? Object.keys(v)[0] ?? "" : "").toLowerCase());
  const gov = by.some((v) => /^united states\b/.test(v)), screening = JSON.stringify([item.partof, item.part_of ?? null]).toLowerCase().includes("national screening room");
  if (!screening || item.access_restricted === true || !(gov || (date && Number(date) < openBefore(now)))) return null;
  return { licence: gov ? "Public domain (made by the United States government)" : `Public domain (published ${date})`, year: date, credit: "Library of Congress" };
}

/** A video in one of them, ready to be cut from. */
export async function openVideo(get: Get, p: OpenPlace, now = Date.now()): Promise<OpenVideo | OpenProblem> {
  if (p.at === "commons") {
    const json = await asked(get, commonsVideoUrl(p.name));
    if (typeof json === "string") return json as OpenProblem;
    if ((json as { error?: unknown }).error) return "away";
    const page = (json as { query?: { pages?: Array<{ missing?: unknown; videoinfo?: Array<Record<string, unknown>> }> } }).query?.pages?.[0], i = page?.videoinfo?.[0];
    if (!i) return "gone";
    const t = commonsTerms(i), from = bestCopy(i), title = p.name.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "");
    return !FREE.test(t.terms) ? "theirs" : from ? { from, credit: t.credit, licence: t.terms, note: `From Wikimedia Commons: ${title}` } : "gone";
  }
  if (p.at === "archive") {
    const json = await asked(get, `https://archive.org/metadata/${encodeURIComponent(p.id)}`);
    if (typeof json === "string") return json as OpenProblem;
    const { metadata: m, files } = json as { metadata?: Record<string, unknown>; files?: unknown };
    if (!m) return "gone";
    const lic = archiveLicence(m.licenseurl) ?? (govFilm(m.collection) ? GOV_FILMS : null);
    if (!lic) return "theirs";
    const mp4 = (Array.isArray(files) ? files : []).map((f) => f as { name?: unknown; size?: unknown }).filter((f): f is { name: string; size: unknown } => typeof f.name === "string" && /\.mp4$/i.test(f.name) && !f.name.includes("..") && !f.name.startsWith("history/"));
    const pick = (p.file && mp4.find((f) => f.name === p.file)) || mp4.sort((a, b) => Number(b.size) - Number(a.size))[0];
    return pick ? { from: `https://archive.org/download/${encodeURIComponent(p.id)}/${pick.name.split("/").map(encodeURIComponent).join("/")}`, credit: words(m.creator, 80) || "Internet Archive", licence: `${lic.licence} (${lic.licenceUrl})`, note: `Internet Archive · ${words(m.title, 140) || p.id}` } : "gone";
  }
  const json = await asked(get, `https://www.loc.gov/item/${encodeURIComponent(p.id)}/?fo=json`);
  if (typeof json === "string") return json as OpenProblem;
  const { item, resources } = json as { item?: Record<string, unknown>; resources?: unknown };
  if (!item) return "gone";
  const free = locFilm(item, now), from = locFile(resources ?? item.resources);
  return !free ? "theirs" : from ? { from, credit: free.credit, licence: free.licence, note: `Library of Congress · ${words(item.title, 140)}` } : "gone";
}
/** The largest MP4 among a Library of Congress item's files. */
export function locFile(resources: unknown): string | null {
  const all = (Array.isArray(resources) ? resources : []).flatMap((r) => { const x = r as { video?: unknown; files?: unknown }; return [{ url: x.video, size: 0 }, ...((Array.isArray(x.files) ? x.files : []).flat() as Array<{ url?: unknown; size?: unknown }>)]; });
  return all.map((f) => ({ url: typeof f?.url === "string" ? f.url.replace(/^http:/, "https:") : "", size: Number(f?.size) || 0 })).filter((f) => LOC_FILE.test(f.url)).sort((a, b) => b.size - a.size)[0]?.url ?? null;
}

// ── looked for ───────────────────────────────────────────────────────────

export interface OpenFilm { title: string; year: string | null; credit: string; licence: string; page: string; thumb: string }
export const OPEN_SHOWN = 8;
export const commonsVideosUrl = (q: string): string =>
  `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", generator: "search", gsrnamespace: "6", gsrlimit: "20", gsrsearch: `${q.replace(/\s+/g, " ").trim().slice(0, 100)} filetype:video`, prop: "videoinfo", viprop: "url|size|mime|extmetadata", viurlwidth: "640" })}`;
export function readCommonsVideos(json: unknown): OpenFilm[] {
  const pages = (json as { query?: { pages?: unknown } } | null)?.query?.pages;
  return ((Array.isArray(pages) ? pages : []) as Array<{ title?: unknown; index?: unknown; videoinfo?: Array<Record<string, unknown>> }>).sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0)).flatMap((p): OpenFilm[] => {
    const i = p.videoinfo?.[0], title = words(p.title, 200), t = i ? commonsTerms(i) : null;
    if (!i || !t || !FREE.test(t.terms) || !/^(video\/|application\/ogg)/.test(String(i.mime)) || !(Number(i.height) >= 240)) return [];
    return [{ title: title.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "").slice(0, 140), year: t.year, credit: t.credit, licence: t.terms, page: `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_")).replace(/%3A/, ":")}`, thumb: typeof i.thumburl === "string" ? i.thumburl : "" }];
  }).slice(0, OPEN_SHOWN);
}
/** The Library's films that are free to use, found by their words. */
export const locSearchUrl = (q: string): string => `https://www.loc.gov/collections/national-screening-room/?${new URLSearchParams({ q: q.replace(/\s+/g, " ").trim().slice(0, 100), fo: "json", c: "40" })}`;
export function readLocFilms(json: unknown, now = Date.now()): OpenFilm[] | null {
  const list = (json as { results?: unknown } | null)?.results;
  if (!Array.isArray(list)) return null;
  return (list as Array<Record<string, unknown>>).flatMap((r): OpenFilm[] => {
    const id = /\/item\/([A-Za-z0-9-]+)\/?$/.exec(words(r.id, 200))?.[1], free = id ? locFilm(r, now) : null, title = words(r.title, 140);
    if (!id || !free || !title || !locFile(r.resources)) return [];
    const thumb = (Array.isArray(r.image_url) ? r.image_url : [r.image_url]).find((x): x is string => typeof x === "string" && x.startsWith("https://")) ?? "";
    return [{ title, year: free.year, credit: free.credit, licence: free.licence, page: `https://www.loc.gov/item/${id}/`, thumb }];
  }).slice(0, OPEN_SHOWN);
}
/** Films in one of them for some words; null when it didn't answer. Commons turns away a crowd from one address, which is what this app's are: asked again a moment later. */
export async function openSearch(get: Get, at: "commons" | "loc", q: string, wait: (ms: number) => Promise<unknown> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<OpenFilm[] | null> {
  for (let go = 0; go < 2; go++) {
    if (go) await wait(1200);
    const json = await asked(get, at === "commons" ? commonsVideosUrl(q) : locSearchUrl(q));
    if (typeof json === "string" || (json as { error?: unknown }).error) continue;
    return at === "commons" ? readCommonsVideos(json) : readLocFilms(json);
  }
  return null;
}
