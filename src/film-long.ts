/**
 * MAKING A LONG FILM A SECTION AT A TIME (decision 163). What a section's file
 * is made from is src/film-parts.ts; this makes them, keeps them and joins them.
 *
 * ONE MACHINE COULDN'T. A film was made in one go on one machine: an hour at
 * the most, everything on a disk of 20 GB, and all of it lost if the machine
 * was restarted, which every deploy of this app does. Two hours of film is
 * more than any of the three allows.
 *
 * HOW IT GOES. The film is drawn up once, as it stands when the job runs, and
 * written down: what each part is made from, and what the whole is joined
 * from. So changing the film while it is being made changes nothing in it.
 * Then a job that never waits on anything looks in every few seconds: it hands
 * out the next part when there is a machine for it, says how far along it is,
 * gives a part that went quiet to somebody else, and when every part is there
 * it has them joined. Every part that is made is kept, by what it is made from,
 * so the next export makes only what is new.
 *
 * NOTHING FAILS QUIETLY. A part is tried three times. One that can't be made
 * stops the export with its section's name and the reason, and what was made
 * stays made.
 */
import { encode, EncodeError, encoderFor, StillEncoding, type EncodeStatus } from "./encode.ts";
import type { Env } from "./env.ts";
import { joinPlan, LONG_S, partName, partPlan, picturesIn, planOf, withPictures, type FilmPart, type JoinPlan, type PartPlan } from "./film-parts.ts";
import { pictureUri, signedPlan, signerFor, type FilmRenderPlan } from "./film-render.ts";
import { advance, beatJob } from "./jobs.ts";
import { plainWhy } from "./plain-why.ts";
import { partFromResponse, putFromResponse } from "./r2stream.ts";

/** How many machines a film has at once. Forty-five jobs are looked after at a time (wrangler.jsonc), so four long ones at once still leave room for everything else. A machine is paid for by the second, so ten for a minute cost what one does for ten. */
export const PARTS_AT_ONCE = 10;
export const PART_TRIES = 3;
/** How often the job looks in, and how long a part can go without a word before it is given to another machine. */
export const LOOK_EVERY_S = 12;
export const QUIET_MS = 4 * 60_000;
/** One that was handed out and hasn't been begun is waiting its turn behind other work, which can be a while; past this its job is lost. */
export const TURN_MS = 60 * 60_000;
/** How long one part, and the joining, may take. Six minutes of film took under twenty on two cores. */
export const PART_DEADLINE_MS = 60 * 60_000, JOIN_DEADLINE_MS = 2 * 60 * 60_000;
/** A job waits this long on a part, or on the joining, before handing it on: a queue lets go of one at fifteen minutes. */
const PART_WAIT_MS = 11 * 60_000, JOIN_WAIT_MS = 9 * 60_000;
/** How many slices of the finished film are put away at once. */
const SLICES_AT_ONCE = 3;
/** How long a part nobody has used is kept. */
export const PART_KEPT_MS = 21 * 86_400_000;

/** What is being made, written down as it stood when it was asked for. */
export interface Making { parts: Array<{ name: string; title: string; of?: [number, number]; secs: number }>; join: JoinPlan; secs: number; /** The clip each heard shot is cut from is measured where it stops: for a copy that is checked. */ hear?: true }
/** What a job carries from one look to the next. */
export interface LongAsk { joining?: Joining }
/** Where the joining has got to: since when, the encoder's id for it, and the file it is being put away in with the slices of it that are there. */
export interface Joining { since: number; id?: string; upload?: string; got?: Array<[number, string]>; /** How many times its machine was restarted. */ again?: number }
export interface MakingWho { userId: string; projectId: string; /** Where in storage the finished file goes. */ to: string; /** The render's or the copy's id, which is also what its machines are called by. */ id: string; jobId: string }

const place = (w: Pick<MakingWho, "userId" | "projectId">): string => `u/${w.userId}/films/${w.projectId}/parts`;
const makingKey = (w: MakingWho): string => `${place(w)}/making-${w.id}.json`;
const said = (p: { title: string; of?: [number, number] }): string => `“${p.title || "Credits"}”${p.of ? `, part ${p.of[0]} of ${p.of[1]}` : ""}`;

