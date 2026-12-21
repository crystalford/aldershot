/**
 * NEWS ARTICLES — WHAT WAS WRITTEN, SEARCHED AND READ.
 *
 * Scout's sources were video, podcasts and television: things said. A video
 * essay leans as much on what was written — the headline as it ran, the line
 * in the third paragraph — and a find from an article is what a headline
 * card or a page with its passage lit is drawn from (src/find-card.ts).
 *
 * THE SEARCH is GDELT's DOC API: news articles worldwide, searched by their
 * words, free and keyless, over the last three months (the API's own
 * window). Each answer is an article's address, its headline, its site and
 * when GDELT first saw it.
 *
 * THE READING is the article itself, fetched as a page — text, never
 * pictures or video (invariant 9 is about audiovisual content), only where
 * the site's robots.txt lets anyone or Aldershot in, and never kept: the scan
 * and the check read it, and what is stored is the quote and the words
 * around it, as for television. Its headline and paragraphs become one VTT
 * cue each, read at a reading pace, so the same scan and the same word-for-
 * word check work on it unchanged. The seconds are where in the article, not
 * a time anyone could play to: a find from an article never says one.
 */

import type { AdapterName, Family, Quota, ScoutAdapter, SourceCandidate } from "./scout-adapters.ts";

/** No key and no daily cap; GDELT asks for no more than one search every five seconds, and gets it (`NEWS_GAP_MS`). */
export const NEWS_QUOTA: Quota = { daily: 0, scope: "none", perSearch: 0, perMetadata: 0, unit: "search" };

export const GDELT_DOC_API = "https://api.gdeltproject.org/api/v2/doc/doc";

/** How many articles one search asks for. */
export const NEWS_ASKED = 25;

/** GDELT's own rule: one request every five seconds. A little over, so the clock's edge never decides. */
export const NEWS_GAP_MS = 5_200;

/** The kinds of query articles answer: the subject in its own words, and its counter. The crowd's words and seeds are video's. */
export const ARTICLE_FAMILIES: readonly Family[] = ["direct", "counter"];

/** Where a source's words are, when it is an article: read by `transcriptText` (src/scout-gdelt.ts). */
export const ARTICLE = "news-article:";

/** The name the fetcher gives, so a site's robots.txt can say no to it by name. */
export const NEWS_AGENT = "Aldershot";
export const NEWS_UA = "Mozilla/5.0 (compatible; Aldershot/1.0; +https://aldershot.io)";

