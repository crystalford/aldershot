/**
 * THE FILM'S PAGE (decision 209).
 *
 * The owner, of the page before it: "there is a lot of small text… the K4B C8
 * stuff that is hard to understand what that even is", "even getting rid of
 * the block view", "storyboard, script, timeline, are some of these
 * redundant?", "it is not user friendly at all".
 *
 * Storyboard and Script were one list seen twice. They are ONE LIST OF BLOCKS
 * now: a picture beside the words said over it, and the block that is open
 * says in words what its picture, its voice and its length are. Everything
 * else is behind four words at the top: what there is to fix, what the film
 * is made from, how it is made, and Export. The whole film as blocks, and the
 * timeline, are the same film further away and closer up.
 *
 * WHAT THE AI KNOWS AND WHAT A PERSON IS SHOWN ARE DIFFERENT THINGS. A clip's
 * own label from a list ("K4b") is never on this page: a block is called by
 * what is seen on it or said in it (`blockName`), and the same name is used
 * wherever the block is spoken of.
 *
 * The page before it is one press away and is drawn by the code it always was
 * (src/ui/pages/film.ts). Which one somebody has is kept in their browser.
 */
import { LOUDER_MOST, QUIETER_MOST } from "../../film-plan.ts";
import type { ComputedBlock, ComputedFilm, ComputedSection } from "../../film-plan.ts";
import type { PictureFinding } from "../../film-picture-lints.ts";
import type { PlayShot } from "../../film-player.ts";
import { mapReads } from "../../geo-places.ts";
import { pictureNeed, whoFills } from "../../film-needs.ts";
import type { OnItsWay } from "../../home-arriving.ts";
import type { Piece } from "../../material.ts";
import { usable } from "../../material-use.ts";
import { esc } from "../shell.ts";
import { KEEP_OFF, KEEP_ON } from "./over.ts";
import { fmt } from "../../rules.ts";
import { kindName, quietSays, shows, sceneFrameAt, shotThumb, unvoiced, type Findable } from "./film-board.ts";

export const PAGE_COOKIE = "film_page_checks";
/**
 * There is one page (decision 213). The one before it had a press each way
 * between the two, and the owner was bounced between them: "links like 'try
 * the new page' wtf does that mean?". Nothing a person can press leads to it
 * any more. Its code is still what most of the press checks are written
 * against, so they ask for it by a cookie no page sets, until they are moved.
 */
export const newPage = (cookies: string | null | undefined): boolean => !new RegExp(`(?:^|;\\s*)${PAGE_COOKIE}=old(?:;|$)`).test(cookies ?? "");
export const PAGE_VIEWS = ["whole", "fix", "library"] as const;
export type PageView = (typeof PAGE_VIEWS)[number];
export const isPageView = (v: unknown): v is PageView => typeof v === "string" && (PAGE_VIEWS as readonly string[]).includes(v);

export const PAGE_WORDS = {
  turn: "Your turn", library: "Library", style: "Style", export: "Export", fixNone: "Nothing to fix", back: "Back",
  whole: "See it all at once", record: "Record this line", again: "Record again", me: "Film myself here", more: "More",
  picture: "Picture", voice: "Voice", length: "Length", change: "Change", volume: "Volume", louder: "Louder", quieter: "Quieter",
  addPicture: "Add a picture", addClip: "Add the clip", find: "Find it for me", noPicture: "No picture yet", noClip: "The clip isn’t here yet",
  fetch: "Try this clip again",
  other: "Use something else",
} as const;

const secs = (d: number): string => { const n = Math.max(1, Math.round(d)); return `${n} ${n === 1 ? "second" : "seconds"}`; };
const many = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;
/** A stretch of the film as somebody would say it: "6 minutes", "40 seconds". */
export const longSays = (s: number): string => (s < 90 ? secs(s) : `${Math.round(s / 60)} minutes`);
const cutAt = (t: string, most: number): string => { const x = t.replace(/\s+/g, " ").trim(); if (x.length <= most) return x; const c = x.slice(0, most), k = c.lastIndexOf(" "); return `${(k > most * 0.5 ? c.slice(0, k) : c).replace(/[,;:.\s]+$/, "")}…`; };
/** A label out of somebody's own list of clips ("K4b", "KH3 part 1", "RY3"), which means nothing to anybody reading the page. */
export const isCode = (t: string): boolean => /^(?:[A-Z]{1,4}\d{1,4}[a-z]?|\d{1,4}[A-Za-z]?)(?:[\s,:-]*(?:part|clip|take|shot)?\s*\d*)$/.test(t.trim());

/**
 * WHAT A BLOCK IS CALLED, everywhere on the page: what is seen on it, or the
 * first words said in it, or what kind of thing it is. Never a code.
 */
