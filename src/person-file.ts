/**
 * EVERYTHING ABOUT ONE PERSON, IN ONE FILE (decision 260). On the owner's
 * list, 1 Jan 2027: a file on somebody that every video about them shares.
 *
 * WHY. He makes more than one video about the same person, and each started
 * from nothing: what they had said was in the last one's script, what he had
 * already said about them was in the one before, and the dates were in a chat.
 *
 * IT IS READ, NOT COPIED. The person is a group of his footage (decision 197:
 * a name, and the words that put a video in it), so a video that comes in
 * tomorrow is in the file by itself. What they have said is every clip of
 * theirs that is heard in any project, and every quote saved to one; what he
 * has said about them is every line of his own that names them; and the
 * notes, figures and questions are the ones saved with their name on. Only
 * what belongs to no project is kept here: a fact, its day and where it is
 * from.
 *
 * NOBODY IS SAID TO HAVE SAID ANYTHING by this. A clip is theirs because of
 * the name on it, and the file says so; who is talking in it is for him to
 * hear. No model is asked anything, and it costs nothing.
 */
import { videoKey } from "./video-about.ts";
import { youtubeId } from "./find-embed.ts";
import { getFilmPlan, filmNow } from "./film-store.ts";
import { groupsOf, type Group, type LibItem, wordsFit } from "./footage-library.ts";
import { ulid } from "./id.ts";
import { clock } from "./footage-parts.ts";

/** A quote of theirs: in a project's script, or only saved in one. */
export interface Quote { /** What it is picked by. */ id: string; words: string; what: string; who: string | null; url: string | null; from: number; till: number | null; /** The day its video went up. */ day: string | null; terms: string | null; in: Array<{ id: string; name: string; /** The shot it is on; none where it is only saved there. */ at: string | null }> }
export interface Line { words: string; film: string; name: string; at: string }
export interface Noted { id: string; kind: "note" | "figures" | "question" | "fact"; words: string; day: string | null; url: string | null; /** Where it was saved, and nothing for one kept in the file itself. */ film: string | null; name: string | null }
export interface PersonFile { group: Group; videos: LibItem[]; quotes: Quote[]; lines: Line[]; notes: Noted[]; films: Array<{ id: string; name: string }> }

export const FILMS_MOST = 30, NOTES_MOST = 500, FACT_MAX = 2000;
const key = (t: string): string => t.toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** The group meant by a name: called that, or with it as one of its words. */
export const fileOn = (groups: readonly Group[], name: string): Group | null => { const k = key(name); return (k && (groups.find((g) => key(g.name) === k) ?? groups.find((g) => g.words.some((w) => key(w) === k)) ?? groups.find((g) => ` ${key(g.name)} `.includes(` ${k} `)))) || null; };
/** One of their names is said in it. */
export const names = (words: readonly string[], text: string | null | undefined): boolean => Boolean(text) && wordsFit(words, { title: text!, who: null });
export const dayIn = (d: string | null | undefined): string | null => (/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test((d ?? "").trim()) ? d!.trim() : null);

