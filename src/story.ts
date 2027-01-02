/**
 * ONE STORY, EVERY TIME IT WAS TOLD (decision 268). On the owner's list, 1 Jan
 * 2027: a story tracker, one story with every version told.
 *
 * WHY. Somebody who talks for years tells the same stories again, and a story
 * told six times isn't the same six times. Finding that out meant searching a
 * word, opening each video, and keeping the versions side by side by hand.
 *
 * HOW A TELLING IS FOUND. A story has a name and the words that come up when
 * it is told. Each of their videos whose words have been read is gone through
 * a passage at a time (src/said-by-year.ts): a run of passages with two of the
 * story's words in it, or its only one, is a telling. One of its words alone
 * is not: everybody says "boss". One that isn't this story is taken out by
 * hand, once, and stays out.
 *
 * WHAT CHANGED. A number said about the same thing in two tellings and not the
 * same number is laid side by side, with the day of each. That is all it
 * says: two numbers for two nights would look just the same, captions mishear,
 * and who is talking isn't known. Both are there to be heard. No model is
 * asked anything, and it costs nothing.
 */
import { youtubeId } from "./find-embed.ts";
import { saidSoFar } from "./film-said-where.ts";
import type { LibItem } from "./footage-library.ts";
import { groupsOf } from "./footage-library.ts";
import { ulid } from "./id.ts";
import { numbersAt } from "./said-clash.ts";
import { passagesOf, root, tells, type Passage } from "./said-by-year.ts";

export const STORIES_MOST = 60, WORDS_MOST = 24, TELLINGS_MOST = 80, VIDEOS_MOST = 400, OUT_MOST = 300;
/** Two parts of one telling are this near, and no telling is longer than this. */
const NEAR_S = 45, LONG_S = 300;

export interface Story { id: string; groupId: string; name: string; words: string[]; /** The tellings taken out of it by hand. */ out: string[] }
type Raw = { id: string; group_id: string; name: string; words: string; not_it: string };
const storyOf = (r: Raw): Story => ({ id: r.id, groupId: r.group_id, name: r.name, words: JSON.parse(r.words) as string[], out: JSON.parse(r.not_it) as string[] });
const COLUMNS = "id, group_id, name, words, not_it";