interface PartRow { name: string; state: "waiting" | "making" | "ready" | "failed"; tries: number; pct: number; lane: number | null; beat_at: number | null; asked_at: number | null; error: string | null; pictures: number | null; heard: string | null }
const rows = async (db: D1Database, projectId: string): Promise<Map<string, PartRow>> =>
  new Map(((await db.prepare("SELECT name, state, tries, pct, lane, beat_at, asked_at, error, pictures, heard FROM film_parts WHERE project_id = ?").bind(projectId).all<PartRow>()).results ?? []).map((r) => [r.name, r]));

/** Whether what is asked for is made in parts. */
export const isLong = (secs: number): boolean => secs > LONG_S;

/** Write down what is to be made, and which parts of it there are already. */
export async function startMaking(env: Env, who: MakingWho, plan: FilmRenderPlan, parts: FilmPart[], over: { format?: FilmRenderPlan["format"]; hear?: true } = {}, now = Date.now()): Promise<Making> {
  const from = parts[0].from, till = parts[parts.length - 1].till, had = await rows(env.DB, who.projectId), all: Making["parts"] = [];
  for (const p of parts) {
    const made: PartPlan = { ...partPlan(plan, p), ...over }, name = await partName(made), row = had.get(name);
    all.push({ name, title: p.title, ...(p.of ? { of: p.of } : {}), secs: p.secs });
    /* One that is there, with its file, is used as it is. */
    if (row?.state === "ready" && (await env.MEDIA.head(`${place(who)}/${name}.mp4`)) && (await env.MEDIA.head(`${place(who)}/${name}.flac`))) {
      await env.DB.prepare("UPDATE film_parts SET used_at = ? WHERE project_id = ? AND name = ?").bind(now, who.projectId, name).run();
      continue;
    }
    await env.MEDIA.put(`${place(who)}/${name}.json`, JSON.stringify(made));
    /* One that failed before is tried again from the start, since somebody has asked again; one being made for something else is left to be. */
    await env.DB.prepare("INSERT INTO film_parts (project_id, name, user_id, title, secs, state, tries, pct, used_at) VALUES (?, ?, ?, ?, ?, 'waiting', 0, 0, ?) ON CONFLICT(project_id, name) DO UPDATE SET state = CASE WHEN state = 'making' THEN state ELSE 'waiting' END, tries = CASE WHEN state = 'making' THEN tries ELSE 0 END, pct = CASE WHEN state = 'making' THEN pct ELSE 0 END, error = NULL, used_at = excluded.used_at")
      .bind(who.projectId, name, who.userId, p.title, p.secs, now).run();
  }
  const making: Making = { parts: all, join: { ...joinPlan(plan, from, till), ...over }, secs: planOf(plan, from, till).durationS, ...(over.hear ? { hear: true as const } : {}) };
  await env.MEDIA.put(makingKey(who), JSON.stringify(making));
  return making;
}

export type Looked =
  | { state: "going"; ask: LongAsk }
  | { state: "failed"; why: string }
  /** It is in storage, where it was asked to be. */
  | { state: "made"; size: number; secs: number; heard: unknown; loudness: string | null };

