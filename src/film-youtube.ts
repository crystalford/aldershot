/**
 * WHAT GOES UNDER THE FILM ON YOUTUBE (decision 170; the owner, 29 Dec 2026:
 * "a YouTube description: the chapter list plus the sources in order").
 *
 * The film knows its sections and every link it was made from, so both lists
 * are written from it, by rule, and are right for the film as it stands. What
 * it is about is the person's to say, and goes above them.
 *
 * YOUTUBE'S OWN RULES, which it applies without saying when one is broken:
 * chapters start at 0:00, there are at least three, in order, each ten
 * seconds or longer, or none of them is shown; a description holds 5,000
 * characters, and no "<" or ">".
 * (support.google.com/youtube/answer/9884579, "Video chapters")
 */
import { ownFootage } from "./home-fetch.ts";
import { clipsOfFind, type Find } from "./film-crew.ts";
import type { FilmClip } from "./film-clips.ts";
import type { PlayShot } from "./film-player.ts";
import { dayOf, videoKey, whoseClip, type Abouts } from "./video-about.ts";

export const CHAPTER_LEAST_S = 10, CHAPTERS_LEAST = 3, YT_MOST = 5000;
/** Left for what the person says about it. */
const THEIRS = 600;

export interface Chapter { at: number; name: string }
export interface Source { url: string; title: string | null; who: string | null; up: string | null; /** Where in the film it is first seen. */ at: number }
export interface YouTubeWords { text: string; chapters: Chapter[]; /** Why there are none, when there are none. */ noChapters: string | null; sources: Source[]; /** Sources there was no room for. */ left: number }

/** "1:02:05", which is how YouTube reads a time in a film over an hour: "62:05" is not a time to it. */
export const stamp = (s: number): string => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), two = (n: number): string => String(n).padStart(2, "0"); return `${h ? `${h}:${two(m)}` : m}:${two(Math.floor(s % 60))}`; };
/** YouTube refuses these two. */
const plain = (s: string): string => s.replace(/[<>]/g, "").replace(/\s+/g, " ").trim();

/** Where each section starts in the film as it plays, with one too short to be a chapter counted in with the one before it. */
export function chaptersOf(shots: readonly Pick<PlayShot, "section" | "sceneTitle" | "startS" | "dur">[]): Chapter[] {
  const all: Chapter[] = [];
  let was: string | null = null;
  for (const s of shots) { if (s.section !== was && s.sceneTitle?.trim() && s.section) all.push({ at: Math.floor(s.startS), name: plain(s.sceneTitle).slice(0, 100) }); was = s.section; }
  const end = shots.length ? Math.floor(shots.at(-1)!.startS + shots.at(-1)!.dur) : 0, out: Chapter[] = [];
  if (all.length) all[0].at = 0;
  for (const c of all) {
    /* The first is where the film starts whatever it is called; a second one straight after it gives its name to it. */
    if (out.length && c.at - out.at(-1)!.at < CHAPTER_LEAST_S) continue;
    out.push({ ...c });
  }
  if (out.length > 1 && end - out.at(-1)!.at < CHAPTER_LEAST_S) out.pop();
  return out;
}

/** Every video, page and photo the film shows, each once, in the order they are first seen. */
export function sourcesOf(shots: readonly Pick<PlayShot, "section" | "shot" | "startS">[], finds: readonly Find[], clips: readonly FilmClip[], abouts: Abouts): Source[] {
  const seen = new Map<string, Source>();
  for (const s of shots) {
    const here = (r: { section: string; i: number }): boolean => r.section === s.section && r.i === s.shot - 1;
    const files = clips.filter((c) => here(c.ref) && c.stock?.url).sort((a, b) => (a.cut ?? 0) - (b.cut ?? 0)).map((c) => ({ url: c.stock!.url, title: null as string | null, who: c.stock!.credit }));
    const links = finds.filter((f) => here(f.ref)).flatMap(clipsOfFind).map((f) => ({ url: f.url, title: f.title, who: f.channel }));
    /* What is on the shot is what is seen. A link nobody has fetched yet is what will be. */
    for (const x of [...links.filter((l) => !files.length || files.some((f) => videoKey(f.url) === videoKey(l.url))), ...files]) {
      /* Nobody but them can open a page of their own Footage (src/film-own-footage.ts). */
      if (!/^https?:\/\//.test(x.url) || ownFootage(x.url)) continue;
      const k = videoKey(x.url), a = abouts.get(k), had = seen.get(k);
      if (had) { had.title ??= x.title; continue; }
      seen.set(k, { url: tidyUrl(x.url), title: a?.title ?? x.title ?? null, who: whoseClip(x.who, x.url, abouts) || a?.channel || null, up: a?.up ?? null, at: Math.floor(s.startS) });
    }
  }
  return [...seen.values()];
}
/** The video, and not the second of it that was wanted. */
const tidyUrl = (url: string): string => { const k = videoKey(url); return /^[\w-]{11}$/.test(k) ? `https://youtu.be/${k}` : url; };
const NOBODY = /^(?:|\?+|unknown.*|you ?tube|n\/?a|tb[dc])$/i;
const sourceSays = (s: Source, titled: boolean): string => {
  const who = s.who && !NOBODY.test(s.who.trim()) ? plain(s.who) : "", title = titled && s.title ? plain(s.title).slice(0, 100) : "", day = dayOf(s.up) ?? "";
  const words = [title && who && title.toLowerCase() === who.toLowerCase() ? "" : title, who, day].filter(Boolean).join(", ");
  return `${words ? `${words}: ` : ""}${s.url}`;
};

export const CHAPTERS_HEAD = "Chapters", SOURCES_HEAD = "Sources, in the order they appear";
export const NO_CHAPTERS = `YouTube shows chapters when there are three or more of them, each ten seconds or longer. This video has too few sections for that.`;
/** All of it. Where it is more than YouTube takes, the videos' titles go first, and then the last of the sources, and how many is said. */
export function youtubeWords(shots: readonly PlayShot[], finds: readonly Find[], clips: readonly FilmClip[], abouts: Abouts): YouTubeWords {
  const all = chaptersOf(shots), chapters = all.length >= CHAPTERS_LEAST ? all : [], sources = sourcesOf(shots, finds, clips, abouts);
  const top = chapters.length ? `${CHAPTERS_HEAD}\n${chapters.map((c) => `${stamp(c.at)} ${c.name}`).join("\n")}\n` : "", room = YT_MOST - THEIRS - top.length - SOURCES_HEAD.length - 4;
  const size = (l: string[]): number => l.reduce((n, x) => n + x.length + 1, 0);
  let lines = sources.map((s) => sourceSays(s, true)), left = 0;
  if (size(lines) > room) lines = sources.map((s) => sourceSays(s, false));
  while (lines.length && size(lines) > room) { lines.pop(); left++; }
  const text = [top, lines.length ? `${SOURCES_HEAD}\n${lines.join("\n")}\n` : ""].filter(Boolean).join("\n").trim();
  return { text, chapters, noChapters: chapters.length ? null : NO_CHAPTERS, sources, left };
}
