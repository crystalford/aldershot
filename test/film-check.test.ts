/**
 * THE FILM AS IT WILL COME OUT (decision 154).
 *
 * Acceptance in the person's terms: before I export, I'm told where nothing
 * can be heard, where somebody is cut off and where music covers a voice, by
 * the shot it is in; I'm not told of a quiet I asked for; and a chat sees
 * each shot as it will come out, with its words on it.
 */
// @ts-expect-error plain JavaScript, with no types of its own
import { FPS, H, shotMeter, W } from "../container/shots.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { connectServer } from "../src/connect-tools.ts";
import { askCheck, CHECKS_A_DAY, checkSeen, checksLeft, checksSay, editedFindings, filmedFindings, stoodFindings, SHAKY, heardFindings, heardOf, latestCheck, runFilmCheck, seenAt, type CheckAsk, type Heard } from "../src/film-check.ts";
import { filmStamp, filmWaiting } from "../src/film-live.ts";
import type { PlayShot } from "../src/film-player.ts";
import { addFilmRule, createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { failJob } from "../src/jobs.ts";
import { CHECK_GOOD, CHECK_OLD, renderFilmExport, type CheckSeen } from "../src/ui/pages/film-export.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const HZ = 20, V = "https://www.youtube.com/watch?v=vote0000000";
/** A shot of five seconds, the k-th of a film of them. */
const shot = (k: number, o: Record<string, unknown> = {}): PlayShot => ({ section: "s1", shot: k + 1, startS: k * 5, dur: 5, look: "clip", what: "A street", sound: { mode: "breathe", text: "" }, ...o }) as unknown as PlayShot;
const him = (o: Record<string, unknown> = {}): Record<string, unknown> => ({ clip: { src: "/media/him.mp4", fromS: 10, sound: true, ...o }, sound: { mode: "sync", text: "I never said that." } });
const film = (said: number[], all: number[], ends: Heard["ends"] = []): Heard => ({ hz: HZ, said: said.flatMap((x) => Array(5 * HZ).fill(x)), all: all.flatMap((x) => Array(5 * HZ).fill(x)), ends });
const kinds = (shots: PlayShot[], h: Heard, placed?: Set<string>): string[] => heardFindings(shots, h, placed).map((f) => `${f.ref} ${f.kind}`);

test("ACCEPTANCE: a stretch with nothing to hear is said, and one that was asked for isn't", () => {
  assert.deepEqual(kinds([shot(0), shot(1), shot(2)], film([-90, -90, -90], [-20, -80, -20])), ["s1:1 quiet"]);
  assert.match(heardFindings([shot(0), shot(1)], film([-90, -90], [-20, -80]))[0].text, /^Nothing can be heard for 5 seconds from 0:05\.$/);
  /* The hum the house look puts under a film is not something to hear. */
  assert.deepEqual(kinds([shot(0)], film([-90], [-42])), ["s1:0 quiet"]);
  const quiet = [shot(0, { sound: { mode: "silence", text: "" } }), shot(1, { sound: { mode: "vo", text: "Not recorded yet." } }), shot(2, { look: "credits" }), shot(3, him({ linger: true }))];
  assert.deepEqual(kinds(quiet, film([-90, -90, -90, -90], [-90, -90, -90, -90])), []);
  /* And a breath between two people is not one. */
  const h = film([-90, -90], [-20, -20]);
  h.all.fill(-80, 95, 95 + 1.5 * HZ);
  assert.deepEqual(kinds([shot(0), shot(1)], h), []);
  h.all.fill(-80, 70, 70 + 2.5 * HZ);
  assert.deepEqual(kinds([shot(0), shot(1)], h), ["s1:0 quiet"], "from where it starts to where it ends, once");
});

test("ACCEPTANCE: somebody still talking when their clip stops is said, by what they were saying", () => {
  const on = [{ cut: 0, loud: -20, before: -22, after: -24 }], shots = [shot(0, him()), shot(1)], h = film([-20, -90], [-20, -25], on);
  assert.deepEqual(kinds(shots, h), ["s1:0 cut-off"]);
  assert.match(heardFindings(shots, h)[0].text, /^“I never said that\.” stops at 0:05 while they are still talking\./);
  assert.match(heardFindings(shots, h, new Set(), new Map([["s1:0", "The whole of it."]]))[0].text, /^“The whole of it\.”/);
  for (const e of [{ before: -40, after: -22 }, { before: -22, after: -40 }]) assert.deepEqual(kinds(shots, film([-20, -90], [-20, -25], [{ cut: 0, loud: -20, ...e }])), [], "a pause either side of where it stops");
  assert.deepEqual(kinds(shots, h, new Set(["s1:0"])), [], "it stops on a word that was found");
  const goes = [shot(0, him()), shot(1, him({ fromS: 15 }))];
  assert.deepEqual(kinds(goes, film([-20, -20], [-20, -20], on)), [], "the next shot is the same clip going on");
  assert.deepEqual(kinds([shot(0, him()), shot(1, him({ fromS: 40 }))], film([-20, -20], [-20, -20], on)), ["s1:0 cut-off"], "another part of it isn't");
});

test("ACCEPTANCE: a line of their own whose first or last word is cut off is said, at the end it happens, and one with quiet round it isn't", () => {
  const mine = [shot(0, { sound: { mode: "vo", text: "He kept every letter.", take: "/media/t.wav" } }), shot(1)], loud = { loud: -20, before: -22, after: -21 }, f = (ends: object[], starts: object[]) => ({ ...film([-20, -90], [-20, -25], ends as Heard["ends"]), starts: starts as Heard["ends"] });
  assert.deepEqual(kinds(mine, f([{ cut: 0, ...loud }], [])), ["s1:0 clipped"]);
  assert.match(heardFindings(mine, f([{ cut: 0, ...loud }], []))[0].text, /^You are still talking when “He kept every letter\.” stops at 0:05, so its last word may be cut off\.$/);
  assert.match(heardFindings(mine, f([], [{ cut: 0, ...loud }]))[0].text, /starts at 0:00, so its first word may be cut off\.$/);
  for (const e of [{ before: -60, after: -21 }, { before: -21, after: -60 }]) assert.deepEqual(kinds(mine, f([{ cut: 0, loud: -20, ...e }], [{ cut: 0, loud: -20, ...e }])), []);
  assert.deepEqual(heardOf({ hz: 20, said: [-20], all: [-20], ends: [], starts: [{ cut: 0, ...loud }, { cut: "x" }] })!.starts, [{ cut: 0, ...loud }]);
});

test("ACCEPTANCE: what is under a voice is said where it is nearly as loud, and not where it is under it", () => {
  const take = shot(0, { sound: { mode: "vo", text: "And then he left.", take: "/media/t.webm" } });
  /* Two as loud as each other are three louder together. */
  assert.deepEqual(kinds([take], film([-20], [-17])), ["s1:0 covered"]);
  assert.deepEqual(kinds([take], film([-20], [-19.8])), []);
  assert.deepEqual(kinds([shot(0, him())], film([-20], [-17])), ["s1:0 covered"]);
  assert.deepEqual(kinds([shot(0)], film([-90], [-10])), [], "music with nobody talking");
  /* Judged where they talk, and not in the pauses, where the music comes up to be heard. */
  const h = film([-20], [-19.8]);
  for (let i = 0; i < 40; i++) { h.said[i] = -60; h.all[i] = -22; }
  assert.deepEqual(kinds([take], h), []);
});

test("ACCEPTANCE: a clip that shakes, or is too dark to see, is said, and nothing the film does to one is", () => {
  const clip = { clip: { src: "/media/a.mp4", fromS: 0, sound: false } }, of = (s: PlayShot, filmed: number[][]) => filmedFindings([shot(0), s, shot(2)], filmed, new Map([["s1:1", "He walked in."]])).map((f) => `${f.ref} ${f.kind}`);
  const shaky = [[0, 5, 9, 90, 40], [5, 10, 4, 90, 40], [10, 15, 9, 90, 40]], dark = [[5, 10, 0.1, 9, 4]];
  assert.deepEqual(of(shot(1, clip), shaky), ["s1:1 shaky"], "its own stretch and not its neighbours'");
  assert.deepEqual(of(shot(1, clip), dark), ["s1:1 dark"]);
  assert.deepEqual(of(shot(1, clip), [[5, 10, 1.4, 60, 30]]), []);
  assert.deepEqual(of(shot(1, clip), [[5, 10, 0.1, 9, 30]]), [], "a lit face in the dark is something to see");
  assert.deepEqual(of(shot(1, clip), [[4, 6, 9, 9, 4]]), [], "a second of it is no time");
  for (const o of [{ stutter: true }, { fade: { to: "black", from: 1, till: 2 } }, { scene: {} }]) assert.deepEqual(of(shot(1, { ...clip, ...o }), [...shaky, ...dark]), [], JSON.stringify(o));
  assert.deepEqual(of(shot(1, {}), shaky), [], "a drawing");
  assert.deepEqual(heardOf({ hz: 20, said: [-20], all: [-20], ends: [], filmed: [[0, 1, 2, 3, 4], [0, 1], "x", [0, 1, 2, 3, Infinity]] })!.filmed, [[0, 1, 2, 3, 4]]);
});

test("what the meter says of a camera held still, one turned smoothly and one thrown about", () => {
  /* One picture, looked at through a window that moves over it. */
  const big = new Float32Array(600 * 400);
  for (let y = 0; y < 400; y++) for (let x = 0; x < 600; x++) big[y * 600 + x] = 120 + 50 * Math.sin(x / 9 + Math.sin(y / 23) * 2) + 40 * Math.sin(y / 11 + x / 41);
  const jolt = (at: (i: number) => [number, number]): number => {
    const m = shotMeter();
    for (let i = 0; i < FPS * 4; i++) { const [dx, dy] = at(i), px = Buffer.alloc(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px[y * W + x] = big[(y + 100 + Math.round(dy)) * 600 + x + 100 + Math.round(dx)]!; m.push(px); }
    return m.done().shots[0].jolt;
  };
  assert.ok(jolt(() => [0, 0]) < 0.1);
  assert.ok(jolt((i) => [i * 2, 0]) < SHAKY / 2, "a steady turn is a move and not a shake");
  assert.ok(jolt((i) => [3 * Math.sin(i * 2.1), 3 * Math.sin(i * 1.7 + 1)]) > SHAKY);
});

test("ACCEPTANCE: a clip with somebody else's cuts in it is said, and none of the film's own changes is", () => {
  const of = (s: PlayShot, cuts: number[]) => editedFindings([shot(0), s, shot(2)], cuts, new Map([["s1:1", "He walked in."]])), clip = { clip: { src: "/media/a.mp4", fromS: 0, sound: false } };
  const [f] = of(shot(1, clip), [5, 6.2, 8, 10]);
  assert.deepEqual([f.ref, f.kind], ["s1:1", "edited"]);
  assert.match(f.text, /changes 2 times inside the clip under “He walked in\.”, at 0:06, 0:08\. It was edited before it got here\./);
  assert.deepEqual(of(shot(1, clip), [5.1, 9.9]), [], "where the film cuts to it and away");
  const at = [6, 7, 8];
  assert.deepEqual(of(shot(1, { ...clip, clip: { ...clip.clip, view: { closer: [0.2] } }, notes: [{ at: 2, till: 3 }] }), at), [], "a jump in, and words coming and going");
  assert.deepEqual(of(shot(1, { ...clip, cutout: { them: { as: "lift", at: 1 } }, rewind: { at: 2 }, mix: { dur: 3 } }), at), []);
  const m = (o: Record<string, unknown>) => shot(1, { look: "picture", montage: { cuts: [{ image: "a", video: true }, { image: "b", video: true }], ...o } });
  assert.deepEqual(of(m({}), [7.5]), [], "its own cut from one clip to the next");
  assert.match(of(m({}), [6]) [0].text, /changes once inside one of the clips/);
  assert.deepEqual(of(m({ together: true, cuts: [{ image: "a", video: true, shown: [[0, 1], [2, 5]] }] }), [6, 7]), [], "taking turns");
  assert.equal(of(shot(1, { ...clip, stutter: true }), [5.4, 6]).length, 0);
  assert.deepEqual(of(shot(1, { look: "drawing" }), [7]), [], "a drawing has no clip in it");
});

test("what a machine says is read by its shape, and anything else is not measured", () => {
  const good = film([-20], [-20], [{ cut: 0, loud: -20, before: -20, after: -20 }]);
  assert.deepEqual(heardOf(JSON.parse(JSON.stringify(good))), good);
  for (const v of [null, {}, { ...good, hz: 0 }, { ...good, said: [] }, { ...good, all: ["loud"] }, { ...good, said: [Infinity] }]) assert.equal(heardOf(v), null);
  assert.deepEqual(heardOf({ ...good, ends: [{ cut: "x" }, null] })!.ends, []);
});

test("a shot is seen when its words are on, and a section's first with its name up", () => {
  assert.equal(seenAt(shot(0)), 3);
  assert.equal(seenAt(shot(0), true), 1.4);
  assert.equal(seenAt(shot(0, { dur: 1 }), true), 0.6);
  const words = seenAt(shot(0, { notes: [{ at: 1, till: 5 }, { at: 4, till: 5 }] }));
  assert.ok(words > 4 && words < 5, "after the last of them comes up");
  const short = seenAt(shot(0, { notes: [{ at: 4.8, till: 5 }] }));
  assert.ok(short > 4.8 && short < 5, String(short));
  assert.ok(seenAt(shot(0, { marks: [{ at: 1, till: 2, shape: "circle" }] })) < 2, "before a ring goes");
});

async function world(script = `# One\n\n"I never said that."\n[clip: Him | ${V} | 0:10-0:14 | A | free | own sound]\n\nHe did, twice.`) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script }), sent: CheckAsk[] = [], files = new Map<string, unknown>();
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), send = async (m: CheckAsk) => { sent.push(m); }, ask = async (at = Date.now()) => askCheck(db, "u1", id, await now(), send, at);
  /** The machine, standing in: what it is sent, and what it says it heard. */
  let plan: { format?: string; hear?: boolean; cuts?: unknown[] } | null = null;
  const machine = (heard: unknown = null, broken = false) => async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const u = String(url);
    if (u.endsWith("/render")) { plan = JSON.parse(String(init!.body)); return Response.json({ id: "r1" }); }
    if (u.includes("/status")) return Response.json({ stage: "cutting", pct: 100, done: 1, total: 1, error: broken ? "it fell over" : null, ready: !broken, heard });
    return new Response(new Uint8Array([1, 2, 3]), { headers: { "x-duration-s": "9.5" } });
  };
  const run = async (m: CheckAsk, heard: unknown = null, broken = false) => {
    const was = globalThis.fetch;
    globalThis.fetch = machine(heard, broken) as typeof fetch;
    try { return await runFilmCheck({ DB: db, RENDER_URL: "http://machine", MEDIA_PUBLIC_BASE: "http://media", MEDIA: { put: async (k: string, v: unknown) => { files.set(k, v); return { size: 3 }; }, delete: async (k: string) => { files.delete(k); }, createMultipartUpload: undefined } } as never, m); } finally { globalThis.fetch = was; }
  };
  return { raw, db, id, now, ask, sent, run, files, send, plan: () => plan };
}

