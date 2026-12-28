/**
 * WHAT A CHAT CAN SEE OF A FILM (decision 110).
 *
 * A connected chat could read a film's script and change it, and had never
 * seen a frame of it. The one that made "Customer Syde Phil" asked for eyes
 * before anything else, 27 Dec 2026: it was choosing times in videos it
 * couldn't look at, and putting clips next to each other blind.
 *
 * TWO LOOKS. The film, a dozen shots at a time, each as it is on screen, by
 * the numbers the chat then changes them by. And one shot: a dozen frames
 * across the part it uses and a little either side, each with its time in
 * the video it is from, so a better second can be named.
 *
 * Read by our own machine from the files already here (container/render.mjs,
 * /look). Nothing is asked of a model, and nothing is fetched.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { faceSays, holdAt } from "./face-lock.ts";
import { presignGet } from "./r2sign.ts";
import { clipOf } from "./film-clips.ts";
import { playerShots, type PlayShot, type ReelLook } from "./film-player.ts";
import type { FilmNow } from "./film-store.ts";
import { fmt } from "./rules.ts";

export const TILES_MOST = 12;
/** How much of the video either side of the part it uses one shot is shown with. */
export const EITHER_SIDE_S = 3;
export interface Tile { /** The file, as storage has it. Null for a shot with nothing to look at. */ key: string | null; at: number; box?: ReelLook["box"]; label: string }
export interface Seen { tiles: Tile[]; lines: string[] }

const keyOf = (src: string | null | undefined): string | null => (src?.startsWith("/media/") ? src.slice(7) : null);
const cut = (t: string, n = 110): string => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

/** The film's shots by number, 1 for the first, as the player has them. */
export function numbered(now: FilmNow): Array<{ n: number; section: string; i: number; title: string; play: PlayShot | undefined }> {
  const shots = playerShots(now.film, now, now.wide), bySection = new Map<string, PlayShot[]>();
  for (const s of shots) if (s.section) bySection.set(s.section, [...(bySection.get(s.section) ?? []), s]);
  let n = 0;
  return now.film.sections.flatMap((s) => s.blocks.map((_, i) => ({ n: ++n, section: s.id, i, title: s.title, play: bySection.get(s.id)?.[i] })));
}

/** What is on screen in the middle of a shot. One of several clips is the one that is on then. */
function middle(s: PlayShot): Omit<Tile, "label"> {
  const half = s.dur / 2;
  if (s.montage) {
    const starts = s.montage.edges ?? s.montage.cuts.map((_, k) => (k * s.dur) / s.montage!.cuts.length), k = s.montage.together ? 0 : Math.max(0, starts.filter((t) => t <= half).length - 1), c = s.montage.cuts[k];
    const at = c.video ? Math.min((c.from ?? 0) + (half - starts[k]) * (c.view?.rate ?? 1), (c.till ?? Infinity) - 0.05) : 0;
    return { key: keyOf(c.image), at: Math.max(0, at), ...(c.view ? { box: c.view.hold ? holdAt(c.view.hold, at) : c.view.box } : {}) };
  }
  if (s.look === "clip" && s.clip) {
    const at = Math.max(0, Math.min(s.clip.fromS + half * (s.clip.view?.rate ?? 1), (s.clip.tillS ?? Infinity) - 0.05));
    return { key: keyOf(s.clip.src), at, ...(s.clip.view ? { box: s.clip.view.hold ? holdAt(s.clip.view.hold, at) : s.clip.view.box } : {}) };
  }
  return { key: keyOf(s.image), at: 0 };
}

const saysOf = (s: PlayShot | undefined, words: string, what: string): string =>
  [`${s ? `${fmt(s.startS)}, on for ${Number(s.dur.toFixed(1))} seconds` : ""}`, words ? `“${cut(words)}”` : "nothing said", what ? `seen: ${cut(what, 90)}` : ""].filter(Boolean).join(" | ");