/** Everything on one person. `items` is his library, read by the page already. */
export async function personFile(db: D1Database, userId: string, groupId: string, items: readonly LibItem[]): Promise<PersonFile | null> {
  const group = (await groupsOf(db, userId)).find((g) => g.id === groupId);
  if (!group) return null;
  const videos = items.filter((i) => i.groups.includes(group.id)), by = new Map(videos.map((v) => [v.id, v])), words = [...new Set([group.name, ...group.words])];
  const [plans, pieces, facts] = await Promise.all([
    db.prepare("SELECT p.id, p.title, f.plan FROM film_plans f JOIN v2_projects p ON p.id = f.project_id WHERE p.user_id = ? AND p.deleted_at IS NULL ORDER BY f.updated_at DESC LIMIT 200").bind(userId).all<{ id: string; title: string | null; plan: string }>(),
    db.prepare("SELECT m.id, m.kind, m.words, m.who, m.note, m.url, m.title, m.from_s, m.to_s, m.created_at, p.id AS pid, p.title AS name FROM material m JOIN v2_projects p ON p.id = m.project_id WHERE m.user_id = ? AND p.deleted_at IS NULL AND m.off_at IS NULL AND m.kind IN ('quote', 'clip', 'note', 'figures', 'question') ORDER BY m.created_at DESC LIMIT 5000").bind(userId).all<{ id: string; kind: string; words: string; who: string | null; note: string | null; url: string | null; title: string | null; from_s: number | null; to_s: number | null; pid: string; name: string | null }>(),
    db.prepare("SELECT id, words, day, url FROM person_facts WHERE user_id = ? AND group_id = ? AND off = 0 ORDER BY created_at DESC LIMIT ?").bind(userId, group.id, NOTES_MOST).all<{ id: string; words: string; day: string | null; url: string | null }>(),
  ]);
  /* Only a project that has one of their videos or says their name is gone through. */
  const used = new Set(videos.flatMap((v) => v.films.map((f) => f.id)));
  const some = (plans.results ?? []).filter((p) => used.has(p.id) || names(words, p.plan.replace(/\\n/g, " "))).slice(0, FILMS_MOST);
  const quotes = new Map<string, Quote>(), lines: Line[] = [], films = new Map<string, string>();
  const keep = (q: Omit<Quote, "id" | "in">, at: Quote["in"][number]): void => {
    const k = `${key(q.words).slice(0, 160)}|${q.url ? videoKey(q.url) : ""}`, had = quotes.get(k);
    if (!had) quotes.set(k, { ...q, id: k, in: [at] });
    else if (!had.in.some((x) => x.id === at.id && x.at === at.at)) had.in.push(at);
    films.set(at.id, at.name);
    /* A clip whose file hasn't come yet is in no library, and its video is theirs all the same. */
    const v = q.url ? videoKey(q.url) : "";
    if (v && !by.has(v)) { const it: LibItem = { id: v, kind: "web", title: q.what || q.who || group.name, who: q.who, day: q.day, dated: Boolean(q.day), secs: null, url: q.url, picture: null, frame: null, films: [{ id: at.id, name: at.name, used: at.at ? 1 : 0 }], edits: 0, coming: false, added: 0, groups: [group.id] }; by.set(v, it); videos.push(it); }
  };
  const theirs = (url: string | null, what: string | null, who: string | null): LibItem | boolean => (url && by.get(videoKey(url))) || names(words, what) || wordsFit(words, { title: "", who });
  for (const { id, title } of some) {
    const plan = await getFilmPlan(db, id), now = plan ? await filmNow(db, id, plan) : null, name = title || "Untitled";
    for (const s of now?.film.sections ?? []) for (const [i, b] of s.blocks.entries()) {
      if (!now) continue;
      const at = `${s.id}:${i}`, find = now.finds.filter((f) => f.ref.section === s.id && f.ref.i === i).at(-1), sound = b.sound;
      if (sound.mode === "sync") {
        const said = (sound.said ?? sound.under ?? sound.text ?? "").trim(), is = find && theirs(find.url, b.picture.what, find.channel);
        if (said && is) keep({ words: said, what: b.picture.what || find.title || "", who: find.channel, url: find.url, from: find.startS, till: find.tillS ?? null, day: (typeof is === "object" && is.dated ? is.day : null) ?? now.abouts?.get(videoKey(find.url))?.up ?? null, terms: find.terms ?? null }, { id, name, at });
      } else if ((sound.mode === "vo" || sound.mode === "words") && names(words, sound.text)) { lines.push({ words: sound.text.trim(), film: id, name, at }); films.set(id, name); }
    }
  }
  const notes: Noted[] = (facts.results ?? []).map((f) => ({ id: f.id, kind: "fact", words: f.words, day: f.day, url: f.url, film: null, name: null }));
  for (const p of pieces.results ?? []) {
    const name = p.name || "Untitled", is = theirs(p.url, `${p.title ?? ""} ${p.note ?? ""}`, p.who), said = (p.kind === "clip" ? p.note : p.words)?.trim() ?? "";
    if (p.kind === "quote" || p.kind === "clip") {
      if (said && is) keep({ words: said, what: p.title ?? p.note ?? "", who: p.who, url: p.url, from: p.from_s ?? 0, till: p.to_s, day: typeof is === "object" && is.dated ? is.day : null, terms: null }, { id: p.pid, name, at: null });
    } else if ((is || names(words, p.words)) && notes.length < NOTES_MOST) { notes.push({ id: p.id, kind: p.kind as Noted["kind"], words: p.words || p.note || "", day: null, url: p.url, film: p.pid, name }); films.set(p.pid, name); }
  }
  const late = "9999";
  return { group, videos, quotes: [...quotes.values()].sort((a, b) => (a.day ?? late).localeCompare(b.day ?? late) || a.from - b.from), lines, notes, films: [...films].map(([id, name]) => ({ id, name })) };
}

/** A fact kept in the file: what it is, its day where there is one, and where it is from. */
export async function keepFact(db: D1Database, userId: string, groupId: string, f: { words: string; day?: string | null; url?: string | null }, at = Date.now()): Promise<string | null> {
  const words = f.words.replace(/\s+/g, " ").trim().slice(0, FACT_MAX), url = (f.url ?? "").trim();
  if (!words || !(await groupsOf(db, userId)).some((g) => g.id === groupId)) return null;
  const n = (await db.prepare("SELECT COUNT(*) AS n FROM person_facts WHERE group_id = ? AND off = 0").bind(groupId).first<{ n: number }>())?.n ?? 0;
  if (n >= NOTES_MOST) return null;
  const id = ulid();
  await db.prepare("INSERT INTO person_facts (id, user_id, group_id, words, day, url, created_at, off) VALUES (?, ?, ?, ?, ?, ?, ?, 0)").bind(id, userId, groupId, words, dayIn(f.day), /^https?:\/\/\S+$/.test(url) ? url.slice(0, 500) : null, at).run();
  return id;
}
export const dropFact = async (db: D1Database, userId: string, id: string, off = true): Promise<void> => { await db.prepare("UPDATE person_facts SET off = ? WHERE id = ? AND user_id = ?").bind(off ? 1 : 0, id, userId).run(); };

