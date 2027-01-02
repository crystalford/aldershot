/**
 * FILMS OF ANY LENGTH (decision 163).
 *
 * Acceptance in the person's terms: a film of two hours, or five, exports. If
 * a machine is restarted I don't start again. If I change one section, only
 * that one is made again. If one can't be made I'm told which and why, and what
 * was made is kept. And I can export or check one section by itself.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
// @ts-expect-error The encoder's own file, plain JavaScript.
import { depthOf } from "../container/sum.mjs";
// @ts-expect-error The encoder's own file, plain JavaScript.
import { musicCurve } from "../container/mix.mjs";
// @ts-expect-error The same.
import { AGAIN, QUIET_S, SLICE, slices } from "../container/parts.mjs";
import { askCheck, latestCheck, runFilmCheck, sectionChecks, type CheckAsk } from "../src/film-check.ts";
import { isLong, letGoParts, LOOK_EVERY_S, PART_KEPT_MS, PART_TRIES, PARTS_AT_ONCE, QUIET_MS, runFilmPart, TURN_MS, type LongAsk, type PartAsk } from "../src/film-long.ts";
import { filmParts, joinPlan, LONG_S, partName, partPlan, PART_MOST_S, PART_V, pictureAt, picturesIn, planOf, withPictures } from "../src/film-parts.ts";
import { filmRenderPlan, latestFilmRender, runFilmRender, SECTION_KIND, sectionRenders, type FilmCut, type FilmRenderPlan } from "../src/film-render.ts";
import { shotsNow } from "../src/film-player.ts";
import { addFilmRule, createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { beatJob, createJob, reapStaleJobs } from "../src/jobs.ts";
import { createRender } from "../src/render-job.ts";
import { CHECK_SHOWN, renderFilmExport, type CheckSeen } from "../src/ui/pages/film-export.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const shotsOf = (...of: Array<[string, number[]]>) => of.flatMap(([section, durs]) => durs.map((dur) => ({ section, sceneTitle: section.toUpperCase(), dur })));

test("ACCEPTANCE: a part is a section; one too long is cut into several about as long as each other, at its own cuts; a scene is never cut; the credits go with the last", () => {
  const p = filmParts(shotsOf(["a", [40, 35]], ["b", Array(50).fill(8)], ["", [5]]));
  assert.deepEqual(p.slice(0, 1), [{ from: 0, till: 2, section: "a", title: "A", secs: 75 }]);
  const b = p.slice(1);
  assert.equal(b.length, 5, "four hundred seconds and its credits");
  assert.ok(b.every((x) => x.section === "b" && x.secs <= PART_MOST_S * 1.15 && x.secs > PART_MOST_S * 0.3), JSON.stringify(b.map((x) => x.secs)));
  assert.deepEqual(b.map((x) => x.of), [1, 2, 3, 4, 5].map((k) => [k, 5]));
  assert.deepEqual(p.map((x) => x.from).slice(1), p.map((x) => x.till).slice(0, -1), "end to end, nothing left out");
  assert.equal(p.at(-1)!.till, 53);
  assert.equal(filmParts([{ section: "s", sceneTitle: "S", dur: 900, scene: {} }, { section: "s", sceneTitle: "S", dur: 900, scene: {} }]).length, 1);
  assert.equal(filmParts(shotsOf(["one", [5000]])).length, 1, "one shot can't be cut");
  assert.ok(isLong(LONG_S + 1) && !isLong(LONG_S));
});

test("ACCEPTANCE: a shot made shorter, one put in or one taken out changes the part it is in, and the section is cut at the same shots as before", () => {
  const shots = Array.from({ length: 60 }, (_, k) => ({ section: "s", sceneTitle: "S", dur: 5 + (k % 4), what: `shot ${k}`, sound: { text: `line ${k}` } })), ends = (x: typeof shots) => filmParts(x).map((p) => x[p.from].what), was = ends(shots);
  assert.ok(was.length >= 5, String(was));
  for (const k of [3, 17, 33, 50]) for (const now of [shots.map((s, n) => (n === k ? { ...s, dur: s.dur - 1 } : s)), shots.filter((_, n) => n !== k), [...shots.slice(0, k), { ...shots[0], what: "new", sound: { text: "new" } }, ...shots.slice(k)]]) {
    const same = ends(now).filter((w) => was.includes(w)).length;
    assert.ok(same >= was.length - 1, `${k}: ${was} became ${ends(now)}`);
  }
});

/** A plan of six cuts of ten seconds in two sections, with everything that is said in the film's own time. */
const cut = (k: number, o: Partial<FilmCut> = {}): FilmCut => ({ svg: `<svg id="${k}"/>`, start_s: 0, end_s: 10, ...o });
const whole = (): FilmRenderPlan => ({
  cuts: [cut(0, { clipKey: "u/a.mp4" }), cut(1, { push: {} as never }), cut(2, { clipKey: "u/c.mp4" }), cut(3, { clipKey: "u/d.mp4" }), cut(4, { marks: [] as never }), cut(5, { clipKey: "u/f.mp4", clip: { over: "", from: 0, sound: true, view: { box: [0, 0, 1, 1], push: 0 } } })],
  format: "mp4_1080", aspect: "16:9", durationS: 60, enhance: true, loop: { hold: 1, turn: 1 },
  captions: [{ start_ms: 1000, end_ms: 2000, text: "one" }, { start_ms: 41_000, end_ms: 42_000, text: "two" }], captionStyle: "Film",
  carries: [{ cut: 3, from: 4, at: 29, dur: 1, fade: "in" }, { cut: 2, from: 20, at: 30, dur: 1, fade: "out" }, { cut: 4, from: 1, at: 50, dur: 1, fade: "out" }],
  beeps: { times: [5, 45], hz: 1000, len: 0.1, level: 0.2, end: 60 }, steady: [[25, 35]], push: "push()", pushFps: 30, reelView: "view()", markSvg: "mark()", markFont: "F",
  scores: [{ at: 0, score: { dur: 30 } as never }, { at: 30, score: { dur: 30 } as never }], scoreEngine: "play()",
  music: { key: "u/m.mp3", spans: [{ start: 0, end: 25, level: 1 }, { start: 25, end: 60, level: 0.2 }], ramp: 0.5, end: 60, out: 2 },
  house: { finish: "<svg/>", grade: "eq", shadows: { u: 1, v: 1, below: 2 }, css: "", grain: 1, chapters: [{ start: 0, svg: "A" }, { start: 30, svg: "B" }], chapterS: 3, fadeS: 0.4, whooshes: [29.6], whooshS: 0.7, bed: { level: 0.05, end: 60, silent: [[28, 33]] } },
} as unknown as FilmRenderPlan);

