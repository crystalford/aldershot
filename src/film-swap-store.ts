/**
 * THE SCRIPT OF A FILM, CHANGED FOR ANOTHER (src/film-swap.ts works out what
 * goes where; this keeps it).
 *
 * NOTHING IS MOVED OR DELETED (invariant 6). What a line keeps is copied to
 * its new place, a row a clip, a take, a picture, a find and a rule, with its
 * own time on it, so everything that goes by what came first still does. The
 * files themselves are the same files. The rows it came from stay under the
 * old section's number, and so does everything the new script has no place
 * for. A rule about a section that isn't in the film any more is switched
 * off, or the film would say it can't be followed.
 *
 * PUTTING ONE BACK is the same thing again: the plan before is the plan,
 * the rules that went off come on, and the ones that came on go off. It is
 * written down the same way, so the newest script can be put back after it.
 *
 * ALL OR NOTHING: one batch. And one statement a table, whatever the length
 * of the film: three hours of script is six hundred shots.
 */
import { goBackTo } from "./film-versions.ts";
import { postAt } from "./film-post-at.ts";
import { overSays, type Over } from "./film-over.ts";
import { roomFor, shotTold, toldSaid, type Told } from "./film-told.ts";
import { cueWords, partsOf } from "./film-write.ts";
import { movesKept } from "./film-moved.ts";
import { ulid } from "./id.ts";
import { hostOf, type Cue, type CueLink } from "./film-cues.ts";
import { isReal } from "./film-crew.ts";
import type { BlockRef } from "./film-needs.ts";
import { applyShotRules, parseFilmPlan, parseSectionRule, toldPlan, type FilmPlan, type ClipLook, type MusicHere, type NextClip, type SectionRule } from "./film-plan.ts";
import { CLIP_KINDS, clipOf, filmClips, isPhoto, type FilmClip } from "./film-clips.ts";
import { drawingOf } from "./film-drawings.ts";
import { asksIn, asksSay } from "./film-finish.ts";
import { getWide, keepAsks } from "./film-wide.ts";
import { editShot, filmNow, getFilmPlan, getFilmRules, getPlannedFilm, lastSection, linkRule, musicRule, overRule, toldRule, type FilmNow } from "./film-store.ts";
import { ScriptError, shotsOf } from "./film-script.ts";
import { swapScript, type Kept, type Swap } from "./film-swap.ts";

/** What a shot has on it, as the page shows it. */
export interface Has { clip: FilmClip | null; photo: boolean; picture: boolean; take: boolean; find: boolean; claim: boolean }
export interface Line { /** It stays on them after their last word now, or no longer does (decision 122). */ stays?: boolean; /** Its clips start on the best of a face now, or on another of the best, or where they were told to again (decision 161). */ best?: boolean; /** What is on the screen over it now, or where it jumps in, when that isn't what it was (src/film-over.ts). */ over?: Over; /** How it is told now, when that isn't how it was: null is held (src/film-told.ts). */ told?: Told | null; /** Its clips are all on at once now, or one after another again (decision 119). */ beside?: boolean; /** Its clips' faces are held on one point now, or no longer are. */ faces?: boolean; /** What the music does on it now, when that isn't what it did. */ music?: MusicHere; at: string; words: string; what: string; how: Kept | null; has: Has; /** Reworded, and there was a recording of the old words. */ again?: true; /** A clip the script itself links to, which the shot doesn't have yet. */ link?: CueLink }
export interface SwapSeen {
  swap: Swap;
  /** The new film, a section at a time. */
  sections: Array<{ id: string; title: string; whole: boolean; lines: Line[] }>;
  aside: Array<Line & { section: string }>;
  /** The script's own cues change what is seen on a shot that was there. */
  changes: boolean;
  /** What it changes of the whole film, a sentence each: its finish, its clips matched (src/film-finish.ts). */
  film: string[];
  /** The film's sections as they are, in order. */
  was: string[];
  /** Sections told as one scene that won't be, since they aren't whole. */
  scenes: string[];
}

const ref = (at: string): BlockRef => { const [section, i] = at.split(":"); return { section, i: Number(i) }; };