export function blockName(b: ComputedBlock, p: PlayShot | undefined, part = ""): string {
  const what = mapReads(b.picture.what ?? "").trim(), said = (b.sound.text || b.sound.said || "").replace(/^["“”\s]+|["“”\s]+$/g, "");
  if (what && !isCode(what) && !/^https?:/.test(what) && what !== part.trim()) return cutAt(what, 60);
  return said ? `“${cutAt(said, 44)}”` : kindName(b, p);
}

export interface PageParts {
  projectId: string; title: string; film: ComputedFilm; shots: ReadonlyMap<string, PlayShot>; music: boolean;
  findable: Findable; ways: ReadonlyMap<string, OnItsWay>; takes: ReadonlyMap<string, number>;
  /** How many things wait for a person, but for lines to read (src/turn.ts). */ turn?: number; /** And how many of those are recordings to do again. */ again?: number;
  findings: readonly PictureFinding[]; news: readonly string[]; waiting: number; /** The blocks the library has something for. */ fits: ReadonlySet<string>; facts: boolean;
}

interface Spot { s: ComputedSection; i: number; b: ComputedBlock; at: string; p: PlayShot | undefined }
const spotsOf = (d: PageParts): Spot[] => d.film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, i, b, at: `${s.id}:${i}`, p: d.shots.get(`${s.id}:${i}`) })));
const shotHref = (d: PageParts, at: string): string => `/p/${esc(d.projectId)}/film/shot?at=${encodeURIComponent(at)}`;
const booth = (d: PageParts, at: string): string => `/p/${esc(d.projectId)}/film/booth?line=${encodeURIComponent(at)}`;
const missing = (b: ComputedBlock): boolean => pictureNeed(b) === "empty";

/** A block's picture, small: the film's own frame, or a place for one. */
function pic(d: PageParts, x: Spot, tag = "div"): string {
  const { b, p, s } = x, stage = d.shots.get(`${s.id}:0`)?.stage, frame = sceneFrameAt(stage, p);
  /* Its clip is on the way: its place says so until it comes. */
  const way = d.ways.get(x.at);
  if (way?.clip && !shows(p) && !p?.scene) return `<${tag} class="fb-pic fb-none" data-content>${esc(way.clip.head)}</${tag}>`;
  if (missing(b)) return `<${tag} class="fb-pic fb-none">${b.sound.mode === "sync" ? PAGE_WORDS.noClip : PAGE_WORDS.noPicture}</${tag}>`;
  return `<${tag} class="fb-pic film-thumb" data-content>${shotThumb(p, frame)}${p?.scene && !(frame?.clip && p?.clip) ? `<canvas data-scene-frame data-key="${esc(p.scene.key)}" data-at="${(p.scene.at + b.dur * 0.6).toFixed(2)}" width="640" height="360" hidden></canvas>` : ""}</${tag}>`;
}

/** What is said over it, or what is heard instead. */
function words(d: PageParts, b: ComputedBlock): { text: string; quiet: boolean } {
  const mode = b.sound.mode, text = b.sound.text.trim();
  if (mode === "vo" && text) return { text: b.sound.voiced ? `“${text}”` : text, quiet: false };
  if (mode === "sync") { const t = (text || b.sound.said || "").replace(/^["“”\s]+|["“”\s]+$/g, ""); return t ? { text: `“${t}”`, quiet: false } : { text: "The clip’s own sound", quiet: true }; }
  if (mode === "words" && text) return { text, quiet: false };
  return { text: quietSays(b.dur, mode, d.music), quiet: true };
}

/** Whose voice it is, in a few words, with the mark that says so: blue for theirs, green for any other sound, red for a line still to read. */
function voice(d: PageParts, x: Spot): { dot: string; says: string; row: string } {
  const { b, p, at } = x, mode = b.sound.mode, n = d.takes.get(at) ?? 0;
  if (unvoiced(b)) return { dot: "rec", says: "Not recorded yet", row: "Not recorded yet" };
  if (mode === "vo" && b.sound.voiced) return { dot: "sound", says: "A recording", row: "A recording of somebody else" };
  if (mode === "vo") return { dot: "voice", says: "Your voice", row: n > 1 ? `You, ${n} takes` : "You" };
  if (mode === "sync") return { dot: "sound", says: p?.speaker?.name ? p.speaker.name : "In the clip", row: p?.speaker?.name ? `${p.speaker.name}, in the clip` : "What’s said in the clip" };
  if (mode === "words") return { dot: "words", says: "Words on the screen", row: "Nobody. The words are on the screen" };
  return { dot: "", says: "Nobody speaks", row: "Nobody" };
}