test("two who ask at the same moment are given the same copy, and only one is made; after one that failed, the next that asks still gets another", async () => {
  const w = await world(), t = Date.now(), now = await w.now();
  /* All three have looked, and found nothing being made, before any of them writes. */
  let looked = 0, go = (): void => undefined;
  const all = new Promise<void>((r) => { go = r; }), db = new Proxy(w.db, { get: (d, k) => (k !== "prepare" ? Reflect.get(d, k) : (sql: string) => { const q = w.db.prepare(sql); if (!sql.startsWith("INSERT INTO film_checks")) return q; if (++looked === 3) go(); return { bind: (...v: unknown[]) => ({ run: async () => { await all; return q.bind(...v).run(); } }) }; }) }) as D1Database;
  const both = (await Promise.all([1, 2, 3].map(() => askCheck(db, "u1", w.id, now, w.send, t)))) as Array<{ check: { id: string } }>;
  assert.equal(new Set(both.map((x) => x.check.id)).size, 1);
  assert.deepEqual([w.sent.length, w.raw.prepare("SELECT COUNT(*) AS n FROM film_checks").get()!.n], [1, 1]);
  w.raw.exec("UPDATE film_checks SET state = 'failed', error = 'it fell over'");
  const next = (await askCheck(w.db, "u1", w.id, now, w.send, t)) as { check: { id: string }; missed?: string };
  assert.notEqual(next.check.id, both[0]!.check.id);
  assert.deepEqual([next.missed, w.sent.length], ["it fell over", 2]);
});