test("ACCEPTANCE: part of a film is a film of its own: everything counted from where it starts, and nothing of the rest of it", () => {
  const p = whole(), b = planOf(p, 3, 6);
  assert.equal(b.durationS, 30);
  assert.deepEqual(b.captions, [{ start_ms: 11_000, end_ms: 12_000, text: "two" }]);
  /* A clip heard across the edge: the shot it is on is in the other part, so its file is named. */
  assert.deepEqual(b.carries, [{ cut: -1, from: 20, at: 0, dur: 1, fade: "out", key: "u/c.mp4" }, { cut: 1, from: 1, at: 20, dur: 1, fade: "out" }]);
  assert.deepEqual(planOf(p, 0, 3).carries, [{ cut: 3, from: 4, at: 29, dur: 1, fade: "in", key: "u/d.mp4" }]);
  assert.deepEqual([b.beeps!.times, b.beeps!.end, b.steady, b.scores!.map((s) => s.at)], [[15], 30, [[0, 5]], [0]]);
  assert.deepEqual([b.music!.spans, b.music!.end, b.music!.from], [[{ start: 0, end: 30, level: 0.2 }], 30, 30], "the track goes on from where the film had it");
  assert.deepEqual([b.house!.chapters, b.house!.whooshes, b.house!.bed], [[{ start: 0, svg: "B" }], [], { level: 0.05, end: 30, silent: [[0, 3]] }]);
  assert.deepEqual([b.push, b.markSvg, b.reelView, planOf(p, 0, 3).push, planOf(p, 0, 3).markSvg], [undefined, "mark()", "view()", "push()", undefined], "what draws a thing goes with the parts that have it");
  assert.deepEqual([b.loop, planOf(p, 0, 6).loop], [undefined, { hold: 1, turn: 1 }]);
  assert.deepEqual(planOf(p, 0, 6), p, "all of it is all of it");
  /* What is seen, and what is heard over it: between them, everything, and nothing twice. */
  const seen = partPlan(p, { from: 3, till: 6 }), heard = joinPlan(p, 0, 6);
  assert.deepEqual([seen.part, "enhance" in seen, seen.music, seen.scores, seen.beeps, seen.steady, seen.house!.bed, seen.house!.whooshes], [true, false, undefined, undefined, undefined, undefined, null, []]);
  assert.ok(seen.captions && seen.carries && seen.house!.chapters.length);
  assert.deepEqual([(heard as { cuts?: unknown }).cuts, heard.captions, heard.carries, heard.push, heard.house!.chapters], [undefined, undefined, undefined, undefined, []]);
  assert.ok(heard.enhance && heard.music && heard.scores && heard.beeps && heard.steady && heard.loop && heard.house!.bed && heard.house!.whooshes.length);
});

