/**
 * THE ORIGINALS OF A FILM'S CLIPS, LOOKED FOR (src/film-original.ts says how a
 * match is made, decision 173).
 *
 * The person says once whose own channel the clips should come from. Each clip
 * that is from anybody else's is then a row, and goes through:
 *   reading    what is said in the copy, by the person's own computer
 *   searching  that channel, for the copy's title and the clip's telling words
 *   checking   what is said in the likeliest few of what came back
 *   found, none, own or failed, each with its reason
 * Every video of theirs whose words are here already is gone through before
 * anything is searched for, so a film whose videos have been read (decision
 * 169) finds most of them without asking YouTube anything.
 *
 * NO MODEL AND NO COST. What it uses is the home downloader's turn: YouTube is
 * asked for so many things an hour (src/home-pace.ts), so a whole film's looks
 * wait for the clips the film is waiting for, as a pile of captions does.
 *
 * Nothing is put in the film by finding it. Using one changes the script the
 * way an edge pulled on the timeline does, and is undone the same way.
 */
import { clipsOfFind, type Find } from "./film-crew.ts";
import { asksFor, better, channelKey, enoughSaid, heardIn, relinked, sameWords, spoken, sure, type Heard, type Same } from "./film-original.ts";
import type { Line } from "./film-hunt.ts";
import { onScreenS } from "./film-pace.ts";
import { saidSoFar } from "./film-said-where.ts";
import { ScriptError } from "./film-script.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { swapIn } from "./film-swap-store.ts";
import { partsOf, redone } from "./film-write.ts";
import { youtubeId } from "./find-embed.ts";
import { askLook, kept, looksOf, watchUrl, WHOLE_PILE } from "./home-look.ts";
import { ulid } from "./id.ts";
import { aboutsFor, type About, type Abouts } from "./video-about.ts";

/** Results read for one clip, their own videos gone through first, places kept, and the clips one press looks for. */
export const READS = 4, KNOWN_MOST = 250, PLACES = 3, CLIPS_MOST = 120, CHANNELS_MOST = 4;
/** A clip with too few words is known by a little of what is said either side of it. */
const WIDER_S = 8;

export interface OwnChannel { page: string; name: string | null; /** "channel/UC…", learnt from a video of theirs where the person gave a name. */ uc: string | null }
export interface Place extends Same { video: string; title: string | null }
export type OriginalState = "reading" | "searching" | "checking" | "found" | "none" | "own" | "failed";
export interface Original {
  id: string; user_id: string; project_id: string; video: string; from_s: number; till_s: number; state: OriginalState; why: string | null;
  /** The clip's own words. */ said: string | null; places: Place[]; /** What was read on the way. */ tried: Array<{ id: string; title: string | null }>; low: number; asked_at: number; done_at: number | null; used_at: number | null;
}
const OPEN = ["reading", "searching", "checking"];
export const originalOpen = (o: Pick<Original, "state">): boolean => OPEN.includes(o.state);

/** Why one wasn't found, in words for the page and a chat. */
export const ORIGINAL_WHY = {
  silent: "This video has no captions, so there is nothing to find it by.",
  few: "Too little is said in this clip to find it by.",
  nothing: "Nothing on the channel came up for it.",
  not: "It isn’t in the likeliest videos on the channel. It may be in one that has been taken down, or on another site.",
  read: "Your computer couldn’t read what is said in this video.",
  search: "Your computer couldn’t search the channel.",
} as const;

// ── whose own videos ────────────────────────────────────────────────────