test("one copy for one film: asked for again it is the one there is, and a change makes another and lets it go", async () => {
  const w = await world(), a = await w.ask();
  assert.ok(a !== "many" && a.check.state === "making");
  await w.ask();
  assert.equal(w.sent.length, 1, "it is being made already");
  await w.run(w.sent[0]);
  const made = (await latestCheck(w.db, w.id))!;
  assert.equal(made.state, "ready", made.error ?? "");
  assert.deepEqual([w.plan()!.format, w.plan()!.hear, w.plan()!.cuts!.length > 1], ["mp4_360", true, true]);
  assert.equal(w.files.size, 1);
  await w.ask();
  assert.equal(w.sent.length, 1, "nothing changed");
  assert.match(readFileSync("src/film-check.ts", "utf8"), /videoIs\(db_, projectId, now, CHECK_V\)/, "a copy made before the way they are made changed is not this film's");
  await addFilmRule(w.db, w.id, { kind: "shot", section: "s1", block: 1, secs: 9, text: "x" }, 1);
  const b = await w.ask();
  if (b === "many") return assert.fail("too many");
  assert.ok(b.check.state === "making" && b.is !== made.of);
  await addFilmRule(w.db, w.id, { kind: "shot", section: "s1", block: 1, secs: 8, text: "x" }, 1);
  const c = await w.ask();
  assert.deepEqual([c !== "many" && c.check.id, w.sent.length], [b.check.id, 2], "one at a time, whatever has changed since");
  await w.run(w.sent[1]);
  assert.equal(w.files.size, 1);
  assert.ok(![...w.files.keys()][0].includes(made.id));
  assert.match([...w.files.keys()][0], new RegExp(`^u/u1/films/${w.id}/checks/`), "with the film's own files, which go when it does");
});