test("ACCEPTANCE: a part is the same part wherever in the film it is and whatever happens to the others, and another one when anything in it changes", async () => {
  const p = whole(), name = (q: FilmRenderPlan, from: number, till: number) => partName(partPlan(q, { from, till })), b = await name(p, 3, 6);
  /* A shot put in the first section: this one is now the fourth to the seventh, ten seconds later. */
  const at = (t: number) => (t >= 30 ? t + 10 : t), q = whole();
  q.cuts.splice(1, 0, cut(9)); q.durationS = 70;
  q.captions = q.captions!.map((c) => ({ ...c, start_ms: at(c.start_ms / 1000) * 1000, end_ms: at(c.end_ms / 1000) * 1000 }));
  q.carries = q.carries!.map((c) => ({ ...c, cut: c.cut + 1, at: c.at === 29 ? 39 : at(c.at) }));
  q.house = { ...q.house!, chapters: q.house!.chapters.map((c) => ({ ...c, start: at(c.start) })) };
  assert.equal(await name(q, 4, 7), b);
  /* Slowed clips come out smooth now (decision 236): one in a part makes it a new one, whoever made the old. */
  const slow = whole(), was = async (x: FilmRenderPlan): Promise<string> => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([PART_V, partPlan(x, { from: 3, till: 6 })]))))].slice(0, 16).map((n) => n.toString(16).padStart(2, "0")).join("");
  assert.equal(await was(p), b, "one with nothing slowed in it keeps the file it has");
  slow.cuts[4] = { ...slow.cuts[4], clip: { over: "", from: 0, sound: false, view: { rate: 0.5 } } } as never;
  assert.notEqual(await was(slow), await name(slow, 3, 6));
  assert.notEqual(await name(q, 0, 4), await name(p, 0, 3));
  for (const change of [(x: FilmRenderPlan) => { x.cuts[4].end_s = 11; }, (x: FilmRenderPlan) => { x.captions![1].text = "three"; }, (x: FilmRenderPlan) => { x.house!.grain = 2; }, (x: FilmRenderPlan) => { x.cuts[3].clipKey = "u/z.mp4"; }]) { const x = whole(); change(x); assert.notEqual(await name(x, 3, 6), b); }
  /* The music is over all of it and in none of it. */
  const m = whole(); m.music = undefined; m.scores = undefined; m.house!.bed = null;
  assert.equal(await name(m, 3, 6), b);
});

test("a picture is kept in a plan by its place, and put in when the part is made", () => {
  const plan = filmRenderPlan([{ section: "s", sceneTitle: "S", sceneN: 1, shot: 1, shots: 1, startS: 0, dur: 5, look: "picture", image: "/media/u/x/a b.png", what: "x", label: "", drawing: null, made: null, camera: null, find: null, tin: "cut", credit: null, by: null, captions: false, kinetic: false, faint: false, sound: { mode: "silence", says: "", text: "", take: null } } as never], { "/media/u/x/a b.png": pictureAt("/media/u/x/a b.png") });
  const text = JSON.stringify(plan);
  assert.deepEqual(picturesIn(text), ["/media/u/x/a b.png"]);
  const done = withPictures(text, new Map([["/media/u/x/a b.png", "data:image/png;base64,AAAA"]]));
  assert.ok(done.includes('href=\\"data:image/png;base64,AAAA\\"') && !done.includes("aldershot-picture:"));
  assert.doesNotThrow(() => JSON.parse(done));
});

test("ACCEPTANCE: a film's music may change level as many times as it has shots: ffmpeg gives up on sums a hundred deep", () => {
  const spans = Array.from({ length: 600 }, (_, k) => ({ start: k, end: k + 1, level: k % 2 ? 0.2 : 1 })), c = musicCurve({ spans, ramp: 0.5, end: 600, out: 2 }) as string;
  assert.ok(depthOf(c) < 30, `${depthOf(c)} deep`);
  /* And it says what it said: worked out here as ffmpeg does. */
  const level = (t: number): number => new Function("t", "gte", "lt", "min", "max", `return ${musicCurve({ spans: [{ start: 0, end: 10, level: 1 }, { start: 10, end: 20, level: 0.2 }, { start: 20, end: 25, level: 0, dead: true }], ramp: 0.5, end: 30, out: 2 })}`)(t, (a: number, b: number) => Number(a >= b), (a: number, b: number) => Number(a < b), Math.min, Math.max) as number;
  assert.deepEqual([0, 0.25, 5, 10, 10.25, 15, 20.5, 26].map((t) => Math.round(level(t) * 100) / 100), [0, 0.5, 1, 1, 0.6, 0.2, 0, 0]);
});

// ── the machines, stood in for ─────────────────────────────────────────

const V = "https://www.youtube.com/watch?v=vote0000000";
const HOLD = (k: number, secs: number) => `[title: Card number ${k} | ${secs} seconds]`;
/** A film of three sections of a minute and a half, all of it title cards: one part each, and the last, with a long card at its end, in two. */
const script = (last = "end") => ["One", "Two", "Three"].map((t, k) => `# ${t}\n\n${Array.from({ length: 18 }, (_, j) => HOLD(k * 100 + j, 5)).join("\n\n")}`).join("\n\n") + `\n\n[title: ${last} | 31 seconds]`;

