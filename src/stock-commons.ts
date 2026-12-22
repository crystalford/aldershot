/**
 * WIKIMEDIA COMMONS: photographs of people, places and things that anyone
 * may use, found by their words.
 *
 * WHY. A made scene could only be shown NASA's library (src/stock-nasa.ts),
 * so a film about Marshall McLuhan had no picture of him in it. Commons
 * holds the archives' public-domain photographs and everything given under a
 * free licence, and says of each who made it and on what terms.
 *
 * WHAT IS TAKEN. A JPEG or PNG at least 600 across, whose terms are the
 * public domain, CC0, CC BY or CC BY-SA, read from the file's own record.
 * Anything else, or with no terms said, is passed over. Its credit is its
 * maker and its terms, which is what those licences ask for. Free of
 * copyright isn't free of everything: a picture of a person is still a
 * picture of a person, and what is said beside it is the film's.
 */
import type { StockPicture } from "./stock-nasa.ts";

export const COMMONS_API = "commons.wikimedia.org", COMMONS_FILES = "upload.wikimedia.org";
export const COMMONS_LEAST = 600;
const WAIT_MS = 12_000;
/** Wikimedia asks every program to say what it is. */
export const COMMONS_AGENT = "Aldershot/1.0 (https://aldershot.io; a film editor)";

/** A picture there, and where the copy that would be taken is. */
export interface CommonsPicture extends StockPicture { file: string }

export const commonsUrl = (q: string): string =>
  `https://${COMMONS_API}/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", generator: "search", gsrnamespace: "6", gsrlimit: "12", gsrsearch: `${q.replace(/\s+/g, " ").trim().slice(0, 100)} filetype:bitmap`, prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "1920" })}`;

const FREE = /^(public domain|pd\b.*|cc0\b.*|cc by(-sa)? \d(\.\d)?.*|no restrictions)$/i;
const plain = (v: unknown, most: number): string => (typeof v === "string" ? v.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#0?39;|&apos;/g, "’").replace(/&nbsp;/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim().slice(0, most) : "");
const onFiles = (v: unknown): string | null => { try { const u = new URL(String(v)); return u.protocol === "https:" && u.hostname === COMMONS_FILES ? u.href : null; } catch { return null; } };

export function readCommons(json: unknown): CommonsPicture[] {
  const pages = (json as { query?: { pages?: unknown } } | null)?.query?.pages;
  const list = (Array.isArray(pages) ? pages : []) as Array<{ title?: unknown; index?: unknown; imageinfo?: Array<Record<string, unknown>> }>;
  return list
    .sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0))
    .flatMap((p): CommonsPicture[] => {
      const i = p.imageinfo?.[0], m = (i?.extmetadata ?? {}) as Record<string, { value?: unknown } | undefined>, terms = plain(m.LicenseShortName?.value, 40);
      const w = Number(i?.width), h = Number(i?.height), file = onFiles(i?.thumburl ?? i?.url), title = plain(p.title, 160).replace(/^File:/, "").replace(/\.[a-z]+$/i, "").replace(/_/g, " ");
      if (!i || !file || !title || !/^image\/(jpeg|png)$/.test(String(i.mime)) || !(w >= COMMONS_LEAST) || !(h >= 400) || !FREE.test(terms)) return [];
      const by = plain(m.Artist?.value, 60), year = /\b(1[89]\d\d|20\d\d)\b/.exec(plain(m.DateTimeOriginal?.value, 80))?.[1] ?? null, k = Math.min(1, 1920 / w), about = plain(m.ImageDescription?.value, 240);
      return [{ id: `commons:${title}`, title: title.slice(0, 140), year, credit: [by && !/^(unknown|anonymous)/i.test(by) ? by : "", /^(public domain|pd|no restrictions)/i.test(terms) ? "public domain" : terms].filter(Boolean).join(", "), thumb: file.replace(/\/1920px-/, "/500px-"), file, page: String(i.descriptionurl ?? ""), size: [Math.round(w * k), Math.round(h * k)], ...(about ? { about } : {}) }];
    });
}

/** Free photographs for some words; none when it can't be reached. */
export async function commonsSearch(get: typeof fetch, q: string): Promise<CommonsPicture[]> {
  if (!q.trim()) return [];
  const r = await get(commonsUrl(q), { headers: { "user-agent": COMMONS_AGENT }, signal: AbortSignal.timeout(WAIT_MS) }).catch(() => null);
  return r?.ok ? readCommons(await r.json().catch(() => null)) : [];
}