test("one that fails says why, a refused one too, and either can be asked for again", async () => {
  const w = await world();
  await w.ask();
  await w.run(w.sent[0], null, true);
  let c = (await latestCheck(w.db, w.id))!;
  assert.equal(c.state, "failed");
  assert.ok(c.error);
  assert.equal(w.raw.prepare("SELECT state FROM jobs").get()!.state, "failed", "and its job with it");
  const again = await w.ask();
  assert.equal(again !== "many" && again.missed, c.error, "said to whoever asks again");
  assert.equal(w.sent.length, 2);
  await failJob(w.db, w.sent[1].jobId, "You are at this month's limit.");
  c = (await latestCheck(w.db, w.id))!;
  assert.deepEqual([c.state, c.error], ["failed", "You are at this month's limit."]);
});

test("a day has only so many", async () => {
  const w = await world();
  for (let i = 0; i < CHECKS_A_DAY; i++) w.raw.prepare("INSERT INTO film_checks (id, project_id, user_id, of_film, state, created_at) VALUES (?, 'other', 'u1', 'x', 'ready', ?)").run(`c${i}`, Date.now());
  assert.equal(await w.ask(), "many");
  assert.equal(w.sent.length, 0);
  assert.notEqual(await w.ask(Date.now() + 90_000_000), "many");
});

