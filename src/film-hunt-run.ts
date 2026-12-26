/**
 * SCOUT ON YOUR OWN COMPUTER, RUN (decision 98): one hunt for one shot, moved
 * on a step at a time. src/film-hunt.ts says what the steps are and who
 * decides what; this keeps the row, makes the three calls on the person's own
 * Claude key, and puts what he found on the shot.
 *
 * It waits on a computer that may be off, so nothing here waits in a job: a
 * step ends by writing what it wants looked up, and the last answer to come
 * back starts the next (`advanceHunt`). A step taken twice at once is taken once:
 * each is claimed on the row before anything is paid for.
 */
import { callCost, recordCall, usedBy, type LedgerEnv } from "./call-ledger.ts";
import type { Env } from "./env.ts";
import { getProject } from "./projects.ts";
import { ASK_SYSTEM, ASK_TOOL, askFor, CHOOSE_SYSTEM, CHOOSE_TOOL, chooseFrom, HUNT, HUNT_MAX_USD, PICK_SYSTEM, PICK_TOOL, pickFrom, readAsks, readChoice, readPick, shownOf, type HuntShot, type Shown } from "./film-hunt.ts";
import { isReal, type FillRun } from "./film-crew.ts";
import type { BlockRef } from "./film-needs.ts";
import type { ComputedFilm, FilmPlan } from "./film-plan.ts";
import { filmNow, getFilmPlan, linkFound } from "./film-store.ts";
import { shotStamp, type OnItsWay } from "./home-arriving.ts";
import { queueWanted, wantedOf } from "./home-fetch.ts";
import { askLook, kept, looksOf, searchWords, unpacked, watchUrl, type Result } from "./home-look.ts";
import { ulid } from "./id.ts";
import { ANTHROPIC_VERSION, ModelCallFailed, blameFor, redact, reportRoom } from "./llm.ts";
import { ANTHROPIC_WORK } from "./models.ts";

export const HUNT_MODEL = ANTHROPIC_WORK;
const ROOM = 900, CALL_MS = 90_000;
/** Claude's own steps don't take this long: one that has is one that died. */
export const STEP_STALE_MS = 10 * 60_000;
/** A computer that hasn't answered in this long isn't being waited for any more. */
export const COMPUTER_STALE_MS = 24 * 3_600_000;

export type HuntState = "asking" | "searching" | "choosing" | "reading" | "picking" | "done" | "none" | "failed";
const OVER = new Set<HuntState>(["done", "none", "failed"]);
export interface Hunt {
  id: string; user_id: string; project_id: string; at: string; state: HuntState;
  /** What Claude said to search for, and what would be heard. */
  asks: string | null;
  /** The videos chosen to be read, as YouTube named them. */
  reads: string | null;
  why: string | null; usd: number; asked_at: number; moved_at: number;
}
export interface HuntSaw { searches: string[]; listenFor: string; said: boolean }

export const HUNT_PROBLEMS = {
  key: "This runs on your own Claude key, and there isn’t one on your account. Add it in Settings.",
  unread: "Claude’s answer couldn’t be read, so nothing was kept.",
  cut: "Claude’s answer was cut off before it finished, so nothing was kept.",
  ours: "Claude refused how we asked. That’s ours to fix, and trying again won’t help.",
  stopped: "It stopped partway and nothing was kept.",
  computer: "Your computer couldn’t do the search.",
  words: "Your computer couldn’t read those videos.",
  away: "Your computer didn’t answer for a day.",
  wrong: "Claude chose a part that didn’t check out against the video’s own words, so it wasn’t kept.",
} as const;
export const HUNT_NONE = {
  empty: "YouTube found nothing for it.",
  choice: "YouTube found videos, and none looked like it would have this in it.",
  silent: "None of the likely videos has captions, so there was nothing to read.",
  used: "The parts that fit are already in other shots.",
  gone: "The shot changed while he was looking.",
} as const;

/** Where a hunt stands now: one that died is failed, whoever notices. */
export function huntNow(h: Pick<Hunt, "state" | "moved_at" | "why">, now = Date.now()): { state: HuntState; why: string | null } {
  if (OVER.has(h.state)) return { state: h.state, why: h.why };
  const waits = h.state === "searching" || h.state === "reading";
  if (now - h.moved_at > (waits ? COMPUTER_STALE_MS : STEP_STALE_MS)) return { state: "failed", why: waits ? HUNT_PROBLEMS.away : HUNT_PROBLEMS.stopped };
  return { state: h.state, why: null };
}

