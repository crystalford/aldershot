/**
 * THE SOUND OF A VIDEO, READ ONCE (src/sound.ts, container/sound.mjs).
 *
 * The meter is arithmetic, so it is run here on signals whose answers are
 * known: a tone of a given height at a given level is that height and that
 * level, silence is silence, noise has no voice in it. Then what the machine
 * sends is put through the Worker's own reading of it, and a span's sound is
 * read off the series.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
// @ts-ignore — the container's own file, plain JavaScript.
import * as box from "../container/sound.mjs";
import {
  LOUD_STEP_S, PITCH_STEP_S, SoundShapeError, getSound, keepSound, loudDb, measureSound, parseSound, pitchSemitones,
  soundKeyFor, spanSound, speechRate, usualLoudness, type Sound,
} from "../src/sound.ts";
import { attachProxy } from "../src/proxy.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const RATE: number = box.RATE;

/** A tone: `hz` at `amp` of full scale, for `s` seconds. */
const tone = (hz: number, amp: number, s: number): Int16Array => {
  const out = new Int16Array(Math.round(s * RATE));
  for (let i = 0; i < out.length; i++) out[i] = Math.round(32767 * amp * Math.sin((2 * Math.PI * hz * i) / RATE));
  return out;
};
const quiet = (s: number): Int16Array => new Int16Array(Math.round(s * RATE));
const join = (...parts: Int16Array[]): Int16Array => {
  const out = new Int16Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
/** The same noise every run. */
const noise = (amp: number, s: number): Int16Array => {
  let x = 12345;
  const out = new Int16Array(Math.round(s * RATE));
  for (let i = 0; i < out.length; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; out[i] = Math.round(32767 * amp * (x / 0x3fffffff - 1)); }
  return out;
};

/** Run the container's meter over samples, poured in chunks of `chunk`. */
const meter = (samples: Int16Array, chunk = 4096) => {
  const m = box.soundMeter();
  for (let i = 0; i < samples.length; i += chunk) m.push(samples.subarray(i, Math.min(samples.length, i + chunk)));
  return m.done() as { seconds: number; loud: Uint8Array; pitch: Uint8Array };
};

const b64 = (b: Uint8Array): string => Buffer.from(b).toString("base64");
/** What the machine sends for these samples, with a fingerprint of the right length made up. */
const sent = (samples: Int16Array, extra: Record<string, unknown> = {}) => {
  const m = meter(samples);
  const print = new Uint32Array(Math.floor(m.seconds * 7));
  for (let i = 0; i < print.length; i++) print[i] = (i * 2654435761) >>> 0;
  return { v: 1, seconds: m.seconds, loud: b64(m.loud), pitch: b64(m.pitch), print: b64(new Uint8Array(print.buffer)), ...extra };
};

// ── the meter ──────────────────────────────────────────────────────────

test("a tone is as loud as it is", () => {
  /* A sine at half of full scale has an RMS of 0.5/√2: −9.03 dBFS. One value a second, to within the half-step it is written in. */
  const m = meter(tone(200, 0.5, 5));
  assert.equal(m.seconds, 5);
  assert.equal(m.loud.length, 5);
  for (const code of m.loud) assert.ok(Math.abs(loudDb(code) - -9.03) <= 0.25, `read ${loudDb(code)} dB`);
  /* A tenth of the level is 20 dB down. */
  const q = meter(tone(200, 0.05, 3));
  for (const code of q.loud) assert.ok(Math.abs(loudDb(code) - -29.03) <= 0.25, `read ${loudDb(code)} dB`);
});

test("silence is written as nothing, not as a very quiet sound", () => {
  const m = meter(quiet(3));
  assert.deepEqual([...m.loud], [0, 0, 0]);
  assert.ok([...m.pitch].every((c) => c === 0));
});

test("a tone is as high as it is", () => {
  /* Across the range a voice has. A sixth of a semitone is the step it is written in; a quarter is the allowance. */
  /* 390 Hz falls between two whole lags that are each 0.4 of a semitone from it. */
  for (const hz of [80, 110, 165, 220, 330, 390]) {
    const m = meter(tone(hz, 0.3, 2));
    assert.equal(m.pitch.length, 20);
    const want = 12 * Math.log2(hz / 50);
    for (const code of m.pitch) {
      const st = pitchSemitones(code);
      assert.ok(st !== null && Math.abs(st - want) <= 0.25, `${hz} Hz read as ${st} semitones, wanted ${want.toFixed(2)}`);
    }
  }
});

test("noise has no voice in it, and neither does a tone too quiet to be one", () => {
  assert.ok([...meter(noise(0.3, 2)).pitch].every((c) => c === 0), "noise was given a pitch");
  /* −60 dBFS: under the floor a voice is looked for above. */
  assert.ok([...meter(tone(150, 0.001, 2)).pitch].every((c) => c === 0), "a tone nobody could hear was given a pitch");
});

test("how the audio arrives in pieces doesn't change what is measured", () => {
  const samples = join(tone(120, 0.4, 1.7), quiet(0.6), tone(240, 0.2, 2.3));
  const whole = meter(samples, samples.length);
  for (const chunk of [1, 37, 799, 800, 801, 8191]) {
    const m = meter(samples, chunk);
    assert.deepEqual([...m.loud], [...whole.loud], `loudness changed in pieces of ${chunk}`);
    assert.deepEqual([...m.pitch], [...whole.pitch], `pitch changed in pieces of ${chunk}`);
    assert.equal(m.seconds, whole.seconds);
  }
});

test("the two files write the series down the same way", () => {
  assert.equal(box.LOUD_STEP_S, LOUD_STEP_S);
  assert.equal(box.PITCH_STEP_S, PITCH_STEP_S);
  for (let code = 0; code < 256; code++) {
    assert.equal(loudDb(code), box.loudDb(code));
    assert.equal(pitchSemitones(code), box.pitchSemitones(code));
  }
  /* And they come back as what went in. */
  assert.ok(Math.abs(loudDb(box.loudCode(-24)) - -24) < 0.01);
  assert.ok(Math.abs(loudDb(box.loudCode(-23.1)) - -23.1) <= 0.2);
  assert.ok(Math.abs(pitchSemitones(box.pitchCode(200))! - 24) <= 0.1);
  assert.equal(box.pitchCode(0), 0);
  assert.equal(box.loudCode(-Infinity), 0);
});

// ── what the machine sends, read ───────────────────────────────────────

test("what the machine sends is read back as the series it measured", () => {
  const samples = tone(200, 0.5, 4);
  const s = parseSound(sent(samples));
  assert.equal(s.seconds, 4);
  assert.equal(s.loud.length, 4);
  assert.equal(s.pitch.length, 40);
  assert.equal(s.print.length, 28);
  /* The fingerprint's values are 32-bit, low byte first: ffmpeg's raw format. */
  assert.equal(s.print[1], 2654435761);
});

test("an answer of the wrong shape is thrown, never read as a quiet video", () => {
  const good = sent(tone(200, 0.5, 4));
  const bad: Array<[string, unknown]> = [
    ["nothing", null],
    ["a list", []],
    ["an error", { error: "couldn't measure the sound" }],
    ["another version", { ...good, v: 2 }],
    ["something extra", { ...good, why: "x" }],
    ["no length", { ...good, seconds: 0 }],
    ["a length that isn't a number", { ...good, seconds: "4" }],
    ["loudness missing", { ...good, loud: undefined }],
    ["loudness that isn't base64", { ...good, loud: "<html>" }],
    ["loudness for a longer video", { ...good, loud: b64(new Uint8Array(9)) }],
    ["pitch for a longer video", { ...good, pitch: b64(new Uint8Array(60)) }],
    ["a fingerprint cut mid-value", { ...good, print: b64(new Uint8Array(30)) }],
    ["a fingerprint longer than the audio", { ...good, print: b64(new Uint8Array(4 * 60)) }],
  ];
  for (const [what, v] of bad) assert.throws(() => parseSound(v), SoundShapeError, what);
  assert.doesNotThrow(() => parseSound(good));
});

test("the sound is kept beside the video, under a key a second measuring overwrites", () => {
  assert.equal(soundKeyFor("u/1/sources/a/original.mp4"), "u/1/sources/a/original.sound.json");
  assert.equal(soundKeyFor("u/1/sources/a/original.MOV"), "u/1/sources/a/original.sound.json");
  /* From the editing copy's key it is the same file, and from its own. */
  assert.equal(soundKeyFor("u/1/sources/a/original.edit.mp4"), "u/1/sources/a/original.sound.json");
  assert.equal(soundKeyFor("u/1/sources/a/original.sound.json"), "u/1/sources/a/original.sound.json");
});

// ── what a span sounds like ────────────────────────────────────────────

/** A video: ten seconds of a level voice, three of quiet, five of a louder one that climbs, two of silence. */
const film = (): Sound => {
  const climb = new Int16Array(5 * RATE);
  let phase = 0;
  for (let i = 0; i < climb.length; i++) {
    /* 150 Hz rising an octave over the five seconds. */
    phase += (2 * Math.PI * 150 * 2 ** (i / climb.length)) / RATE;
    climb[i] = Math.round(32767 * 0.4 * Math.sin(phase));
  }
  return parseSound(sent(join(tone(150, 0.1, 10), tone(150, 0.01, 3), climb, quiet(2))));
};

test("a video's usual loudness is its speech, not its silences", () => {
  const s = film();
  /* Thirteen seconds at −23 or −43 dBFS, five at −11: the middle one is the level voice. */
  assert.ok(Math.abs(usualLoudness(s)! - -23.0) <= 0.3, `usual read as ${usualLoudness(s)}`);
  /* Nothing spoken, nothing usual. */
  assert.equal(usualLoudness(parseSound(sent(quiet(4)))), null);
  assert.equal(usualLoudness(parseSound(sent(noise(0.2, 4)))), null);
});

test("a span is louder or quieter than the video usually is", () => {
  const s = film();
  /* Each level is written to the nearest 0.4 dB, so the gap between two of them can be out by that much. */
  assert.ok(Math.abs(spanSound(s, 2000, 8000).loudDb!) <= 0.1, "the usual voice isn't 0 dB from usual");
  /* The louder voice is four times the level: 12 dB up. */
  assert.ok(Math.abs(spanSound(s, 13000, 18000).loudDb! - 12.0) <= 0.5);
  /* The quiet stretch is a tenth of it: 20 dB down. */
  assert.ok(Math.abs(spanSound(s, 10000, 13000).loudDb! - -20.0) <= 0.5);
  /* Half usual and half louder is the mean of the power, which sits nearer the loud half: 9.3 dB, where the mean of the two dB figures would say 6. */
  assert.ok(Math.abs(spanSound(s, 8000, 18000).loudDb! - 9.26) <= 0.5, `read ${spanSound(s, 8000, 18000).loudDb}`);
  /* A part-second counts for the part: a quarter-second of usual and a half of quiet is 4.7 dB under usual, where a whole second of each would be 3. */
  assert.ok(Math.abs(spanSound(s, 9750, 10500).loudDb! - -4.69) <= 0.5, `read ${spanSound(s, 9750, 10500).loudDb}`);
});

test("a span's pitch range is how far the voice moved in it", () => {
  const s = film();
  /* A level voice ranges nowhere. */
  assert.ok(spanSound(s, 0, 10000).pitchSt! <= 0.2);
  /* An octave's climb, between its 10th and 90th hundredths: 0.8 of twelve semitones. */
  const r = spanSound(s, 13000, 18000).pitchSt!;
  assert.ok(Math.abs(r - 9.6) <= 0.6, `the climb ranged ${r}`);
  /* The first half of the climb is half of it. */
  const h = spanSound(s, 13000, 15500).pitchSt!;
  assert.ok(Math.abs(h - 4.8) <= 0.6, `half the climb ranged ${h}`);
});

test("a span with nothing in it says so", () => {
  const s = film();
  /* Silence: no loudness to compare, no voice. */
  assert.deepEqual(spanSound(s, 18200, 19800), { loudDb: null, pitchSt: null });
  /* Under a second of voice isn't a range. */
  assert.equal(spanSound(s, 1000, 1700).pitchSt, null);
  /* Backwards, empty, and past the end. */
  assert.deepEqual(spanSound(s, 5000, 5000), { loudDb: null, pitchSt: null });
  assert.deepEqual(spanSound(s, 6000, 5000), { loudDb: null, pitchSt: null });
  assert.deepEqual(spanSound(s, 40000, 50000), { loudDb: null, pitchSt: null });
  /* A span that runs past the end is read up to it. */
  assert.ok(Math.abs(spanSound(s, 14000, 99000).loudDb! - spanSound(s, 14000, 20000).loudDb!) < 0.01);
});

test("speech rate is words a second", () => {
  assert.equal(speechRate(30, 0, 10000), 3);
  assert.equal(speechRate(7, 1000, 4000), 2.33);
  assert.equal(speechRate(0, 0, 1000), null);
  assert.equal(speechRate(5, 2000, 2000), null);
});

// ── kept, and collected with the editing copy ──────────────────────────

/** Storage that holds what was put, as text. */
const store = () => {
  const objects = new Map<string, string>();
  return {
    objects,
    head: async (key: string) => (objects.has(key) ? { size: objects.get(key)!.length } : null),
    put: async (key: string, body: unknown) => {
      objects.set(key, typeof body === "string" ? body : body instanceof ReadableStream ? await new Response(body).text() : await new Response(body as BodyInit).text());
    },
    get: async (key: string) => (objects.has(key) ? { json: async () => JSON.parse(objects.get(key)!), size: objects.get(key)!.length } : null),
  };
};

const world = () => {
  const sql = new DatabaseSync(":memory:");
  schema(sql);
  sql.exec("INSERT INTO sources (id,user_id,title,r2_key,transcript_state,created_at) VALUES ('s1','u1','A video','u/u1/sources/s1/original.mp4','ready',1)");
  const MEDIA = store();
  const row = () => sql.prepare("SELECT proxy_r2_key, sound_r2_key FROM sources WHERE id='s1'").get() as { proxy_r2_key: string | null; sound_r2_key: string | null };
  return { sql, MEDIA, row, base: { DB: fakeD1(sql), MEDIA, MEDIA_PUBLIC_BASE: "https://media.example" } };
};
const SRC = { id: "s1", r2_key: "u/u1/sources/s1/original.mp4" };

test("kept: checked, stored as it came, and named on the video's row", async () => {
  const w = world();
  const payload = sent(tone(200, 0.5, 4));
  await keepSound(w.base as never, SRC, payload);
  assert.equal(w.row().sound_r2_key, "u/u1/sources/s1/original.sound.json");
  const back = await getSound(w.base as never, w.row().sound_r2_key);
  assert.deepEqual(back, parseSound(payload));
  /* What doesn't read is thrown before anything is stored or named. */
  const w2 = world();
  await assert.rejects(keepSound(w2.base as never, SRC, { ...payload, v: 3 }), SoundShapeError);
  assert.equal(w2.MEDIA.objects.size, 0);
  assert.equal(w2.row().sound_r2_key, null);
});

test("a sound that was never measured, has gone, or doesn't read is null", async () => {
  const w = world();
  assert.equal(await getSound(w.base as never, null), null);
  assert.equal(await getSound(w.base as never, "u/gone.sound.json"), null);
  w.MEDIA.objects.set("u/bad.sound.json", JSON.stringify({ v: 1, seconds: 4 }));
  assert.equal(await getSound(w.base as never, "u/bad.sound.json"), null);
});

/** A render machine that makes an editing copy and, asked, hands over the sound it measured in the same pass. */
const machine = (sound: unknown, opts: { soundStatus?: number } = {}) => {
  const calls: string[] = [];
  let released = 0;
  const stub = {
    fetch: async (url: string, init?: RequestInit) => {
      const u = new URL(url);
      calls.push(`${init?.method ?? "GET"} ${u.pathname}${u.search}`);
      if (u.pathname === "/proxy") return new Response("mp4-bytes", { headers: { "x-width": "1920", "x-height": "1080", ...(sound !== undefined ? { "x-sound": "a#1" } : {}) } });
      if (u.pathname === "/sound" && init?.method === "POST") return sound === undefined ? new Response('{"error":"couldn\'t measure the sound"}', { status: 500 }) : Response.json(sound);
      if (u.pathname === "/sound") return opts.soundStatus ? new Response("no sound for that id", { status: opts.soundStatus }) : Response.json(sound);
      return new Response("", { status: 404 });
    },
    sleepNow: async () => { released++; },
  };
  return { calls, released: () => released, RENDER: { idFromName: (n: string) => n, get: () => stub } };
};

test("the editing copy's pass brings the sound back with it", async () => {
  const w = world();
  const payload = sent(tone(200, 0.5, 4));
  const m = machine(payload);
  const out = await attachProxy({ ...w.base, RENDER: m.RENDER } as never, SRC);
  assert.equal(out.ok, true);
  /* Collected from the same machine, by the id it gave, after the copy. */
  assert.deepEqual(m.calls, ["POST /proxy", "GET /sound?id=a%231"]);
  assert.equal(w.row().proxy_r2_key, "u/u1/sources/s1/original.edit.mp4");
  assert.equal(w.row().sound_r2_key, "u/u1/sources/s1/original.sound.json");
  assert.deepEqual(await getSound(w.base as never, w.row().sound_r2_key), parseSound(payload));
  assert.equal(m.released(), 1);
});

test("a screen recorded here is copied as one, and where things happened on it is kept; any other video is asked for as it always was", async () => {
  const asked: string[] = [], RENDER = { idFromName: (n: string) => n, get: () => ({ sleepNow: async () => undefined, fetch: async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    if (u.pathname === "/proxy") { asked.push(String(init?.body)); return new Response("mp4", { headers: { "x-width": "1280", "x-height": "720", "x-moves": "m1" } }); }
    return u.pathname === "/moves" && u.searchParams.get("id") === "m1" ? Response.json({ w: 1280, h: 720, secs: 20, moves: Array.from({ length: 12 }, (_, k) => [3 + k / 5, 0.1, 0.1, 0.13, 0.14]) }) : new Response("", { status: 404 });
  } }) };
  const w = world();
  w.sql.exec("UPDATE sources SET recorded = 'screen' WHERE id = 's1'");
  assert.equal((await attachProxy({ ...w.base, RENDER } as never, SRC)).ok, true);
  assert.equal(JSON.parse(asked[0]).recorded, "screen");
  assert.deepEqual(JSON.parse((w.sql.prepare("SELECT screen FROM sources WHERE id = 's1'").get() as { screen: string }).screen), { w: 1280, h: 720, stays: [[3, 5.2, 0.1, 0.1, 0.13, 0.14]] });
  const plain = world();
  await attachProxy({ ...plain.base, RENDER } as never, SRC);
  assert.ok(!("recorded" in JSON.parse(asked[1])));
});