interface Machine { name: string; plan: Record<string, unknown> & { join?: { parts: Array<{ url: string; sound: string; secs: number; pictures: number }> }; cuts: unknown[] }; polls: number; taken: Set<number> }
async function film(text = script()) {
  const raw = new DatabaseSync(":memory:");
  await realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF; INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@b.c', 0)");
  const db = fakeD1(raw) as unknown as D1Database, files = new Map<string, { body: unknown; size: number }>(), ups = new Map<string, Map<number, { size: number; etag: string }>>(), sent: Array<{ m: { type: string } & Record<string, unknown>; delay: number }> = [], machines = new Map<string, Machine>(), made: string[] = [];
  const size = async (v: unknown): Promise<number> => (typeof v === "string" ? v.length : v instanceof ArrayBuffer ? v.byteLength : (await new Response(v as ReadableStream).arrayBuffer()).byteLength);
  const upload = (key: string, id: string) => ({ uploadId: id, uploadPart: async (n: number, v: unknown) => { const s = await size(v), p = { size: s, etag: `${id}-${n}`, partNumber: n }; ups.get(id)!.set(n, p); return p; }, complete: async (parts: Array<{ partNumber: number; etag: string }>) => { const up = ups.get(id)!; assert.deepEqual(parts.map((p) => p.partNumber), Array.from({ length: up.size }, (_, k) => k + 1), "every slice, in order"); for (const p of parts) assert.equal(p.etag, up.get(p.partNumber)!.etag); const all = [...up.values()].reduce((a, x) => a + x.size, 0); files.set(key, { body: "film", size: all }); ups.delete(id); return { size: all }; }, abort: async () => { ups.delete(id); } });
  const MEDIA = {
    put: async (k: string, v: unknown) => { const s = await size(v); files.set(k, { body: v, size: s }); return { size: s }; }, head: async (k: string) => files.get(k) ?? null, delete: async (k: string) => { files.delete(k); },
    get: async (k: string) => { const f = files.get(k); return f ? { text: async () => String(f.body), json: async () => JSON.parse(String(f.body)) } : null; },
    createMultipartUpload: async (k: string) => { const id = `up${ups.size + 1}-${k}`; ups.set(id, new Map()); return upload(k, id); }, resumeMultipartUpload: (k: string, id: string) => upload(k, id),
  };
  const f = { forgot: [] as string[] };
  /** What the test wants to go wrong. `slicesOf`: how many slices the finished film comes in. */
  const wrong = { part: (_t: string): string | null => null, restartJoin: 0, slicesOf: 3, dropSlice: 0, partPolls: 1, /** What asking after the joining comes back as, this many times. */ joinSays: [] as Array<number | "drop"> };
  const answer = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });
  const RENDER = { idFromName: (n: string) => n, get: (name: string) => ({ sleepNow: async () => undefined, fetch: async (u: string, init?: RequestInit) => {
    const url = new URL(u), id = url.searchParams.get("id") ?? "", at = machines.get(id);
    if (url.pathname === "/render") { const plan = JSON.parse(String(init!.body)) as Machine["plan"], key = `r${machines.size + 1}`; machines.set(key, { name, plan, polls: 0, taken: new Set() }); made.push(plan.join ? "join" : JSON.stringify(plan.cuts).match(/Card number \d+/)![0]); return answer({ id: key }); }
    if (!at) return answer({ error: "no such render" }, 404);
    if (url.pathname === "/render/status") {
      at.polls++;
      if (at.plan.join) {
        const says = wrong.joinSays.shift();
        if (says === "drop") throw new Error("Network connection lost.");
        if (says) return new Response("Container suddenly disconnected, try again", { status: says });
        if (wrong.restartJoin > 0 && at.polls > 1) { wrong.restartJoin--; machines.delete(id); return answer({}, 404); }
        const of = wrong.slicesOf, ready = at.polls >= 3, there = Array.from({ length: of }, (_, k) => k + 1).filter((k) => !at.taken.has(k) && (ready || (k > 1 && k <= at.polls)));
        return answer({ stage: "joining", pct: ready ? 100 : 50, error: null, ready, slices: there, heard: { hz: 20, said: [1], all: [1], ends: [] }, ...(ready ? { of, secs: at.plan.join.parts.reduce((a, p) => a + p.secs, 0), loudness: '{"input_i":"-14.0","input_tp":"-1.2"}' } : {}) });
      }
      const why = wrong.part(JSON.stringify(at.plan.cuts));
      if (why === "restart") { machines.delete(id); return answer({}, 404); }
      if (why) return answer({ stage: "failed", pct: 0, error: why, ready: false });
      return answer({ stage: "cutting", pct: at.polls > wrong.partPolls ? 100 : 40, error: null, ready: at.polls > wrong.partPolls, ...(at.polls > wrong.partPolls ? { part: { pictures: at.plan.cuts.length * 600 }, heard: { ends: [{ cut: 0, loud: 1, before: 1, after: 1 }], starts: [{ cut: 1, loud: 1, before: 1, after: 1 }], cuts: [3], filmed: [[0, 3, 0.5, 90, 40]], stood: [[1, 3]] } } : {}) });
    }
    if (url.pathname === "/render/slice") { const n = Number(url.searchParams.get("n")); if (url.searchParams.get("took")) { at.taken.add(n); if (url.searchParams.get("done")) f.forgot.push(id); return answer({}); } if (wrong.dropSlice > 0) { wrong.dropSlice--; throw new Error("the line dropped"); } return new Response("x".repeat(n === wrong.slicesOf ? 5 : 10), { headers: { "content-length": String(n === wrong.slicesOf ? 5 : 10) } }); }
    return new Response("12345678", { headers: { "content-length": "8" } });
  } }) };
  const env = { DB: db, MEDIA, RENDER, MEDIA_PUBLIC_BASE: "http://media" } as never;
  const plan = await getFilmPlan(db, "p").catch(() => null) ?? null, id = await createFilmFromScript(db, "u1", { title: "T", script: text, asIs: true } as never).then((x) => (typeof x === "string" ? x : (x as { id: string }).id));
  void plan;
  const ask = async (kind = "film", section: string | null = null) => {
    const r = await createRender(db, { user_id: "u1", project_id: id, format: "mp4_1080", aspect: "16:9", kind });
    if (section) raw.prepare("UPDATE renders SET section = ? WHERE id = ?").run(section, r.id);
    const j = await createJob(db, { user_id: "u1", type: "render", ref_id: r.id });
    sent.push({ m: { type: "film-render", jobId: j.id, userId: "u1", projectId: id, renderId: r.id }, delay: 0 });
    return { render: r.id, job: j.id };
  };
  /** The queue, one job after another, as far as it goes or for so many of them. */
  const run = async (most = 400) => {
    const was = globalThis.setTimeout, F = (globalThis as { FixedLengthStream?: unknown }).FixedLengthStream;
    globalThis.setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => was(f, (ms ?? 0) > 50 && (ms ?? 0) < 59_000 ? 0 : ms, ...(a as []))) as never;
    (globalThis as { FixedLengthStream?: unknown }).FixedLengthStream = class { readable: ReadableStream; writable: WritableStream; constructor(_n: number) { const t = new TransformStream(); this.readable = t.readable; this.writable = t.writable; } };
    try {
      for (let k = 0; k < most && sent.length; k++) {
        /* What is due now goes before what is to look in later. */
        const due = sent.findIndex((x) => !x.delay), { m } = sent.splice(due < 0 ? 0 : due, 1)[0], put = (x: unknown, delay = 0) => { sent.push({ m: x as never, delay }); return Promise.resolve(); };
        if (m.type === "film-part") { const on = await runFilmPart(env, m as unknown as PartAsk); if (on) await put({ ...m, ...on }); continue; }
        const on = m.type === "film-check" ? await runFilmCheck(env, m as unknown as CheckAsk, (p) => put(p)) : await runFilmRender(env, m as never, (p) => put(p));
        if (on && "look" in on) await put({ ...m, look: on.look, since: on.since }, (on.look as LongAsk).joining ? 0 : LOOK_EVERY_S); else if (on) await put({ ...m, ...on });
      }
    } finally { globalThis.setTimeout = was; (globalThis as { FixedLengthStream?: unknown }).FixedLengthStream = F; }
  };
  return { raw, db, env, files, ups, sent, machines, made, wrong, id, ask, run, forgot: f.forgot, parts: () => raw.prepare("SELECT title, state, tries, error FROM film_parts ORDER BY rowid").all() as Array<{ title: string; state: string; tries: number; error: string | null }> };
}