/** One look in: what is made, what is next, and how far along it is. It waits on nothing but the joining. */
export async function lookIn(env: Env, who: MakingWho, ask: LongAsk, send: (m: PartAsk) => Promise<unknown>, gone: () => Promise<boolean>, now = Date.now): Promise<Looked> {
  const file = await env.MEDIA.get(makingKey(who)), making = file ? ((await file.json()) as Making) : null;
  if (!making) return { state: "failed", why: "What it was to be made from isn't there any more. Export it again." };
  if (ask.joining) return await joinIt(env, who, making, ask.joining, gone, now);
  await beatJob(env.DB, who.jobId, now());

  const all = await rows(env.DB, who.projectId), mine = [...new Map(making.parts.map((p) => [p.name, p])).values()].map((p) => ({ ...p, row: all.get(p.name) }));
  /* Gone quiet: its machine was restarted, or its job never arrived. */
  for (const p of mine) {
    if (p.row?.state !== "making" || (p.row.beat_at ? now() - p.row.beat_at < QUIET_MS : now() - (p.row.asked_at ?? 0) < TURN_MS)) continue;
    await env.DB.prepare("UPDATE film_parts SET state = CASE WHEN tries >= ? THEN 'failed' ELSE 'waiting' END, error = 'its machine stopped answering', pct = 0 WHERE project_id = ? AND name = ? AND state = 'making' AND beat_at IS ?").bind(PART_TRIES, who.projectId, p.name, p.row.beat_at).run();
    p.row = { ...p.row, state: p.row.tries >= PART_TRIES ? "failed" : "waiting", error: "its machine stopped answering" };
  }
  const busy = mine.filter((p) => p.row?.state === "making"), bad = mine.find((p) => !p.row || p.row.state === "failed"), ready = mine.filter((p) => p.row?.state === "ready");
  /* The ones being made are let finish, so the next go has less to do. */
  if (bad && !busy.length) return { state: "failed", why: `${said(bad)} couldn’t be made: ${bad.row?.error ?? "it isn't there any more"}. ${ready.length ? `The other ${ready.length === 1 ? "part that is made is" : `${ready.length} parts that are made are`} kept, so pressing it again only makes what is left.` : "Try it again."}` };
  if (ready.length === mine.length) return await joinIt(env, who, making, { since: now() }, gone, now);

  if (!bad) {
    const lanes = new Set([...all.values()].filter((r) => r.state === "making").map((r) => r.lane));
    for (const p of mine.filter((x) => x.row?.state === "waiting")) {
      const lane = Array.from({ length: PARTS_AT_ONCE }, (_, k) => k).find((k) => !lanes.has(k));
      if (lane === undefined) break;
      const took = await env.DB.prepare("UPDATE film_parts SET state = 'making', tries = tries + 1, pct = 0, lane = ?, beat_at = NULL, asked_at = ?, error = NULL WHERE project_id = ? AND name = ? AND state = 'waiting'").bind(lane, now(), who.projectId, p.name).run();
      if (!Number(took.meta?.changes ?? 0)) continue;
      lanes.add(lane);
      await send({ type: "film-part", jobId: who.jobId, userId: who.userId, projectId: who.projectId, name: p.name, lane, go: (p.row?.tries ?? 0) + 1, for: who.id });
    }
  }
  const done = mine.reduce((n, p) => n + p.secs * (p.row?.state === "ready" ? 1 : p.row?.state === "making" ? p.row.pct / 100 : 0), 0), whole = mine.reduce((n, p) => n + p.secs, 0) || 1;
  await advance(env.DB, who.jobId, 5 + (done / whole) * 80, `${ready.length} of ${mine.length} parts made`);
  return { state: "going", ask: {} };
}

/**
 * The parts, joined. The machine that does it never has all of the film
 * (container/parts.mjs), so this takes each slice as it is finished, puts it
 * away, and says so, which lets the machine forget it. There is no length at
 * which that stops working.
 */