/** How loud one clip is, against the rest: where Studio sound put it, or turned from there by the person (decision 252). */
export const volumeSays = (v: number): string => (v ? `${Math.abs(v)} dB ${v > 0 ? "louder" : "quieter"}` : "Level with the rest");
const STEP_DB = 2;
function volumeRow(at: string, v: number, /** The recording it is, where it is a line of his and not a clip. */ take = ""): string {
  const to = (by: number, name: string): string => { const n = Math.max(-QUIETER_MOST, Math.min(LOUDER_MOST, v + by)); return `<button type="button" class="fb-press" data-volume="${n}" data-was="${v}" data-at="${esc(at)}"${take ? ` data-take="${esc(take)}"` : ""}${n === v ? " disabled" : ""}>${name}</button>`; };
  return `<div class="fb-row fb-volume"><span>${PAGE_WORDS.volume}</span><b data-content>${volumeSays(v)}</b><span>${to(-STEP_DB, PAGE_WORDS.quieter)}${to(STEP_DB, PAGE_WORDS.louder)}</span></div>`;
}

function block(d: PageParts, x: Spot, open: boolean): string {
  const { b, p, at } = x, w = words(d, b), v = voice(d, x), way = d.ways.get(at), none = missing(b), line = b.sound.mode === "vo" && !b.sound.voiced && b.sound.text.trim() !== "";
  const name = blockName(b, p, x.s.title), kind = none ? "" : kindName(b, p), note = b.own?.over?.note;
  const press = [
    line ? `<a class="fb-press" data-record href="${booth(d, at)}"><i class="fb-dot" data-dot="rec"></i>${unvoiced(b) ? PAGE_WORDS.record : PAGE_WORDS.again}</a><a class="fb-press" data-record data-on-camera href="${booth(d, at)}">${PAGE_WORDS.me}</a>` : "",
    way?.clip && way.state === "failed" ? `<form method="post" action="/p/${esc(d.projectId)}/film/shot/fetch" data-again><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="back" value="film"><button type="submit" class="fb-press">${PAGE_WORDS.fetch}</button></form>` : "",
    none ? `<a class="fb-press" href="${shotHref(d, at)}">${b.sound.mode === "sync" ? PAGE_WORDS.addClip : PAGE_WORDS.addPicture}</a>${d.findable.has(at) && !way ? (whoFills(b) === "scout" ? `<form data-scout method="post" action="/p/${esc(d.projectId)}/film/shot/scout"><input type="hidden" name="at" value="${esc(at)}"><button type="submit" class="fb-press">${PAGE_WORDS.find}</button></form>` : `<a class="fb-press" href="/p/${esc(d.projectId)}/film/fill?scene=${encodeURIComponent(x.s.id)}">${PAGE_WORDS.find}</a>`) : ""}` : "",
    `<form method="post" action="/p/${esc(d.projectId)}/film/shot/over" data-keep><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="back" value="film"><input type="hidden" name="do" value="${b.own?.over?.keep ? "keep-off" : "keep"}"><button type="submit" class="fb-press fb-quiet">${b.own?.over?.keep ? KEEP_OFF : KEEP_ON}</button></form>`,
    `<a class="fb-press fb-quiet" href="${shotHref(d, at)}">${PAGE_WORDS.more}</a>`,
  ].join("");
  const row = (k: string, says: string, to: string): string => `<div class="fb-row"><span>${k}</span><b data-content>${esc(says)}</b>${to ? `<a href="${to}">${PAGE_WORDS.change}</a>` : ""}</div>`;
  return `<article class="fb film-shot${open ? " is-open" : ""}" data-shot="${esc(at)}" data-of="${esc((b.sound.text || b.picture.what).slice(0, 80))}" data-card="${esc(at)}" data-from="${b.startS}"${way ? ` data-way="${esc(way.says)}"` : ""}${way?.clip && !shows(p) ? " data-way-clip" : ""}>
    <div class="fb-top"><button type="button" class="fb-play" data-play-from="${b.startS}" aria-label="Play from here">${pic(d, x, "span")}</button>
    <div class="fb-says"><button type="button" class="fb-words film-shot-says${w.quiet ? " fb-hush" : ""}" data-open-block aria-expanded="${open}" data-content>${esc(w.text)}</button>
      <div class="fb-under">${v.dot ? `<i class="fb-dot" data-dot="${v.dot}"></i>` : ""}<span data-content>${way ? esc(way.says) : `${esc(v.says)}, ${secs(b.dur)}${b.own?.over?.keep ? ". Kept as it is" : ""}`}</span></div></div>
    <button type="button" class="fb-grip" data-grip aria-label="Move this block. Drag it, or press the up and down arrows"><i aria-hidden="true"></i></button></div>
    <div class="fb-more">
      ${row(PAGE_WORDS.picture, none ? (b.sound.mode === "sync" ? PAGE_WORDS.noClip : PAGE_WORDS.noPicture) : kind && kind.toLowerCase() !== name.toLowerCase() ? `${kind}: ${name}` : name, none ? "" : shotHref(d, at))}
      ${row(PAGE_WORDS.voice, v.row, "")}
      ${p?.clip?.sound ? volumeRow(at, p.clip.volume ?? 0) : p?.sound.take && !p.voice ? volumeRow(at, p.sound.turned ?? 0, p.sound.take) : ""}
      ${row(PAGE_WORDS.length, secs(b.dur), shotHref(d, at))}
      ${p?.credit ? row("Credit", p.credit.replace(/^credit:\s*/i, ""), "") : ""}
      ${note ? row("Your note", note, "") : ""}
      <div class="fb-presses">${press}</div>
    </div></article>`;
}