test("ACCEPTANCE: a film too long for one go is made in parts, each kept, joined once every one is there, and put away a slice at a time", async () => {
  const f = await film(), { render } = await f.ask();
  await f.run();
  const r = (await latestFilmRender(f.db, f.id))!;
  assert.deepEqual([r.id, r.state, r.error, r.lufs, r.bytes], [render, "ready", null, -14, 25]);
  assert.equal(r.durationS, Math.round(shotsNow(await filmNow(f.db, f.id, (await getFilmPlan(f.db, f.id))!)).reduce((n, s) => n + s.dur, 0)));
  assert.deepEqual(f.made.at(-1), "join");
  assert.equal(f.made.length, 5, "three sections, the last in two, and the joining");
  assert.ok(f.parts().every((p) => p.state === "ready" && p.tries === 1));
  const join = [...f.machines.values()].find((m) => m.plan.join)!, all = join.plan.join!.parts;
  assert.ok(all.every((p) => p.url.startsWith("http://media/media/u/u1/films/") && p.sound.endsWith(".flac") && p.pictures > 0));
  assert.deepEqual([join.plan.enhance, (join.plan as { captions?: unknown }).captions], [true, undefined], "cleaned up once, over all of it; what is on the picture is on it");
  assert.equal(join.taken.size, 3, "the machine was told each slice is away");
  assert.equal(f.forgot.length, 1, "and to forget it, once all of it was known to be");
  assert.ok(f.files.has(`u/u1/renders/${render}.mp4`) && !f.ups.size && ![...f.files.keys()].some((k) => /making-|\/parts\/[^/]+\.json$/.test(k)), "what it was made from is let go");
  /* The machines are few, and kept from one part to the next. */
  assert.ok(new Set([...f.machines.values()].filter((m) => !m.plan.join).map((m) => m.name)).size <= PARTS_AT_ONCE);
});

