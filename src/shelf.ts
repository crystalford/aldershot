/**
 * THE SHELF (decision 118): clips and moves a person keeps, by name, and uses
 * again in any film.
 *
 * The owner, 27 Dec 2026: "think of the things aldershot could edit, like say
 * a facelock montage, and once you do it, you could maybe save those as
 * assets (essentially clips) that could be reused in later projects". And the
 * line out of a sitcom that a commentary video cuts to, which somebody uses
 * in film after film.
 *
 * WHAT IS KEPT IS HOW IT IS MADE, and the files it is made of, copied so they
 * outlive the film they came from. Not a picture of the result: a cut here is
 * worked out from what was asked for (invariant 1), so a montage of ten faces
 * kept from one film and put under a longer line in another runs to that
 * line, still has its faces matched, and can still be changed.
 *
 * HOW IT IS USED. [kept: name] in a script is read as what was kept, in the
 * words a script uses (`withKept`), so the film has it whole and doesn't
 * change if the shelf does. Its clips have files here already, so they go
 * straight on their shots (`fromShelf`) and nothing is downloaded.
 */
import { fromFootage } from "./film-own-footage.ts";
import type { Env } from "./env.ts";
import { addFilmClip, CLIP_KINDS, clipOf, cutsOn, isPhoto, type FilmClip } from "./film-clips.ts";
import { lookOf, type ClipLook } from "./film-plan.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { withPart } from "./film-write.ts";
import { wantedOf } from "./home-fetch.ts";
import { ulid } from "./id.ts";
import { ScriptError } from "./film-script.ts";

export const NAME_MOST = 60, SHELF_MOST = 300;
/** One file of what is kept, and all that was worked out about it. */
export interface KeptFile { url: string; atS: number; cut: number | null; key: string; mime: string; durMs: number | null; startMs: number; note: string; credit: string; licence: string; own: boolean; crop: [number, number, number, number] | null; look: ClipLook | null; quiet: unknown; wordCut: unknown; face: unknown }
export interface Kept { id: string; name: string; what: string; cue: string; files: KeptFile[]; at: number }

/** A name as it is looked up: "I'll allow it" and "ill allow it" are one name. */
export const nameKey = (n: string): string => n.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const tidyName = (n: string): string => n.replace(/[[\]|]/g, " ").replace(/\s+/g, " ").trim().slice(0, NAME_MOST).trim();

interface Row { id: string; name: string; what: string; cue: string; files: string; created_at: number }
const read = (r: Row): Kept => ({ id: r.id, name: r.name, what: r.what, cue: r.cue, files: JSON.parse(r.files) as KeptFile[], at: r.created_at });
/** What is on somebody's shelf, the newest first. */
export async function shelfOf(db: D1Database, userId: string): Promise<Kept[]> {
  return ((await db.prepare("SELECT id, name, what, cue, files, created_at FROM shelf WHERE user_id = ? AND off = 0 ORDER BY created_at DESC, rowid DESC LIMIT ?").bind(userId, SHELF_MOST).all<Row>()).results ?? []).map(read);
}

// ── keeping ─────────────────────────────────────────────────────────────

/** What a shot is, less what the narrator says over it: the part of its script that can go under other words. */
export function cueOf(now: Pick<FilmNow, "film" | "rules">, ref: { section: string; i: number }): string {
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i], was = withPart(now, ref, null)?.was ?? "";
  if (!b) return "";
  /* A heading over the first of a section, and what the music does on it, are the film's. */
  const lines = was.split("\n").filter((l) => l.trim() && !/^#/.test(l) && !/^\[(?:music (?:up|down|back)|no music|hold music)\]$/.test(l.trim())), first = lines.findIndex((l) => l.trim().startsWith("["));
  if (first < 0) return "";
  /* Words of somebody in the clip belong to it. */
  return (b.sound.mode === "sync" ? lines : lines.slice(first)).join("\n");
}

export type KeepProblem = "shot" | "clip" | "own" | "coming" | "name" | "taken" | "full" | "file";
export const KEEP_SAYS: Record<KeepProblem, string> = {
  shot: "That shot isn’t in the video any more.",
  clip: "Only a shot with a clip on it can be kept.",
  own: "This clip is a file you uploaded, with no link to say where it is from, and the shelf can’t take those yet.",
  coming: "Its clips aren’t all in yet. Keep it once they are.",
  name: "Give it a name.",
  taken: "Something on your shelf has that name already. Give this one another.",
  full: `A shelf holds ${SHELF_MOST}. Take something off it first.`,
  file: "Its files couldn’t be copied just now. Try again in a minute.",
};