/** The same, whatever order it was written in and to a hundredth, which is as near as a script says anything: a crop and a bleep read from a script and from the store are the same crop and bleep. */
const alike = (a: unknown, b: unknown): boolean => {
  const flat = (v: unknown): unknown => (Array.isArray(v) ? v.map((x) => flat(x) ?? null) : v && typeof v === "object" ? Object.entries(v).filter(([, x]) => x !== undefined).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, x]) => [k, flat(x)]) : typeof v === "number" ? Math.round(v * 100) / 100 : v ?? null);
  return JSON.stringify(flat(a)) === JSON.stringify(flat(b));
};
/** What one is said to show. A few were kept under the name of the site they are from, which is nothing said. */
const seenIn = (n: NextClip): string | null => (n.what && n.what !== hostOf(n.url) ? n.what : null);
const unnamed = ({ what: _, ...n }: NextClip): NextClip => ({ ...n, look: unlocked(n.look) });
/** How it is shown, but for Face Lock, being on at once with the others, how long it holds on somebody, how loud it is, whether it becomes the music, and which word it is cut to on: those are read from the link, so the clip on the shot is the same clip with it or without. */
const unlocked = (k: ClipLook | undefined): ClipLook | undefined => { const { face: _f, best: _best, beside: _b, swing: _s, old: _old, linger: _l, on: _o, rant: _r, volume: _v, for: _for, ...rest } = k ?? {}; return Object.keys(rest).length ? rest : undefined; };
const facesOf = (l: CueLink): boolean[] => [l, ...(l.then ?? [])].map((n) => Boolean(n.look?.face));
const bestOf = (l: CueLink): number[] => [l, ...(l.then ?? [])].map((n) => n.look?.best ?? 0);
const swingOf = (l: CueLink): boolean => besideOf(l) && [l, ...l.then!].every((n) => n.look?.swing);
const oldOf = (l: CueLink): boolean => besideOf(l) && [l, ...l.then!].every((n) => n.look?.old);
const besideOf = (l: CueLink): boolean => Boolean(l.then?.length && [l, ...l.then].every((n) => n.look?.beside));

/**
 * WHAT THE SCRIPT'S OWN CUES CHANGE ON SHOTS THAT WERE ALREADY THERE. The
 * same clip as it has, linked or brought in, changes nothing, so a package
 * pasted again leaves the film as it is. Another clip is a new picture for
 * the shot. A cue with no link doesn't take a picture away from a shot that
 * has one: it says what is seen, and that is already in.
 */
function cueWork(b: Before, swap: Swap): Array<{ at: string; cue: Cue; picture: boolean; link: boolean; /** Only whether their faces are held is new, or whether they are on at once, or whether it stays on somebody. */ stays?: boolean; faces?: boolean; best?: boolean; beside?: boolean; /** On for another length than it was: whole seconds. */ secs?: number }> {
  const from = new Map(swap.moves.map((m) => [m.to, m.from]));
  return swap.cues.flatMap(({ at, cue, kept }) => {
    if (!kept) return cue.link ? [{ at, cue, picture: false, link: true }] : [];
    const was = from.get(at)!, r = ref(was), x = b.shown.sections.find((s) => s.id === r.section)!.blocks[r.i], has = hasOf(b, was), real = isReal(x.picture.kind);
    const mine = b.rules.filter((q) => q.on && q.kind === "link" && q.section === r.section && q.block === r.i).at(-1)?.link, urls = [mine?.url, has.clip?.stock?.url, ...b.now.finds.filter((f) => f.ref.section === r.section && f.ref.i === r.i).map((f) => f.url)];
    /* A shot that isn't of something real plays no link, whatever link is on it from before: it is made one, and linked again. */
    /* The link it has, with the same part of it and the same clips after it. With another link, or none, a shot of one clip that plays that video is the same too; one of several is not, since the file on it is any one of them. */
    const same = real && (mine && mine.url === cue.link?.url
      ? alike(mine.atS ?? 0, cue.link.atS ?? 0) && (cue.link.tillS === undefined || alike(mine.tillS, cue.link.tillS)) && alike([mine.crop, unlocked(mine.look), mine.then?.map(unnamed)], [cue.link.crop, unlocked(cue.link.look), cue.link.then?.map(unnamed)])
      : !mine?.then && !cue.link?.then && urls.includes(cue.link?.url));
    const link = Boolean(cue.link) && !same;
    /* The same clip, said to be somebody else's: it is credited to them from here on. Not on a shot with a file of the person's own, which isn't the link's. */
    const whose = !link && Boolean(cue.link && mine) && mine!.url === cue.link!.url && (!has.clip || [mine!.url, ...(mine!.then ?? []).map((n) => n.url)].includes(has.clip.stock?.url ?? "")) && ((cue.link!.who !== undefined && cue.link!.who !== mine!.who) || (cue.link!.terms !== undefined && cue.link!.terms !== mine!.terms));
    /* Only what its other clips are said to show, or which word one is cut to on, is new: the same clips, and nothing on the shot is touched. */
    const named = !link && !whose && Boolean(cue.link && mine) && mine!.url === cue.link!.url && !alike(mine!.then?.map((n) => [seenIn(n), n.look?.on, n.look?.for]), cue.link!.then?.map((n) => [seenIn(n), n.look?.on, n.look?.for]));
    const bested = !link && !whose && Boolean(cue.link && mine) && mine!.url === cue.link!.url && !alike(bestOf(mine!), bestOf(cue.link!));
    /* The same clips, with their faces held or no longer held: said on the link, and nothing on the shot is touched. */
    const faced = !link && !whose && Boolean(cue.link && mine) && mine!.url === cue.link!.url && !alike(facesOf(mine!), facesOf(cue.link!));
    const sided = !link && !whose && Boolean(cue.link && mine) && mine!.url === cue.link!.url && (besideOf(mine!) !== besideOf(cue.link!) || swingOf(mine!) !== swingOf(cue.link!) || oldOf(mine!) !== oldOf(cue.link!));
    const lasts = !link && !whose && Boolean(cue.link && mine) && mine!.url === cue.link!.url && (mine!.look?.linger !== cue.link!.look?.linger || mine!.look?.for !== cue.link!.look?.for);
    /* How loud it is, and whether what they say becomes the music: of the same clip, and said on the link as the others are. */
    const heardAs = !link && !whose && Boolean(cue.link && mine) && mine!.url === cue.link!.url && (mine!.look?.volume !== cue.link!.look?.volume || mine!.look?.rant !== cue.link!.look?.rant);
    const other = !(cue.plain || cue.kind === x.picture.kind || (cue.kind === "wanted" && real)) || cueWords(cue.what) !== cueWords(x.picture.what);
    /* A picture that is here isn't redrawn because its words are put another way; another post is another post (src/film-posts.ts). */
    const again = link || whose, picture = again ? other || Boolean(has.clip) || has.picture || !real : other && !cue.link && !has.clip && (!has.picture || (cue.what !== x.picture.what && Boolean(postAt(cue.what) ?? postAt(x.picture.what))));
    /* A shot nobody talks over is on for as long as the script says, and a line for as long as it takes to say. */
    const secs = cue.secs !== undefined && !["vo", "words", "sync"].includes(x.sound.mode) && cue.secs !== Math.round(x.dur) ? cue.secs : undefined;
    return again || picture || named || faced || bested || sided || lasts || heardAs || secs ? [{ at, cue, picture, link: again || named || faced || bested || sided || lasts || heardAs, ...(bested ? { best: bestOf(cue.link!).some(Boolean) } : {}), ...(lasts ? { stays: Boolean(cue.link!.look?.linger) } : {}), ...(sided ? { beside: besideOf(cue.link!) } : {}), ...(faced ? { faces: facesOf(cue.link!).some(Boolean) } : {}), ...(secs ? { secs } : {}) }] : [];
  });
}