test("what is counted is what was made: a part used again costs nothing, one that failed costs nothing, and it is said before it runs out", async () => {
  const w = await world(), now = Date.now(), left = () => checksLeft(w.db, "u1", now), part = (n: string, at: number, user = "u1") => void w.raw.prepare("INSERT INTO film_parts (project_id, name, user_id, state, made_at, used_at) VALUES ('p', ?, ?, 'ready', ?, ?)").run(n, user, at, now);
  for (let k = 0; k < 10; k++) part(`n${k}`, now - 60_000);
  part("old", now - 90_000_000); part("theirs", now - 60_000, "u2");
  for (const [id, state] of [["a", "ready"], ["b", "failed"], ["c", "failed"]]) w.raw.prepare("INSERT INTO film_checks (id, project_id, user_id, of_film, state, created_at) VALUES (?, 'p', 'u1', 'x', ?, ?)").run(id, state, now - 60_000);
  assert.equal(await left(), CHECKS_A_DAY - 11);
  assert.deepEqual([checksSay(CHECKS_A_DAY, 20), checksSay(60, 20)], [null, "Copies left in this day: about 30 more after a change to one section, or 2 with every section made again. Put several changes together before checking."]);
  assert.ok(!/every section/.test(checksSay(20, 1)!));
});

test("the page follows it while it is made", async () => {
  const w = await world(), parts = { now: await w.now(), talk: [], directions: [] } as unknown as Parameters<typeof filmStamp>[0], at = (pct: number, state = "making") => ({ ...parts, check: { id: "c", state, pct } });
  assert.notEqual(filmStamp(at(10)), filmStamp(at(20)));
  assert.deepEqual([filmWaiting(at(10)), filmWaiting(at(100, "ready")), filmWaiting(parts)], [true, false, false]);
});