/** The address of one search: the words as a phrase, English articles, as a list. */
export function newsUrl(query: string, asked = NEWS_ASKED): string {
  const words = query.replace(/["()]/g, " ").replace(/\s+/g, " ").trim();
  const u = new URL(GDELT_DOC_API);
  u.searchParams.set("query", `${words.includes(" ") ? `"${words}"` : words} sourcelang:english`);
  u.searchParams.set("mode", "artlist");
  u.searchParams.set("format", "json");
  u.searchParams.set("maxrecords", String(asked));
  u.searchParams.set("sort", "hybridrel");
  return u.toString();
}

const str = (v: unknown): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

/** GDELT's 20241214T121500Z, as milliseconds; anything else, nothing. */
export function seenDate(v: unknown): number | undefined {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(str(v));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : undefined;
}

/**
 * A headline as GDELT writes it, put back as it ran: GDELT spaces out its
 * punctuation ("up to 8 . 25 % interest", "India : Trump", "Trump ' s").
 * Read on the live API from CI on 21 Dec 2026.
 */
export function tidyTitle(t: string): string {
  return t
    .replace(/ ' (s|t|re|ve|ll|d|m)\b/gi, "'$1")
    .replace(/(\d) \. (\d)/g, "$1.$2")
    .replace(/(\d) , (\d{3})/g, "$1,$2")
    .replace(/ ([.,:;!?%)\]’'])(?=\s|$|[a-z])/gi, (_, p: string) => p)
    .replace(/([(\[]) /g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The API's answer, as candidates. An article that isn't on http(s) or has no
 * headline is dropped; one address is one article. An answer that isn't the
 * documented shape throws, saying what it was — including GDELT's own
 * sentence when a search came too soon after the last.
 */
export function parseArticles(body: string): SourceCandidate[] {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new Error(`GDELT news answered with something that isn't JSON: ${body.slice(0, 160).replace(/\s+/g, " ")}`);
  }
  if (json && typeof json === "object" && !Object.keys(json).length) return [];
  const list = (json as { articles?: unknown }).articles;
  if (!Array.isArray(list)) throw new Error(`GDELT news answered without a list of articles: keys ${Object.keys((json as object) ?? {}).join(", ") || "none"}`);
  const out: SourceCandidate[] = [];
  const seen = new Set<string>();
  for (const a of list as Array<Record<string, unknown>>) {
    const url = str(a.url);
    const title = tidyTitle(str(a.title));
    if (!/^https?:\/\/[^\s/]+\.[^\s/]+/.test(url) || !title || seen.has(url)) continue;
    seen.add(url);
    const when = seenDate(a.seendate);
    out.push({
      adapter: "gdelt_news",
      externalId: url,
      url,
      title,
      ...(str(a.domain) ? { channel: str(a.domain) } : {}),
      ...(when !== undefined ? { publishedAt: when } : {}),
      kind: "news",
      transcript: "native",
      transcriptUrl: `${ARTICLE}${url}`,
    });
  }
  return out;
}

/* ── robots.txt ────────────────────────────────────────────────────────── */

/**
 * Whether robots.txt lets `agent` read `path`: the group that names the agent,
 * else the group for everyone; the longest rule that matches wins, Allow on a
 * tie (RFC 9309). `*` and `$` in rules are honoured. No group, no rule: yes.
 */
export function robotsAllow(robots: string, path: string, agent = NEWS_AGENT): boolean {
  const groups: Array<{ agents: string[]; rules: Array<{ allow: boolean; pat: string }> }> = [];
  let cur: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) groups.push((cur = { agents: [], rules: [] }));
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
    } else if ((key === "allow" || key === "disallow") && cur) {
      lastWasAgent = false;
      if (val) cur.rules.push({ allow: key === "allow", pat: val });
    } else lastWasAgent = false;
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && agent.toLowerCase().includes(a)));
  const use = mine.length ? mine : groups.filter((g) => g.agents.includes("*"));
  let best: { allow: boolean; len: number } | null = null;
  for (const r of use.flatMap((g) => g.rules)) {
    const re = new RegExp("^" + r.pat.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$|\$$/, "$"));
    if (!re.test(path)) continue;
    if (!best || r.pat.length > best.len || (r.pat.length === best.len && r.allow)) best = { allow: r.allow, len: r.pat.length };
  }
  return best ? best.allow : true;
}

/* ── The article's words ───────────────────────────────────────────────── */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "\u2019", lsquo: "\u2018", ldquo: "\u201C", rdquo: "\u201D", mdash: "\u2014", ndash: "\u2013", hellip: "\u2026" };

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
    }
    return ENTITIES[e.toLowerCase()] ?? all;
  });
}

const plain = (html: string): string => decode(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const wordCount = (s: string): number => s.split(" ").filter(Boolean).length;

/** Most paragraphs read from one article, and most characters: a long read is still one source. */
export const ARTICLE_PARAS = 80;
export const ARTICLE_CHARS = 40_000;
/** A paragraph shorter than this is a caption, a byline or a button. */
export const PARA_WORDS = 8;

/**
 * An article page's headline and paragraphs, in order. What isn't the story
 * goes first — scripts, navigation, headers, footers, asides, forms, figures
 * and their captions — and the `<article>` is read when there is one with a
 * story's worth of words in it. A page with no paragraphs gives nothing.
 */
export function articleParts(html: string): { headline: string; paragraphs: string[] } {
  let h = html.replace(/<!--[\s\S]*?-->/g, " ");
  const headline = plain((/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(h) ?? [])[1] ?? "") || decode(str((/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(h) ?? [])[1]));
  h = h.replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|figure|figcaption|button|template)\b[\s\S]*?<\/\1>/gi, " ");
  const paras = (s: string) => [...s.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => plain(m[1])).filter((p) => wordCount(p) >= PARA_WORDS);
  const inArticle = [...h.matchAll(/<article\b[\s\S]*?<\/article>/gi)].map((m) => paras(m[0])).sort((a, b) => b.join(" ").length - a.join(" ").length)[0] ?? [];
  const all = inArticle.join(" ").split(" ").length >= 120 ? inArticle : paras(h);
  const out: string[] = [];
  let chars = 0;
  for (const p of all) {
    if (out.includes(p)) continue;
    if (out.length >= ARTICLE_PARAS || chars + p.length > ARTICLE_CHARS) break;
    out.push(p);
    chars += p.length;
  }
  return { headline, paragraphs: out };
}