test("ACCEPTANCE: exported again with nothing changed only the joining is done; with one section changed, only that one is made", async () => {
  const f = await film();
  await f.ask(); await f.run();
  f.made.length = 0;
  await f.ask(); await f.run();
  assert.deepEqual(f.made, ["join"]);
  const now = await filmNow(f.db, f.id, (await getFilmPlan(f.db, f.id))!), two = now.film.sections[1];
  f.made.length = 0;
  await addFilmRule(f.db, f.id, { kind: "shot", section: two.id, block: 3, secs: 6, text: "Shorter." } as never, 1);
  await f.ask(); await f.run();
  assert.deepEqual(f.made, ["Card number 100", "join"]);
  assert.equal((await latestFilmRender(f.db, f.id))!.state, "ready");
});

test("ACCEPTANCE: a machine restarted partway costs that part another go and nothing else; joining restarted starts only the joining again", async () => {
  const f = await film();
  /* Lost four times: three in one go, which begins it again itself, and once in the next. */
  let left = 4;
  f.wrong.part = (t) => (t.includes("Card number 105") && left-- > 0 ? "restart" : null);
  f.wrong.restartJoin = 1; f.wrong.dropSlice = 2;
  await f.ask(); await f.run();
  assert.equal((await latestFilmRender(f.db, f.id))!.state, "ready");
  assert.deepEqual(f.parts().map((p) => p.tries), [1, 2, 1, 1]);
  assert.equal(f.made.filter((m) => m === "join").length, 2);
  assert.equal(f.ups.size, 0, "the first go's slices aren't left lying in storage");
});

test("ACCEPTANCE: a line that drops while it is being joined is asked again, and the joining isn't begun again for it; one that never comes back says so and keeps the parts", async () => {
  const f = await film();
  f.wrong.joinSays = [500, "drop", 500];
  await f.ask(); await f.run();
  assert.equal((await latestFilmRender(f.db, f.id))!.state, "ready");
  assert.equal(f.made.filter((m) => m === "join").length, 1);
  const g = await film();
  g.wrong.joinSays = Array(60).fill(500);
  await g.ask(); await g.run();
  const r = (await latestFilmRender(g.db, g.id))!;
  assert.deepEqual([r.state, g.parts().every((p) => p.state === "ready")], ["failed", true]);
  assert.match(r.error!, /cut off over and over\. The parts are kept/);
});

test("ACCEPTANCE: a part that can't be made stops the export by name, with why, once it has been tried; the rest are finished and kept, and the next go makes only it", async () => {
  const f = await film();
  f.wrong.part = (t) => (t.includes("Card number 105") ? "Broken pipe at 0x7f" : null);
  await f.ask(); await f.run();
  const r = (await latestFilmRender(f.db, f.id))!;
  assert.equal(r.state, "failed");
  assert.match(r.error!, /^“Two” couldn’t be made: it stopped before it finished\. The other 3 parts that are made are kept, so pressing it again only makes what is left\.$/);
  assert.deepEqual(f.parts().map((p) => [p.state, p.tries]), [["ready", 1], ["failed", PART_TRIES], ["ready", 1], ["ready", 1]]);
  /* While others are still being made it isn't over: they are let finish. */
  const g = await film();
  await g.ask(); await g.run(1);
  g.raw.prepare("UPDATE film_parts SET state = 'failed', tries = 3, error = 'x' WHERE title = 'Two'").run();
  const look = g.sent.findIndex((x) => x.m.type === "film-render");
  g.sent.unshift(...g.sent.splice(look, 1).map((x) => ({ ...x, delay: 0 })));
  await g.run(1);
  assert.equal((await latestFilmRender(g.db, g.id))!.state, "running");
  await g.run();
  assert.match((await latestFilmRender(g.db, g.id))!.error!, /The other 3 parts/);
  f.wrong.part = () => null; f.made.length = 0;
  await f.ask(); await f.run();
  assert.deepEqual([f.made, (await latestFilmRender(f.db, f.id))!.state], [["Card number 100", "join"], "ready"]);
});

test("ACCEPTANCE: a part whose job was lost is given to another machine, one waiting its turn isn't, and the first one back late changes nothing", async () => {
  const f = await film();
  await f.ask(); await f.run(1);
  const lost = f.sent.filter((x) => x.m.type === "film-part"), look = f.sent.find((x) => x.m.type === "film-render")!;
  assert.equal(lost.length, 4);
  f.sent.splice(0, f.sent.length, look);
  await f.run(1);
  assert.equal(f.sent.filter((x) => x.m.type === "film-part").length, 0, "behind other work for a while is not lost");
  f.raw.prepare("UPDATE film_parts SET asked_at = asked_at - ? WHERE title = 'One'").run(TURN_MS + 1);
  f.raw.prepare("UPDATE film_parts SET beat_at = ? WHERE title = 'Two'").run(Date.now() - QUIET_MS - 1);
  await f.run(1);
  assert.deepEqual(f.sent.filter((x) => x.m.type === "film-part").map((x) => (x.m as { go?: number }).go), [2, 2]);
  /* The one that was given up on turns up after all. */
  await runFilmPart(f.env, lost[0].m as unknown as PartAsk);
  assert.deepEqual([f.made.length, f.parts()[0].state], [0, "making"]);
  f.sent.push(...lost.slice(2));
  await f.run();
  assert.equal((await latestFilmRender(f.db, f.id))!.state, "ready");
});