test("ACCEPTANCE: a chat asks, is told to come back, and then sees each shot from the copy and what is wrong with the sound", async () => {
  const w = await world(), looked: Array<{ key: string | null; at: number }> = [], s = connectServer(w.db, "u1", "g1", "https://x.test", async (_id, tiles) => { looked.push(...tiles); return new Uint8Array([255, 216]); }, null, undefined, w.send as never);
  const say = async () => { const r = await s.call("check_film", { film_id: w.id }); return r.content.map((c) => ("text" in c ? c.text : `[${c.type}]`)).join("\n"); };
  assert.match(await say(), /^A small copy of the film is being made\. It takes about 2 minutes, less when little has changed/);
  w.raw.prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, credit, from_url, licence, look, quiet) VALUES ('c1', ?, 's1', 0, 'u/u1/him.mp4', 'video/mp4', 60000, 0, ?, 10000, 1, 'A', ?, 'free', '{\"stop\":14}', '[]')").run(w.id, Date.now(), V);
  const n = await w.now(), total = Math.round(n.film.totalS * HZ);
  await w.run(w.sent[0], { hz: HZ, said: Array(total).fill(-20), all: Array(total).fill(-20), ends: [{ cut: 0, loud: -20, before: -20, after: -20 }], cuts: [2, 400] });
  const got = await say();
  assert.match(got, /Shot 1: The picture changes once inside the clip under “I never said that\.”, at 0:02/);
  assert.match(got, /Shot 1: “I never said that\.” stops at/);
  assert.match(got, /1 line of the narrator's isn't recorded yet/);
  assert.match(got, /What the script says is in these frames\. Look at each one, and tell them about any that shows something else:\n- Shot 1: \S/);
  assert.match(got, /\[image\]$/);
  assert.equal(looked.length, 2);
  assert.ok(looked.every((t) => t.key?.includes("/checks/")), "from the copy, and not from the clips");
  assert.ok(looked[1].at > looked[0].at);
  assert.equal((await connectServer(w.db, "u2", "g2", "https://x.test", null, null, undefined, w.send as never).call("check_film", { film_id: w.id })).isError, true, "nobody else's film");
});

test("ACCEPTANCE: a chat watches it: told to come back while the copy is made, then a picture from the copy with what is heard in seconds, from a time or a shot, and nobody else's", async () => {
  const w = await world(), asked: Array<{ key: string; from: number; long: number }> = [], box = (u: string) => connectServer(w.db, u, "g1", "https://x.test", null, null, undefined, w.send as never, async (_id, key, x) => { asked.push({ key, from: x.from, long: x.long }); return { jpg: new Uint8Array([255, 216]), moves: Array(60).fill(0.1) }; });
  const say = async (a: object) => { const r = await box("u1").call("watch_film", { film_id: w.id, ...a }); return [r.content.map((c) => ("text" in c ? c.text : `[${c.type}]`)).join("\n"), Boolean(r.isError)] as const; };
  assert.match((await say({}))[0], /being made to watch/);
  const n = await w.now(), total = Math.round(n.film.totalS * HZ);
  await w.run(w.sent[0], { hz: HZ, said: Array(total).fill(-20), all: Array(total).fill(-20), ends: [], cuts: [] });
  const [got] = await say({});
  assert.match(got, /from 0:00 to .*as it will come out\.\nShot 1, 0:00 to/);
  assert.match(got, /standing still/);
  assert.match(got, /\[image\]$/);
  await say({ shot: 2, close: true });
  assert.ok(asked.every((x) => x.key.includes("/checks/")) && asked[1].from > 0 && asked[1].long <= 5);
  assert.deepEqual([(await say({ shot: 99 }))[1], (await say({ from: "soon" }))[1], (await box("u2").call("watch_film", { film_id: w.id })).isError], [true, true, true]);
});