/** Every block of the film, a part at a time. The first is open. */
export function blocksList(d: PageParts, foot: string): string {
  const all = spotsOf(d), first = all[0]?.at;
  return d.film.sections.map((s, k) => `<section class="fb-part" data-part="${esc(s.id)}">
    <div class="fb-head"><h2 data-content>${esc(s.title)}</h2><span data-content>${longSays(s.blocks.reduce((n, b) => n + b.dur, 0))}</span>${k === 0 ? `<a href="/p/${esc(d.projectId)}/film?lens=whole">${PAGE_WORDS.whole}</a>` : ""}</div>
    ${all.filter((x) => x.s === s).map((x) => block(d, x, x.at === first)).join("")}</section>`).join("") + foot;
}

/** The whole film, further away: a column for each part, a small block for each block. */
export function wholeFilm(d: PageParts): string {
  const all = spotsOf(d);
  return `<div class="fwh">${d.film.sections.map((s) => `<section><h2 data-content>${esc(s.title)}</h2><div class="fwh-long" data-content>${longSays(s.blocks.reduce((n, b) => n + b.dur, 0))}</div>${all.filter((x) => x.s === s).map((x) => `<a class="fwh-block" href="/p/${esc(d.projectId)}/film?at=${encodeURIComponent(x.at)}">${pic(d, x, "span")}<span class="fwh-says" data-content>${esc(words(d, x.b).text)}</span></a>`).join("")}</section>`).join("")}</div>`;
}

interface Fix { /** Something to take or leave, and not counted as a thing to fix. */ offer?: true; name: string; says: string; body?: string; press: string }
const solid = (href: string, label: string, more = ""): string => `<a class="fb-press fb-solid" href="${href}"${more}>${label}</a>`;
/** What there is to fix, the things only a person can do first. Each is a sentence, where it is, and a press. */
export function fixesOf(d: PageParts): Fix[] {
  const all = spotsOf(d), at = new Map(all.map((x) => [x.at, x])), out: Fix[] = [], P = `/p/${esc(d.projectId)}/film`;
  const unread = all.filter((x) => unvoiced(x.b)), none = all.filter((x) => missing(x.b) && !d.ways.has(x.at)), clips = none.filter((x) => x.b.sound.mode === "sync"), pics = none.filter((x) => x.b.sound.mode !== "sync");
  const some = (xs: Spot[]): string => `<div class="fx-some">${xs.slice(0, 6).map((x) => `<a href="${shotHref(d, x.at)}"><b data-content>${esc(blockName(x.b, x.p, x.s.title))}</b><span data-content>${esc(x.s.title)}, ${fmt(x.b.startS)}</span></a>`).join("")}${xs.length > 6 ? `<span class="fx-rest" data-content>And ${xs.length - 6} more.</span>` : ""}</div>`;
  if (d.news.length) out.push({ name: "Something stopped", says: "", body: `<ul class="fx-news">${d.news.map((t) => `<li data-content>${esc(t)}</li>`).join("")}</ul>`, press: "" });
  if (d.waiting) out.push({ name: many(d.waiting, "new picture to look at", "new pictures to look at"), says: "They came back and nobody has said yes to them.", press: solid(`${P}/look`, "Look at them") });
  if (unread.length) out.push({ name: many(unread.length, "line isn’t recorded", "lines aren’t recorded"), says: `About ${longSays(unread.reduce((n, x) => n + x.b.dur, 0))} of reading.`, press: solid(booth(d, unread[0].at), unread.length === 1 ? "Record it" : "Record them", " data-record") });
  if (d.again) out.push({ name: many(d.again, "line to record again", "lines to record again"), says: "Something is wrong with the recording. Each says what, and who found it.", press: solid(`/p/${esc(d.projectId)}/turn?on=again`, "See which") });
  if (d.fits.size) out.push({ offer: true, name: many(d.fits.size, "block has footage that fits", "blocks have footage that fits"), says: "It’s in your library already.", body: some([...d.fits].flatMap((k) => at.get(k) ?? [])), press: "" });
  if (pics.length) out.push({ name: many(pics.length, "block has no picture", "blocks have no picture"), says: "", body: some(pics), press: solid(`${P}/fill`, pics.length === 1 ? "Find it for me" : "Find them for me") });
  if (clips.length) out.push({ name: many(clips.length, "clip is missing", "clips are missing"), says: "Somebody speaks in these, so they need the real footage.", body: some(clips), press: "" });
  for (const f of d.findings) {
    const rows = f.items.map((it) => {
      const x = at.get(it.ref), was = it.was ? at.get(it.was) : undefined;
      if (!x) return "";
      const one = (y: Spot): string => `<figure><button type="button" data-play-from="${y.b.startS}" aria-label="Play from here">${pic(d, y, "span")}</button><figcaption data-content>${esc(y.s.title)}, ${fmt(y.b.startS)}</figcaption></figure>`;
      return `<div class="fx-item"${was ? " data-two" : ""}><div class="fx-pics">${was ? one(was) : ""}${one(x)}</div><div class="fx-what"><b data-content>${esc(blockName(x.b, x.p, x.s.title))}</b>${was ? "" : `<span data-content>${esc(it.note)}</span>`}<a class="fb-press" href="${shotHref(d, it.ref)}">${PAGE_WORDS.other}</a></div></div>`;
    }).join("");
    out.push({ name: f.name, says: f.text, body: rows, press: "" });
  }
  return out;
}
const toFix = (f: readonly Fix[]): number => f.filter((x) => !x.offer).length;
export function fixList(d: PageParts): string {
  const f = fixesOf(d), n = toFix(f);
  return `<div class="fb-head"><h2 data-content>${n ? many(n, "thing to fix", "things to fix") : PAGE_WORDS.fixNone}</h2><a href="/p/${esc(d.projectId)}/film">${PAGE_WORDS.back}</a></div>
    ${f.map((x) => `<article class="fx"><h3 data-content>${esc(x.name)}</h3>${x.says ? `<p data-content>${esc(x.says)}</p>` : ""}${x.body ?? ""}${x.press ? `<div class="fb-presses">${x.press}</div>` : ""}</article>`).join("")}
    <div class="fx-end">${d.facts ? `<a href="/p/${esc(d.projectId)}/film?lens=argument">What the video claims, and what backs it</a>` : ""}</div>`;
}

