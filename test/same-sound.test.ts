/**
 * THE SAME SOUND IN TWO VIDEOS.
 *
 * Acceptance in the person's terms: upload a stream and somebody's clip of
 * it, and the Footage page says on each card that it shares sound with the
 * other, for how long. Underneath: an excerpt is found inside something
 * much longer, where it is and for how long; two unrelated videos share
 * nothing; silence is not a shared moment; and what is known about a video
 * is replaced, not added to, when it is read again.
 *
 * The sound here is made up: a fingerprint is a run of 32-bit values, and a
 * re-encode is the same run with a few bits flipped. What the numbers do on
 * a real library is the research's Experiment 3, which hasn't been run.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { SAME_MIN_S, sameSound } from "../src/same-sound.ts";
import { matchLibrary, SAME_SOUND_CAP, sharedCard, sharedSound } from "../src/same-sound-store.ts";
import { PRINT_STEP_S } from "../src/sound.ts";
import type { Env } from "../src/env.ts";
import { renderFootageFull, type SourceRow } from "../src/ui/pages/footage.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

let seed = 20261210;
const rnd = () => {
  seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0;
  return seed;
};
const sound = (frames: number) => Uint32Array.from({ length: frames }, () => rnd());
/** The same sound after a re-encode: every value with a few of its bits flipped. */
const again = (x: Uint32Array, flips = 3) => x.map((v) => { let o = v; for (let k = 0; k < flips; k++) o ^= 1 << (rnd() >>> 27); return o >>> 0; });
const join = (...parts: Uint32Array[]) => Uint32Array.from(parts.flatMap((p) => [...p]));
const frames = (s: number) => Math.round(s / PRINT_STEP_S);
const near = (got: number, want: number, by = 0.3) => assert.ok(Math.abs(got - want) <= by, `${got} is not within ${by} of ${want}`);

const stream = sound(frames(1800));

test("a clip is found inside a stream: where in each, and for how long", () => {
  const clip = join(sound(frames(10)), again(stream.slice(frames(600), frames(640))), sound(frames(15)));
  const got = sameSound(stream, clip);
  assert.equal(got.length, 1);
  near(got[0].aS, 600); near(got[0].bS, 10); near(got[0].seconds, 40);
  /* The other way round is the same stretch, said from the other side. */
  const back = sameSound(clip, stream);
  assert.deepEqual(back, [{ aS: got[0].bS, bS: got[0].aS, seconds: got[0].seconds }]);
  /* An exact copy, start to end. */
  near(sameSound(stream, stream.slice())[0].seconds, 1800, 0.5);
});

test("two unrelated videos share nothing, and neither do two silences or two held tones", () => {
  assert.deepEqual(sameSound(stream, sound(frames(600))), []);
  const quiet = new Uint32Array(frames(120)).fill(0x1234abcd);
  assert.deepEqual(sameSound(quiet, quiet.slice()), [], "the same value over and over is nothing, twice");
  const tone = Uint32Array.from({ length: frames(120) }, (_, i) => [0xdeadbeef, 0x0badf00d, 0x12345678][i % 3]);
  assert.deepEqual(sameSound(tone, tone.slice()), [], "three values going round is a tone, not a moment");
  /* Silence in the middle of two real videos is not what they share. */
  const a = join(sound(frames(30)), quiet.slice(0, frames(20)), sound(frames(30)));
  const b = join(sound(frames(40)), quiet.slice(0, frames(20)), sound(frames(10)));
  assert.deepEqual(sameSound(a, b), []);
});

test("five seconds is the least: a shorter shared stretch is not said, and a video shorter than that shares nothing", () => {
  assert.equal(SAME_MIN_S, 5, "the research's shortest excerpt");
  const just = join(sound(frames(20)), again(stream.slice(frames(100), frames(100 + SAME_MIN_S + 1))), sound(frames(20)));
  near(sameSound(stream, just)[0].seconds, SAME_MIN_S + 1);
  const under = join(sound(frames(20)), again(stream.slice(frames(100), frames(100 + SAME_MIN_S - 1.5))), sound(frames(20)));
  assert.deepEqual(sameSound(stream, under), []);
  assert.deepEqual(sameSound(stream, stream.slice(0, frames(SAME_MIN_S) - 2)), []);
  assert.deepEqual(sameSound(new Uint32Array(0), stream), []);
});

test("a sound that is too far gone is not the same sound", () => {
  const worn = again(stream.slice(frames(200), frames(260)), 14);
  assert.deepEqual(sameSound(stream, worn), []);
  assert.equal(sameSound(stream, again(stream.slice(frames(200), frames(260)), 5)).length, 1, "a rougher re-encode still is");
});