test("ACCEPTANCE: a chat changes a shot and sees that one shot finished, with nothing else made; changed back, it is there at once", async () => {
  const w = await world(), asked: Array<{ key: string; long: number }> = [], put: string[] = [], media = { put: async (k: string, v: string) => { put.push(k); told = JSON.parse(v); }, get: async () => null, delete: async () => undefined } as never;
  let told: { format?: string; fetchUnderMb?: number; cuts?: unknown[] } = {};
  const done = () => { const before = w.sent.length; return async (m: unknown) => { await w.send(m as never); w.raw.prepare("UPDATE film_looks SET state = 'ready' WHERE state = 'making'").run(); void before; }; };
  const box = (u: string, send: unknown = done()) => connectServer(w.db, u, "g1", "https://x.test", null, media, undefined, send as never, async (_id, key, x) => { asked.push({ key, long: x.long }); return { jpg: new Uint8Array([255, 216]), moves: Array(60).fill(0.1) }; });
  const say = async (a: object, b = box("u1")) => { const r = await b.call("watch_shot", { film_id: w.id, ...a }); return [r.content.map((c) => ("text" in c ? c.text : `[${c.type}]`)).join("\n"), Boolean(r.isError)] as const; };
  const n0 = w.sent.length, [got, bad] = await say({ shot: 1 });
  assert.equal(bad, false, got);
  assert.match(got, /^Shot 1 of .*as it comes out: [\d.]+ seconds.*The times are into the shot\.\nThe picture is standing still[\s\S]*\[image\]$/);
  assert.deepEqual([w.sent.length - n0, (w.sent.at(-1) as { type: string }).type, told.cuts?.length, told.format], [1, "film-look", 1, "mp4_360"]);
  assert.ok(Number(told.fetchUnderMb) > 0, "a long video is read where it is");
  assert.match(asked[0].key, /\/looks\/[0-9a-f]{32}\.mp4$/);
  await say({ shot: 1 });
  assert.equal(w.sent.length - n0, 1, "made once for what it is made from");
  w.raw.prepare("UPDATE film_looks SET state = 'making'").run();
  await say({ shot: 2 });
  assert.equal(w.sent.length - n0, 2, "another shot is another copy, whatever else is being made");
  w.raw.prepare("UPDATE film_looks SET state = 'failed'").run();
  const [, failed] = await say({ shot: 1 }, box("u1", async (m: unknown) => { await w.send(m as never); w.raw.prepare("UPDATE film_looks SET state = 'failed' WHERE state = 'making'").run(); }));
  assert.equal(failed, true, "one that couldn't be made is said, and no picture of something else");
  assert.deepEqual([(await say({ shot: 99 }))[1], (await say({ shot: 1 }, box("u2")))[1]], [true, true]);
});

test("the export page: a button, how far it has got, what is wrong by its shot, and that the film has changed since", async () => {
  const page = (check: Partial<CheckSeen> | null, checkMany = false): string => renderFilmExport({ projectId: "p1", title: "T", length: "1:00", checks: [], files: [], zipName: "t.zip", check: check as CheckSeen | null, checkMany });
  assert.match(page(null), /action="\/p\/p1\/film\/check"[\s\S]*>Check it</);
  assert.match(page({ state: "making", pct: 41.6, same: true, wrong: null }), /Making the small copy, 42%/);
  const wrong = [{ ref: "s1:0", startS: 0, kind: "quiet" as const, text: "Nothing <b>", n: 3 }], one = page({ state: "ready", same: true, wrong });
  assert.match(one, /href="\/p\/p1\/film\/shot\?at=s1%3A0"[\s\S]*Shot 3[\s\S]*Nothing &lt;b&gt;/);
  assert.ok(!one.includes("Check it again"), "it is of the film as it is");
  assert.ok(page({ state: "ready", same: true, wrong: [] }).includes(CHECK_GOOD));
  const old = page({ state: "ready", same: false, wrong });
  assert.ok(old.includes(CHECK_OLD) && old.includes("Check it again"));
  assert.match(page({ state: "failed", same: true, error: "It <fell>", wrong: null }), /It didn’t finish: It &lt;fell&gt;[\s\S]*Check it again/);
  assert.match(page(null, true), /as many as can be made in a day/);
  const w = await world();
  assert.equal(checkSeen(await w.now(), { heard: null, key: "k" } as Parameters<typeof checkSeen>[1], 1).heard, null, "not measured is not the same as nothing wrong");
});