/** What the film is made from: everything on screen in it once, with where, and what was collected and isn't in it. */
export function libraryList(d: PageParts, pieces: readonly Piece[], used: ReadonlySet<string>, files: ReadonlyMap<string, string>): string {
  const by = new Map<string, Spot[]>();
  for (const x of spotsOf(d)) {
    if (missing(x.b) || x.p?.scene || x.p?.look === "drawing" || x.b.picture.kind === "card" || x.b.picture.kind === "hold") continue;
    const key = x.p?.clip?.src ?? x.p?.image ?? x.p?.montage?.cuts[0]?.image;
    if (key) by.set(key, [...(by.get(key) ?? []), x]);
  }
  const inFilm = [...by.values()], left = pieces.filter((p) => !p.off_at && !used.has(p.id));
  const KIND: Record<string, string> = { quote: "Quote", clip: "Clip", link: "Link", photo: "Photo", figures: "Figures", note: "Note", question: "Question" };
  const card = (xs: Spot[]): string => `<article class="fl" data-kind="used"><button type="button" data-play-from="${xs[0].b.startS}" aria-label="Play where it is in the video">${pic(d, xs[0], "span")}</button><b data-content>${esc(blockName(xs[0].b, xs[0].p, xs[0].s.title))}</b><span data-content>${esc(kindName(xs[0].b, xs[0].p))}, ${xs.length === 1 ? `at ${fmt(xs[0].b.startS)}` : `in ${xs.length} places`}</span></article>`;
  const piece = (p: Piece): string => { const pic0 = p.kind === "photo" ? files.get(p.id) : "", t = p.words.trim() || p.note || p.title || p.url || ""; return `<a class="fl" data-kind="left"${usable(p) ? ` data-piece="${esc(p.id)}"` : ""} href="/p/${esc(d.projectId)}/material?piece=${encodeURIComponent(p.id)}">${pic0 ? `<span class="fb-pic"><img src="${esc(pic0)}" alt="" loading="lazy" decoding="async"></span>` : `<span class="fb-pic fl-words" data-content>${esc(cutAt(t, 110))}</span>`}<b data-content>${esc(cutAt(p.note && t !== p.note ? p.note : p.title || p.who || t, 60))}</b><span>${KIND[p.kind]}, not used</span></a>`; };
  return `<div class="fb-head"><h2>${PAGE_WORDS.library}</h2><span data-content>${many(inFilm.length + left.length, "thing", "things")}</span><a href="/p/${esc(d.projectId)}/film">${PAGE_WORDS.back}</a></div>
    <div class="fl-pick" role="group" aria-label="Which to show"><button type="button" data-show="" aria-pressed="true">Everything</button><button type="button" data-show="left" aria-pressed="false">Not used yet</button><button type="button" data-show="used" aria-pressed="false">In the video</button></div>
    <div class="fl-row"><input class="fl-find" type="search" placeholder="Find a word" aria-label="Find a word in the library"><a class="fb-press" href="/p/${esc(d.projectId)}/material">Add something</a></div>
    <div class="fl-all">${left.map(piece).join("")}${inFilm.map(card).join("")}</div>${inFilm.length + left.length ? "" : `<p class="fl-none">Nothing is in it yet. Add a link, a photo, a quote or a note, and it waits here until the video uses it.</p>`}`;
}