/** Reading pace: the seconds a paragraph is given, so a quote's place is where in the article it is. */
export const READ_WPS = 4;

const stamp = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${x.toFixed(3).padStart(6, "0")}`;
};

/** The headline and the paragraphs as VTT, one cue each, end to end. Nothing to read, null. */
export function articleVtt(parts: { headline: string; paragraphs: string[] }): string | null {
  const blocks = [parts.headline, ...parts.paragraphs].map((s) => s.replace(/-->/g, "->").trim()).filter(Boolean);
  if (!parts.paragraphs.length) return null;
  let at = 0;
  const cues = blocks.map((b) => {
    const len = Math.max(1, Math.round((wordCount(b) / READ_WPS) * 1000) / 1000);
    const cue = `${stamp(at)} --> ${stamp(at + len)}\n${b}`;
    at = Math.round((at + len) * 1000) / 1000;
    return cue;
  });
  return `WEBVTT\n\n${cues.join("\n\n")}\n`;
}

/** Most bytes read of a page. Past this it is not an article. */
export const PAGE_MAX_CHARS = 3_000_000;

/** Each site's robots.txt, for as long as this worker lives. */
const robotsSeen = new Map<string, string | null>();

/**
 * An article's words as VTT, read from its address. Said why when it can't
 * be: robots.txt says no, the page isn't there, isn't a page, or has no
 * paragraphs. Never throws.
 */
export async function readArticle(url: string, get: typeof fetch = fetch): Promise<{ ok: boolean; status: number; text: string; why?: string }> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { ok: false, status: 400, text: "", why: "not an address" };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, status: 400, text: "", why: "not a web page" };
  try {
    if (!robotsSeen.has(u.origin)) {
      const r = await get(`${u.origin}/robots.txt`, { headers: { "user-agent": NEWS_UA }, signal: AbortSignal.timeout(8_000) }).catch(() => null);
      robotsSeen.set(u.origin, r && r.ok ? (await r.text()).slice(0, 500_000) : null);
    }
    const robots = robotsSeen.get(u.origin);
    if (robots && !robotsAllow(robots, u.pathname + u.search)) return { ok: false, status: 403, text: "", why: "the site's robots.txt asks not to" };
    const res = await get(u.toString(), { headers: { "user-agent": NEWS_UA, accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return { ok: false, status: res.status, text: "", why: `the site said ${res.status}` };
    if (!/html/i.test(res.headers.get("content-type") ?? "")) return { ok: false, status: 415, text: "", why: "not a page" };
    const vtt = articleVtt(articleParts((await res.text()).slice(0, PAGE_MAX_CHARS)));
    return vtt ? { ok: true, status: 200, text: vtt } : { ok: false, status: 422, text: "", why: "no paragraphs to read" };
  } catch (err) {
    return { ok: false, status: 504, text: "", why: err instanceof Error ? err.message : "the site didn't answer" };
  }
}

/** For the tests: forget the robots.txt read so far. */
export const forgetRobots = (): void => robotsSeen.clear();

export interface NewsOptions {
  fetch?: typeof fetch;
  /** The wait between searches; the tests pass none. */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export function newsAdapter(opts: NewsOptions = {}): ScoutAdapter {
  const get = opts.fetch ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const name: AdapterName = "gdelt_news";
  let last = 0;
  const turn = async () => {
    const wait = last + NEWS_GAP_MS - now();
    if (last && wait > 0) await sleep(wait);
    last = now();
  };
  return {
    name,
    quota: NEWS_QUOTA,
    async search(query: string, _family: Family): Promise<SourceCandidate[]> {
      if (!query.trim()) return [];
      await turn();
      let res = await get(newsUrl(query), { signal: AbortSignal.timeout(20_000) });
      /* Too soon for GDELT, whoever else on this address asked (CI's first
         probe met this): one more try, a full turn later, then the refusal. */
      if (res.status === 429) {
        last = now() + NEWS_GAP_MS;
        await turn();
        res = await get(newsUrl(query), { signal: AbortSignal.timeout(20_000) });
      }
      if (!res.ok) throw new Error(`GDELT news: HTTP ${res.status}`);
      return parseArticles(await res.text());
    },
  };
}