test("the machine's ear: a tone is as loud as it is, silence is nothing, and a clip is heard past where it stops", { skip: spawnSync("ffmpeg", ["-version"]).status !== 0 }, async () => {
  const { endIn, heardIn, startIn, NOTHING_DB } = await import("../container/heard.mjs" as string) as { endIn: (f: string, a: number, b: number) => Promise<Heard["ends"][number]>; heardIn: (f: string) => Promise<number[]>; startIn: (f: string, a: number, b: number) => Promise<Heard["ends"][number]>; NOTHING_DB: number };
  const file = `/tmp/heard-${process.pid}.wav`;
  /* Two seconds of a tone, one of nothing. */
  assert.equal(spawnSync("ffmpeg", ["-nostdin", "-y", "-v", "error", "-f", "lavfi", "-i", "aevalsrc='0.1*sin(2*PI*440*t)*lt(t,2)':s=48000:d=3", file]).status, 0);
  const all = await heardIn(file);
  assert.equal(all.length, 60);
  assert.deepEqual([all[10], all[50]], [-23, NOTHING_DB]);
  assert.deepEqual(await endIn(file, 0.5, 1.5), { loud: -23, before: -23, after: -23 });
  assert.equal((await endIn(file, 0.5, 2)).after, NOTHING_DB);
  /* A start in the middle of a sound has it either side; one at the very top of a file has nothing before it. */
  assert.deepEqual(await startIn(file, 0.5, 1.5), { loud: -23, before: -23, after: -23 });
  assert.deepEqual(await startIn(file, 0, 1.5), { loud: -23, before: NOTHING_DB, after: -23 });
  /* A browser's own recording, which can't be sought in: the same answers. */
  const webm = file.replace("wav", "webm");
  if (spawnSync("ffmpeg", ["-nostdin", "-y", "-v", "error", "-f", "lavfi", "-i", "aevalsrc='0.1*sin(2*PI*440*t)*gt(t,1)*lt(t,2)':s=48000:d=3", "-c:a", "libopus", "-f", "webm", "-live", "1", webm]).status === 0) {
    const s = await startIn(webm, 1.1, 1.9), q = await startIn(webm, 0.95, 1.9);
    assert.ok(Math.abs(s.before + 23) <= 5 && Math.abs(s.after + 23) <= 2, JSON.stringify(s));
    assert.ok(q.before < -50, JSON.stringify(q));
  }
  await assert.rejects(heardIn("/tmp/nothing-here.wav"));
});

test("ACCEPTANCE: a voice that comes in much louder or quieter than the one before it is said, by its shot", () => {
  const two = [shot(0, him()), shot(1, him({ src: "/media/other.mp4" }))];
  assert.deepEqual(kinds(two, film([-20, -30], [-20, -30])), ["s1:1 jump"]);
  assert.match(heardFindings(two, film([-20, -30], [-20, -30]))[0].text, /at 0:05 is much quieter than the one before it\.$/);
  assert.match(heardFindings(two, film([-30, -20], [-30, -20]))[0].text, /much louder/);
  assert.deepEqual(kinds(two, film([-20, -26], [-20, -26])), [], "a little is what people sound like");
  const apart = [shot(0, him()), shot(1), shot(2, him({ src: "/media/other.mp4" }))];
  assert.deepEqual(kinds(apart, film([-20, -90, -30], [-20, -25, -30])), [], "with something between them nobody hears the step");
});

test("a picture that stops under something that should be moving is said, with where and for how long; one stopped on purpose is not", () => {
  const clip = (view?: object) => ({ clip: { src: "/media/a.mp4", fromS: 0, sound: false, ...(view ? { view } : {}) } }) as Partial<PlayShot>;
  const shots = [shot(0), { ...shot(1), ...clip() }, { ...shot(2), ...clip({ drain: 0.1 }) }, { ...shot(3), ...clip() }] as PlayShot[], [, one, held, next] = shots as [PlayShot, PlayShot, PlayShot, PlayShot];
  const of = (...stood: number[][]) => stoodFindings(shots, stood, new Map([["s1:1", "He walked in."]]));
  const f = of([one.startS + 1, one.startS + 3.5]);
  assert.equal(f.length, 1);
  assert.equal(f[0]!.ref, "s1:1");
  assert.match(f[0]!.text, /^The picture stops for 2\.5 seconds from 0:\d\d, under “He walked in\.”, while the sound goes on\. Use a part of the clip where something moves\.$/);
  assert.deepEqual(of([held.startS, held.startS + held.dur]), [], "a freeze is meant to stop");
  assert.deepEqual(of([shots[0]!.startS, shots[0]!.startS + 3]), [], "nothing that moves is on the first");
  assert.deepEqual(of([one.startS + 1, one.startS + 2]), [], "a second of it is not");
  assert.match(of([one.startS + 1, next.startS + next.dur])[0]!.text, /and what comes after it/);
  assert.equal(stoodFindings([{ ...one, clip: undefined, montage: { cuts: [{ image: "/media/a.jpg" }, { image: "/media/b.mp4", video: true }] } } as never], [[one.startS, one.startS + one.dur / 2]]).length, 0, "a photo among clips stands still");
  assert.deepEqual(heardOf({ hz: 20, said: [-20], all: [-20], ends: [], stood: [[1, 3], [1], "x"] })!.stood, [[1, 3]]);
});