async function joinIt(env: Env, who: MakingWho, making: Making, at: Joining, gone: () => Promise<boolean>, now: () => number, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))): Promise<Looked> {
  const encoder = encoderFor(env, `render-${who.id}`), began = now();
  if (!encoder) return { state: "failed", why: "The machine that makes it isn't running." };
  const ask = async (path: string, init?: RequestInit, ms = 60_000): Promise<Response> => await encoder.fetch(`http://container${path}`, { ...init, signal: AbortSignal.timeout(ms) });
  const upload = at.upload ? env.MEDIA.resumeMultipartUpload(who.to, at.upload) : await env.MEDIA.createMultipartUpload(who.to, { httpMetadata: { contentType: "video/mp4" } }), got = new Map(at.got ?? []);
  const drop = async (why: string): Promise<Looked> => { await upload.abort().catch(() => undefined); return { state: "failed", why }; };
  let id = at.id;
  if (!id) {
    const have = await rows(env.DB, who.projectId), sign = signerFor(env);
    const parts = await Promise.all(making.parts.map(async (p) => ({ url: await sign(`${place(who)}/${p.name}.mp4`), sound: await sign(`${place(who)}/${p.name}.flac`), secs: p.secs, pictures: have.get(p.name)?.pictures ?? 0 })));
    if (parts.some((p) => !p.url || !p.sound)) return await drop("Couldn't give the encoder a way to read the parts that are made.");
    const joined = await signedPlan(env, making.join);
    if ("problem" in joined) return await drop(joined.problem);
    await advance(env.DB, who.jobId, 86, "joining the parts");
    const started = await ask("/render", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...joined.plan, cuts: [], join: { parts } }) });
    id = started.ok ? ((await started.json()) as { id?: string }).id : undefined;
    if (!id) return await drop("The encoder wouldn't start joining it.");
  }
  const on = (): Looked => ({ state: "going", ask: { joining: { since: at.since, id, upload: upload.uploadId, got: [...got], ...(at.again ? { again: at.again } : {}) } } });
  let was = -1, slips = 0;
  for (;;) try {
    if (await gone()) return await drop("You stopped this.");
    await beatJob(env.DB, who.jobId, now());
    if (now() - at.since > JOIN_DEADLINE_MS) return await drop("Joining the parts didn't finish in time. The parts are kept, so pressing it again only has the joining to do.");
    const res = await ask(`/render/status?id=${id}`);
    if (res.status === 404) {
      /* Its machine was restarted. Every part is still in storage, so it is only the joining that starts again. */
      await upload.abort().catch(() => undefined);
      return (at.again ?? 0) >= PART_TRIES ? { state: "failed", why: "The machine that joins it was restarted each time. The parts are kept, so pressing it again only has the joining to do." } : { state: "going", ask: { joining: { since: at.since, again: (at.again ?? 0) + 1 } } };
    }
    /* A dropped line, or its machine gone: asked again below, and the next answer says which. */
    if (!res.ok) throw new EncodeError(`The encoder stopped answering (${res.status})`);
    const st = (await res.json()) as EncodeStatus & { slices?: number[]; of?: number; secs?: number; bytes?: number; loudness?: string | null };
    if (st.error) return await drop(plainWhy(new Error(st.error), "The parts couldn't be joined. They are kept, so pressing it again only has the joining to do.", `join ${who.id}`));
    if (st.pct !== was) { was = st.pct; await advance(env.DB, who.jobId, 86 + st.pct * 0.12, st.stage); }
    const todo = (st.slices ?? []).slice(0, SLICES_AT_ONCE * 3);
    for (let k = 0; k < todo.length; k += SLICES_AT_ONCE) {
      await Promise.all(todo.slice(k, k + SLICES_AT_ONCE).map(async (n) => {
        if (!got.has(n)) {
          const slice = await ask(`/render/slice?id=${id}&n=${n}`, undefined, 5 * 60_000);
          if (!slice.ok) throw new EncodeError(`Couldn't collect the finished video (${slice.status})`);
          got.set(n, (await partFromResponse(upload, n, slice)).etag);
        }
      }));
      for (const n of todo.slice(k, k + SLICES_AT_ONCE)) await ask(`/render/slice?id=${id}&n=${n}&took=1`);
    }
    if (st.ready && st.of && got.size === st.of) {
      const file = await upload.complete([...got].sort((a, b) => a[0] - b[0]).map(([partNumber, etag]) => ({ partNumber, etag })));
      /* Only now does the machine forget it: until this was known, a count of slices that was all there were could still have been the start of more. */
      await ask(`/render/slice?id=${id}&n=1&took=1&done=1`).catch(() => undefined);
      return { state: "made", size: file.size, secs: st.secs ?? making.secs, heard: making.hear ? await withEnds(env, who, making, st.heard ?? null) : null, loudness: st.loudness ?? null };
    }
    /* Handed on with what is away so far. */
    if (now() - began > JOIN_WAIT_MS) return on();
    if (!todo.length) await sleep(3_000);
    slips = 0;
  } catch (e) {
    /* A line that dropped, to the machine or to storage: what is away is away, and it is asked again. */
    if (++slips > 5) return await drop(`The joining was cut off over and over. The parts are kept, so pressing it again only has the joining to do.`);
    console.log(`join ${who.id}: ${e instanceof Error ? e.message : String(e)}`);
    if (now() - began > JOIN_WAIT_MS) return on();
    await sleep(3_000 * slips);
  }
}

