/**
 * A FILE FROM A CONNECTED CHAT (decision 282).
 *
 * Acceptance in the person's terms: I ask Claude for a score, and it is under
 * my video without my carrying a file anywhere. A sequence it made is on the
 * shot it was made for, even if I have added lines since. An address that gets
 * out is worth nothing: it is for one file, in one place, for half an hour,
 * and it stops when I switch Claude off.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { connectServer } from "../src/connect-tools.ts";
import { askDrop, DROP_MADE, DROP_MS, takeDrop, whatFile } from "../src/file-drop.ts";
import { CLIP_MAX_BYTES, PHOTO_MAX_BYTES } from "../src/film-clips.ts";
import { filmMusic } from "../src/film-music.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { filmScript } from "../src/film-write.ts";
import { numbered } from "../src/film-see.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const bytes = (...parts: Array<string | number[]>): Uint8Array => new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)).concat(Array(16).fill(0)));
const MP3 = bytes("ID3", [4, 0]), WAV = bytes("RIFF", [0, 0, 0, 0], "WAVE"), MP4 = bytes([0, 0, 0, 32], "ftypisom"), PNG = bytes([0x89], "PNG", [13, 10, 26, 10]);
const SCRIPT = "# One\n\nThe first line.\n[clip: The window opening]\n\nThe second line.\n[draw: A map]\n\nThe third line.\n[clip: A gate]";

async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  raw.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@example.com', 1)").run();
  raw.prepare("INSERT INTO oauth_grants (id, user_id, client_id, client_name, created_at) VALUES ('g1', 'u1', 'c', 'Claude', 1)").run();
  const files = new Map<string, Uint8Array>(), MEDIA = { put: async (k: string, b: Uint8Array) => void files.set(k, b) } as unknown as R2Bucket, db = fakeD1(raw) as unknown as D1Database, env = { DB: db, MEDIA };
  const s = connectServer(db, "u1", "g1", "https://x.test"), call = async (name: string, args: Record<string, unknown>) => { const r = await s.call(name, args); return { ok: !r.isError, says: (r.content[0] as { text: string }).text }; };
  await call("start_film", { title: "Gate", script: SCRIPT });
  const id = (raw.prepare("SELECT id FROM v2_projects").get() as { id: string }).id, now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const word = (says: string): string => /\/drop\/([\w-]{43})\n/.exec(says)![1]!;
  const send = (w: string, b: Uint8Array, at = Date.now(), said = b.length) => takeDrop(env, w, said, async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, at);
  const ask = async (args: Record<string, unknown> = {}) => word((await call("send_file", { film_id: id, as: "music", name: "Strings into synth", seconds: 121.5, made: DROP_MADE[0], ...args })).says);
  return { raw, db, env, files, call, id, now, send, ask, word };
}

test("ACCEPTANCE: a score a chat made is the video's music, with its name and length, and the address is then worth nothing", async () => {
  const w = await world(), a = await w.ask(), got = await w.send(a, WAV);
  assert.ok(got.ok, JSON.stringify(got));
  const m = (await filmMusic(w.db, w.id))!;
  assert.deepEqual([m.name, m.durMs, m.mime, m.id], ["Strings into synth", 121_500, "audio/wav", got.musicId]);
  assert.ok(w.files.has(m.key) && m.key.startsWith(`u/u1/films/${w.id}/music/`));
  const again = await w.send(a, MP3);
  assert.equal(again.ok || again.status, 404);
  assert.equal(w.files.size, 1);
  assert.ok(!JSON.stringify(w.raw.prepare("SELECT * FROM file_drops").all()).includes(a), "the address itself isn't kept");
});

test("ACCEPTANCE: a sequence goes on the shot it was made for, though lines have gone in above it since; and comes back when that shot has gone", async () => {
  const w = await world(), a = await w.ask({ as: "shot", shot: 3, name: "The gate, redrawn", seconds: 4 }), b = await w.ask({ as: "shot", shot: 1, name: "The window", seconds: 4 });
  const was = filmScript(await w.now());
  assert.ok((await w.call("change_script", { film_id: w.id, script: was.replace("The first line.\n[clip: The window opening]", "A new line.\n\nAnother new line.") })).ok);
  assert.ok((await w.send(a, MP4)).ok);
  const n = await w.now(), on = n.clips.map((c) => numbered(n).find((s) => s.section === c.ref.section && s.i === c.ref.i)!.n);
  assert.deepEqual([on, n.clips[0]!.durMs, n.clips[0]!.stock, n.clips[0]!.note], [[4], 4000, null, "The gate, redrawn"]);
  const gone = await w.send(b, MP4);
  assert.ok(!gone.ok && gone.status === 409 && /script has changed/.test(gone.says));
  assert.equal((await w.now()).clips.length, 1);
});

test("an address runs out, and stops with the connection; a file that won't do can be put right and sent again", async () => {
  const w = await world(), t = Date.now(), old = await w.ask();
  const late = await w.send(old, MP3, t + DROP_MS + 5000);
  assert.ok(!late.ok && late.status === 404);
  const a = await w.ask(), wrong = await w.send(a, MP4);
  assert.ok(!wrong.ok && wrong.status === 415 && /That is a video\. Music is an MP3/.test(wrong.says));
  const text = await w.send(a, bytes("<html><body>no"));
  assert.ok(!text.ok && text.status === 415);
  const empty = await w.send(a, new Uint8Array());
  assert.ok(!empty.ok && empty.status === 400);
  const huge = await w.send(a, MP3, Date.now(), CLIP_MAX_BYTES + 1);
  assert.ok(!huge.ok && huge.status === 413);
  assert.equal(w.files.size, 0, "nothing refused is kept");
  const two = await Promise.all([w.send(a, MP3), w.send(a, MP3)]);
  assert.deepEqual(two.map((x) => x.ok).sort(), [false, true], "sent twice at once, it is one file");
  const off = await w.ask();
  w.raw.prepare("UPDATE oauth_grants SET revoked_at = 1").run();
  const stopped = await w.send(off, MP3);
  assert.ok(!stopped.ok && stopped.status === 404);
});

test("a picture is held to a picture's size, and a video of somebody else's is another person's", async () => {
  const w = await world(), a = await w.ask({ as: "shot", shot: 1 }), big = new Uint8Array(PHOTO_MAX_BYTES + 1);
  big.set(PNG);
  const no = await w.send(a, big);
  assert.ok(!no.ok && no.status === 413);
  const yes = await w.send(a, PNG);
  assert.ok(yes.ok && yes.photo);
  const theirs = connectServer(w.db, "u2", "g2", "https://x.test");
  assert.ok((await theirs.call("send_file", { film_id: w.id, as: "music", name: "x", made: DROP_MADE[0] })).isError);
  /* Even a row made wrongly can't reach a video that isn't its person's. */
  w.raw.prepare("INSERT INTO oauth_grants (id, user_id, client_id, client_name, created_at) VALUES ('g2', 'u2', 'c', 'Claude', 1)").run();
  const forged = await askDrop(w.db, { userId: "u2", projectId: w.id, grant: "g2", as: "music", name: "x", durMs: null }), at = await w.send(forged, MP3);
  assert.ok(!at.ok && at.status === 404);
});