/** The lines that had a clip written under them in the film's script, and in the new one have nothing. */
function bared(b: Before, swap: Swap): Array<{ at: string; from: string; line: string }> {
  const asks = new Set(swap.cues.map((c) => c.at)), had = new Map(partsOf(b.now).map((p) => [`${p.section}:${p.i}`, p.text]));
  return swap.moves.flatMap((m) => {
    if (asks.has(m.to) || !/^\[(?:clip|photo)\b[^\]]*\bhttps?:/m.test(had.get(m.from) ?? "")) return [];
    const r = ref(m.to), x = swap.plan.sections.find((s) => s.id === r.section)!.blocks[r.i];
    return x.sound.mode === "vo" ? [{ at: m.to, from: m.from, line: x.sound.text }] : [];
  });
}

/** Everything the swap is worked out from, read once. Null when there is no film. */
async function before(db: D1Database, projectId: string) {
  const stored = await getPlannedFilm(db, projectId), plan = stored && (await getFilmPlan(db, projectId));
  if (!stored || !plan) return null;
  const [rules, wide, now, past] = await Promise.all([getFilmRules(db, projectId, stored.acts.length), getWide(db, projectId), filmNow(db, projectId, plan), lastSection(db, projectId)]);
  /* A section somebody said yes to is in the film by its rule alone; here it is one like the rest. One left out is still there to be asked for again. */
  const all: FilmPlan = { ...stored, sections: [...stored.sections, ...rules.filter((r) => r.on && r.declared).map((r) => r.declared!).filter((d) => !stored.sections.some((s) => s.id === d.id))] };
  /* In the order the film is in, since a line said twice is the one that comes next. */
  const order = new Map(now.film.sections.map((s, i) => [s.id, i]));
  const shown: FilmPlan = { ...applyShotRules(toldPlan(all, wide), rules) };
  shown.sections = [...shown.sections].sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) || 0);
  return { stored, all, shown, rules, now, past };
}
type Before = NonNullable<Awaited<ReturnType<typeof before>>>;

/** What the script says of the music that isn't so already. One it no longer says is taken back: a script read from the film has them all in it (src/film-write.ts). */
function musicWork(b: Before, swap: Swap): Array<{ at: string; music: MusicHere }> {
  const want = new Map(swap.music.map((m) => [m.at, m.music])), from = new Map(swap.moves.map((m) => [m.to, m.from]));
  return swap.plan.sections.flatMap((s) => s.blocks.flatMap((_, i) => {
    const at = `${s.id}:${i}`, was = from.get(at), r = was ? ref(was) : null, had = r ? b.shown.sections.find((x) => x.id === r.section)!.blocks[r.i].own?.music ?? "plain" : "plain", now = want.get(at) ?? "plain";
    return now === had ? [] : [{ at, music: now }];
  }));
}

