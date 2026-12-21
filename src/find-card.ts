/**
 * A FIND DRAWN AS WHAT IT IS (the upgrade list's fourth swing, second half).
 *
 * A shot Scout found whose footage isn't here is drawn from his checked
 * words. What it is drawn as follows where the words came from:
 *
 *   an article, whose checked words are its headline  → the headline card:
 *       the site, the headline as it ran, the day it ran;
 *   an article, whose checked words are a passage    → the document: the
 *       page with the passage lit and read out, its headline over it, the
 *       site and the day under it (a passage too long to read out on it
 *       is the quote card instead);
 *   anything said (a video, a programme, an episode) → the quote card, the
 *       words typed out, whose they are and when, under them.
 *
 * Every word drawn is the source's: the checked quote, the headline and site
 * GDELT gave for the article, the date it was seen. Nothing is written for it.
 * A link the person pasted (nothing checked) and a find with no words are
 * not drawn, and stay cards.
 */

import type { Find } from "./film-crew.ts";
import { wrap, type Drawing } from "./sketch.ts";

/** An article: its words have a place in it but no time anyone could play to (src/scout-news.ts). */
export const ARTICLE_ADAPTER = "gdelt_news";
export const isArticle = (adapter?: string | null): boolean => adapter === ARTICLE_ADAPTER;
export const OPEN_ARTICLE = "Open the article";
export const IN_ARTICLE = "article";

/** The longest passage the document reads out whole: its seven lines of twenty-four. */
export const PASSAGE_LINES = 7;
export const PASSAGE_WIDTH = 24;

/** "14 Mar 2024", or nothing. */
export function dayOf(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms)) return "";
  const d = new Date(ms);
  return `${d.getUTCDate()} ${d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })} ${d.getUTCFullYear()}`;
}

/** The site an article is from, as its address says it: "theguardian.com". */
export function siteOf(f: Pick<Find, "channel" | "url">): string {
  const named = (f.channel ?? "").trim().replace(/^www\./i, "");
  if (named) return named;
  try {
    return new URL(f.url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

const wordsOf = (s: string): string[] => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").match(/[a-z0-9']+/g) ?? [];

/**
 * Whether the checked words are the headline: every word of the quote is in
 * it, and the quote is most of it. A quote from the article's first line is
 * the headline (src/scout-news.ts reads the headline first).
 */
export function isHeadline(quote: string, headline: string): boolean {
  const q = wordsOf(quote);
  const h = wordsOf(headline);
  if (!q.length || !h.length) return false;
  const inH = new Set(h);
  return q.every((w) => inH.has(w)) && q.length >= Math.ceil(h.length * 0.6);
}

export function findDrawing(f: Find): Drawing | null {
  if (f.yours || !f.quote.trim()) return null;
  const quote = f.quote.trim().slice(0, 400);
  const when = dayOf(f.published);
  if (isArticle(f.adapter)) {
    const site = siteOf(f).slice(0, 80);
    const headline = (f.title ?? "").trim().slice(0, 200);
    /* The checked words are the headline as the page wrote it; when they are all of it, they are what is drawn. */
    if (headline && isHeadline(quote, headline)) return { design: "headline", words: { outlet: site, headline: wordsOf(quote).length >= wordsOf(headline).length ? quote.slice(0, 200) : headline, when } };
    if (wrap(quote, PASSAGE_WIDTH).length <= PASSAGE_LINES) return { design: "document", words: { title: headline || site, passage: quote, page: [site, when].filter(Boolean).join(", ") } };
    return { design: "quote", words: { text: quote, who: [site, headline, when].filter(Boolean).join(", ").slice(0, 160) } };
  }
  const who = [f.channel, f.title].filter(Boolean)[0] ?? "";
  return { design: "quote", words: { text: quote, who: [who.slice(0, 140), when].filter(Boolean).join(", ") } };
}