/** The words a story is known by, as typed: one or a few at a time, with commas between. */
export const storyWords = (t: string): string[] => {
  const seen = new Set<string>();
  return t.split(/[,\n;]+/).map((w) => w.replace(/["“”]/g, "").replace(/\s+/g, " ").trim().slice(0, 40)).filter((w) => { const k = tells(w).join(" "); return k && !seen.has(k) && Boolean(seen.add(k)); }).slice(0, WORDS_MOST);
};
export async function storiesOn(db: D1Database, userId: string, groupId: string): Promise<Story[]> {
  const { results } = await db.prepare(`SELECT ${COLUMNS} FROM person_stories WHERE user_id = ? AND group_id = ? AND off = 0 ORDER BY created_at DESC LIMIT ?`).bind(userId, groupId, STORIES_MOST).all<Raw>();
  return (results ?? []).map(storyOf);
}
export async function getStory(db: D1Database, userId: string, id: string): Promise<Story | null> {
  const r = await db.prepare(`SELECT ${COLUMNS} FROM person_stories WHERE id = ? AND user_id = ? AND off = 0`).bind(id, userId).first<Raw>();
  return r ? storyOf(r) : null;
}
/** A story kept on somebody's file, or the words of one that is there already changed. Nothing when there is no name, no words, or no such person of theirs. */
export async function keepStory(db: D1Database, userId: string, groupId: string, s: { id?: string; name: string; words: string[] }, at = Date.now()): Promise<string | null> {
  const name = s.name.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name || !s.words.length || !(await groupsOf(db, userId)).some((g) => g.id === groupId)) return null;
  const have = await storiesOn(db, userId, groupId), was = have.find((x) => (s.id ? x.id === s.id : x.name.toLowerCase() === name.toLowerCase()));
  if (was) { await db.prepare("UPDATE person_stories SET name = ?, words = ? WHERE id = ? AND user_id = ?").bind(name, JSON.stringify(s.words), was.id, userId).run(); return was.id; }
  if (s.id || have.length >= STORIES_MOST) return null;
  const id = ulid();
  await db.prepare("INSERT INTO person_stories (id, user_id, group_id, name, words, not_it, created_at, off) VALUES (?, ?, ?, ?, ?, '[]', ?, 0)").bind(id, userId, groupId, name, JSON.stringify(s.words), at).run();
  return id;
}
/** Nothing is thrown away: it is switched off, and can be put back. */
export const dropStory = async (db: D1Database, userId: string, id: string, off = true): Promise<void> => { await db.prepare("UPDATE person_stories SET off = ? WHERE id = ? AND user_id = ?").bind(off ? 1 : 0, id, userId).run(); };
/** A telling that isn't this story, taken out, or all of them put back. */
export async function notIt(db: D1Database, userId: string, story: Story, telling: string | null): Promise<void> {
  const out = telling === null ? [] : [...new Set([...story.out, telling])].slice(-OUT_MOST);
  await db.prepare("UPDATE person_stories SET not_it = ? WHERE id = ? AND user_id = ?").bind(JSON.stringify(out), story.id, userId).run();
}

// ── found ───────────────────────────────────────────────────────────────

/** A number said in a telling: what it is, what it is a number of, and which of the telling's words say it. */
export interface SaidNumber { n: number; of: string; words: string; at: number; till: number }
export interface Telling { /** What it is taken out by: its video, and about where in it. */ key: string; item: string; from: number; to: number; text: string; /** Which of its words are the story's, by their place. */ marks: number[]; numbers: SaidNumber[] }

/** The tellings of a story in one video. */
export function tellingsIn(passages: readonly Passage[], words: readonly string[], item: string): Telling[] {
  const things = words.map(tells).filter((t) => t.length), need = Math.min(2, things.length), out: Telling[] = [];
  if (!need) return out;
  const hit = passages.map((p) => { const r = new Set(p.text.split(/\s+/).map(root)); return things.flatMap((t, i) => (t.every((w) => r.has(w)) ? [i] : [])); });
  let first = -1, last = -1, had = new Set<number>();
  const end = (): void => {
    if (first >= 0 && had.size >= need) {
      const some = passages.slice(first, last + 1), all = some.flatMap((p) => p.text.split(/\s+/)), mine = new Set([...had].flatMap((i) => things[i]!));
      out.push({ key: `${item}|${Math.round(some[0]!.from)}`, item, from: some[0]!.from, to: some.at(-1)!.to, text: all.join(" "), marks: all.flatMap((w, i) => (mine.has(root(w)) ? [i] : [])), numbers: numbersAt(all).filter((n) => n.of).map((n) => ({ n: n.n, of: n.of, words: all.slice(n.at, n.till + 1).join(" "), at: n.at, till: n.till })) });
    }
    first = last = -1; had = new Set();
  };
  hit.forEach((h, i) => {
    if (!h.length) return;
    if (first >= 0 && (passages[i]!.from - passages[last]!.to > NEAR_S || passages[i]!.to - passages[first]!.from > LONG_S)) end();
    if (first < 0) first = i;
    last = i;
    for (const x of h) had.add(x);
  });
  end();
  return out;
}
/** Whether a telling was taken out: the same video, at about the same place, since captions read again don't fall in quite the same passages. */
export const isOut = (t: Pick<Telling, "item" | "from">, out: readonly string[]): boolean => out.some((k) => { const i = k.lastIndexOf("|"); return k.slice(0, i) === t.item && Math.abs(Number(k.slice(i + 1)) - t.from) < NEAR_S; });

export interface Told extends Telling { title: string; day: string | null; url: string | null }
/** Something a number was given for in two tellings or more, and not the same number each time: each number, and the tellings that gave it. */
export interface Change { of: string; said: Array<{ n: number; words: string; in: number[] }> }
/** What doesn't stay the same. A telling that gives two numbers for a thing has both; only numbers that two tellings don't share count. */
export function changesIn(all: readonly Pick<Telling, "numbers">[]): Change[] {
  const by = new Map<string, Map<number, { words: string; in: number[] }>>();
  all.forEach((t, k) => { for (const x of t.numbers) { const m = by.get(x.of) ?? new Map<number, { words: string; in: number[] }>(); by.set(x.of, m); const v = m.get(x.n) ?? { words: x.words, in: [] }; m.set(x.n, v); if (!v.in.includes(k)) v.in.push(k); } });
  return [...by].flatMap(([of, m]) => {
    const tellings = [...new Set([...m.values()].flatMap((v) => v.in))], set = (k: number): string => [...m].flatMap(([n, v]) => (v.in.includes(k) ? [n] : [])).join();
    const apart = tellings.some((a) => tellings.some((b) => a < b && ![...m.values()].some((v) => v.in.includes(a) && v.in.includes(b))));
    return m.size > 1 && apart && new Set(tellings.map(set)).size > 1 ? [{ of, said: [...m].map(([n, v]) => ({ n, ...v })).sort((a, b) => a.in[0]! - b.in[0]! || a.n - b.n) }] : [];
  }).sort((a, b) => new Set(b.said.flatMap((s) => s.in)).size - new Set(a.said.flatMap((s) => s.in)).size).slice(0, 12);
}

export interface Tellings { told: Told[]; changes: Change[]; /** Taken out by hand. */ out: number; /** How many of their videos had their words read, and how many haven't yet. */ read: number; unread: number }
/** Every telling in somebody's videos, by the day each went up. `videos` are the ones in their file (src/person-file.ts): the library leaves out a clip whose own file hasn't come, and what is said in it can be known all the same. */
export async function tellingsOf(db: D1Database, userId: string, story: Story, videos: readonly LibItem[]): Promise<Tellings> {
  const by = new Map(videos.map((v) => [v.id, v])), found: Telling[] = [], look = (item: string, p: Passage[]): void => { found.push(...tellingsIn(p, story.words, item)); };
  /* Cheap first: hours of talk are made into passages only where the start of one of its words is somewhere in them. */
  const starts = story.words.flatMap(tells).map((r) => r.slice(0, Math.max(3, r.length - 1))), worth = (t: string): boolean => { const l = t.toLowerCase(); return starts.some((s) => l.includes(s)); };
  const mine = videos.flatMap((v) => (v.id.startsWith("s:") ? [v.id.slice(2)] : [])).slice(0, VIDEOS_MOST), yt = new Map(videos.flatMap((v) => { const id = v.id.startsWith("s:") || !v.url ? null : youtubeId(v.url); return id ? [[id, v.id] as const] : []; }));
  let read = 0;
  for (let i = 0; i < mine.length; i += 12) {
    const { results } = await db.prepare("SELECT g.source_id AS id, g.start_ms, g.end_ms, g.text FROM segments g JOIN sources s ON s.id = g.source_id WHERE s.user_id = ? AND s.deleted_at IS NULL AND s.transcript_state = 'ready' AND s.id IN (SELECT value FROM json_each(?)) ORDER BY g.source_id, g.start_ms").bind(userId, JSON.stringify(mine.slice(i, i + 12))).all<{ id: string; start_ms: number; end_ms: number; text: string }>();
    const of = new Map<string, Array<{ s: number; e: number; t: string }>>();
    for (const r of results ?? []) of.set(r.id, [...(of.get(r.id) ?? []), { s: r.start_ms / 1000, e: r.end_ms / 1000, t: r.text }]);
    for (const [id, lines] of of) { read += 1; if (lines.some((l) => worth(l.t))) look(`s:${id}`, passagesOf(lines, id)); }
  }
  const far = await saidSoFar(db, userId, [...yt.keys()].slice(0, VIDEOS_MOST), (id, lines) => { if (lines.some((l) => worth(l.t))) look(yt.get(id)!, passagesOf(lines, id)); });
  read += far.read.length;
  const all = found.map((t) => { const v = by.get(t.item)!; return { ...t, title: v.title, day: v.dated ? v.day : null, url: v.url }; }).sort((a, b) => (a.day ?? "9999").localeCompare(b.day ?? "9999") || a.item.localeCompare(b.item) || a.from - b.from);
  const told = all.filter((t) => !isOut(t, story.out)).slice(0, TELLINGS_MOST);
  return { told, changes: changesIn(told), out: all.filter((t) => isOut(t, story.out)).length, read, unread: Math.max(0, mine.length + yt.size - read - far.silent.length) };
}

/** What changed in one line: three days in 2014, four days in 2019. */
export const changeSays = (c: Change, told: readonly Pick<Told, "day">[]): string => c.said.map((s) => `“${s.words.replace(/[.,;:!?]+$/, "")}” (${s.in.map((k) => told[k]!.day ?? "no date").join(", ")})`).join("; ");
/** The story as a chat reads it. */
export function storyText(s: Story, t: Tellings, page: string): string {
  const at = (x: Told): string => { const id = x.url ? youtubeId(x.url) : null, m = Math.floor(x.from / 60), time = `${m}:${String(Math.floor(x.from % 60)).padStart(2, "0")}`; return id ? `https://www.youtube.com/watch?v=${id}&t=${Math.floor(x.from)}s` : `${x.url ?? "their own recording"} at ${time}`; };
  return [
    `“${s.name}”, told ${t.told.length} ${t.told.length === 1 ? "time" : "times"} in the ${t.read} of their videos whose words have been read${t.unread ? `; ${t.unread} haven't been` : ""}. Found by these words: ${s.words.join(", ")}. Its page: ${page}`,
    t.changes.length ? `NUMBERS THAT AREN'T THE SAME IN EVERY TELLING. Two numbers can be about two different things, and captions mishear, so listen to both before calling it a change:\n${t.changes.map((c) => `- ${changeSays(c, t.told)}`).join("\n")}` : "No number in it changes from one telling to another, as far as the captions have it.",
    `EVERY TELLING, by the day its video went up:\n${t.told.slice(0, 40).map((x) => `- ${x.day ?? "no date"}, “${x.title}”, ${at(x)}: ${x.text.slice(0, 900)}`).join("\n") || "None found. Other words for it may find one."}`,
    "The words are from captions, which make mistakes and don't say who is talking. Quote one only after looking at the clip.",
  ].join("\n\n");
}