test("a dropout under a second doesn't end the stretch; and a stray frame that agrees by luck doesn't lengthen it", () => {
  const part = again(stream.slice(frames(300), frames(330)));
  const hole = frames(0.6);
  const holed = part.slice();
  for (let i = 0; i < hole; i++) holed[frames(12) + i] = rnd();
  const got = sameSound(stream, holed);
  assert.equal(got.length, 1);
  near(got[0].seconds, 30);
  /* Past the real end: noise, with one frame of the stream's five frames on. The stretch ends where the sound does. */
  const tail = sound(12);
  tail[5] = stream[frames(330) + 5];
  const stray = sameSound(stream, join(part, tail))[0];
  assert.ok(stray.seconds <= 30 + PRINT_STEP_S, `${stray.seconds} runs past the sound`);
});

test("two clips of one stream in one compilation are two stretches, the longer first, neither over the other", () => {
  const comp = join(sound(frames(5)), again(stream.slice(frames(900), frames(920))), sound(frames(8)), again(stream.slice(frames(100), frames(145))), sound(frames(5)));
  const got = sameSound(stream, comp);
  assert.equal(got.length, 2);
  near(got[0].aS, 100); near(got[0].seconds, 45); near(got[0].bS, 33);
  near(got[1].aS, 900); near(got[1].seconds, 20); near(got[1].bS, 5);
});

test("a jingle the stream plays twice and the clip plays once is one stretch of the clip, not two", () => {
  const jingle = sound(frames(12));
  const twice = join(sound(frames(30)), again(jingle), sound(frames(40)), again(jingle), sound(frames(30)));
  const once = join(sound(frames(8)), again(jingle), sound(frames(8)));
  const got = sameSound(twice, once);
  assert.equal(got.length, 1, "the clip's twelve seconds are said once");
  near(got[0].bS, 8); near(got[0].seconds, 12);
});

test("an hour of silence against an hour of silence is answered at once, not by comparing every second with every other", () => {
  const hour = new Uint32Array(frames(3600)).fill(0x1234abcd);
  const t = Date.now();
  assert.deepEqual(sameSound(hour, hour.slice()), []);
  assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
});

// ── kept, and said ─────────────────────────────────────────────────────

const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64");
/** A sound file as the render machine sends it, with this fingerprint. */
const file = (print: Uint32Array) => {
  const seconds = Math.max(1, Math.round(print.length * PRINT_STEP_S));
  const raw = new Uint8Array(print.length * 4);
  print.forEach((v, i) => new DataView(raw.buffer).setUint32(i * 4, v, true));
  return JSON.stringify({ v: 1, seconds, loud: b64(new Uint8Array(seconds)), pitch: b64(new Uint8Array(seconds * 10)), print: b64(raw) });
};
function library() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const files = new Map<string, string>();
  const env = { DB: fakeD1(raw), MEDIA: { async get(k: string) { const f = files.get(k); return f === undefined ? null : { json: async () => JSON.parse(f) }; } } } as unknown as Pick<Env, "DB" | "MEDIA">;
  let n = 0;
  const add = (id: string, user: string, print: Uint32Array | null, over: { deleted?: boolean } = {}) => {
    if (print) files.set(`${id}.sound.json`, file(print));
    raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, transcript_state, created_at, deleted_at, sound_r2_key) VALUES (?, ?, ?, 'upload', ?, 'ready', ?, ?, ?)")
      .run(id, user, `Video ${id}`, `${id}.mp4`, ++n, over.deleted ? 1 : null, print ? `${id}.sound.json` : null);
  };
  const rows = () => raw.prepare("SELECT a_source, b_source, a_ms, b_ms, dur_ms, user_id FROM same_sound ORDER BY a_source, b_source, a_ms").all() as Array<{ a_source: string; b_source: string; a_ms: number; b_ms: number; dur_ms: number; user_id: string }>;
  return { raw, env, files, add, rows };
}
const short = stream.slice(0, frames(300));
const clipOf = () => join(sound(frames(10)), again(short.slice(frames(120), frames(158))), sound(frames(6)));

test("a video read is compared with the rest of its owner's library, and what it shares is one row a stretch, the pair one way round", async () => {
  const L = library();
  L.add("m-stream", "u1", short);
  L.add("z-other", "u1", sound(frames(200)));
  L.add("q-nosound", "u1", null);
  L.add("d-gone", "u1", short, { deleted: true });
  L.add("x-theirs", "u2", short);
  L.add("a-clip", "u1", clipOf());
  assert.deepEqual(await matchLibrary(L.env, "a-clip", 500), { compared: 2, found: 1 }, "the stream and the other; not the deleted one, the one with no sound, or somebody else's");
  const [r] = L.rows();
  assert.deepEqual([r.a_source, r.b_source, r.user_id], ["a-clip", "m-stream", "u1"], "in id order");
  near(r.a_ms / 1000, 10); near(r.b_ms / 1000, 120); near(r.dur_ms / 1000, 38);
  /* Reading the stream afterwards finds the same pair and writes it the same way round: still one row. */
  assert.deepEqual(await matchLibrary(L.env, "m-stream", 600), { compared: 2, found: 1 });
  assert.equal(L.rows().length, 1);
  assert.deepEqual([L.rows()[0].a_source, L.rows()[0].b_source], ["a-clip", "m-stream"]);
  near(L.rows()[0].a_ms / 1000, 10); near(L.rows()[0].b_ms / 1000, 120);
  /* A video with no sound kept, one that is gone, and one that isn't there are compared with nothing and change nothing. */
  for (const id of ["q-nosound", "d-gone", "nobody"]) assert.deepEqual(await matchLibrary(L.env, id), { compared: 0, found: 0 });
  assert.equal(L.rows().length, 1);
  /* Read again with a different sound, what was known about it is replaced. */
  L.files.set("a-clip.sound.json", file(sound(frames(60))));
  assert.deepEqual(await matchLibrary(L.env, "a-clip"), { compared: 2, found: 0 });
  assert.equal(L.rows().length, 0);
  /* A sound file that has gone from storage is a video with no sound, not an error. */
  L.files.delete("z-other.sound.json");
  assert.deepEqual(await matchLibrary(L.env, "m-stream"), { compared: 1, found: 0 });
  assert.equal(SAME_SOUND_CAP, 300);
});