/** The hunts of a film as Scout's runs, so every page that says where he is says it of these (src/film-crew.ts). */
export async function huntRuns(db: D1Database, projectId: string, now = Date.now()): Promise<FillRun[]> {
  const { results } = await db.prepare("SELECT id, at, state, why, asked_at, moved_at FROM film_hunts WHERE project_id = ? ORDER BY asked_at DESC, rowid DESC").bind(projectId).all<Hunt>();
  return (results ?? []).map((h) => {
    const s = huntNow(h, now).state, [section, i] = [h.at.slice(0, h.at.lastIndexOf(":")), Number(h.at.slice(h.at.lastIndexOf(":") + 1))];
    return { id: h.id, status: s === "failed" ? "failed" : OVER.has(s) ? "done" : "running", createdAt: h.asked_at, refs: [{ section, i }] };
  });
}
export const huntFor = (db: D1Database, projectId: string, at: string): Promise<Hunt | null> => db.prepare("SELECT * FROM film_hunts WHERE project_id = ? AND at = ? ORDER BY asked_at DESC, rowid DESC LIMIT 1").bind(projectId, at).first<Hunt>();
/** What a shot's own page waits for: Scout's next step, then its clip. */
export function shotLive(h: Hunt | null, clip: OnItsWay | undefined, now = Date.now()): { stamp: string; waiting: boolean } {
  const s = h ? huntNow(h, now).state : null, c = shotStamp(clip);
  return { stamp: s ? `${h!.id}:${s}:${c.stamp}` : c.stamp, waiting: c.waiting || Boolean(s && !OVER.has(s)) };
}
/** How many of a person's shots he is out for, for the top bar. */
export async function huntsOut(db: D1Database, userId: string, now = Date.now()): Promise<Array<{ project: string; title: string | null; n: number }>> {
  const { results } = await db.prepare("SELECT h.project_id AS project, p.title AS title, h.state AS state, h.moved_at AS moved_at, h.why AS why FROM film_hunts h LEFT JOIN v2_projects p ON p.id = h.project_id WHERE h.user_id = ? AND h.state NOT IN ('done', 'none', 'failed') ORDER BY h.asked_at").bind(userId).all<{ project: string; title: string | null; state: HuntState; moved_at: number; why: string | null }>();
  const by = new Map<string, { project: string; title: string | null; n: number }>();
  for (const r of results ?? []) if (!OVER.has(huntNow(r, now).state)) by.set(r.project, { project: r.project, title: r.title, n: (by.get(r.project)?.n ?? 0) + 1 });
  return [...by.values()];
}

/** Send him for these shots: a row each, so they read as being looked for before anything has started. One he is already out for isn't sent twice. */
export async function startHunts(db: D1Database, userId: string, projectId: string, refs: BlockRef[], now = Date.now()): Promise<string[]> {
  const out = new Set((await huntRuns(db, projectId, now)).filter((r) => r.status === "running").flatMap((r) => r.refs.map((x) => `${x.section}:${x.i}`)));
  const ids: string[] = [];
  for (const at of new Set(refs.map((r) => `${r.section}:${r.i}`))) {
    if (out.has(at)) continue;
    const id = ulid(now);
    await db.prepare("INSERT INTO film_hunts (id, user_id, project_id, at, state, usd, asked_at, moved_at) VALUES (?, ?, ?, ?, 'asking', 0, ?, ?)").bind(id, userId, projectId, at, now, now).run();
    ids.push(id);
  }
  return ids;
}

/** The shot as Claude is told of it. Null when it is no longer one a clip can be for. */
export function huntShot(film: ComputedFilm, title: string, at: string): HuntShot | null {
  const k = at.lastIndexOf(":"), s = film.sections.find((x) => x.id === at.slice(0, k)), i = Number(at.slice(k + 1)), b = s?.blocks[i];
  if (!s || !b || !isReal(b.picture.kind)) return null;
  const said = (n: number) => (s.blocks[n]?.sound.text ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
  return { film: title, section: s.title, what: b.picture.what.replace(/\s+/g, " ").trim().slice(0, 500), line: said(i), before: said(i - 1), after: said(i + 1), heard: b.sound.mode === "sync", secs: b.dur };
}

type Fetch = typeof fetch;
class Stop extends Error {}
const fail = (why: string): never => { throw new Stop(why); };

/** One question, answered by calling the tool it is given. What it cost is on the hunt's row before its answer is read. */
async function ask(env: LedgerEnv & Pick<Env, "DB">, h: Hunt, key: string, system: string, user: string, tool: { name: string }, f: Fetch, before: unknown[] = []): Promise<{ input: unknown; turn: unknown[] }> {
  const messages = [{ role: "user", content: user }, ...before];
  const res = await f("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": ANTHROPIC_VERSION, "content-type": "application/json" },
    body: JSON.stringify({ model: HUNT_MODEL, max_tokens: ROOM, system, messages, tools: [tool] }),
    signal: AbortSignal.timeout(CALL_MS),
  });
  if (!res.ok) throw new ModelCallFailed(blameFor(res.status, redact(await res.text().catch(() => ""), key), true));
  const raw = (await res.json()) as { content?: unknown; stop_reason?: string; usage?: Record<string, unknown> };
  await recordCall(env, { work: "hunt", model: HUNT_MODEL, provider: "anthropic", paid_by: "user", raw });
  const usd = callCost({ provider: "anthropic", model: HUNT_MODEL, ...usedBy(raw) });
  h.usd += usd;
  await env.DB.prepare("UPDATE film_hunts SET usd = usd + ? WHERE id = ?").bind(usd, h.id).run();
  if (raw.stop_reason === "max_tokens" || reportRoom("hunt", Number(raw.usage?.output_tokens) || 0, ROOM)) fail(HUNT_PROBLEMS.cut);
  const call = (Array.isArray(raw.content) ? (raw.content as Array<Record<string, unknown>>) : []).filter((b) => b?.type === "tool_use" && b.name === tool.name).at(-1);
  return { input: call?.input, turn: [{ role: "assistant", content: raw.content }] };
}