/** The bar over the page: what film it is, and the four words everything else is behind. */
export function pageTop(d: PageParts, on: PageView | "rules" | "" | "other"): string {
  const n = toFix(fixesOf(d)), unread = spotsOf(d).filter((x) => unvoiced(x.b)).length, P = `/p/${esc(d.projectId)}/film`, tab = (id: string, href: string, label: string): string => `<a href="${on === id ? P : href}"${on === id ? ' aria-current="page"' : ""} data-content>${label}</a>`;
  return `<header class="fp-top"><h1 data-content>${esc(d.title)}</h1><span class="fp-long" data-content>${fmt(Math.floor(d.film.totalS))}</span>
    <nav>${on === "fix" ? tab("fix", `${P}?lens=fix`, n ? many(n, "thing to fix", "things to fix") : PAGE_WORDS.fixNone) : ""}${tab("library", `${P}?lens=library`, PAGE_WORDS.library)}${tab("rules", `${P}?lens=rules`, PAGE_WORDS.style)}<a class="fp-turn" href="/p/${esc(d.projectId)}/turn">${PAGE_WORDS.turn}${d.turn ? ` <b data-content>${d.turn}</b>` : ""}</a>${d.again ? `<a data-again href="/p/${esc(d.projectId)}/turn?on=again" data-content>${d.again === 1 ? "1 line to record again" : `${d.again} lines to record again`}</a>` : ""}${unread ? `<a class="fp-record" data-record href="${P}/booth"><i class="fb-dot" data-dot="rec"></i><span data-content>${unread === 1 ? "Record 1 line" : `Record ${unread} lines`}</span></a>` : ""}<a class="fp-export${unread ? " fp-second" : ""}" href="${P}/export">${PAGE_WORDS.export}</a></nav></header>`;
}

/**
 * PICKED UP AND PUT DOWN (decision 218). A block by its handle, with a mouse,
 * a finger or the arrow keys: a line shows where it would go. And a thing in
 * the library onto the strip under the player, where the shot it would go on
 * is ringed. No backticks inside.
 */