/** Where each heard clip stops was measured part by part, by the part's own count of its cuts: put back in the film's. */
async function withEnds(env: Pick<Env, "DB" | "MEDIA">, who: MakingWho, making: Making, heard: unknown): Promise<unknown> {
  if (!heard || typeof heard !== "object") return heard;
  const have = await rows(env.DB, who.projectId), ends: unknown[] = [], starts: unknown[] = [];
  const changes: number[] = [], filmed: number[][] = [], stood: number[][] = [];
  let first = 0, from = 0, known = true;
  for (const p of making.parts) {
    let h: { ends?: Array<{ cut: number }>; starts?: Array<{ cut: number }>; cuts?: number; changes?: number[]; filmed?: number[][]; stood?: number[][] } = {};
    try { h = JSON.parse(have.get(p.name)?.heard ?? "{}"); } catch { /* measured by nothing: said as not measured */ }
    for (const e of h.ends ?? []) ends.push({ ...e, cut: e.cut + first });
    for (const e of h.starts ?? []) starts.push({ ...e, cut: e.cut + first });
    /* And when the picture changes, the start of each part among them. */
    if (h.changes) changes.push(...(from ? [from] : []), ...h.changes.map((t) => Math.round((t + from) * 100) / 100));
    else known = false;
    if (Array.isArray(h.filmed)) for (const [a, b, ...rest] of h.filmed) filmed.push([Math.round((a + from) * 100) / 100, Math.round((b + from) * 100) / 100, ...rest]);
    if (Array.isArray(h.stood)) for (const [a, b] of h.stood) stood.push([Math.round((a + from) * 100) / 100, Math.round((b + from) * 100) / 100]);
    first += h.cuts ?? 0;
    from += p.secs;
  }
  return { ...heard, ends, starts, ...(known ? { cuts: changes } : {}), ...(filmed.length ? { filmed } : {}), ...(stood.length ? { stood } : {}) };
}

export interface PartAsk { type: "film-part"; jobId: string; userId: string; projectId: string; name: string; /** Which of the film's machines, and which go at it this is. */ lane: number; go: number; /** The render or the copy it is made for. */ for: string; encodeId?: string; since?: number }