export type HuntEnv = Pick<Env, "DB"> & LedgerEnv & { OWN_ANTHROPIC_KEY?: string };

/**
 * Move a hunt on as far as it will go now. Called when it starts, and each
 * time the computer has answered. True when it ended with a find on the shot.
 *
 * `mine` is whether this call may take the step the row is on. A step of
 * Claude's belongs to whoever moved the row onto it: the press that started
 * it, or the answer that was the last one waited for. Any other caller finds
 * it taken and leaves.
 */
export async function advanceHunt(env: HuntEnv, id: string, starting: boolean, f: Fetch = fetch, now = Date.now): Promise<boolean> {
  const db = env.DB;
  const to = async (from: HuntState, state: HuntState, set: { asks?: string; reads?: string; why?: string } = {}) =>
    ((await db.prepare("UPDATE film_hunts SET state = ?, moved_at = ?, asks = COALESCE(?, asks), reads = COALESCE(?, reads), why = ? WHERE id = ? AND state = ?").bind(state, now(), set.asks ?? null, set.reads ?? null, set.why ?? null, id, from).run()).meta?.changes ?? 0) > 0;
  let mine = starting;
  for (;;) {
    const h = await db.prepare("SELECT * FROM film_hunts WHERE id = ?").bind(id).first<Hunt>();
    if (!h || OVER.has(h.state)) return false;
    const key = env.OWN_ANTHROPIC_KEY?.trim();
    const saw = JSON.parse(h.asks ?? "null") as HuntSaw | null, reads = JSON.parse(h.reads ?? "[]") as Result[];
    /* Waiting on the computer: on only once everything asked for is answered or given up. The step is claimed here, so two answers landing together can't both pay for it. */
    if (h.state === "searching" || h.state === "reading") {
      const looks = await looksOf(db, id, h.state === "searching" ? "search" : "words");
      if (!looks.length || looks.some((l) => l.status === "queued" || l.status === "claimed")) return false;
      if (!looks.some((l) => l.status === "done")) {
        await to(h.state, "failed", { why: `${h.state === "searching" ? HUNT_PROBLEMS.computer : HUNT_PROBLEMS.words} ${looks.find((l) => l.error)?.error ?? ""}`.trim() });
        return false;
      }
      if (!(await to(h.state, h.state === "searching" ? "choosing" : "picking"))) return false;
      mine = true;
      continue;
    }
    if (!mine) return false;
    mine = false;
    const over = async (state: "none" | "failed", why: string) => { await to(h.state, state, { why }); return false; };
    if (!key) return over("failed", HUNT_PROBLEMS.key);
    /* The film as it is now, not as it was when he was sent. */
    const project = await getProject(db, h.project_id, h.user_id), plan: FilmPlan | null = project ? await getFilmPlan(db, h.project_id) : null;
    if (!project || !plan) return over("failed", HUNT_PROBLEMS.stopped);
    const film = await filmNow(db, h.project_id, plan), shot = huntShot(film.film, project.title, h.at);
    if (!shot) return over("none", HUNT_NONE.gone);
    try {
      if (h.state === "asking") {
        const asks = readAsks((await ask(env, h, key, ASK_SYSTEM, askFor(shot), ASK_TOOL, f)).input);
        const words = (asks?.searches ?? []).map(searchWords).filter((w) => w.length > 2);
        if (!asks || !words.length) return over("failed", HUNT_PROBLEMS.unread);
        for (const w of words) await askLook(db, h.user_id, id, "search", w, now());
        await to("asking", "searching", { asks: JSON.stringify({ ...asks, searches: words }) });
        continue;
      }
      if (h.state === "choosing") {
        const by = new Map<string, Result>();
        /* One from each search in turn, so the second search isn't always last. */
        const lists = (await looksOf(db, id, "search")).map((l) => kept(l.answer));
        for (let n = 0; n < HUNT.results; n++) for (const l of lists) if (l[n]) by.set(l[n].id, l[n]);
        const all = [...by.values()];
        if (!all.length) return over("none", HUNT_NONE.empty);
        const chose = readChoice((await ask(env, h, key, CHOOSE_SYSTEM, chooseFrom(shot, all), CHOOSE_TOOL, f)).input, all.length);
        if (!chose) return over("failed", HUNT_PROBLEMS.unread);
        if (!chose.length) return over("none", HUNT_NONE.choice);
        const videos = chose.map((n) => all[n]);
        for (const v of videos) await askLook(db, h.user_id, id, "words", v.id, now());
        await to("choosing", "reading", { reads: JSON.stringify(videos) });
        continue;
      }
      /* Picking. Parts already on another shot are not offered: a film that shows the same ten seconds twice looks like a mistake. */
      const looks = await looksOf(db, id, "words"), want = `${shot.what} ${shot.line} ${saw?.listenFor ?? ""}`;
      const used = (vid: string) => film.finds.filter((x) => x.url.includes(vid) && `${x.ref.section}:${x.ref.i}` !== h.at).map((x) => ({ from: x.startS, till: x.tillS ?? x.startS + 15 }));
      const shown: Array<Shown & { id: string }> = reads.flatMap((v) => {
        const lines = unpacked(looks.find((l) => l.ask === v.id)?.answer ?? null), nums = lines.length ? shownOf(lines, want, used(v.id)) : [];
        return nums.length ? [{ id: v.id, title: v.title, channel: v.channel, lines, nums }] : [];
      });
      if (!shown.length) return over("none", looks.some((l) => unpacked(l.answer).length) ? HUNT_NONE.used : HUNT_NONE.silent);
      const q = pickFrom(shot, shown), first = await ask(env, h, key, PICK_SYSTEM, q, PICK_TOOL, f);
      let pick = readPick(first.input, shown);
      if ("wrong" in pick && h.usd < HUNT_MAX_USD / 2) {
        const calls = ((first.turn[0] as { content?: unknown }).content as Array<Record<string, unknown>> | undefined ?? []).filter((b) => b?.type === "tool_use");
        const told = pick.wrong;
        pick = readPick((await ask(env, h, key, PICK_SYSTEM, q, PICK_TOOL, f, [...first.turn, { role: "user", content: calls.length ? calls.map((b) => ({ type: "tool_result", tool_use_id: b.id, is_error: true, content: told })) : told }])).input, shown);
      }
      if ("wrong" in pick) return over("failed", HUNT_PROBLEMS.wrong);
      if ("none" in pick) return over("none", pick.none || HUNT_NONE.choice);
      const v = shown[pick.video], k = h.at.lastIndexOf(":");
      const ref = { section: h.at.slice(0, k), i: Number(h.at.slice(k + 1)) };
      const put = await linkFound(db, h.project_id, plan, ref, { url: watchUrl(v.id), atS: Math.floor(pick.from), tillS: Math.ceil(pick.till), ...(v.channel ? { who: v.channel } : {}), by: "scout", title: v.title, said: pick.quote }, shot.heard, now());
      if (!put) return over("none", HUNT_NONE.gone);
      await to("picking", "done", { why: pick.why });
      /* On the computer's list at once: he was sent for a clip, and nobody has to open the page for it to come down. */
      /* The plan is read again: a shot's new length is laid into it as it is read, and how much to fetch goes by that. */
      const after = await filmNow(db, h.project_id, (await getFilmPlan(db, h.project_id)) ?? plan);
      await queueWanted(db, h.user_id, h.project_id, wantedOf(after.film, after.finds, after.clips).filter((w) => w.ref.section === ref.section && w.ref.i === ref.i), now());
      return true;
    } catch (e) {
      console.log(`[hunt] ${id} ${h.state}: ${e instanceof ModelCallFailed ? e.blame : e instanceof Error ? e.name : "failed"}`);
      return over("failed", e instanceof ModelCallFailed ? (e.blame === "ours" ? HUNT_PROBLEMS.ours : e.message) : e instanceof Stop ? e.message : HUNT_PROBLEMS.stopped);
    }
  }
}
