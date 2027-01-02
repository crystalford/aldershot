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
/** Where its files are: the files themselves, and since late 2026 a host of its own for copies made smaller. Every photograph over 1920 across comes from the second, and was read as one with no file: the page said Commons had no photograph of the most copied picture of the Dust Bowl (30 Dec 2026). */
export const FILE_HOSTS: readonly string[] = [COMMONS_FILES, "thumb.wikimedia.org"];
export const COMMONS_LEAST = 600;
const WAIT_MS = 12_000;
/** The longest a search waits before it asks the second time. */
const LEAVE_MOST_MS = 12_000;
/** Wikimedia asks every program to say what it is. */
export const COMMONS_AGENT = "Aldershot/1.0 (https://aldershot.io; a video editor)";

/** A picture there, and where the copy that would be taken is. */
export interface CommonsPicture extends StockPicture { file: string; /** Its page's own name there, "File:Name.jpg": what it is asked for again by. */ name: string; /** Its terms, as its record names them. */ terms: string }

export const commonsUrl = (q: string): string =>
  `https://${COMMONS_API}/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", generator: "search", gsrnamespace: "6", gsrlimit: "12", gsrsearch: `${q.replace(/\s+/g, " ").trim().slice(0, 100)} filetype:bitmap`, prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "1920" })}`;

/** The terms something may be used on, as its record names them. */
export const FREE = /^(public domain|pd\b.*|cc0\b.*|cc by(-sa)? \d(\.\d)?.*|no restrictions)$/i;
const plain = (v: unknown, most: number): string => (typeof v === "string" ? v.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#0?39;|&apos;/g, "’").replace(/&nbsp;/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim().slice(0, most) : "");
const onFiles = (v: unknown): string | null => { try { const u = new URL(String(v)); return u.protocol === "https:" && FILE_HOSTS.includes(u.hostname) ? u.href : null; } catch { return null; } };

/** What a file's record says of whose it is, when, and on what terms. */
export function commonsTerms(i: Record<string, unknown>): { terms: string; credit: string; year: string | null } {
  const m = (i.extmetadata ?? {}) as Record<string, { value?: unknown } | undefined>, terms = plain(m.LicenseShortName?.value, 40), by = plain(m.Artist?.value, 60), year = /\b(1[89]\d\d|20\d\d)\b/.exec(plain(m.DateTimeOriginal?.value, 80))?.[1] ?? null;
  return { terms, year, credit: [by && !/^(unknown|anonymous)/i.test(by) ? by : "", /^(public domain|pd|no restrictions)/i.test(terms) ? "public domain" : terms].filter(Boolean).join(", ") };
}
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
      return [{ id: `commons:${title}`, name: typeof p.title === "string" ? p.title : "", terms, title: title.slice(0, 140), year, credit: [by && !/^(unknown|anonymous)/i.test(by) ? by : "", /^(public domain|pd|no restrictions)/i.test(terms) ? "public domain" : terms].filter(Boolean).join(", "), thumb: file.replace(/\/1920px-/, "/500px-"), file, page: String(i.descriptionurl ?? ""), size: [Math.round(w * k), Math.round(h * k)], ...(about ? { about } : {}) }];
    });
}

/** Free photographs for some words; none when it can't be reached. */
export async function commonsSearch(get: typeof fetch, q: string): Promise<CommonsPicture[]> {
  if (!q.trim()) return [];
  const r = await get(commonsUrl(q), { headers: { "user-agent": COMMONS_AGENT }, signal: AbortSignal.timeout(WAIT_MS) }).catch(() => null);
  return r?.ok ? readCommons(await r.json().catch(() => null)) : [];
}

// ── on a shot (decision 94) ─────────────────────────────────────────────────

/** What went wrong, said on the page. */
export type CommonsProblem = "caway" | "cgone";
export const COMMONS_PROBLEMS: Record<CommonsProblem, string> = {
  caway: "Wikimedia Commons didn’t answer. Try again in a minute.",
  cgone: "That picture can’t be used any more, or its terms have changed. Pick another.",
};
export type CommonsFound = { q: string; list: CommonsPicture[] } | { q: string; problem: CommonsProblem };