/** One part, made: its plan as it was written down, its pictures put in, its files signed, and what comes back kept. Still going after as long as one job may wait, it says so, to be taken on. */
export async function runFilmPart(env: Env, m: PartAsk, now = Date.now): Promise<{ encodeId: string; since: number } | void> {
  const since = m.since ?? now(), key = `${place(m)}/${m.name}`, set = (sql: string, ...v: unknown[]) => env.DB.prepare(`UPDATE film_parts SET ${sql} WHERE project_id = ? AND name = ? AND state = 'making' AND tries = ?`).bind(...v, m.projectId, m.name, m.go).run();
  const again = async (why: string): Promise<void> => { await set("state = CASE WHEN tries >= ? THEN 'failed' ELSE 'waiting' END, error = ?, pct = 0", PART_TRIES, why.slice(0, 300)); };
  try {
    /* Given to another machine while this waited its turn, or stopped. */
    if (!(await wanted(env.DB, m))) return void (await set("state = 'waiting', pct = 0"));
    await set("beat_at = ?", now());
    const encoder = encoderFor(env, `parts-${m.projectId}-${m.lane}`);
    if (!encoder) return void (await again("the machine that makes it isn't running"));
    let plan: unknown = null, cuts = 0, hear = false;
    const file = await env.MEDIA.get(`${key}.json`);
    if (!file) return void (await again("what it was to be made from isn't there any more"));
    const text = await file.text(), told = JSON.parse(text) as PartPlan;
    cuts = told.cuts.filter((c) => !c.peek).length; hear = Boolean(told.hear);
    if (!m.encodeId) {
      const by = new Map<string, string>();
      for (const p of picturesIn(text)) { const uri = await pictureUri(env, p); if (!uri) return void (await again("one of its pictures couldn’t be read")); by.set(p, uri); }
      const signed = await signedPlan(env, JSON.parse(withPictures(text, by)) as PartPlan);
      if ("problem" in signed) return void (await again(signed.problem));
      plan = signed.plan;
    }
    let made: EncodeStatus | null = null, at = 0;
    const res = await encode(encoder, plan, {
      deadlineMs: PART_DEADLINE_MS, since, handOffMs: PART_WAIT_MS, ...(m.encodeId ? { resume: m.encodeId } : {}),
      /* Whoever it is for has stopped it, or it was given to another machine. */
      cancelled: async () => { await set("beat_at = ?, pct = ?", now(), at); return !(await wanted(env.DB, m)); },
      onProgress: (st) => { at = Math.round(st.pct); },
      onReady: (st) => { made = st; },
      sound: async (s) => { await putFromResponse(env.MEDIA, `${key}.flac`, s, { contentType: "audio/flac" }); },
    });
    const size = await putFromResponse(env.MEDIA, `${key}.mp4`, res, { contentType: "video/mp4" }), st = made as (EncodeStatus & { part?: { pictures?: number } }) | null;
    await set("state = 'ready', pct = 100, error = NULL, bytes = ?, pictures = ?, heard = ?, made_at = ?, used_at = ?", size, st?.part?.pictures ?? null, JSON.stringify({ cuts, ...(hear ? { ends: (st?.heard as { ends?: unknown } | undefined)?.ends ?? [], starts: (st?.heard as { starts?: unknown } | undefined)?.starts ?? [], changes: (st?.heard as { cuts?: number[] } | undefined)?.cuts, filmed: (st?.heard as { filmed?: unknown } | undefined)?.filmed, stood: (st?.heard as { stood?: unknown } | undefined)?.stood } : {}) }), now(), now());
    await env.MEDIA.delete(`${key}.json`).catch(() => undefined);
  } catch (e) {
    if (e instanceof StillEncoding) return { encodeId: e.id, since };
    /* Stopped, or somebody else's now: whatever still wants it asks again. */
    if (e instanceof Error && e.name === "Cancelled") return void (await set("state = 'waiting', pct = 0"));
    console.log(`video part ${m.name}: ${e instanceof Error ? e.message : String(e)}`);
    await again(e instanceof EncodeError && /restarted partway/.test(e.message) ? "its machine was restarted" : plainWhy(e, "it stopped before it finished", `film part ${m.name}`).replace(/[.\s]+$/, ""));
  }
}
/** The part is still this machine's, and what it is for is still being made. */
const wanted = async (db: D1Database, m: PartAsk): Promise<boolean> => Boolean(await db.prepare("SELECT 1 FROM film_parts p JOIN jobs j ON j.id = ? WHERE p.project_id = ? AND p.name = ? AND p.state = 'making' AND p.tries = ? AND j.state IN ('queued', 'running')").bind(m.jobId, m.projectId, m.name, m.go).first());

/** What was written down to make it from, let go once it is made. */
export const madeIt = async (env: Pick<Env, "MEDIA">, who: MakingWho): Promise<void> => { await env.MEDIA.delete(makingKey(who)).catch(() => undefined); };

/** Parts nobody has used for three weeks, let go with their files: each can be made again from the film. Run by the hourly sweep, a few at a time. */
export async function letGoParts(env: Pick<Env, "DB" | "MEDIA">, now = Date.now(), most = 40): Promise<number> {
  const { results } = await env.DB.prepare("SELECT project_id, user_id, name FROM film_parts WHERE state <> 'making' AND used_at < ? ORDER BY used_at LIMIT ?").bind(now - PART_KEPT_MS, most).all<{ project_id: string; user_id: string; name: string }>();
  for (const r of results ?? []) {
    const key = `${place({ userId: r.user_id, projectId: r.project_id })}/${r.name}`;
    for (const x of ["mp4", "flac", "json"]) await env.MEDIA.delete(`${key}.${x}`).catch(() => undefined);
    await env.DB.prepare("DELETE FROM film_parts WHERE project_id = ? AND name = ?").bind(r.project_id, r.name).run();
  }
  return (results ?? []).length;
}