const safe = (s: string): string => s.replace(/[[\]|]/g, " ").replace(/["“”]/g, "'").replace(/\s+/g, " ").trim();
/** One of their quotes as a script writes it; nothing for one with no video to play it from. */
export function quoteCue(q: Pick<Quote, "words" | "what" | "who" | "url" | "from" | "till" | "terms">): string | null {
  if (!q.url) return null;
  const till = q.till ?? q.from + Math.max(3, Math.ceil(q.words.split(/\s+/).length / 2.4));
  const t = (s: number): string => { const w = Math.floor(s), d = Math.round((s - w) * 10); return d && d < 10 ? `${clock(w)}.${d}` : clock(Math.round(s)); };
  return `"${safe(q.words)}"\n[clip: ${safe(q.what).slice(0, 80) || "Them"} | ${q.url} | ${t(q.from)}-${t(till)} | ${safe(q.who ?? "") || "Not known"} | ${safe(q.terms ?? "") || "needs permission"} | own sound]`;
}
export const quotesScript = (name: string, quotes: ReadonlyArray<Parameters<typeof quoteCue>[0]>): string => { const some = quotes.flatMap((q) => quoteCue(q) ?? []); return some.length ? `# ${safe(name) || "Them"}\n\n${some.join("\n\n")}` : ""; };

/** The file as a chat reads it: what was said and when, where each is used already, and what he has said about them. */
export function fileText(f: PersonFile, site: string, said?: { phrase: string; hits: ReadonlyArray<{ title: string; day: string | null; url: string | null; atS: number; line: string; more: number }>; read: number }, fresh: ReadonlyArray<{ title: string; upAt: number; video: string; fit: { name: string; both: string[] } | null }> = []): string {
  const years = f.videos.flatMap((v) => (v.dated && v.day ? [v.day.slice(0, 4)] : [])).sort(), where = (q: Quote): string => q.in.map((x) => (x.at ? `used in “${x.name}”` : `saved in “${x.name}”, not used there`)).join("; ");
  const out = [`THE FILE ON ${f.group.name.toUpperCase()}: ${f.videos.length} ${f.videos.length === 1 ? "video" : "videos"}${years.length ? `, ${years[0]}${years.at(-1) !== years[0] ? ` to ${years.at(-1)}` : ""}` : ""}. Its page: ${site}/footage/file?g=${f.group.id}`];
  if (said) out.push(`WHERE “${said.phrase}” IS SAID, in the ${said.read} of them whose words have been read:\n${said.hits.map((h) => `- ${h.day ?? "no date"}, “${h.title}”, ${clock(h.atS)}${h.url ? `, ${youtubeId(h.url) ? `https://www.youtube.com/watch?v=${youtubeId(h.url)}&t=${h.atS}s` : h.url}` : ""}: ${h.line}${h.more ? ` (and ${h.more} more in this one)` : ""}`).join("\n") || "Nowhere."}`);
  if (fresh.length) out.push(`NEW FROM THE CHANNELS THAT ARE WATCHED:\n${fresh.map((u) => `- ${new Date(u.upAt).toISOString().slice(0, 10)}, “${u.title}”, https://www.youtube.com/watch?v=${u.video}${u.fit ? ` (may fit “${u.fit.name}”: both talk about ${u.fit.both.join(", ")})` : ""}`).join("\n")}`);
  out.push(`WHAT THEY HAVE SAID, from the clips and quotes in the projects, by the day each video went up:\n${f.quotes.slice(0, 120).map((q) => `- ${q.day ?? "no date"}: “${q.words.slice(0, 400)}”${q.url ? ` [${q.url} ${clock(q.from)}${q.till ? `-${clock(q.till)}` : ""}]` : ""} (${where(q)})`).join("\n") || "Nothing yet."}${f.quotes.length > 120 ? `\nAnd ${f.quotes.length - 120} more, on its page.` : ""}`);
  out.push(`FACTS, NOTES, FIGURES AND QUESTIONS:\n${f.notes.slice(0, 120).map((n) => `- ${n.day ? `${n.day}: ` : ""}${n.words.slice(0, 500)}${n.url ? ` [${n.url}]` : ""}${n.name ? ` (${n.kind} in “${n.name}”)` : ""}`).join("\n") || "None yet."}`);
  out.push(`WHAT THE PERSON YOU ARE HELPING HAS ALREADY SAID ABOUT THEM, in their own lines:\n${f.lines.slice(0, 120).map((l) => `- “${l.words.slice(0, 300)}” (“${l.name}”)`).join("\n") || "Nothing yet."}`);
  out.push("A clip is here because of the name on it or its video: who is talking in it is for somebody to hear. Don't use a quote again in the next video without saying it was used before, and don't say a thing here is so without the link beside it.");
  return out.join("\n\n");
}
