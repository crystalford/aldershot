/**
 * A FILE FROM A CONNECTED CHAT (decision 282).
 *
 * The owner, 2 Jan 2027, from the two-minute opening made in a chat: its score
 * was the part he liked most, and "no connector tool could put the file on the
 * video", so it went through his browser, at what a browser would carry.
 *
 * A file can't go in a tool call: it is words, and a song is not. So the tool
 * gives an address, and whoever asked sends the file there themselves. The
 * address is for one file, in one place on one video, for half an hour: what
 * it may do was settled when it was made, and nothing in it or sent with it
 * can change that. Only its hash is kept. Switching the connection off in
 * Settings stops one not yet used.
 *
 * WHAT A FILE IS comes from its first bytes and never from what it is called
 * or says it is. Whether it belongs there is asked again when it arrives: the
 * script may have changed since.
 *
 * A PICTURE A MODEL MADE IS SENT BACK. Aldershot labels those wherever they
 * play (invariant 8), and can only label what it knows. Real footage has to
 * say whose it is and where from (invariant 4).
 */
import { sha256 } from "./auth.ts";
import { addFilmClip, CLIP_KINDS, CLIP_MAX_BYTES, PHOTO_MAX_BYTES } from "./film-clips.ts";
import { addFilmLayer, layerName } from "./film-layers.ts";
import { addFilmMusic, MUSIC_MAX_BYTES } from "./film-music.ts";
import { filmNow, getFilmPlan } from "./film-store.ts";
import type { Env } from "./env.ts";
import { getProject } from "./projects.ts";

export const DROP_MS = 30 * 60_000;
export const DROP_MADE = ["made for this video", "real, by somebody else", "by an image or video model"] as const;
export type DropAs = "music" | "layer" | "shot";
export interface DropAsk { userId: string; projectId: string; grant: string; as: DropAs; /** The shot, and what is said and seen on it, so it is found again if lines have gone in above it since. */ ref?: { section: string; i: number }; is?: string; name: string; durMs: number | null; /** Real footage: who made it and where it is. Nothing when it was made for the video. */ from?: { credit: string; url: string } }

type Kind = "audio" | "video" | "photo";
const SAYS: Record<Kind, string> = { audio: "a sound file", video: "a video", photo: "a picture" };
const MOST: Record<Kind, number> = { audio: MUSIC_MAX_BYTES, video: CLIP_MAX_BYTES, photo: PHOTO_MAX_BYTES };

/** What a file is, by how it begins. Null for anything a video can't play. */
export function whatFile(b: Uint8Array): { kind: Kind; mime: string; ext: string } | null {
  const text = (from: number, n: number): string => String.fromCharCode(...b.subarray(from, from + n));
  if (b.length < 12) return null;
  if (text(4, 4) === "ftyp") {
    const brand = text(8, 4);
    if (/^M4[AB] $/.test(brand)) return { kind: "audio", mime: "audio/mp4", ext: "m4a" };
    if (/^(heic|heix|mif1|msf1|avif|avis)$/.test(brand)) return null;
    return brand === "qt  " ? { kind: "video", mime: "video/quicktime", ext: "mov" } : { kind: "video", mime: "video/mp4", ext: "mp4" };
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { kind: "video", mime: "video/webm", ext: "webm" };
  if (text(0, 4) === "RIFF" && text(8, 4) === "WAVE") return { kind: "audio", mime: "audio/wav", ext: "wav" };
  if (text(0, 4) === "RIFF" && text(8, 4) === "WEBP") return { kind: "photo", mime: "image/webp", ext: "webp" };
  if (text(0, 4) === "fLaC") return { kind: "audio", mime: "audio/flac", ext: "flac" };
  if (text(0, 4) === "OggS") return { kind: "audio", mime: "audio/ogg", ext: "ogg" };
  if (b[0] === 0x89 && text(1, 3) === "PNG") return { kind: "photo", mime: "image/png", ext: "png" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: "photo", mime: "image/jpeg", ext: "jpg" };
  /* AAC on its own has the same first byte as an MP3, and a layer of nought. */
  if (b[0] === 0xff && (b[1]! & 0xf6) === 0xf0) return { kind: "audio", mime: "audio/aac", ext: "aac" };
  if (text(0, 3) === "ID3" || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0 && (b[1]! & 0x06) !== 0)) return { kind: "audio", mime: "audio/mpeg", ext: "mp3" };
  return null;
}