test("ACCEPTANCE: stopped, nothing more of it is made, and what was made is there for the next go", async () => {
  const f = await film(), { render, job } = await f.ask();
  await f.run(2);
  f.raw.prepare("UPDATE renders SET state = 'failed', error = 'You stopped this.' WHERE id = ?").run(render);
  f.raw.prepare("UPDATE jobs SET state = 'failed' WHERE id = ?").run(job);
  f.made.length = 0;
  await f.run();
  assert.deepEqual([f.made, f.sent.length, (await latestFilmRender(f.db, f.id))!.error], [[], 0, "You stopped this."]);
  await f.ask(); await f.run();
  assert.deepEqual([f.made.length, (await latestFilmRender(f.db, f.id))!.state], [4, "ready"], "three parts and the joining");
});

test("ACCEPTANCE: one section exports by itself, is never taken for the film, and is used again when the film is made", async () => {
  const f = await film(), now = await filmNow(f.db, f.id, (await getFilmPlan(f.db, f.id))!), two = now.film.sections[1].id;
  await f.ask(SECTION_KIND, two); await f.run();
  assert.deepEqual(f.made, ["Card number 100", "join"]);
  const [r] = await sectionRenders(f.db, f.id);
  assert.deepEqual([r.section, r.state, r.durationS, await latestFilmRender(f.db, f.id)], [two, "ready", 90, null]);
  f.made.length = 0;
  await f.ask(); await f.run();
  assert.deepEqual(f.made.sort(), ["Card number 200", "Card number 216", "Card number 0", "join"].sort());
});

test("ACCEPTANCE: one section, or a long film, can be checked: a small copy, its cut-offs measured part by part and put back in the film's own count", async () => {
  const f = await film(), now = await filmNow(f.db, f.id, (await getFilmPlan(f.db, f.id))!), three = now.film.sections[2].id, send = async (m: CheckAsk) => { f.sent.push({ m: m as never, delay: 0 }); };
  await askCheck(f.db, "u1", f.id, now, send, Date.now(), three); await f.run();
  const [c] = await sectionChecks(f.db, f.id);
  assert.deepEqual([c.section, c.state, c.heard!.ends.map((e) => e.cut), await latestCheck(f.db, f.id)], [three, "ready", [0, 16], null]);
  assert.ok([...f.machines.values()].filter((m) => !m.plan.join).every((m) => m.plan.format === "mp4_360" && m.plan.hear === true));
  await askCheck(f.db, "u1", f.id, now, send); await f.run();
  const all = (await latestCheck(f.db, f.id))!;
  assert.deepEqual([all.state, all.heard!.ends.map((e) => e.cut)], ["ready", [0, 18, 36, 52]]);
  assert.deepEqual(all.heard!.starts!.map((e) => e.cut), [1, 19, 37, 53]);
  assert.deepEqual(all.heard!.cuts, [3, 90, 93, 180, 183, 260, 263], "and when the picture changes, each part's own start among them");
  assert.deepEqual(all.heard!.filmed!.map((x) => x.slice(0, 3)), [[0, 3, 0.5], [90, 93, 0.5], [180, 183, 0.5], [260, 263, 0.5]], "and how each stretch is filmed, where it is in the film");
  assert.deepEqual((all.heard as { stood?: number[][] }).stood, [[1, 3], [91, 93], [181, 183], [261, 263]], "and where the picture stops");
  assert.equal((await sectionChecks(f.db, f.id)).length, 1, "a check of all of it leaves the section's");
});

test("ACCEPTANCE: a film that takes over an hour isn't taken for one that died, with its page open or not", async () => {
  const f = await film(), { render, job } = await f.ask(), hour = 3_600_000, set = (t: number) => f.raw.prepare("UPDATE jobs SET created_at = ?, started_at = ?, state = 'running' WHERE id = ?").run(t, t, job);
  f.raw.prepare("UPDATE renders SET state = 'running', created_at = ? WHERE id = ?").run(Date.now() - 2 * hour, render);
  set(Date.now() - 2 * hour);
  await beatJob(f.db, job);
  await reapStaleJobs(f.db, "u1");
  assert.equal((await latestFilmRender(f.db, f.id))!.state, "running");
  assert.ok((await latestFilmRender(f.db, f.id))!.aliveAt! > Date.now() - 5000);
  /* And one nobody has heard from is. */
  f.raw.prepare("UPDATE jobs SET beat_at = ? WHERE id = ?").run(Date.now() - hour, job);
  await reapStaleJobs(f.db, "u1");
  assert.equal((await latestFilmRender(f.db, f.id))!.state, "failed");
});

