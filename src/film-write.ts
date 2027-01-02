/**
 * THE FILM, WRITTEN BACK AS A SCRIPT, WHOLE (decision 106).
 *
 * A connected chat reads a film, changes a line and sends the script back,
 * and what the script leaves out is set aside. It left out a lot. The line of
 * every clip heard in its own sound went the moment the clip came in, since
 * from then on the film says nobody reads it (src/film-clips.ts,
 * withClipSound); and a title card or a quiet clip was never in it at all.
 * The chat that made "Customer Syde Phil" found it, 27 Dec 2026: "if a person
 * or a Claude chat reads the script, changes one line and sends it back,
 * those shots could be set aside."
 *
 * So everything that is in the film is written, in the words a script uses
 * (src/film-cues.ts), and the same text back changes nothing. That is what
 * test/film-write.test.ts holds it to, before the clips are in and after.
 *
 * What is left out is only what a script can't say and doesn't touch: a shot
 * whose picture is still the one it was given for want of another.
 */
import { postAt } from "./film-post-at.ts";
import { asksWritten } from "./film-finish.ts";
import type { Wide } from "./film-wide.ts";
import { overSays } from "./film-over.ts";
import { shotTold, toldSaid } from "./film-told.ts";
import { MUSIC_WORDS, cropSays, hostOf, lookSays, tenths } from "./film-cues.ts";
import type { ComputedBlock, NextClip, SectionRule } from "./film-plan.ts";
import { frozenLink } from "./film-script.ts";
import type { FilmNow } from "./film-store.ts";

/** What is seen, as a cue can hold it: no bracket or bar, which would end it. */
export const cueWords = (t: string): string => t.replace(/[[\]|]/g, " ").replace(/\s+/g, " ").trim();
/** The picture every line starts with (src/film-script.ts, shotsOf), which says nothing the line doesn't. */
const STARTS = /^A drawing for “/;
/** Words that would be read as something else at the start of a cue. */
const readable = (t: string): boolean => Boolean(t) && !/^https?:\/\//i.test(t) && !/^\d{1,3}\s*(?:s|secs?|seconds?)$/i.test(t);

/** To a hundredth, which is as near as a script can say it. */
const at = (n: number): string => tenths(Math.round(n * 100) / 100);
const span = (l: { atS?: number; tillS?: number }): string => (l.atS === undefined ? "" : `${at(l.atS)}${l.tillS !== undefined ? `-${at(l.tillS)}` : ""}`);
const cue = (word: string, parts: Array<string | undefined>): string => `[${word}: ${parts.filter(Boolean).join(" | ")}]`;
const shown = (l: NextClip): string[] => [...(l.crop ? [cropSays(l.crop)] : []), ...(l.look ? lookSays(l.look, l.atS ?? 0) : [])];
const thens = (l: NonNullable<SectionRule["link"]>): string[] =>
  (l.then ?? []).map((n) => cue("then", [n.what === hostOf(n.url) ? "" : cueWords(n.what ?? ""), n.url, span(n), n.who, n.terms, ...shown(n)]));
const seconds = (n: number): string => `${n} second${n === 1 ? "" : "s"}`;