test("real footage says whose it is, a picture a model made is refused, and a shot has to be one a clip goes on", async () => {
  const w = await world(), ask = (x: Record<string, unknown>) => w.call("send_file", { film_id: w.id, as: "shot", shot: 1, name: "The gate", made: DROP_MADE[1], ...x });
  for (const [x, why] of [[{}, /who made it/], [{ credit: "Lumière" }, /the page it is from/], [{ credit: "Lumière", link: "javascript:alert(1)" }, /the page it is from/], [{ made: DROP_MADE[2] }, /made with AI/], [{ made: "painted" }, /where it came from/], [{ made: DROP_MADE[0], shot: 2 }, /isn't one a clip goes on/], [{ made: DROP_MADE[0], shot: 99 }, /no shot 99/], [{ made: DROP_MADE[0], as: "title" }, /music, a layer of it, or a shot/]] as const) {
    const r = await ask(x);
    assert.ok(!r.ok && why.test(r.says), r.says);
  }
  assert.equal((w.raw.prepare("SELECT count(*) n FROM file_drops").get() as { n: number }).n, 0);
  assert.ok((await w.send(w.word((await ask({ credit: "Lumière", link: "https://archive.org/details/gate" })).says), MP4)).ok);
  assert.deepEqual((await w.now()).clips[0]!.stock, { credit: "Lumière", url: "https://archive.org/details/gate", licence: "" });
});

test("what a file is comes from how it begins", () => {
  const m = (b: Uint8Array) => whatFile(b)?.mime ?? null;
  assert.deepEqual([MP3, WAV, MP4, PNG, bytes([0xff, 0xfb, 0x90]), bytes([0xff, 0xf1, 0x50]), bytes("fLaC"), bytes("OggS"), bytes([0, 0, 0, 32], "ftypM4A "), bytes([0, 0, 0, 20], "ftypqt  "), bytes([0x1a, 0x45, 0xdf, 0xa3]), bytes([0xff, 0xd8, 0xff, 0xe0]), bytes("RIFF", [0, 0, 0, 0], "WEBP")].map(m), ["audio/mpeg", "audio/wav", "video/mp4", "image/png", "audio/mpeg", "audio/aac", "audio/flac", "audio/ogg", "audio/mp4", "video/quicktime", "video/webm", "image/jpeg", "image/webp"]);
  assert.deepEqual([bytes("<svg onload="), bytes([0, 0, 0, 32], "ftypheic"), bytes("MZ"), new Uint8Array([0xff, 0xfb])].map(m), [null, null, null, null]);
});