test("parts nobody has used for three weeks are let go with their files, and no others", async () => {
  const f = await film();
  await f.ask(); await f.run();
  f.raw.prepare("UPDATE film_parts SET used_at = ? WHERE title = 'One'").run(Date.now() - PART_KEPT_MS - 1);
  const files = [...f.files.keys()].filter((k) => k.includes("/parts/")).length;
  assert.equal(await letGoParts(f.env), 1);
  assert.deepEqual([f.parts().map((p) => p.title), files - [...f.files.keys()].filter((k) => k.includes("/parts/")).length], [["Two", "Three", "Three"], 2]);
});

test("the finished film goes a slice at a time while it is still being written: never the end that may still change, and its first slice last", async () => {
  const { mkdtempSync, openSync, ftruncateSync, writeSync, closeSync, statSync } = await import("node:fs"), dir = mkdtempSync("/tmp/slices-"), path = `${dir}/out.mp4`, fd = openSync(path, "w"), s = slices(path);
  const grow = (n: number) => { ftruncateSync(fd, n); writeSync(fd, "end", n - 3); };
  assert.deepEqual([s.ready(), s.at(1)], [[], null]);
  grow(SLICE * 3.5);
  assert.deepEqual([s.ready(), s.at(1), s.at(3)], [[2], null, null], "the third may still be on its way to the disk");
  assert.deepEqual(s.at(2), { from: SLICE, size: SLICE });
  writeSync(fd, Buffer.alloc(1_000_000, 1), 0, 1_000_000, SLICE + 10);
  const held = statSync(path).blocks;
  s.took(2); s.took(2);
  assert.ok(statSync(path).blocks < held && statSync(path).size === SLICE * 3.5, "its disk is given back, and nothing else moves");
  s.end();
  assert.deepEqual([s.ready(), s.whole(), s.at(4)], [[1, 3, 4], 4, { from: SLICE * 3, size: SLICE / 2 }]);
  closeSync(fd);
});

test("the image has what the encoder reads, and the machines there are are enough for one film and other work", () => {
  const docker = readFileSync("container/Dockerfile", "utf8"), enc = readFileSync("container/render.mjs", "utf8");
  for (const [, file] of enc.matchAll(/from "\.\/([a-z]+\.mjs)"/g)) assert.ok(docker.includes(`COPY ${file} .`), file);
  const w = readFileSync("wrangler.jsonc", "utf8");
  assert.ok(Number(/"max_concurrency": (\d+),\n        "dead/.exec(w)![1]) >= PARTS_AT_ONCE + 3);
  assert.ok(Number(/"name": "aldershot-ffmpeg",[^{}]*?"max_instances": (\d+)/.exec(w)![1]) >= PARTS_AT_ONCE * 2);
  /* A deploy lets what has begun finish: on every kind of machine, for longer than a job may wait on one. */
  assert.deepEqual([...w.matchAll(/"rollout_active_grace_period": (\d+)/g)].map((m) => Number(m[1]) >= 900), [true, true, true, true]);
  void V;
});

test("ACCEPTANCE: everything the check found in a long film is on the page: what is wrong with the sound first, and what is over a dozen folded, never dropped", () => {
  const found = Array.from({ length: 250 }, (_, i) => ({ ref: `s:${i}`, startS: i, n: i + 1, kind: i % 5 === 4 ? "cut-off" as const : "edited" as const, text: `Thing ${i} here.` }));
  const page = (wrong: typeof found) => renderFilmExport({ projectId: "p", title: "F", length: "2:00:00", checks: [], files: [], zipName: "z", check: { state: "ready", pct: 100, same: true, wrong } as unknown as CheckSeen });
  const h = page(found), at = (i: number) => h.indexOf(`Thing ${i} here.`), fold = h.indexOf("<details><summary");
  assert.ok(found.every((_, i) => at(i) > 0), "none of them dropped");
  assert.match(h, new RegExp(`>${250 - CHECK_SHOWN} more</summary>`));
  assert.ok(at(4) < fold && at(0) > fold && at(249) < at(0), "the sound before the clips that were edited already");
  assert.ok(!page(found.slice(0, CHECK_SHOWN + 2)).includes("<details><summary"), "two more than a dozen aren't worth a press");
});

test("a section that goes quiet halfway through being joined is asked for again from there, and not waited on for ever", () => {
  /* Seen for real on the two-hour film of 29 Dec 2026: the joining sat for five minutes on a line that was open and said nothing. */
  assert.ok(AGAIN.includes(`rw_timeout ${QUIET_S * 1_000_000}`) && AGAIN.includes("reconnect 1") && AGAIN.includes("reconnect_on_network_error 1"));
  assert.ok(QUIET_S >= 10 && QUIET_S <= 60);
});