const MOVES = `
const base = location.pathname.replace(/\\/film.*$/, "");
const tell = (t, undo) => { if (window.toast) window.toast(t, undo); };
const redraw = (why) => document.dispatchEvent(new CustomEvent("film-changed", { detail: { why, failed: () => location.reload() } }));
const post = async (path, body) => { const r = await fetch(base + path, { method: "POST", ...body }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "That didn't save. Try it again."); return j; };
const sendMove = async (body) => post("/film/move", { headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
/* One clip turned up or down: where it is now and where it goes are on the button. */
const turnTo = (at, by, take) => post(take ? "/film/shot/voice/volume" : "/film/shot/clip/volume", { headers: { accept: "application/json" }, body: new URLSearchParams({ at, by: String(by), ...(take ? { take } : {}) }) });
document.addEventListener("click", (e) => {
  const b = e.target.closest ? e.target.closest("[data-volume]") : null;
  if (!b || b.disabled) return;
  const at = b.getAttribute("data-at"), was = b.getAttribute("data-was"), take = b.getAttribute("data-take");
  for (const x of b.parentElement.querySelectorAll("button")) x.disabled = true;
  turnTo(at, b.getAttribute("data-volume"), take).then(() => { redraw("edited"); tell("Turned. Play it to hear it.", () => { turnTo(at, was, take).then(() => redraw("edited")).catch((x) => tell(x.message)); }); }).catch((x) => { tell(x.message); redraw("edited"); });
});
let moving = false;
const moveTo = async (b, to) => {
  if (moving) return;
  moving = true;
  try {
    const j = await sendMove({ at: b.getAttribute("data-shot"), of: b.getAttribute("data-of"), ...to });
    if (j.same) return;
    was = ""; redraw("moved");
    tell("Moved.", j.back ? () => { sendMove({ back: j.back }).then(() => redraw("moved")).catch((e) => tell(e.message)); } : undefined);
  } catch (e) { tell(e.message); } finally { moving = false; }
};
/* In front of which block, or the end of which part, the pointer is. */
const spotAt = (y, b) => {
  const parts = [...document.querySelectorAll(".fb-part")];
  let last = null;
  for (const p of parts) {
    for (const x of p.querySelectorAll(".fb")) { if (x === b) continue; const r = x.getBoundingClientRect(); if (y < r.top + r.height / 2) return p.getBoundingClientRect().top > y && last ? last : { to: { before: x.getAttribute("data-shot") }, y: r.top - 1, el: p }; }
    const rs = [...p.querySelectorAll(".fb")].filter((x) => x !== b), end = rs.length ? rs[rs.length - 1].getBoundingClientRect().bottom : p.querySelector(".fb-head").getBoundingClientRect().bottom;
    last = { to: { end: p.getAttribute("data-part") }, y: end + 1, el: p };
  }
  return last;
};
document.addEventListener("pointerdown", (e) => {
  const g = e.target.closest && e.target.closest("[data-grip]");
  if (!g || e.button) return;
  e.preventDefault();
  const b = g.closest(".fb"), pane = list(), line = document.createElement("div"), y0 = e.clientY;
  let y = y0, on = false, open = false, spot = null, raf = 0, put = 0;
  line.className = "fb-drop";
  const step = () => {
    const q = pane.getBoundingClientRect(), own = pane.scrollHeight > pane.clientHeight + 4 && getComputedStyle(pane).overflowY !== "visible", top = own ? Math.max(q.top, 0) : 60, bottom = own ? Math.min(q.bottom, innerHeight) : innerHeight, by = y < top + 50 ? -9 : y > bottom - 50 ? 9 : 0;
    /* Held past the end, it would make the page longer, and that would scroll for ever. */
    if (by && (by < 0 || drift() < most)) (own ? pane : window).scrollBy(0, by);
    spot = spotAt(y, b);
    if (spot) { const r = spot.el.getBoundingClientRect(); line.style.cssText = "left:" + r.left + "px;width:" + r.width + "px;top:" + spot.y + "px;display:" + (spot.y > top - 8 && spot.y < bottom + 8 ? "block" : "none"); }
    put += y - off - b.getBoundingClientRect().top;
    b.style.transform = "translateY(" + put + "px)";
    raf = requestAnimationFrame(step);
  };
  const drift = () => (pane.scrollHeight > pane.clientHeight + 4 && getComputedStyle(pane).overflowY !== "visible" ? pane.scrollTop : scrollY), own0 = pane.scrollHeight > pane.clientHeight + 4 && getComputedStyle(pane).overflowY !== "visible", most = own0 ? pane.scrollHeight - pane.clientHeight : document.documentElement.scrollHeight - innerHeight, off = y0 - b.getBoundingClientRect().top;
  const move = (v) => { y = v.clientY; if (!on && Math.abs(y - y0) > 5) { on = true; document.body.append(line); document.body.classList.add("fb-dragging"); b.classList.add("is-held"); open = b.classList.contains("is-open"); b.classList.remove("is-open"); raf = requestAnimationFrame(step); } };
  const end = (v) => {
    cancelAnimationFrame(raf); line.remove(); document.body.classList.remove("fb-dragging"); b.classList.remove("is-held"); if (open) b.classList.add("is-open"); b.style.transform = "";
    removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); removeEventListener("keydown", stop, true);
    if (on && v && v.type === "pointerup" && spot) void moveTo(b, spot.to);
  };
  const stop = (k) => { if (k.key === "Escape") { k.stopImmediatePropagation(); end(null); } };
  addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end); addEventListener("keydown", stop, true);
});
document.addEventListener("keydown", (e) => {
  const g = e.target.closest && e.target.closest("[data-grip]");
  if (!g || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
  e.preventDefault(); e.stopPropagation();
  const b = g.closest(".fb"), all = [...document.querySelectorAll(".fb")], k = all.indexOf(b), up = e.key === "ArrowUp", x = all[up ? k - 1 : k + 1], after = all[k + 2], part = (n) => n && n.closest(".fb-part").getAttribute("data-part");
  if (!x) return;
  /* Past the edge of its part, it goes to the near end of the next one. */
  void moveTo(b, up ? (part(x) === part(b) ? { before: x.getAttribute("data-shot") } : { end: part(x) }) : part(x) !== part(b) ? { before: x.getAttribute("data-shot") } : after && part(after) === part(x) ? { before: after.getAttribute("data-shot") } : { end: part(x) });
});
/* A thing from the library, onto the strip. */
document.addEventListener("pointerdown", (e) => {
  const c = e.target.closest && e.target.closest("[data-piece]"), strip = document.querySelector("#film-strip .tl-in");
  if (!c || !strip || e.button || e.pointerType === "touch") return;
  const x0 = e.clientX, y0 = e.clientY, total = Number(strip.getAttribute("data-seek-total")), ring = document.createElement("div");
  let held = null, on = null;
  ring.className = "fl-ring";
  const over = (v) => { const r = strip.getBoundingClientRect(); if (v.clientY < r.top - 24 || v.clientY > r.bottom + 24 || v.clientX < r.left || v.clientX > r.right) return null; const at = ((v.clientX - r.left) / r.width) * 100; return [...strip.querySelectorAll("[data-now-for]")].find((m) => at >= parseFloat(m.style.left) && at < parseFloat(m.style.left) + parseFloat(m.style.width)) || null; };
  const move = (v) => {
    if (!held) { if (Math.hypot(v.clientX - x0, v.clientY - y0) < 6) return; held = c.cloneNode(true); held.className = "fl fl-held"; held.style.width = c.offsetWidth + "px"; document.body.append(held, ring); document.body.classList.add("fb-dragging"); }
    held.style.transform = "translate(" + (v.clientX - 60) + "px," + (v.clientY - 30) + "px)";
    on = over(v); ring.hidden = !on;
    if (on) { const r = strip.getBoundingClientRect(); ring.style.cssText = "left:" + (r.left + (parseFloat(on.style.left) / 100) * r.width) + "px;width:" + (parseFloat(on.style.width) / 100) * r.width + "px;top:" + (r.top - 2) + "px;height:" + (r.height + 4) + "px"; }
  };
  const end = async (v) => {
    removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
    if (!held) return;
    held.remove(); ring.remove(); document.body.classList.remove("fb-dragging");
    /* Let go of over the card it came from isn't a press on its link. */
    const no = (k) => { k.preventDefault(); k.stopPropagation(); }; addEventListener("click", no, true); setTimeout(() => removeEventListener("click", no, true), 60);
    if (v.type !== "pointerup" || !on) { if (v.type === "pointerup") tell("Drop it on a shot in the strip under the picture."); return; }
    try { await post("/material", { body: new URLSearchParams({ do: "use", from: "strip", piece: c.getAttribute("data-piece"), at: on.getAttribute("data-now-for") }) }); redraw("said"); }
    catch (x) { tell(x.message); }
  };
  addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
});
document.addEventListener("dragstart", (e) => { if (e.target.closest && e.target.closest("[data-piece]")) e.preventDefault(); });`;

