/**
 * WHERE THINGS POINTED AT ARE, FOUND (src/film-follow.ts, decision 148): what
 * a film's rings, arrows and bars are on that hasn't been looked for, and the
 * asking. It goes with the faces, in the same job (src/film-faces.ts), since
 * it is the same machine and the same wait.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { POINT_AFTER_S, POINT_MOST_S, readPoint, type PointAsked, type PointTrack } from "./film-follow.ts";
import { shotsNow } from "./film-player.ts";
import { presignGet } from "./r2sign.ts";

/** Every place on the film not looked for yet, once each. */
export function pointsToFind(now: Parameters<typeof shotsNow>[0]): PointAsked[] {
  const out = new Map<string, PointAsked>();
  for (const s of shotsNow(now)) for (const p of s.seek ?? []) out.set(`${p.key} ${p.spot}`, p);
  return [...out.values()];
}

export type AskPoints = (key: string, on: string, asks: PointAsked[]) => Promise<Array<PointTrack | null>>;
/** The machine, asked about some places in one file. */
export const pointTracks = (env: Env): AskPoints => async (key, on, asks) => {
  const encoder = encoderFor(env, on);
  if (!encoder) throw new Error("the machine that follows things isn't running");
  const url = (await presignGet(env, key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
  if (!url) throw new Error("the clip can't be read from storage");
  const spans = asks.map((a) => ({ from: a.from, for: Math.min(POINT_MOST_S, a.len + POINT_AFTER_S), at: a.at, box: a.box, frame: a.frame }));
  const res = await encoder.fetch("http://container/points", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, spans }), signal: AbortSignal.timeout(10 * 60 * 1000) });
  const body = (await res.json().catch(() => null)) as { ok?: boolean; spans?: unknown[]; error?: string } | null;
  if (!res.ok || !body?.ok || !Array.isArray(body.spans) || body.spans.length !== spans.length) throw new Error((body?.error ?? "").slice(0, 200) || `following what is pointed at failed (${res.status})`);
  return body.spans.map((s) => { if (s === null) return null; const t = readPoint(s); if (!t) throw new Error("the machine's answer about where something is couldn't be read"); return t; });
};

export async function keepPoint(db: D1Database, projectId: string, a: PointAsked, track: PointTrack | null, now: number): Promise<void> {
  await db
    .prepare("INSERT INTO film_points (project_id, r2_key, spot, from_s, till_s, track, looked_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(project_id, r2_key, spot) DO UPDATE SET till_s = excluded.till_s, track = excluded.track, looked_at = excluded.looked_at")
    /* As far as was asked, wherever the file turned out to end: it isn't looked for again. */
    .bind(projectId, a.key, a.spot, a.from, a.from + a.len + POINT_AFTER_S, track ? JSON.stringify(track) : null, now)
    .run();
}