test("no sound is not a failed editing copy", async () => {
  /* A video with no audio: the machine names no sound, and nothing is asked for. */
  const silent = world(), m0 = machine(undefined);
  assert.equal((await attachProxy({ ...silent.base, RENDER: m0.RENDER } as never, SRC)).ok, true);
  assert.deepEqual(m0.calls, ["POST /proxy"]);
  assert.ok(silent.row().proxy_r2_key);
  assert.equal(silent.row().sound_r2_key, null);

  /* The sound had gone by the time it was collected. */
  const gone = world(), m1 = machine(sent(tone(200, 0.5, 4)), { soundStatus: 404 });
  assert.equal((await attachProxy({ ...gone.base, RENDER: m1.RENDER } as never, SRC)).ok, true);
  assert.ok(gone.row().proxy_r2_key);
  assert.equal(gone.row().sound_r2_key, null);

  /* What came back doesn't read: the copy stands, and nothing is kept as a sound. */
  const wrong = world(), m2 = machine({ v: 1, seconds: 4, loud: "", pitch: "", print: "" });
  assert.equal((await attachProxy({ ...wrong.base, RENDER: m2.RENDER } as never, SRC)).ok, true);
  assert.ok(wrong.row().proxy_r2_key);
  assert.equal(wrong.row().sound_r2_key, null);
  assert.deepEqual([...wrong.MEDIA.objects.keys()], ["u/u1/sources/s1/original.edit.mp4"]);
});