/** Opening a block, going between the two pages, and finding things in the library. */
export const PAGE_SCRIPT = `<script type="module">
const list = () => document.querySelector(".film-main");
const openBlock = (b, move) => {
  for (const x of document.querySelectorAll(".fb.is-open")) if (x !== b) { x.classList.remove("is-open"); x.querySelector("[data-open-block]").setAttribute("aria-expanded", "false"); }
  b.classList.add("is-open");
  b.querySelector("[data-open-block]").setAttribute("aria-expanded", "true");
  if (move) document.dispatchEvent(new CustomEvent("film-go", { detail: { s: Number(b.getAttribute("data-from")) } }));
  const p = list(), r = b.getBoundingClientRect(), q = p.getBoundingClientRect();
  if (p.scrollHeight > p.clientHeight + 4 && getComputedStyle(p).overflowY !== "visible" && (r.bottom > q.bottom || r.top < q.top)) p.scrollBy({ top: r.height > q.height ? r.top - q.top - 12 : r.bottom > q.bottom ? r.bottom - q.bottom + 16 : r.top - q.top - 12, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
};
let was = "";
document.addEventListener("click", (e) => {
  const t = e.target.closest ? e.target : null;
  if (!t) return;
  const words = t.closest("[data-open-block]");
  if (words) {
    const b = words.closest(".fb"); 
    if (b.classList.contains("is-open")) { b.classList.remove("is-open"); words.setAttribute("aria-expanded", "false"); was = ""; }
    else { was = b.getAttribute("data-shot"); openBlock(b, true); }
    return;
  }
  const play = t.closest(".fb-play");
  if (play) { const b = play.closest(".fb"); was = b.getAttribute("data-shot"); if (!b.classList.contains("is-open")) openBlock(b, false); return; }
  const show = t.closest("[data-show]");
  if (show) { for (const x of document.querySelectorAll("[data-show]")) x.setAttribute("aria-pressed", String(x === show)); sift(); }
});
const sift = () => {
  const on = document.querySelector("[data-show][aria-pressed=true]"), kind = on ? on.getAttribute("data-show") : "", box = document.querySelector(".fl-find"), q = box ? box.value.trim().toLowerCase() : "";
  for (const x of document.querySelectorAll(".fl")) x.hidden = Boolean((kind && x.getAttribute("data-kind") !== kind) || (q && !x.textContent.toLowerCase().includes(q)));
};
document.addEventListener("input", (e) => { if (e.target.closest && e.target.closest(".fl-find")) sift(); });
/* The list drawn again after something was said: the block that was open is open. */
document.addEventListener("film-redrawn", () => { const b = was ? [...document.querySelectorAll(".fb")].find((x) => x.getAttribute("data-shot") === was) : null; if (b) openBlock(b, false); sift(); });
${MOVES}
/* From the whole film, or a link to a block: that block, open, with the film at it. */
const asked = new URL(location.href).searchParams.get("at"), there = asked ? [...document.querySelectorAll(".fb")].find((x) => x.getAttribute("data-shot") === asked) : null;
if (there) { was = asked; addEventListener("load", () => { openBlock(there, true); there.scrollIntoView({ block: "nearest" }); }); }
</script>`;