/** A search from a shot's page: what it has, or that it didn't answer. Told apart, since "nothing" and "no answer" are different things to do next. */
export async function commonsFor(get: typeof fetch, q: string, wait: (ms: number) => Promise<unknown> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<CommonsFound> {
  /* Asked twice: it turns away a crowd from one address, which is what this app's are, and lets the same one in a moment later. Why is written in the log, where "didn't answer" alone said nothing. */
  /* It says how long to leave it, nine seconds as often as not, and asked sooner it turns the next one away as well (2 Jan 2027: it never once answered a connected chat). */
  let leave = 1200;
  for (let go = 0; go < 2; go++) {
    if (go) await wait(leave);
    const r = await get(commonsUrl(q), { headers: { "user-agent": COMMONS_AGENT, "api-user-agent": COMMONS_AGENT, accept: "application/json" }, signal: AbortSignal.timeout(WAIT_MS) }).catch((e) => { console.error("[commons] no answer", e); return null; });
    /* It says it is too busy with a 200 and an error inside. That is no answer, and never "it has none". */
    const json = r?.ok ? ((await r.json().catch(() => null)) as { error?: unknown } | null) : null;
    if (json && !json.error) return { q, list: readCommons(json) };
    const said = Number(r?.headers?.get("retry-after"));
    if (said > 0) leave = Math.min(LEAVE_MOST_MS, said * 1000 + 300);
    if (r) console.error(`[commons] answered ${r.status}`, JSON.stringify(json?.error ?? null).slice(0, 200));
  }
  return { q, problem: "caway" };
}

const NAMED = /^File:[^|#<>\[\]{}\n]{1,240}$/;
export const commonsItemUrl = (name: string): string =>
  `https://${COMMONS_API}/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", titles: name, prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "1920" })}`;
/**
 * ONE PICTURE, FOR A SHOT. Asked for again by what it is called, so its
 * terms are read as they are now and nothing the page sent is taken on
 * trust, and then its file, from Wikimedia's own file host and nowhere else.
 */
export async function commonsFetch(get: typeof fetch, name: string, most: number): Promise<{ picture: CommonsPicture; bytes: ArrayBuffer; mime: "image/jpeg" | "image/png" } | { problem: CommonsProblem }> {
  if (!NAMED.test(name)) return { problem: "cgone" };
  const asked = await get(commonsItemUrl(name), { headers: { "user-agent": COMMONS_AGENT }, signal: AbortSignal.timeout(WAIT_MS) }).catch(() => null);
  if (!asked?.ok) return { problem: "caway" };
  const json = (await asked.json().catch(() => null)) as { error?: unknown } | null;
  if (!json || json.error) return { problem: "caway" };
  const picture = readCommons(json)[0];
  if (!picture) return { problem: "cgone" };
  try {
    const r = await get(picture.file, { headers: { "user-agent": COMMONS_AGENT }, signal: AbortSignal.timeout(WAIT_MS * 2) });
    const mime = (r.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!r.ok) return { problem: "caway" };
    if (mime !== "image/jpeg" && mime !== "image/png") return { problem: "cgone" };
    const bytes = await r.arrayBuffer();
    return bytes.byteLength && bytes.byteLength <= most ? { picture, bytes, mime } : { problem: "cgone" };
  } catch {
    return { problem: "caway" };
  }
}

export const COMMONS_NOTE = "From Wikimedia Commons: ";
export const commonsRow = (p: CommonsPicture): { credit: string; url: string; licence: string; note: string } => ({ credit: p.credit, url: p.page, licence: p.terms, note: `${COMMONS_NOTE}${p.title}` });

export const COMMONS_HEAD = "Photographs from Wikimedia Commons";
export const COMMONS_SAYS = "Real people, places and things. Each is free to use in a video, credited to who made it.";
export const COMMONS_NONE = "Commons has no photograph for that. Try just the name.";