/** The same of what is on the screen over a shot. */
function overWork(b: Before, swap: Swap): Array<{ at: string; over: Over }> {
  const want = new Map(swap.over.map((o) => [o.at, o.over])), from = new Map(swap.moves.map((m) => [m.to, m.from]));
  return swap.plan.sections.flatMap((s) => s.blocks.flatMap((_, i) => {
    const at = `${s.id}:${i}`, was = from.get(at), r = was ? ref(was) : null, had = r ? b.shown.sections.find((x) => x.id === r.section)!.blocks[r.i].own?.over ?? {} : {}, now = want.get(at) ?? {};
    return overSays(now).join() === overSays(had).join() ? [] : [{ at, over: now }];
  }));
}

/** The same of how a shot is told, compared as a script says it: a stretch said back rounded is the stretch that was set. */
function toldWork(b: Before, swap: Swap): Array<{ at: string; told: Told | null; clips: number }> {
  const want = new Map(swap.told.map((o) => [o.at, o.told])), from = new Map(swap.moves.map((m) => [m.to, m.from])), links = new Map(swap.cues.map((c) => [c.at, c.cue.link]));
  return swap.plan.sections.flatMap((s) => s.blocks.flatMap((x, i) => {
    const at = `${s.id}:${i}`, was = from.get(at), r = was ? ref(was) : null, had = shotTold(r ? b.shown.sections.find((y) => y.id === r.section)!.blocks[r.i] : x), now = want.get(at) ?? null, l = links.get(at);
    return toldSaid(now) === toldSaid(had) ? [] : [{ at, told: now, clips: l ? 1 + (l.then?.length ?? 0) : 0 }];
  }));
}

/** A section by its rule can't stay whole: the rule that put it there goes with the old script. */
const work = (b: Before, script: string, title: string, own = false): Swap => {
  const by = new Set(b.rules.filter((r) => r.on && r.declared).map((r) => r.declared!.id));
  return swapScript(b.all, b.shown, script, title, b.past, by, own);
};

const hasOf = (b: Before, at: string): Has => {
  const r = ref(at), on = <T extends { ref: BlockRef }>(xs: T[]) => xs.filter((x) => x.ref.section === r.section && x.ref.i === r.i), clip = clipOf(b.now.clips, r) ?? null;
  return {
    clip,
    photo: Boolean(clip && isPhoto(clip)),
    picture: Boolean(drawingOf(b.now.drawings, r)),
    take: on(b.now.takes).length > 0,
    find: on(b.now.finds).length > 0,
    claim: b.rules.some((x) => x.on && x.kind === "claim" && x.section === r.section && x.block === r.i),
  };
};
const NOTHING: Has = { clip: null, photo: false, picture: false, take: false, find: false, claim: false };

/** What a new script would do to the film, with nothing written. Throws ScriptError when it can't be laid out. */
export async function seeSwap(db: D1Database, projectId: string, script: string, title: string): Promise<SwapSeen | null> {
  const b = await before(db, projectId);
  return b && seen(b, work(b, script, title), script);
}
function seen(b: Before, swap: Swap, script: string): SwapSeen {
  const film = asksSay(asksIn(script), b.now.wide);
  const from = new Map(swap.moves.map((m) => [m.to, m])), words = new Map(swap.lines.map((l) => [l.at, l.line]));
  const was = (at: string) => b.shown.sections.find((s) => s.id === ref(at).section)!;
  const sounds = musicWork(b, swap), sound = new Map(sounds.map((m) => [m.at, m.music])), overs = overWork(b, swap), over = new Map(overs.map((o) => [o.at, o.over])), tolds = toldWork(b, swap), told = new Map(tolds.map((o) => [o.at, o.told]));
  const cued = cueWork(b, swap), faces = new Map(cued.filter((c) => c.faces !== undefined).map((c) => [c.at, c.faces!])), stays = new Map(cued.filter((c) => c.stays !== undefined).map((c) => [c.at, c.stays!])), best = new Map(cued.filter((c) => c.best !== undefined).map((c) => [c.at, c.best!])), beside = new Map(cued.filter((c) => c.beside !== undefined).map((c) => [c.at, c.beside!]));
  const linked = new Map(cued.filter((c) => c.link && c.faces === undefined && c.best === undefined && c.beside === undefined && c.stays === undefined).map((c) => [c.at, c.cue.link!]));
  const quiet = (x: { mode: string }) => !["vo", "words", "sync"].includes(x.mode);
  return {
    swap,
    film,
    changes: film.length > 0 || cued.length > 0 || sounds.length > 0 || overs.length > 0 || tolds.length > 0,
    was: b.now.film.sections.map((s) => s.id),
    sections: swap.plan.sections.map((s) => ({
      id: s.id,
      title: s.title,
      whole: swap.whole.includes(s.id),
      lines: s.blocks.map((x, i) => {
        const at = `${s.id}:${i}`, m = from.get(at), has = m ? hasOf(b, m.from) : NOTHING;
        return { at, words: quiet(x.sound) ? "" : words.get(at) ?? x.sound.text, what: m ? was(m.from).blocks[ref(m.from).i].picture.what : x.picture.what, how: m?.how ?? null, has: m?.how === "reworded" ? { ...has, take: false } : has, ...(m?.how === "reworded" && has.take ? { again: true as const } : {}), ...(linked.has(at) ? { link: linked.get(at)! } : {}), ...(sound.has(at) ? { music: sound.get(at)! } : {}), ...(told.has(at) ? { told: told.get(at)! } : {}), ...(faces.has(at) ? { faces: faces.get(at)! } : {}), ...(best.has(at) ? { best: best.get(at)! } : {}), ...(beside.has(at) ? { beside: beside.get(at)! } : {}), ...(over.has(at) ? { over: over.get(at)! } : {}), ...(stays.has(at) ? { stays: stays.get(at)! } : {}) };
      }),
    })),
    aside: swap.aside.map((at) => { const s = was(at), x = s.blocks[ref(at).i]; return { at, section: s.title, words: quiet(x.sound) ? "" : x.sound.text, what: x.picture.what, how: null, has: hasOf(b, at) }; }),
    scenes: b.now.scenes.map((s) => s.section).filter((id, i, l) => l.indexOf(id) === i && !swap.whole.includes(id)).map((id) => b.shown.sections.find((s) => s.id === id)?.title ?? id),
  };
}