test("a video read before this is measured from its editing copy, once", async () => {
  const w = world();
  w.sql.exec("UPDATE sources SET proxy_r2_key='u/u1/sources/s1/original.edit.mp4' WHERE id='s1'");
  const payload = sent(tone(200, 0.5, 4));
  const m = machine(payload);
  const asked: string[] = [];
  const RENDER = { idFromName: (n: string) => n, get: () => ({ ...m.RENDER.get(), fetch: async (url: string, init?: RequestInit) => { asked.push(String(JSON.parse(String(init?.body ?? "{}")).url ?? "")); return m.RENDER.get().fetch(url, init); } }) };
  const env = { ...w.base, RENDER } as never;
  const out = await measureSound(env, { ...SRC, proxy_r2_key: "u/u1/sources/s1/original.edit.mp4" });
  assert.equal(out.ok, true);
  assert.deepEqual(m.calls, ["POST /sound"]);
  /* From the copy, which is the smaller file and the same kind of audio everyone else's print was taken from. */
  assert.equal(asked[0], "https://media.example/media/u/u1/sources/s1/original.edit.mp4");
  assert.equal(w.row().sound_r2_key, "u/u1/sources/s1/original.sound.json");
  /* Already measured: no machine is started. */
  const again = await measureSound(env, { ...SRC, sound_r2_key: w.row().sound_r2_key });
  assert.deepEqual(again, { ok: true, cpuMs: 0 });
  assert.deepEqual(m.calls, ["POST /sound"]);
  /* With no copy it is read from the original. */
  const w2 = world(), m3 = machine(payload), asked2: string[] = [];
  const R2 = { idFromName: (n: string) => n, get: () => ({ fetch: async (url: string, init?: RequestInit) => { asked2.push(String(JSON.parse(String(init?.body ?? "{}")).url)); return m3.RENDER.get().fetch(url, init); } }) };
  await measureSound({ ...w2.base, RENDER: R2 } as never, SRC);
  assert.equal(asked2[0], "https://media.example/media/u/u1/sources/s1/original.mp4");
});

test("a machine that can't measure leaves the video as it was", async () => {
  const w = world();
  const m = machine(undefined);
  const out = await measureSound({ ...w.base, RENDER: m.RENDER } as never, SRC);
  assert.equal(out.ok, false);
  assert.equal(w.row().sound_r2_key, null);
  assert.equal(w.MEDIA.objects.size, 0);
  /* And it was let go. */
  assert.equal(m.released(), 1);
  /* No machine at all. */
  assert.deepEqual(await measureSound(w.base as never, SRC), { ok: false, cpuMs: 0 });
});