/** Keep a shot's clips and what is done with them, under a name. */
export async function keepShot(env: Pick<Env, "DB" | "MEDIA">, userId: string, projectId: string, now: FilmNow, ref: { section: string; i: number }, name: string, at = Date.now()): Promise<{ kept: Kept } | { problem: KeepProblem }> {
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i], find = now.finds.filter((f) => f.ref.section === ref.section && f.ref.i === ref.i).at(-1);
  if (!b) return { problem: "shot" };
  const last = clipOf(now.clips, ref), on: FilmClip[] = cutsOn(now.clips, ref, find) ?? (last ? [last] : []), cue = cueOf(now, ref);
  /* A clip with no link is one of the person's own, and has no way to be said in a script. */
  if (on.length && on.every((c) => !isPhoto(c)) && on.some((c) => !c.stock)) return { problem: "own" };
  if (!on.length || !cue || on.some(isPhoto)) return { problem: "clip" };
  if (wantedOf(now.film, now.finds, now.clips).some((w) => w.ref.section === ref.section && w.ref.i === ref.i)) return { problem: "coming" };
  const called = tidyName(name), key = nameKey(called), shelf = await shelfOf(env.DB, userId);
  if (!key) return { problem: "name" };
  if (shelf.some((k) => nameKey(k.name) === key)) return { problem: "taken" };
  if (shelf.length >= SHELF_MOST) return { problem: "full" };
  const id = ulid(at), copied = new Map<string, string>(), files: KeptFile[] = [];
  const raw = new Map(((await env.DB.prepare("SELECT id, quiet, word_cut, face, start_ms, look, crop FROM film_clips WHERE project_id = ? AND off = 0").bind(projectId).all<{ id: string; quiet: string | null; word_cut: string | null; face: string | null; start_ms: number | null; look: string | null; crop: string | null }>()).results ?? []).map((r) => [r.id, r]));
  const parsed = (s: string | null | undefined): unknown => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
  for (const c of on) {
    if (!copied.has(c.key)) {
      const to = `u/${userId}/shelf/${id}/${copied.size}.${c.key.split(".").pop()!.replace(/[^a-z0-9]/gi, "").slice(0, 5) || "mp4"}`;
      try {
        const o = await env.MEDIA.get(c.key);
        if (!o) return { problem: "file" };
        await env.MEDIA.put(to, o.body, { httpMetadata: { contentType: c.mime } });
      } catch (e) {
        console.error("[shelf] a file couldn't be copied", e);
        return { problem: "file" };
      }
      copied.set(c.key, to);
    }
    const r = raw.get(c.id), part = c.cut !== undefined && find ? [find, ...(find.then ?? [])][c.cut] : find;
    files.push({ url: c.stock!.url, atS: Math.max(0, (part && ("startS" in part ? part.startS : part.atS)) ?? 0), cut: c.cut ?? null, key: copied.get(c.key)!, mime: c.mime, durMs: c.durMs, startMs: r?.start_ms ?? c.fromMs, note: c.note ?? "", credit: c.stock!.credit, licence: c.stock!.licence, own: c.ownSound, crop: (parsed(r?.crop) as KeptFile["crop"]) ?? null, look: lookOf(parsed(r?.look)), quiet: parsed(r?.quiet), wordCut: parsed(r?.word_cut), face: parsed(r?.face) });
  }
  const kept: Kept = { id, name: called, what: (b.sound.mode === "sync" ? b.sound.said ?? "" : "") || b.picture.what, cue, files, at };
  await env.DB.prepare("INSERT INTO shelf (id, user_id, name, what, cue, files, created_at, off) VALUES (?, ?, ?, ?, ?, ?, ?, 0)").bind(id, userId, kept.name, kept.what.slice(0, 300), cue, JSON.stringify(files), at).run();
  return { kept };
}

/** Another name for something, or off the shelf. Films that use it have it themselves and don't change. */
export async function renameKept(db: D1Database, userId: string, id: string, name: string): Promise<KeepProblem | null> {
  const called = tidyName(name), key = nameKey(called);
  if (!key) return "name";
  if ((await shelfOf(db, userId)).some((k) => k.id !== id && nameKey(k.name) === key)) return "taken";
  await db.prepare("UPDATE shelf SET name = ? WHERE id = ? AND user_id = ?").bind(called, id, userId).run();
  return null;
}
export const setKeptOff = async (db: D1Database, userId: string, id: string, off: boolean): Promise<void> => { await db.prepare("UPDATE shelf SET off = ? WHERE id = ? AND user_id = ?").bind(off ? 1 : 0, id, userId).run(); };

// ── using ───────────────────────────────────────────────────────────────