/** `“Title”, shot 3` as a rule says it, put right for where the shot now is. */
const said = (text: string | undefined, was: string, i: number, now: string, k: number): string | undefined => {
  const head = `“${was}”, shot ${i + 1}`;
  return text?.startsWith(head) ? `“${now}”, shot ${k + 1}${text.slice(head.length)}` : text;
};

/** The new script, in. Says what it did, or null when there is no film; throws ScriptError with nothing written. */
export async function swapIn(db: D1Database, projectId: string, script: string, title: string, at = Date.now(), /** The film's own script, changed (src/film-swap.ts). */ own = false): Promise<SwapSeen | null> {
  const b = await before(db, projectId);
  if (!b) return null;
  const { swap, out, pieces, clips, drawings, takes, finds, rows, off, cameOn } = staged(b, script, title, at, own);
  const j = JSON.stringify, id = ulid(at);
  const put = (sql: string, list: unknown[]): D1PreparedStatement[] => (list.length ? [db.prepare(sql).bind(j(list))] : []);
  const V = "json_extract(m.value, '$.id')", S = "json_extract(m.value, '$.s')", I = "json_extract(m.value, '$.i')", F = "json_extract(m.value, '$.from')";
  await db.batch([
    db.prepare("INSERT INTO film_scripts (id, project_id, script, was_plan, went_off, came_on, moves, aside, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, projectId, script, j(b.stored), j(off), j(cameOn), movesKept(swap.moves), j(out.aside.map((x) => ({ at: x.at, words: x.words, what: x.what, section: x.section }))), at),
    db.prepare("UPDATE film_plans SET plan = ?, updated_at = ? WHERE project_id = ?").bind(j(swap.plan), at, projectId),
    ...put("UPDATE film_rules SET active = 0 WHERE id IN (SELECT value FROM json_each(?))", off),
    ...(rows.length ? [db.prepare("INSERT INTO film_rules (id, project_id, rule, active, created_at) SELECT json_extract(m.value, '$.id'), ?2, json_extract(m.value, '$.rule'), 1, json_extract(m.value, '$.at') FROM json_each(?1) m ORDER BY m.key").bind(j(rows), projectId)] : []),
    ...put(`INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, source_id, start_ms, note, own_sound, credit, from_url, licence, reel_id, cut, crop, look, quiet, word_cut, face, light)
            SELECT ${V}, c.project_id, ${S}, ${I}, c.r2_key, c.mime, c.dur_ms, 0, c.created_at, c.source_id, c.start_ms, c.note, c.own_sound, c.credit, c.from_url, c.licence, c.reel_id, c.cut, c.crop, c.look, c.quiet, c.word_cut, c.face, c.light FROM json_each(?) m JOIN film_clips c ON c.id = ${F} ORDER BY m.key`, clips),
    ...put(`INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at, verdict, reason, words, measured_ms, mime, layout, voice, in_ms, out_ms, trim, turned)
            SELECT ${V}, t.project_id, ${S}, ${I}, t.r2_key, t.dur_ms, t.created_at, t.verdict, t.reason, t.words, t.measured_ms, t.mime, t.layout, t.voice, t.in_ms, t.out_ms, t.trim, t.turned FROM json_each(?) m JOIN film_takes t ON t.id = ${F} ORDER BY m.key`, takes),
    ...put(`INSERT INTO film_drawings (id, project_id, section, block, state, drawing, why, model, created_at, picture, mime, maker, depth, depth_why, depth_at, look)
            SELECT ${V}, d.project_id, ${S}, ${I}, d.state, d.drawing, d.why, d.model, d.created_at, d.picture, d.mime, d.maker, d.depth, d.depth_why, d.depth_at, d.look FROM json_each(?) m JOIN film_drawings d ON d.id = ${F} ORDER BY m.key`, drawings.filter((d) => b.now.drawings.some((x) => x.id === d.from && x.state === "done"))),
    ...put(`INSERT INTO film_pieces (id, project_id, for_, section, block, name, code, fonts, through, off, created_at, span, series, places)
            SELECT ${V}, p.project_id, p.for_, ${S}, ${I}, p.name, p.code, p.fonts, p.through, 0, p.created_at, p.span, p.series, p.places FROM json_each(?) m JOIN film_pieces p ON p.id = ${F} ORDER BY m.key`, pieces),
    /* A find is a line of Scout's ledger for a shot he was sent for: the shot it is now for, and the same line, checked as it was. */
    ...put(`INSERT INTO scout_beats (id, run_id, project_id, plan_beat_id, idx, role, name, behaviour, inverts, need_min, counter_gap, status)
            SELECT l.run_id || ':f:' || ${S} || ':' || ${I}, l.run_id, b.project_id, NULL, (SELECT MAX(idx) FROM scout_beats WHERE run_id = l.run_id) + 1 + m.key, b.role, b.name, b.behaviour, b.inverts, b.need_min, b.counter_gap, b.status
            FROM json_each(?) m JOIN scout_ledger l ON l.id = ${F} JOIN scout_beats b ON b.id = l.beat_id ORDER BY m.key`, finds),
    ...put(`INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, context_before, context_after, found_by_family, verify, match_score, crowd_signals_n, original_of, is_compilation_only, model_version, verified_at, rank, rank_why, created_at)
            SELECT ${V}, l.run_id, l.run_id || ':f:' || ${S} || ':' || ${I}, l.role, l.source_id, l.quote_exact, l.quote_norm, l.word_span_json, l.t_start_s, l.t_end_s, l.context_before, l.context_after, l.found_by_family, l.verify, l.match_score, l.crowd_signals_n, l.original_of, l.is_compilation_only, l.model_version, l.verified_at, l.rank, l.rank_why, l.created_at
            FROM json_each(?) m JOIN scout_ledger l ON l.id = ${F} ORDER BY m.key`, finds),
  ]);
  await keepAsks(db, projectId, asksIn(script), at);
  return out;
}

/** Everything a new script would write, worked out and not written: what is carried to which shot, the rules that come on and the ones that go off. */
function staged(b: Before, script: string, title: string, at: number, own: boolean) {
  const swap = work(b, script, title, own), out = seen(b, swap, script);
  const moved = swap.moves.filter((m) => !swap.whole.includes(ref(m.to).section)), ids = new Map<string, string>();
  const to = new Map(moved.map((m) => [m.from, m]));
  /* Each row to copy: which, to where, and the id its copy has. Only what is still true of the shot (src/film-store.ts, stillTrue): a take of words since rewritten, or a clip taken off, stays behind. */
  const copies = <T extends { id: string; ref: BlockRef }>(xs: T[], keep: (m: { how: Kept }) => boolean = () => true) =>
    [...xs].flatMap((x) => {
      const m = to.get(`${x.ref.section}:${x.ref.i}`);
      if (!m || !keep(m)) return [];
      const id = ulid(at), r = ref(m.to);
      ids.set(x.id, id);
      return [{ from: x.id, id, s: r.section, i: r.i }];
    });
  const pieces = copies((b.now.pieces?.list ?? []).flatMap((p) => (p.ref ? [{ id: p.id, ref: p.ref }] : []))), clips = copies(b.now.clips), drawings = copies(b.now.drawings), takes = copies(b.now.takes, (m) => m.how !== "reworded");
  const finds = b.now.finds.filter((f) => !f.yours).flatMap((f) => { const m = to.get(`${f.ref.section}:${f.ref.i}`); return m ? [{ from: f.ledgerId, id: ulid(at), ...((r) => ({ s: r.section, i: r.i }))(ref(m.to)) }] : []; });
  finds.forEach((f) => ids.set(f.from, f.id));

  const bare = own ? bared(b, swap) : [], unlinked = (r: { kind: string; section: string; block?: number }) => r.kind === "link" && bare.some((x) => x.from === `${r.section}:${r.block}`);
  const cameOn: string[] = [], rows: Array<{ id: string; rule: string; at: number }> = [];
  const titleOf = (p: FilmPlan, id: string) => p.sections.find((s) => s.id === id)?.title ?? id;
  const write = (r: Omit<SectionRule, "id" | "on" | "at" | "held">, when: number) => { const id = ulid(at); rows.push({ id, rule: JSON.stringify(r), at: when }); cameOn.push(id); };
  for (const { id: _id, on, at: when, held, ...r } of b.rules) {
    const m = r.block === undefined ? undefined : to.get(`${r.section}:${r.block}`);
    /* One a strict film is holding is still on. */
    if ((!on && !held) || !m || unlinked(r)) continue;
    const next = { ...r };
    if (m.how === "reworded") {
      /* The words are the new ones, and so is how long they take. A ramp and a montage keep the room they were given. */
      if (r.kind === "shot") { delete next.line; if (!next.ramp && !next.montage) delete next.secs; }
      if (r.kind === "sound") continue;
      if (r.kind === "shot" && !Object.keys(next).some((k) => !["kind", "section", "block", "text"].includes(k))) continue;
    }
    /* A choice among takes or pictures is a choice of its copy; of one that stayed behind, it is no choice. */
    if (r.kind === "pick") {
      const picked = ids.get((r.take ?? r.drawing)!);
      if (!picked) continue;
      if (r.take) next.take = picked; else next.drawing = picked;
    }
    if (next.receipt?.find && ids.has(next.receipt.find)) next.receipt = { ...next.receipt, find: ids.get(next.receipt.find)! };
    const now = ref(m.to), text = said(r.text, titleOf(b.shown, r.section), r.block!, titleOf(swap.plan, now.section), now.i);
    write({ ...next, section: now.section, block: now.i, ...(text === undefined ? {} : { text }) }, when ?? at);
  }
  /* A line reworded in a section that stays is an edit of it, as if made on the shot's page: its recording is of the old words from here on. */
  for (const l of swap.lines) { const r = ref(l.at); write({ kind: "shot", section: r.section, block: r.i, line: l.line, text: `“${titleOf(swap.plan, r.section)}”, shot ${r.i + 1}: the line is rewritten.` }, at); }

  /* And what the script says is seen: last, since it is the newest word on its shot. */
  for (const c of cueWork(b, swap)) {
    const r = ref(c.at), name = `“${titleOf(swap.plan, r.section)}”, shot ${r.i + 1}`;
    if (c.picture) write({ kind: "shot", section: r.section, block: r.i, picture: { kind: c.cue.kind, what: c.cue.what }, text: `${name}: the picture is now “${c.cue.what}”.` }, at);
    if (c.secs) write({ kind: "shot", section: r.section, block: r.i, secs: c.secs, text: `${name}: ${c.secs} second${c.secs === 1 ? "" : "s"} long.` }, at);
    /* The same words over another stretch of the clip: as long as the stretch is. */
    if (c.link && c.cue.own && c.cue.secs && swap.cues.some((x) => x.at === c.at && x.kept)) write({ kind: "shot", section: r.section, block: r.i, secs: c.cue.secs, text: `${name}: as long as its clip, ${c.cue.secs} seconds.` }, at);
    if (c.link) write(linkRule(swap.plan, { ...r, link: c.cue.link! }), at + 1);
  }

  /* A line whose clip is gone from the film's own script has had it taken off: it is a line with nothing on it yet. A script pasted in says nothing of the kind by leaving a clip out. */
  for (const { at: here, line } of bare) { const r = ref(here); write({ kind: "shot", section: r.section, block: r.i, picture: { kind: "sketch", what: shotsOf([line])[0].picture.what }, text: `“${titleOf(swap.plan, r.section)}”, shot ${r.i + 1}: its clip is taken off.` }, at); }

  for (const o of overWork(b, swap)) write(overRule(swap.plan, { ...ref(o.at), over: o.over }), at);
  for (const o of toldWork(b, swap)) { const r = ref(o.at); write(toldRule(swap.plan, { section: r.section, i: r.i, told: o.told }, roomFor(o.told, swap.plan.sections.find((s) => s.id === r.section)!.blocks[r.i].dur, o.clips)), at); }
  for (const m of musicWork(b, swap)) write(musicRule(swap.plan, { ...ref(m.at), music: m.music }), at);

  /* The order is the script's own now, and what it says is in the film is in it. */
  const kept = new Set(swap.plan.sections.map((s) => s.id));
  const off = b.rules.filter((r) => (r.on || r.held) && (["order", "drop", "declare"].includes(r.kind) || !kept.has(r.section) || unlinked(r))).map((r) => String(r.id));
  /* Each is read as it will be when the film is next opened. One that can't be would leave a film no page could show, so nothing is written. */
  for (const r of rows) parseSectionRule(JSON.parse(r.rule), r.id, true, Math.max(1, swap.plan.acts.length));
  return { swap, out, pieces, clips, drawings, takes, finds, rows, off, cameOn };
}

/**
 * THE VIDEO AS IT WOULD BE with each of these scripts in, and nothing written:
 * the same staging a swap does, read back as the film is read. One whose
 * script can't be laid out is null. What a person is shown before they choose
 * is what they get when they do (src/turn-ways.ts).
 */
export async function asIfIn(db: D1Database, projectId: string, scripts: ReadonlyArray<string | null>, title: string, at = Date.now()): Promise<Array<FilmNow | null>> {
  const b = await before(db, projectId);
  return Promise.all(scripts.map(async (script) => {
    if (!b || !script) return null;
    try {
      const s = staged(b, script, title, at, true), off = new Set(s.off), acts = Math.max(1, s.swap.plan.acts.length);
      const rules = [...b.rules.map((r) => (off.has(String(r.id)) ? { ...r, on: false } : r)), ...s.rows.map((r) => ({ ...parseSectionRule(JSON.parse(r.rule), r.id, true, acts), at: r.at }))].sort((x, y) => (x.at ?? 0) - (y.at ?? 0));
      const onto = { clips: s.clips, takes: s.takes, drawings: s.drawings, finds: s.finds };
      return await filmNow(db, projectId, applyShotRules(toldPlan(s.swap.plan, b.now.wide), rules), { rules, till: Infinity, onto });
    } catch (e) { if (e instanceof ScriptError) return null; throw e; }
  }));
}

export interface ScriptBefore { id: string; at: number; /** The words pasted; empty where an earlier script was put back. */ script: string; /** How the film was before it. */ sections: number; lines: number }
/** The scripts this film has had put in, newest first. */
export async function scriptsBefore(db: D1Database, projectId: string): Promise<ScriptBefore[]> {
  const { results } = await db.prepare("SELECT id, script, was_plan, created_at FROM film_scripts WHERE project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 20").bind(projectId).all<{ id: string; script: string; was_plan: string; created_at: number }>();
  return (results ?? []).map((r) => { const p = parseFilmPlan(JSON.parse(r.was_plan)); return { id: r.id, at: r.created_at, script: r.script, sections: p.sections.length, lines: p.sections.reduce((n, s) => n + s.blocks.filter((b) => b.sound.mode === "vo" || b.sound.mode === "words" || b.sound.mode === "sync").length, 0) }; });
}

/** The script before the newest one, put back, with everything that was on it. `id` is the newest the page showed: a second press, or a page left open, does nothing. */
export const putBack = (db: D1Database, projectId: string, id: string, at = Date.now()): Promise<boolean> => goBackTo(db, projectId, id, id, at);

/** A clip set aside, put on a shot of the film as it now is: the same file, from the same place in it. A shot that was to be drawn is one with something real on it from here on. */
export async function useAside(db: D1Database, projectId: string, clipId: string, on: BlockRef, at = Date.now()): Promise<boolean> {
  const plan = await getFilmPlan(db, projectId), b = plan?.sections.find((s) => s.id === on.section)?.blocks[on.i];
  if (!plan || !b || !(await setAside(db, projectId)).some((x) => x.clip.id === clipId)) return false;
  if (!CLIP_KINDS.includes(b.picture.kind)) await editShot(db, projectId, plan, on, { kind: "wanted", what: b.picture.what }, at);
  await db
    .prepare(
      `INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, source_id, start_ms, note, own_sound, credit, from_url, licence, reel_id, cut, crop, look, quiet, word_cut, face, light)
       SELECT ?, project_id, ?, ?, r2_key, mime, dur_ms, 0, ?, source_id, start_ms, note, 0, credit, from_url, licence, reel_id, NULL, crop, look, quiet, NULL, face, light FROM film_clips WHERE id = ? AND project_id = ?`,
    )
    .bind(ulid(at + 1), on.section, on.i, at + 1, clipId, projectId)
    .run();
  return true;
}

/** What the script now in the film set aside, still there to be used: the clips on shots it has no place for. */
export async function setAside(db: D1Database, projectId: string): Promise<Array<{ clip: FilmClip; words: string; what: string; section: string }>> {
  const plan = await getPlannedFilm(db, projectId);
  if (!plan) return [];
  const live = new Set(plan.sections.map((s) => s.id)), { results } = await db.prepare("SELECT was_plan, aside FROM film_scripts WHERE project_id = ? ORDER BY created_at DESC, rowid DESC").bind(projectId).all<{ was_plan: string; aside: string }>();
  const plans = (results ?? []).map((r) => parseFilmPlan(JSON.parse(r.was_plan)));
  /* What the shot was when it was set aside, with the person's edits on it; or, for one that isn't in the lists, as it was planned. */
  const then = new Map((results ?? []).slice().reverse().flatMap((r) => (JSON.parse(r.aside) as Array<{ at: string; words: string; what: string; section: string }>).map((x) => [x.at, x] as const)));
  const clips = await filmClips(db, projectId), used = new Set(clips.filter((c) => live.has(c.ref.section)).map((c) => `${c.key}|${c.fromMs}`)), seenKeys = new Set<string>();
  return clips.filter((c) => !live.has(c.ref.section)).reverse().flatMap((clip) => {
    const k = `${clip.key}|${clip.fromMs}`;
    if (used.has(k) || seenKeys.has(k)) return [];
    seenKeys.add(k);
    const as = then.get(`${clip.ref.section}:${clip.ref.i}`);
    if (as) return [{ clip, words: as.words, what: as.what, section: as.section }];
    const s = plans.map((p) => p.sections.find((x) => x.id === clip.ref.section)).find(Boolean), b = s?.blocks[clip.ref.i];
    return [{ clip, words: b && ["vo", "words", "sync"].includes(b.sound.mode) ? b.sound.text : "", what: b?.picture.what ?? "", section: s?.title ?? "" }];
  });
}
