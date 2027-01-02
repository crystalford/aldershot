/**
 * WHOEVER IS IN A CLIP, CUT OUT OF IT (src/film-cutout.ts, decision 149): what
 * a film asks for that hasn't been made, and the asking. It goes with the
 * faces and what is pointed at, in the same job (src/film-faces.ts), since it
 * is the same machine and the same wait.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { CUTOUT_LEAST, CUTOUT_MOST_S, GRID_COLS, GRID_ROWS, type CutoutAsked, type KeptCutout } from "./film-cutout.ts";
import { shotsNow } from "./film-player.ts";
import { ulid } from "./id.ts";
import { presignGet } from "./r2sign.ts";

/** Every stretch the film asks for and hasn't got, once each. */
export function cutoutsToMake(now: Parameters<typeof shotsNow>[0]): CutoutAsked[] {
  const out = new Map<string, CutoutAsked>();
  for (const s of shotsNow(now)) if (s.cutAsk) { const k = `${s.cutAsk.key} ${s.cutAsk.from}`, had = out.get(k); if (!had || had.len < s.cutAsk.len) out.set(k, s.cutAsk); }
  return [...out.values()];
}

/** How many one job makes before it hands on to another: each takes a few seconds for every second of it. */
export const CUTOUTS_AT_ONCE = 3;
export type MakeCutout = (userId: string, projectId: string, ask: CutoutAsked) => Promise<KeptCutout["made"]>;
/** The machine, asked for one, and what it made put with the film's own files. Null is nobody there. */
export const cutouts = (env: Env): MakeCutout => async (userId, projectId, ask) => {
  const encoder = encoderFor(env, `film-${projectId}`);
  if (!encoder) throw new Error("the machine that cuts people out isn't running");
  const url = (await presignGet(env, ask.key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${ask.key}` : null);
  if (!url) throw new Error("the clip can't be read from storage");
  const res = await encoder.fetch("http://container/cutout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, from: ask.from, for: Math.min(CUTOUT_MOST_S, ask.len) }), signal: AbortSignal.timeout(10 * 60 * 1000) });
  const said = readCutout(res.headers.get("x-cutout"));
  if (!res.ok || !said) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error?.slice(0, 200) || `cutting somebody out failed (${res.status})`);
  if (said.there < CUTOUT_LEAST) { await res.body?.cancel(); return null; }
  const file = await res.arrayBuffer(), key = `u/${userId}/films/${projectId}/cutouts/${ulid(Date.now())}.mp4`;
  if (!file.byteLength) throw new Error("what was cut out came back empty");
  await env.MEDIA.put(key, file, { httpMetadata: { contentType: "video/mp4" } });
  return { key, w: said.w, h: said.h, grid: said.grid, ...(said.twice !== undefined ? { mid: said.mid, twice: said.twice } : {}) };
};
/** What the machine says of one it made: its size, how much of the picture is people, and where. */
export function readCutout(t: string | null): { w: number; h: number; there: number; grid: string; mid?: number; twice?: number } | null {
  try {
    const v = JSON.parse(t ?? "") as Record<string, unknown>, size = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 16 && (n as number) <= 4096;
    return size(v.w) && size(v.h) && typeof v.there === "number" && v.there >= 0 && v.there <= 1 && typeof v.grid === "string" && v.grid.length === GRID_COLS * GRID_ROWS && /^\d+$/.test(v.grid) ? { w: v.w, h: v.h, there: v.there, grid: v.grid, ...([v.mid, v.twice].every((n) => typeof n === "number" && n >= 0 && n <= 1) ? { mid: v.mid as number, twice: v.twice as number } : {}) } : null;
  } catch {
    return null;
  }
}

/** Kept. One made before from the same moment and shorter is let go, and its file with it. */
export async function keepCutout(env: { DB: D1Database; MEDIA?: R2Bucket }, projectId: string, a: CutoutAsked, made: KeptCutout["made"], now: number): Promise<void> {
  const had = await env.DB.prepare("SELECT out_key FROM film_cutouts WHERE project_id = ? AND r2_key = ? AND from_s = ?").bind(projectId, a.key, a.from).first<{ out_key: string | null }>();
  await env.DB
    .prepare("INSERT INTO film_cutouts (project_id, r2_key, from_s, till_s, out_key, w, h, grid, mid, twice, made_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(project_id, r2_key, from_s) DO UPDATE SET till_s = excluded.till_s, out_key = excluded.out_key, w = excluded.w, h = excluded.h, grid = excluded.grid, mid = excluded.mid, twice = excluded.twice, made_at = excluded.made_at")
    /* As far as was asked, wherever the file turned out to end: it isn't made again. */
    .bind(projectId, a.key, a.from, a.from + a.len, made?.key ?? null, made?.w ?? null, made?.h ?? null, made?.grid ?? null, made?.mid ?? null, made?.twice ?? null, now)
    .run();
  if (had?.out_key && had.out_key !== made?.key) await env.MEDIA?.delete(had.out_key).catch(() => undefined);
}