/** A dozen shots of the film from this number on. */
export function seeFilm(now: FilmNow, from: number): Seen & { of: number; first: number; last: number } {
  const all = numbered(now), first = Math.max(1, Math.min(all.length, Math.round(from) || 1)), some = all.slice(first - 1, first - 1 + TILES_MOST);
  let title = "";
  const lines = some.flatMap((x) => {
    const b = now.film.sections.find((s) => s.id === x.section)!.blocks[x.i], words = (b.sound.under ?? b.sound.text ?? "").replace(/\s+/g, " ").trim(), head = x.title !== title ? [`${(title = x.title)}:`] : [];
    return [...head, `${x.n}. ${saysOf(x.play, ["vo", "words", "sync"].includes(b.sound.mode) ? words : "", b.picture.what)}${x.play?.montage?.together ? ` | side by side, ${x.play.montage.cuts.length} clips at once, the first shown here` : ""}`];
  });
  return { tiles: some.map((x) => ({ ...(x.play ? middle(x.play) : { key: null, at: 0 }), label: `Shot ${x.n}${x.play ? `, ${fmt(x.play.startS)}` : ""}` })), lines, of: all.length, first, last: some.at(-1)?.n ?? first };
}

/** One shot, across the part of its video it uses and a little either side. Null when there is no such shot, or no video on it. */
export function seeShot(now: FilmNow, n: number): (Seen & { section: string; i: number }) | null {
  const x = numbered(now).find((s) => s.n === n), c = x ? clipOf(now.clips, { section: x.section, i: x.i }) : null, s = x?.play;
  if (!x || !s || !c || !c.durMs) return null;
  const mine = s.montage ? s.montage.cuts.find((k) => k.image === `/media/${c.key}`) : null, from = s.montage ? mine?.from ?? c.fromMs / 1000 : s.clip?.fromS ?? c.fromMs / 1000, long = s.montage && !s.montage.together ? s.dur / s.montage.cuts.length : s.dur, end = c.durMs / 1000;
  const a = Math.max(0, from - EITHER_SIDE_S), b = Math.min(end - 0.05, from + long + EITHER_SIDE_S), step = (b - a) / (TILES_MOST - 1);
  /* The file is a part of a longer video, and its times are the video's: where the link says it starts is where the clip was told to. */
  const link = now.rules.filter((r) => r.on && r.kind === "link" && r.section === x.section && r.block === x.i).at(-1)?.link, told = (c.words?.toldMs ?? c.fromMs) / 1000, off = link?.atS !== undefined && link.url === c.stock?.url ? link.atS - told : 0;
  const tiles = Array.from({ length: TILES_MOST }, (_, k) => a + step * k).map((t): Tile => ({ key: c.key, at: t, ...(s.clip?.view ? { box: s.clip.view.box } : {}), label: `${clock(t + off)}${t >= from - 0.001 && t <= from + long ? ", in the shot" : ""}` }));
  const faces = s.faces ? ` ${faceSays(s.faces)}` : "";
  return { section: x.section, i: x.i, tiles, lines: [`Shot ${n} uses ${clock(from + off)} to ${clock(from + long + off)}${link ? ` of ${link.url}` : ""}. The file here has ${clock(off)} to ${clock(end + off)} of it.${faces}`] };
}
/** A time in a video to a tenth, as a script takes it: "10:20", "1:02:05.3". */
export const clock = (s: number): string => {
  const t = Math.round(Math.max(0, s) * 10) / 10, h = Math.floor(t / 3600), m = Math.floor((t - h * 3600) / 60), r = t - h * 3600 - m * 60;
  return `${h ? `${h}:${m < 10 ? "0" : ""}` : ""}${m}:${r < 9.95 ? "0" : ""}${Number(r.toFixed(1))}`;
};

/** The sheet itself: a frame of each on one picture. Null where there is no machine to ask. */
export async function lookSheet(env: Env, projectId: string, tiles: Tile[]): Promise<Uint8Array | null> {
  const encoder = encoderFor(env, `look-${projectId}`);
  if (!encoder) return null;
  const urls = await Promise.all(tiles.map(async (t) => (t.key ? (await presignGet(env, t.key, 900)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${t.key}` : null) : null)));
  const res = await encoder.fetch("http://container/look", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tiles: tiles.map((t, i) => ({ url: urls[i], at: t.at, label: t.label, ...(t.box ? { box: t.box } : {}) })) }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`the sheet wasn't made (${res.status}): ${(await res.text().catch(() => "")).slice(0, 200)}`);
  return new Uint8Array(await res.arrayBuffer());
}