const KEPT = /\[\s*kept\s*:\s*([^\]]*)\]/gi;
/** A script with everything it asks for from the shelf written out as what was kept. Says which, when there is no such thing. */
export async function withKept(db: D1Database, userId: string, script: string): Promise<string> {
  if (!/\[\s*kept\s*:/i.test(script)) return script;
  const shelf = await shelfOf(db, userId);
  return script.replace(KEPT, (_all, said: string) => {
    const key = nameKey(said.split("|")[0]), near = shelf.filter((k) => nameKey(k.name) === key), k = near[0] ?? (key.length > 3 ? shelf.filter((x) => nameKey(x.name).includes(key)) : []).find((_, __, a) => a.length === 1);
    if (!k) throw new ScriptError(shelf.length ? `Nothing on your shelf is called “${said.trim().slice(0, 60)}”. What is there: ${shelf.slice(0, 12).map((x) => x.name).join(", ")}${shelf.length > 12 ? `, and ${shelf.length - 12} more` : ""}.` : `Your shelf is empty, so there is nothing called “${said.trim().slice(0, 60)}”. Keep a shot from its page first.`);
    /* One with words of its own is a paragraph of its own. */
    return k.cue.startsWith("[") ? k.cue : `\n\n${k.cue}\n\n`;
  });
}

/** Clips a film is waiting for that are on the shelf or on Footage, put on their shots. Returns how many. */
export async function fromShelf(db: D1Database, userId: string, projectId: string, now: Pick<FilmNow, "film" | "finds" | "clips">, at = Date.now()): Promise<number> {
  /* A video of theirs from Footage first (src/film-own-footage.ts): it is here, whatever is on the shelf. */
  const mine = await fromFootage(db, userId, projectId, now, at), wanted = wantedOf(now.film, now.finds, now.clips);
  if (!wanted.length) return mine;
  const files = (await shelfOf(db, userId)).flatMap((k) => k.files);
  if (!files.length) return mine;
  /* One somebody took off its shot stays off, as with a stretch already here (src/home-arriving.ts). */
  const off = new Set(((await db.prepare("SELECT section, block, from_url FROM film_clips WHERE project_id = ? AND off = 1 AND from_url IS NOT NULL").bind(projectId).all<{ section: string; block: number; from_url: string }>()).results ?? []).map((r) => `${r.section}:${r.block} ${r.from_url}`));
  let n = mine;
  for (const w of wanted) {
    const b = now.film.sections.find((s) => s.id === w.ref.section)?.blocks[w.ref.i], f = files.find((x) => x.url === w.find.url && Math.abs(x.atS - Math.max(0, w.find.startS)) < 0.05);
    if (!f || !b || !CLIP_KINDS.includes(b.picture.kind) || off.has(`${w.ref.section}:${w.ref.i} ${f.url}`)) continue;
    const id = await addFilmClip(db, { projectId, ref: w.ref, key: f.key, mime: f.mime, durMs: f.durMs, startMs: f.startMs, stock: { credit: f.credit, url: f.url, licence: f.licence, note: f.note }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(f.crop ? { crop: f.crop } : {}), ...(w.find.look ?? f.look ? { look: w.find.look ?? f.look! } : {}) }, at + n);
    const s = (v: unknown): string | null => (v === null || v === undefined ? null : JSON.stringify(v));
    await db.prepare("UPDATE film_clips SET own_sound = ?, quiet = ?, word_cut = ?, face = ? WHERE id = ?").bind(w.spoken ? 1 : 0, s(f.quiet), w.spoken ? s(f.wordCut) : null, s(f.face), id).run();
    n++;
  }
  return n;
}

/** Something kept, put on a shot in place of what is seen on it: what the shot says stays. The new script for the film. */
export async function scriptWithKept(db: D1Database, userId: string, projectId: string, ref: { section: string; i: number }, id: string): Promise<string | null> {
  const plan = await getFilmPlan(db, projectId), k = (await shelfOf(db, userId)).find((x) => x.id === id), now = plan ? await filmNow(db, projectId, plan) : null;
  const was = now ? withPart(now, ref, null)?.was : null;
  if (!k || !now || !was) return null;
  const lines = was.split("\n"), cue = lines.findIndex((l) => l.trim().startsWith("[")), words = (cue < 0 ? lines : lines.slice(0, cue)).join("\n").trim();
  /* A line cut in, or somebody heard, comes after what is said and doesn't take its picture. */
  const beside = !k.cue.startsWith("[") || /^\[\s*cut in\s*:/i.test(k.cue);
  return withPart(now, ref, beside ? `${was}\n\n${k.cue}` : [words, k.cue].filter(Boolean).join("\n"))!.script;
}