test("what each video shares, from its own side, longest first; a deleted video is not something to share with", async () => {
  const L = library();
  L.add("m-stream", "u1", short);
  L.add("a-clip", "u1", clipOf());
  L.add("b-clip", "u1", join(again(short.slice(frames(20), frames(80))), sound(frames(5))));
  L.add("x-theirs", "u2", short);
  await matchLibrary(L.env, "m-stream");
  const by = await sharedSound(L.env.DB, "u1");
  assert.deepEqual([...by.keys()].sort(), ["a-clip", "b-clip", "m-stream"]);
  const s = by.get("m-stream")!;
  assert.deepEqual(s.map((x) => x.other), ["b-clip", "a-clip"], "sixty seconds before thirty-eight");
  near(s[0].hereS, 20); near(s[0].thereS, 0); near(s[0].seconds, 60);
  const c = by.get("a-clip")!;
  assert.deepEqual([c.length, c[0].other, c[0].title], [1, "m-stream", "Video m-stream"]);
  near(c[0].hereS, 10); near(c[0].thereS, 120);
  assert.equal((await sharedSound(L.env.DB, "u2")).size, 0, "another person's library is their own");
  /* The card: the longest, by the clock, and how many others. */
  assert.deepEqual(sharedCard(s), { other: "b-clip", length: "1:00", title: "Video b-clip", from: "0:00", more: 1 });
  assert.deepEqual(sharedCard(c), { other: "m-stream", length: "0:38", title: "Video m-stream", from: "2:00", more: 0 });
  assert.equal(sharedCard([]), null);
  assert.equal(sharedCard(undefined), null);
  /* Two stretches shared with one video are one other video, not two. */
  assert.equal(sharedCard([s[0], { ...s[0], seconds: 9 }])!.more, 0);
  L.raw.prepare("UPDATE sources SET deleted_at = 1 WHERE id = 'b-clip'").run();
  const after = await sharedSound(L.env.DB, "u1");
  assert.deepEqual([...after.keys()].sort(), ["a-clip", "m-stream"]);
  assert.deepEqual(after.get("m-stream")!.map((x) => x.other), ["a-clip"]);
});

test("on the card: how long, with which video as a link to it, and how many more; nothing on a card that shares nothing", () => {
  const source = (over: Partial<SourceRow> = {}): SourceRow => ({ id: "s1", title: "The stream", filename: "a.mp4", duration_s: 300, transcript_state: "ready", poster_r2_key: null, created_at: 0, ...over });
  const page = (s: SourceRow) => renderFootageFull({ tab: "sources", sources: [s], moments: [], momentCount: 0, threads: [], documentCount: 0, mode: "exact", q: "", meaningUnavailable: false, canMean: false, thread: null, sort: "newest", exports: [], exportCount: 0, edits: [], editsCount: 0 });
  assert.ok(!page(source()).includes("same-sound"));
  assert.ok(!page(source({ shared: null })).includes("same-sound"));
  const one = page(source({ shared: { other: "s2", length: "0:38", title: "A <clip>", from: "2:00", more: 0 } }));
  const line = one.split('class="same-sound"')[1].split("</div>")[0];
  assert.equal(line.replace(/<[^>]+>/g, "").replace(/^[^>]*>/, "").trim(), "Shares 0:38 with A &lt;clip&gt;");
  assert.match(line, /<a data-content href="\/sources\/s2"[^>]*>A &lt;clip&gt;<\/a>/);
  assert.ok(line.includes('title="From 2:00 in “A &lt;clip&gt;”"'), "where it starts over there, on the hover");
  const more = page(source({ shared: { other: "s2", length: "1:00", title: "B", from: "0:00", more: 2 } }));
  assert.equal(more.split('class="same-sound"')[1].split("</div>")[0].replace(/<[^>]+>/g, "").replace(/^[^>]*>/, "").trim(), "Shares 1:00 with B and 2 more");
  /* And a video still being read says it too: it is under the card, not inside the link a ready card is. */
  assert.ok(page(source({ transcript_state: "running", shared: { other: "s2", length: "0:38", title: "B", from: "0:00", more: 0 } })).includes("same-sound"));
});