export async function ownChannels(db: D1Database, projectId: string): Promise<OwnChannel[]> {
  return (await db.prepare("SELECT page, name, uc FROM film_own_channels WHERE project_id = ? ORDER BY created_at, rowid").bind(projectId).all<OwnChannel>()).results ?? [];
}
export async function addOwnChannel(db: D1Database, projectId: string, said: string, abouts: Abouts, now = Date.now()): Promise<{ page: string } | { problem: "none" | "many" }> {
  const page = channelKey(said), had = await ownChannels(db, projectId);
  if (!page) return { problem: "none" };
  if (had.some((h) => h.page.toLowerCase() === page.toLowerCase() || h.uc === page)) return { page };
  if (had.length >= CHANNELS_MOST) return { problem: "many" };
  const uc = page.startsWith("channel/") ? page : null, name = uc ? [...abouts.values()].find((a) => channelKey(a.page) === uc)?.channel ?? null : null;
  await db.prepare("INSERT INTO film_own_channels (project_id, page, name, uc, created_at) VALUES (?, ?, ?, ?, ?)").bind(projectId, page, name, uc, now).run();
  return { page };
}
export async function dropOwnChannel(db: D1Database, projectId: string, page: string): Promise<void> {
  await db.prepare("DELETE FROM film_own_channels WHERE project_id = ? AND page = ?").bind(projectId, page).run();
}
/** Whether a video is one of theirs. Null where nobody knows whose it is. */
export const isOwn = (a: Pick<About, "page" | "channel"> | undefined, own: readonly OwnChannel[]): boolean | null => {
  if (!a || (!a.page && !a.channel)) return null;
  const page = channelKey(a.page), name = a.channel?.toLowerCase();
  return own.some((o) => (page && (o.uc === page || o.page.toLowerCase() === page.toLowerCase())) || (!o.uc && o.page.startsWith("@") && name !== undefined && o.page.slice(1).toLowerCase() === name.replace(/\s+/g, "")));
};
/** The channels a film's clips are from, the most used first, to choose theirs from. */
export function channelsIn(clips: readonly ClipIn[], abouts: Abouts): Array<{ page: string; name: string; n: number }> {
  const by = new Map<string, { page: string; name: string; n: number }>();
  for (const c of clips) { const a = abouts.get(c.video), page = channelKey(a?.page); if (page && a?.channel) by.set(page, { page, name: a.channel, n: (by.get(page)?.n ?? 0) + 1 }); }
  return [...by.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

// ── the clips ───────────────────────────────────────────────────────────

export interface ClipIn { video: string; url: string; from: number; till: number; who: string | null; crop?: readonly number[]; /** The shots it is on, as "section:i", with their numbers. */ on: Array<{ at: string; n: number }>; line: string }
const r2 = (n: number): number => Math.round(n * 100) / 100;
/** Every part of a YouTube video a person linked that is in the film, once, in the film's order. One that carries on has no time of its own to change. */
export function clipsIn(now: Pick<FilmNow, "film" | "finds">, own: ReadonlyArray<{ section: string; shot: number }> = []): ClipIn[] {
  const out = new Map<string, ClipIn>(), number = new Map(own.map((s, k) => [`${s.section}:${s.shot - 1}`, k + 1]));
  for (const s of now.film.sections) s.blocks.forEach((b, i) => {
    const find = now.finds.filter((f) => f.ref.section === s.id && f.ref.i === i).reduce<Find | undefined>((a, f) => (!a || f.at >= a.at ? f : a), undefined);
    if (!find?.yours) return;
    const all = clipsOfFind(find), each = onScreenS(b) / all.length, at = `${s.id}:${i}`;
    for (const f of all) {
      const video = youtubeId(f.url);
      if (!video || f.look?.carry) continue;
      const from = r2(f.startS), till = r2(f.tillS ?? f.startS + (f.look?.stop ?? each) * (f.look?.rate ?? 1)), key = `${video}:${from}`, had = out.get(key);
      if (had) { had.till = Math.max(had.till, till); if (!had.on.some((x) => x.at === at)) had.on.push({ at, n: number.get(at) ?? 0 }); }
      else out.set(key, { video, url: f.url, from, till, who: f.channel, ...(f.crop ? { crop: f.crop } : {}), on: [{ at, n: number.get(at) ?? 0 }], line: b.sound.text || b.sound.under || b.picture.what });
    }
  });
  return [...out.values()];
}
/** The row for a clip, whichever length it was when it was looked for. */
export const rowFor = (rows: readonly Original[], c: Pick<ClipIn, "video" | "from">): Original | undefined => rows.find((r) => r.video === c.video && Math.abs(r.from_s - c.from) < 0.06);

type Raw = Omit<Original, "places" | "tried"> & { places: string | null; tried: string | null };
const list = <T>(s: string | null): T[] => { try { const v = JSON.parse(s ?? "[]") as unknown; return Array.isArray(v) ? (v as T[]) : []; } catch { return []; } };
const rowOf = (r: Raw): Original => ({ ...r, places: list<Place>(r.places), tried: list<Original["tried"][number]>(r.tried) });
/** The newest look for each clip. */
export async function originalsOf(db: D1Database, projectId: string): Promise<Original[]> {
  const rows = ((await db.prepare("SELECT id, user_id, project_id, video, from_s, till_s, state, why, said, places, tried, low, asked_at, done_at, used_at FROM film_originals WHERE project_id = ? ORDER BY asked_at DESC, rowid DESC").bind(projectId).all<Raw>()).results ?? []).map(rowOf), seen = new Set<string>();
  return rows.filter((r) => { const k = `${r.video}:${r.from_s}`; return !seen.has(k) && Boolean(seen.add(k)); });
}

/** Look for these. One being looked for already isn't asked for twice; one that wasn't found is, afresh. Returns the rows to work through. */
export async function askOriginals(db: D1Database, userId: string, projectId: string, clips: readonly Pick<ClipIn, "video" | "from" | "till">[], low: boolean, now = Date.now()): Promise<string[]> {
  const rows = await originalsOf(db, projectId), ids: string[] = [], add: D1PreparedStatement[] = [];
  for (const c of clips.slice(0, CLIPS_MOST)) {
    const had = rowFor(rows, c);
    if (had && (originalOpen(had) || had.state === "found" || had.state === "own")) continue;
    const id = ulid(now);
    ids.push(id);
    add.push(db.prepare("INSERT INTO film_originals (id, user_id, project_id, video, from_s, till_s, state, low, asked_at) VALUES (?, ?, ?, ?, ?, ?, 'reading', ?, ?)").bind(id, userId, projectId, c.video, c.from, Math.max(c.till, c.from + 0.5), low ? 1 : 0, now));
  }
  if (add.length) await db.batch(add);
  return ids;
}

export const huntOf = (o: Pick<Original, "id" | "low">): string => `${o.low ? WHOLE_PILE : ""}orig:${o.id}`;
const LOOK_ID = /^(?:said:)?orig:(.+)$/;
/** The rows a look that has just been answered is wanted by: the one that asked, and any waiting for the same video's words. */
export async function originalsWaiting(db: D1Database, userId: string, hunt: string, ask: string | null): Promise<Array<{ project: string; ids: string[] }>> {
  const mine = LOOK_ID.exec(hunt)?.[1] ?? "", { results } = await db.prepare("SELECT o.id, o.project_id FROM film_originals o WHERE o.user_id = ?1 AND o.state IN ('reading', 'searching', 'checking') AND (o.id = ?2 OR EXISTS (SELECT 1 FROM json_each(o.waits) w WHERE w.value = ?3))").bind(userId, mine, ask ?? "").all<{ id: string; project_id: string }>(), by = new Map<string, string[]>();
  for (const r of results ?? []) by.set(r.project_id, [...(by.get(r.project_id) ?? []), r.id]);
  return [...by].map(([project, ids]) => ({ project, ids }));
}

/**
 * Take each of these as far as it will go with what is here. Every step that
 * needs the person's computer asks it and stops; its answer starts this again.
 */
export async function advanceOriginals(db: D1Database, projectId: string, ids: readonly string[], now = Date.now): Promise<void> {
  const [{ results }, own, abouts] = await Promise.all([db.prepare("SELECT id, user_id, project_id, video, from_s, till_s, state, why, said, places, tried, low, asked_at, done_at, used_at FROM film_originals WHERE project_id = ? AND state IN ('reading', 'searching', 'checking') AND id IN (SELECT value FROM json_each(?)) ORDER BY rowid").bind(projectId, JSON.stringify(ids)).all<Raw>(), ownChannels(db, projectId), aboutsFor(db, projectId)]);
  const rows = (results ?? []).map(rowOf);
  if (!rows.length) return;
  const user = rows[0].user_id, put = (o: Original, to: { state: OriginalState; why?: keyof typeof ORIGINAL_WHY; waits?: string[] }): Promise<unknown> => {
    o.state = to.state; o.why = to.why ? ORIGINAL_WHY[to.why] : null;
    return db.prepare("UPDATE film_originals SET state = ?, why = ?, said = ?, places = ?, tried = ?, waits = ?, done_at = ? WHERE id = ?").bind(o.state, o.why, o.said, JSON.stringify(o.places), JSON.stringify(o.tried), JSON.stringify(to.waits ?? []), originalOpen(o) ? null : now(), o.id).run();
  };
  /* What is said in each clip's own video. */
  const parts = new Map<string, Heard[]>(), byVideo = new Map<string, Original[]>();
  for (const o of rows) byVideo.set(o.video, [...(byVideo.get(o.video) ?? []), o]);
  const at = await saidSoFar(db, user, [...byVideo.keys()], (video, lines) => {
    for (const o of byVideo.get(video)!) {
      let part = heardIn(lines, o.from_s - 0.3, o.till_s + 0.3);
      o.said = part.map((p) => p.w).join(" ").slice(0, 1200);
      if (!enoughSaid(part)) part = heardIn(lines, o.from_s - WIDER_S, o.till_s + WIDER_S);
      parts.set(o.id, part);
    }
  }, now());
  const asked = new Set((((await db.prepare("SELECT hunt_id FROM home_looks WHERE user_id = ? AND kind = 'words' AND hunt_id IN (SELECT value FROM json_each(?))").bind(user, JSON.stringify(rows.map(huntOf))).all<{ hunt_id: string }>()).results) ?? []).map((r) => r.hunt_id)), going: Original[] = [];
  for (const o of rows) {
    if (at.silent.includes(o.video)) await put(o, { state: "none", why: "silent" });
    else if (at.waiting.includes(o.video)) { if (o.state === "reading") await put(o, { state: "reading", waits: [o.video] }); }
    else if (!parts.has(o.id)) {
      if (asked.has(huntOf(o)) || at.failed.includes(o.video)) await put(o, { state: "failed", why: "read" });
      else { await askLook(db, user, huntOf(o), "words", o.video, now()); await put(o, { state: "reading", waits: [o.video] }); }
    } else if (isOwn(abouts.get(o.video), own)) await put(o, { state: "own" });
    else if (!enoughSaid(parts.get(o.id)!)) await put(o, { state: "none", why: "few" });
    else going.push(o);
  }
  /* A word or two more heard in one of them says nothing: between two as good, the one that went up first. */
  const rough = (p: Place): Pick<Same, "steady" | "share"> => ({ steady: p.steady, share: Math.round(p.share * 6) }), up = (p: Place): string => abouts.get(p.video)?.up ?? "9";
  const first = (a: Place, b: Place): number => better(rough(a), rough(b)) || up(a).localeCompare(up(b)) || b.share - a.share;
  const look = (o: Original, video: string, lines: ReturnType<typeof spoken>): void => {
    if (video === o.video || o.places.some((p) => p.video === video)) return;
    const s = sameWords(parts.get(o.id)!, o.from_s, o.till_s, lines);
    if (s) o.places = [...o.places, { ...s, video, title: abouts.get(video)?.title ?? o.tried.find((t) => t.id === video)?.title ?? null }].sort(first).slice(0, PLACES);
  };
  const done = async (o: Original, why: keyof typeof ORIGINAL_WHY): Promise<unknown> => put(o, o.places.length ? { state: "found" } : { state: "none", why });

  /* Everything of theirs that has been read already, gone through once for all of them. */
  const fresh = going.filter((o) => o.state === "reading");
  if (fresh.length) {
    const theirs = [...abouts].filter(([, a]) => isOwn(a, own)).map(([v]) => v).slice(0, KNOWN_MOST);
    await saidSoFar(db, user, theirs, (video, lines) => { const s = spoken(lines); for (const o of fresh) look(o, video, s); }, now());
    for (const o of fresh) {
      if (o.places.some(sure)) { await put(o, { state: "found" }); continue; }
      const about = abouts.get(o.video), asks = asksFor(about?.title ?? null, parts.get(o.id)!, [about?.channel ?? "", ...own.map((c) => c.name ?? c.page)]), searches = own.slice(0, 2).flatMap((c) => asks.slice(0, own.length > 1 ? 1 : 2).map((q) => `${c.uc ?? c.page} ${q}`));
      if (!searches.length) { await done(o, "nothing"); continue; }
      for (const s of searches) await askLook(db, user, huntOf(o), "search", s, now());
      await put(o, { state: "searching" });
    }
  }
  /* What the searches came back with: the likeliest few that haven't been gone through. */
  for (const o of going.filter((x) => x.state === "searching")) {
    const looks = await looksOf(db, huntOf(o), "search");
    if (!looks.length || looks.some((l) => l.status === "queued" || l.status === "claimed")) continue;
    if (looks.every((l) => l.status === "failed")) { await put(o, o.places.length ? { state: "found" } : { state: "failed", why: "search" }); continue; }
    const each = looks.map((l) => kept(l.answer)), mixed = Array.from({ length: Math.max(0, ...each.map((e) => e.length)) }, (_, k) => each.flatMap((e) => e[k] ?? [])).flat(), seen = new Set([o.video, ...o.places.map((p) => p.video)]);
    const some = mixed.filter((r) => !seen.has(r.id) && Boolean(seen.add(r.id))).slice(0, READS);
    o.tried = some.map((r) => ({ id: r.id, title: r.title }));
    if (!some.length) { await done(o, "nothing"); continue; }
    const words = await saidSoFar(db, user, some.map((r) => r.id), () => undefined, now());
    for (const id of [...words.not, ...words.failed]) await askLook(db, user, huntOf(o), "words", id, now());
    await put(o, { state: "checking", waits: some.map((r) => r.id) });
  }
  for (const o of going.filter((x) => x.state === "checking")) {
    const got: Array<[string, Line[]]> = [], words = await saidSoFar(db, user, o.tried.map((t) => t.id), (video, lines) => void got.push([video, lines]), now());
    for (const [video, lines] of got) look(o, video, spoken(lines));
    /* All of them, though one has it: they have been asked for already, and the one that went up first may be the last to come. */
    if (words.waiting.length) { await put(o, { state: "checking", waits: words.waiting }); continue; }
    await learnt(db, projectId, own, o.tried.map((t) => abouts.get(t.id)));
    await done(o, "not");
  }
}
/** A channel given by its @name, once a video found on it has said which it is. */
async function learnt(db: D1Database, projectId: string, own: readonly OwnChannel[], found: ReadonlyArray<About | undefined>): Promise<void> {
  const [c] = own;
  /* Only where there is one: with two, nothing says which of them a video was found on. */
  if (own.length !== 1 || c.uc) return;
  const pages = new Set(found.map((a) => channelKey(a?.page)).filter((p): p is string => Boolean(p?.startsWith("channel/"))));
  if (pages.size !== 1) return;
  const uc = [...pages][0], name = found.find((a) => channelKey(a?.page) === uc)?.channel ?? null;
  await db.prepare("UPDATE film_own_channels SET uc = ?, name = COALESCE(name, ?) WHERE project_id = ? AND page = ?").bind(uc, name, projectId, c.page).run();
}

// ── used ────────────────────────────────────────────────────────────────

/** The most shots one part of a video is changed on at once. */
const SHOTS_MOST = 40;
/** Put the original in the film wherever the copy's part is. How many shots it changed. */
export async function useOriginal(db: D1Database, project: { id: string; title: string | null }, id: string, k: number, now = Date.now()): Promise<number> {
  const rows = await originalsOf(db, project.id), o = rows.find((r) => r.id === id), p = o?.places[k], plan = o && (await getFilmPlan(db, project.id));
  if (!o || !p || !plan) return 0;
  const abouts = await aboutsFor(db, project.id), who = abouts.get(p.video)?.channel ?? (await ownChannels(db, project.id))[0]?.name ?? null;
  let film: Pick<FilmNow, "film" | "rules" | "finds"> & Partial<FilmNow> = await filmNow(db, project.id, plan), n = 0;
  /* One shot at a time, each looked for in the film as the last one left it: putting a script in can give a shot another place. */
  for (let clip = rowClip(clipsIn(film), o); clip && n < SHOTS_MOST; clip = rowClip(clipsIn(film), o)) {
    const [on] = clip.on, text = partsOf(film).find((x) => `${x.section}:${x.i}` === on.at)?.text, put = text && relinked(text, { url: clip.url, from: clip.from, ...(clip.who ? { who: clip.who } : {}), ...(clip.crop ? { crop: clip.crop } : {}) }, { url: watchUrl(p.video), from: p.from, till: p.till, who });
    const script = put && redone(film as FilmNow, { do: "put", find: text, at: on.at, text: put });
    if (!script) break;
    try { if (!(await swapIn(db, project.id, script, project.title || "Untitled", now + n, true))) break; }
    catch (e) { if (!(e instanceof ScriptError)) throw e; console.log(`[original] ${project.id}: ${e.message}`); break; }
    n++;
    film = await filmNow(db, project.id, (await getFilmPlan(db, project.id))!);
  }
  if (n) await db.prepare("UPDATE film_originals SET used_at = ? WHERE id = ?").bind(now, id).run();
  return n;
}
const rowClip = (clips: readonly ClipIn[], o: Pick<Original, "video" | "from_s">): ClipIn | undefined => clips.find((c) => c.video === o.video && Math.abs(c.from - o.from_s) < 0.06);
