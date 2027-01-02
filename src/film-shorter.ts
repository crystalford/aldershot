/**
 * A SHORTER ONE OF THE SAME VIDEO (decision 229). On the owner's list, 30 Dec
 * 2026: "short, medium and long cuts of one film from the same lines".
 *
 * WHAT IT CHOOSES BETWEEN is thoughts and not lines. A line that opens on "he"
 * or "and" belongs to the one before it, somebody heard in a clip belongs to
 * the line that set them up, and a shot with nobody talking belongs to what
 * was said before it: taken apart, any of those makes no sense. So lines that
 * need each other stay or go together.
 *
 * HOW IT CHOOSES is worked out and never a model. The first thought and the
 * last one stay, and any shot he asked to keep. After that a thought is worth
 * more the closer its words are to what the whole video is about, and more
 * with somebody heard in it, a number or a name. What says an earlier thought
 * over again is the first to go. Every one left out says why, and every choice
 * is a tick he can change.
 *
 * THE VIDEO IS NEVER TOUCHED. A shorter one is a copy with lines left out, its
 * recordings and clips still on the lines that stay (src/film-swap-store.ts).
 */
import { contentWords } from "./documents.ts";
import { isKept } from "./film-keep-shot.ts";
import { editShots } from "./film-edit.ts";
import { watchScript, type WatchFilm } from "./film-watch.ts";
import { problems } from "./shorts.ts";

/** Lines that stay or go together. */
export interface Thought { /** Its shots, by what each is known by. */ at: string[]; /** Who says what, in order. */ said: Array<{ theirs: boolean; text: string }>; secs: number; /** It can't be left out by the choosing. */ must: boolean; /** The section it is in. */ head: string }
export interface Length { id: string; name: string; secs: number }

/** Opens on a word that needs what came before. */
const leans = (text: string): boolean => problems({ text, durationMs: 10_000 }).some((p) => p.kind === "starts-mid-sentence" || p.kind === "dangling-referent");
/** A cue that plays off the shot before. */
const OFF_BEFORE = /^\[\s*(?:whip pan|through the (?:eye|frame))\b/i;
const AGAIN = /^\[\s*run it back\b/i;

export function thoughts(film: WatchFilm): Thought[] {
  const out: Thought[] = [], shots = editShots(film);
  let head = "", fresh = true, title = false;
  shots.forEach((s, i) => {
    const w = film.shots[i], card = s.cues.some((c) => /^\[\s*title\b/i.test(c)), words = s.words.trim();
    if (w.h) { head = w.h; fresh = true; }
    const last = out.at(-1), narrated = Boolean(last && !last.said.at(-1)?.theirs && last.said.length);
    /* Onto the one before: nothing said, a word that leans on it, or somebody answering what was just said. Never over the start of a section, and a title card belongs to what follows it. */
    const on = last && !fresh && !card && !(title) && (!words || (s.heard ? narrated : leans(words)) || s.cues.some((c) => AGAIN.test(c)));
    const to = on || (title && last) ? last! : (out.push({ at: [], said: [], secs: 0, must: false, head }), out.at(-1)!);
    to.at.push(s.k); to.secs += s.secs; if (words) to.said.push({ theirs: s.heard, text: words }); if (isKept(w.t)) to.must = true;
    fresh = false; title = card || (title && !words);
  });
  const talked = out.filter((t) => t.said.length);
  if (talked.length) { talked[0].must = true; talked.at(-1)!.must = true; }
  return out.map((t) => ({ ...t, secs: Math.round(t.secs * 10) / 10 }));
}

const wordsOf = (t: Thought): Set<string> => new Set(contentWords(t.said.map((s) => s.text).join(" ")));
const shared = (a: Set<string>, b: Set<string>): number => [...a].filter((w) => b.has(w)).length;

/** The lengths worth offering for a video this long: each clearly shorter than it, and than the one above. */
export function lengthsFor(total: number): Length[] {
  const all: Length[] = [{ id: "two-thirds", name: "Two thirds as long", secs: Math.round((total * 2) / 3) }, { id: "half", name: "Half as long", secs: Math.round(total / 2) }, { id: "three", name: "About three minutes", secs: 180 }, { id: "minute", name: "About a minute", secs: 60 }];
  const out: Length[] = [];
  for (const l of all) if (l.secs >= 20 && l.secs <= (out.at(-1)?.secs ?? total) * 0.8) out.push(l);
  return out;
}

export const AGAIN_SAYS = "Most of this is said earlier.", FAR_SAYS = "Further from what the video is about.", ROOM_SAYS = "Worth having, but there isn’t room for it.";
/** Which to keep for a length, and why each of the others is out. */
export function shorter(all: Thought[], about: string, secs: number): { keep: boolean[]; why: string[]; secs: number } {
  const words = all.map(wordsOf), often = new Map<string, number>();
  for (const w of words) for (const x of w) often.set(x, (often.get(x) ?? 0) + 1);
  /* What it is about: the title and what it argues, and the words it keeps coming back to. */
  const subject = new Set([...contentWords(about), ...[...often].filter(([, n]) => n >= Math.max(3, all.length * 0.15)).map(([w]) => w)]);
  const again = all.map((t, i) => words[i].size >= 3 && !t.must && words.slice(0, i).some((e) => shared(words[i], e) >= words[i].size * 0.7));
  const near = words.map((w) => shared(w, subject));
  const worth = all.map((t, i) => {
    const text = t.said.map((s) => s.text).join(" ");
    return (again[i] ? -10 : 0) + Math.min(4, near[i]) + (t.said.some((s) => s.theirs) ? 1.5 : 0) + (/\d/.test(text) ? 1 : 0) + (/[a-z,] [A-Z][a-z]/.test(text) ? 0.5 : 0) + (t.said.length ? 0 : -5);
  });
  const keep = all.map((t) => t.must);
  let has = all.reduce((n, t, i) => n + (keep[i] ? t.secs : 0), 0);
  for (const i of all.map((_, k) => k).sort((a, b) => worth[b] - worth[a] || a - b)) if (!keep[i] && worth[i] > -5 && has + all[i].secs <= secs * 1.08) { keep[i] = true; has += all[i].secs; }
  return { keep, secs: Math.round(has), why: all.map((_, i) => (keep[i] ? "" : again[i] ? AGAIN_SAYS : near[i] === 0 ? FAR_SAYS : ROOM_SAYS)) };
}

/** The script with only these shots in it. Each section's heading stays with the first shot of it that does; one with nothing left goes. */
export function scriptWith(film: WatchFilm, at: ReadonlySet<string>): string {
  let head: string | undefined, before = true;
  const shots = film.shots.flatMap((s) => {
    if (s.h) head = s.h;
    if (!at.has(s.k)) { before = false; return []; }
    /* A move out of the shot before only works with that shot before it. */
    const t = before ? s.t : s.t.split("\n").filter((l) => !OFF_BEFORE.test(l.trim())).join("\n"), { h: _h, ...rest } = s, out = { ...rest, t, ...(head ? { h: head } : {}) };
    head = undefined; before = true;
    return [out];
  });
  return watchScript({ ...film, shots });
}