/** The film as a script, in the pieces it is put together from. `shots`, when it is given, is filled with which piece each shot is (src/connect-tools.ts, change_shot). */
export const filmScript = (now: Pick<FilmNow, "film" | "rules"> & { wide?: Wide }): string => [...(now.wide ? asksWritten(now.wide) : []), ...pieces(now)].join("\n\n");
function pieces(now: Pick<FilmNow, "film" | "rules">, shots?: Array<{ section: string; i: number; part: number }>): string[] {
  const acts = now.film.acts.length > 1, out: string[] = [];
  let act = -1;
  for (const s of now.film.sections) {
    /* The last clip in the section, for a freeze to be written as one. */
    let before: SectionRule["link"];
    const lines = s.blocks.map((b, i) => {
      /* What the music does goes under everything else the shot says; on the first shot, from a section's start, over it, as somebody writes it under a heading. */
      const m = b.own?.music, said = m && m !== "plain" ? `[${MUSIC_WORDS[m]}]` : "", text = shot(b, i);
      const how = toldSaid(shotTold(b)), over = overSays(b.own?.over), whole = [text, ...(how ? [how] : []), ...over].join("\n");
      return said ? (i === 0 && (m === "hold" || m === "film") ? `${said}\n\n${whole}` : `${whole}\n${said}`) : whole;
    });
    function shot(b: ComputedBlock, i: number): string {
      /* The newest link is the one the shot plays (src/film-crew.ts, newestFinds). */
      const l = now.rules.filter((r) => r.on && r.kind === "link" && r.link && r.section === s.id && r.block === i).at(-1)?.link;
      const what = cueWords(b.picture.what), kind = b.picture.kind;
      /* The words as the script had them: the film gives a clip's own sound no words of ours, and keeps the ones it was written with. */
      const plain = (["vo", "words", "sync"].includes(b.sound.mode) ? b.sound.under ?? b.sound.text : "").replace(/\s+/g, " ").trim();
      const theirs = b.sound.mode === "sync" && (b.sound.under === undefined || b.sound.said !== undefined);
      /* Somebody else's in quotation marks, as a script has them: a chat reading it knows whose they are. */
      const words = plain && theirs && !/^["“]/.test(plain) ? `"${plain}"` : plain;
      const link = l ? [l.url, span(l), l.who, l.terms, ...shown(l)] : [];
      /* A post is its address and nothing else. */
      const post = kind === "sketch" ? postAt(b.picture.what) : null;
      if (post) return words ? `${words}\n${cue("post", [post])}` : cue("post", [post, seconds(Math.max(1, Math.round(b.dur)))]);
      if (!words) {
        /* A shot nobody talks over, with how long it is on for. Its seconds go beside a clip's own only where they aren't what the part says. */
        const dur = Math.max(1, Math.round(b.dur)), part = l?.atS !== undefined && l.tillS !== undefined ? Math.ceil(l.tillS - l.atS - 0.05) : null;
        if (l) before = l;
        if (l) return [cue(theirs ? "clip" : "quiet", [readable(what) ? what : "", ...link, part === dur || [l, ...(l.then ?? [])].every((x) => x.look?.for) ? undefined : seconds(dur), theirs ? "own sound" : undefined]), ...thens(l)].join("\n");
        return cue(kind === "card" ? "title" : kind === "sketch" ? "draw" : "quiet", [readable(what) ? what : "Quiet", seconds(dur)]);
      }
      const was = frozenLink(before);
      if (l) before = l;
      if (l?.look?.freeze && words && was && l.url === was.url && Math.abs((l.atS ?? 0) - (was.atS ?? 0)) < 0.02 && JSON.stringify(l.crop) === JSON.stringify(was.crop)) return [words, "[freeze]", ...thens(l)].join("\n");
      if (l?.look?.again && theirs && words) return `[run it back: "${words.replace(/^["“”]+|["“”]+$/g, "")}"]`;
      if (l?.look?.cutin && theirs && words) { const { cutin: _in, ...look } = l.look; return cue("cut in", [words, l.url, span(l), l.who, l.terms, ...shown({ ...l, look })]); }
      if (l) return [words, cue("clip", [readable(what) ? what : "", ...link, theirs ? "own sound" : undefined]), ...thens(l)].join("\n");
      /* A picture with no link: said where a cue can say it, so whoever reads this knows what is there. */
      const word = kind === "card" ? "card" : kind === "you" ? "me" : kind === "sketch" ? (STARTS.test(b.picture.what) ? "" : "draw") : kind === "wanted" || kind === "found" || kind === "archive" ? "clip" : "";
      return word && readable(what) ? `${words}\n${cue(word, [what, theirs ? "own sound" : undefined])}` : words;
    }
    if (!lines.length) continue;
    if (acts && s.act !== act) { act = s.act; const a = now.film.acts[act]; out.push(`# ${typeof a === "string" ? a : a.name}`); }
    out.push(`${acts ? "##" : "#"} ${s.title}`);
    lines.forEach((l, i) => { shots?.push({ section: s.id, i, part: out.length }); out.push(l); });
  }
  return out;
}

/** Every shot's part of the script, in the film's order, with the headings it comes under where it is the first there. */
export function partsOf(now: Pick<FilmNow, "film" | "rules">): Array<{ section: string; i: number; text: string; head: string }> {
  const shots: Array<{ section: string; i: number; part: number }> = [], parts = pieces(now, shots);
  return shots.map(({ section, i, part }, k) => ({ section, i, text: parts[part], head: parts.slice(k ? shots[k - 1].part + 1 : 0, part).join("\n\n") }));
}

/** A thing done to a script, undone or done again by itself (src/film-watch.ts). `find` is a shot's part as it is now and `at` where it was seen, for two that read the same; `after` is the part it goes behind, null for the start. */
export type Redo = { do: "put"; find: string; at?: string; text: string } | { do: "out"; find: string; at?: string } | { do: "in"; text: string; after: string | null } | { do: "move"; find: string; at?: string; after: string | null };
/** The script with one of those done, or null where a shot it needs isn't there any more. */
export function redone(now: Pick<FilmNow, "film" | "rules"> & { wide?: Wide }, r: Redo): string | null {
  const shots: Array<{ section: string; i: number; part: number }> = [], parts = pieces(now, shots), first = shots[0]?.part ?? 0;
  const place = (t: string, at?: string): number => shots.find((x) => `${x.section}:${x.i}` === at && parts[x.part] === t)?.part ?? shots.find((x) => parts[x.part] === t)?.part ?? -1;
  const put = (t: string, after: string | null): boolean => { const k = after === null ? first : parts.indexOf(after) + 1; if (after !== null && !k) return false; parts.splice(k, 0, t); return true; };
  if (r.do === "in") { if (!put(r.text, r.after)) return null; }
  else {
    const k = place(r.find, r.at);
    if (k < 0 || (r.do === "out" && shots.length < 2)) return null;
    if (r.do === "put") parts[k] = r.text;
    else { parts.splice(k, 1); if (r.do === "move" && !put(r.find, r.after)) return null; }
  }
  return [...(now.wide ? asksWritten(now.wide) : []), ...parts].join("\n\n");
}

/** The script with one shot's part of it put another way, and what that part was. Null when there is no such shot. */
export function withPart(now: Pick<FilmNow, "film" | "rules">, ref: { section: string; i: number }, text: string | null): { was: string; script: string } | null {
  const shots: Array<{ section: string; i: number; part: number }> = [], parts = pieces(now, shots), at = shots.find((x) => x.section === ref.section && x.i === ref.i);
  if (!at) return null;
  const put = text === null ? parts : parts.map((p, k) => (k === at.part ? text.trim() : p)).filter(Boolean);
  return { was: parts[at.part], script: put.join("\n\n") };
}