/** An address for one file. The word in it is given once, and only its hash is kept. */
export async function askDrop(db: D1Database, a: DropAsk, now = Date.now()): Promise<string> {
  const word = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  await db.batch([
    db.prepare("DELETE FROM file_drops WHERE until_at < ?").bind(now - 7 * 86_400_000),
    db
      .prepare("INSERT INTO file_drops (token_hash, user_id, project_id, grant_id, goes, section, block, shot_is, name, dur_ms, credit, from_url, until_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(await sha256(word), a.userId, a.projectId, a.grant, a.as, a.ref?.section ?? null, a.ref?.i ?? null, a.is ?? null, a.name.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 120), a.durMs, a.from?.credit ?? null, a.from?.url ?? null, now + DROP_MS, now),
  ]);
  return word;
}

/** What a shot is known by: the words it was written with, whatever is heard on it since, and what is seen. */
export const shotIs = (b: { sound: { text: string; under?: string; said?: string }; picture: { kind: string; what: string } }): string => [b.sound.under ?? b.sound.said ?? b.sound.text, b.picture.kind, b.picture.what].map((t) => t.replace(/\s+/g, " ").trim()).join("\n");

interface Row { user_id: string; project_id: string; goes: DropAs; section: string | null; block: number | null; shot_is: string | null; name: string; dur_ms: number | null; credit: string | null; from_url: string | null }
export type Dropped = { ok: true; says: string; userId: string; projectId: string; musicId?: string; photo?: true } | { ok: false; status: 400 | 404 | 409 | 413 | 415; says: string };
const not = (status: 400 | 404 | 409 | 413 | 415, says: string): Dropped => ({ ok: false, status, says });
const mb = (n: number): string => `${Math.round(n / 1024 / 1024)} MB`;

/** The file, arrived. A refused one leaves the address good, so it can be put right and sent again. */
export async function takeDrop(env: Pick<Env, "DB" | "MEDIA">, word: string, said: number, read: () => Promise<ArrayBuffer>, now = Date.now()): Promise<Dropped> {
  const db = env.DB, hash = await sha256(word);
  /* Said before the body is read, when the sender says how big it is. */
  if (said > CLIP_MAX_BYTES) return not(413, `That file is over ${mb(CLIP_MAX_BYTES)}, which is the most one can be.`);
  const row = await db
    .prepare("SELECT d.user_id, d.project_id, d.goes, d.section, d.block, d.shot_is, d.name, d.dur_ms, d.credit, d.from_url FROM file_drops d JOIN oauth_grants g ON g.id = d.grant_id AND g.revoked_at IS NULL WHERE d.token_hash = ? AND d.until_at > ?")
    .bind(hash, now)
    .first<Row>();
  /* Taken before the file is looked at, so two sent at once are one. */
  const mine = row ? await db.prepare("UPDATE file_drops SET used_at = ? WHERE token_hash = ? AND used_at IS NULL").bind(now, hash).run() : null;
  if (!row || !mine?.meta?.changes) return not(404, "This address has been used or has run out. Ask for another with send_file.");
  let done = false;
  try {
    const project = await getProject(db, row.project_id, row.user_id), plan = project ? await getFilmPlan(db, project.id) : null;
    if (!project || !plan) return not(404, "That video isn't there any more.");
    const bytes = new Uint8Array(await read()), file = whatFile(bytes), shot = row.goes === "shot";
    if (!bytes.byteLength) return not(400, "The file was empty.");
    if (!file || (file.kind === "audio") === shot) return not(415, `${file ? `That is ${SAYS[file.kind]}. ` : ""}${shot ? "A shot takes an MP4, a MOV or a WebM, or a JPEG, a PNG or a WebP." : "Music is an MP3, an M4A, a WAV, an OGG or a FLAC."}`);
    if (bytes.byteLength > MOST[file.kind]) return not(413, `That is ${SAYS[file.kind]} of ${mb(bytes.byteLength)}, and the most is ${mb(MOST[file.kind])}.${file.kind === "audio" ? " An M4A or an MP3 of it is about a tenth of a WAV." : ""}`);
    const at = `u/${row.user_id}/films/${row.project_id}`, title = `“${project.title || "Untitled"}”`;
    if (row.goes === "layer") {
      const name = layerName(row.name);
      if (!name) return not(409, "A layer needs a plain name. Ask for another address with send_file.");
      const key = `${at}/layers/${crypto.randomUUID()}.${file.ext}`;
      await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: file.mime } });
      await addFilmLayer(db, { projectId: row.project_id, name, key, mime: file.mime, durMs: row.dur_ms }, now);
      done = true;
      return { ok: true, says: `It is “${name}” in the music of ${title} now. It is heard where the script brings it in, with [layer: ${name} | in].`, userId: row.user_id, projectId: row.project_id };
    }
    if (!shot) {
      const key = `${at}/music/${crypto.randomUUID()}.${file.ext}`;
      await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: file.mime } });
      const musicId = await addFilmMusic(db, { projectId: row.project_id, key, mime: file.mime, name: row.name, durMs: row.dur_ms }, now);
      done = true;
      return { ok: true, says: `It is the music for ${title} now.`, userId: row.user_id, projectId: row.project_id, musicId };
    }
    const film = (await filmNow(db, project.id, plan)).film, here = film.sections.flatMap((x) => x.blocks.map((b, i) => ({ section: x.id, i, b }))).filter((x) => shotIs(x.b) === row.shot_is);
    /* Where it was, if that is still it; or the one other place it can be. */
    const x = here.find((y) => y.section === row.section && y.i === row.block) ?? (here.length === 1 ? here[0]! : null), ref = { section: x?.section ?? "", i: x?.i ?? 0 }, b = x?.b;
    if (!b || !CLIP_KINDS.includes(b.picture.kind)) return not(409, "The script has changed, and that shot isn't there to put it on. Look at the shots again and ask for another address with send_file.");
    const key = `${at}/clips/${ref.section}-${ref.i}-${now}.${file.ext}`, photo = file.kind === "photo";
    await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: file.mime } });
    /* Made for the video, it has nobody to credit; real footage says whose it is, as a clip with a link does. */
    const clip = await addFilmClip(db, { projectId: row.project_id, ref, key, mime: file.mime, durMs: photo ? null : row.dur_ms, stock: { credit: row.credit ?? "", url: row.from_url ?? "", licence: "", note: row.credit ? row.credit : row.name || "Made for this video" } }, now);
    /* A shot told in somebody's own words is heard, as one uploaded on its page is. */
    if (!photo && b.sound.mode === "sync") await db.prepare("UPDATE film_clips SET own_sound = 1 WHERE id = ?").bind(clip).run();
    done = true;
    return { ok: true, says: `It is on its shot of ${title} now.`, userId: row.user_id, projectId: row.project_id, ...(photo ? { photo: true as const } : {}) };
  } finally {
    if (!done) await db.prepare("UPDATE file_drops SET used_at = NULL WHERE token_hash = ?").bind(hash).run();
  }
}
