/**
 * A FILM'S PLAN, STORED AND READ BACK (doc 22, row 9b).
 *
 * One row per project. What goes in is a plan; what comes out is a plan that
 * has been through `parseFilmPlan` again, so a row that was edited by hand or
 * written by an older shape fails visibly on the way out instead of drawing a
 * film from half a plan. Nothing derived is stored: the page computes the
 * film from this every time.
 */

import { picturesMade, piecesOf, type Pieces } from "./film-pieces.ts";
import type { MeIs } from "./screen-me.ts";
import { soundsOf, type Sounds } from "./film-studio.ts";
import { filmLayers, type LayerFile } from "./film-layers.ts";
import { rantsOf } from "./film-rant.ts";
import { namesOut, type NamesOut } from "./film-names-store.ts";
import { aboutsFor, type Abouts } from "./video-about.ts";
import { OVER_SAYS } from "./film-over.ts";
import { BEST_MOST, isVolume, LINGER_S, MUSIC_HERE, type MusicHere, hasWords, type ClipLook, ownLine, type CameraMove, CAMERA_MOVES, HEARS, type Hear, MAX_SHOT_S, MIN_BLOCK_S, aimed, SHAPES, TINS, applyShotRules, toldPlan, heldByStrict, strictShots, computeFilm, parseFilmPlan, parseSectionRule, sectionFromRows, shotEditTimes, type ComputedFilm, type FilmPlan, type PictureKind, type Receipt, type SectionRule, type Shape, type ShotOwn, type StrictWhy, type Tin } from "./film-plan.ts";
import { clipsOfFind } from "./film-crew.ts";
import { busyShots, crewFinds, fillRuns, isReal, lastRunFailed, linkFinds, missedShots, newestFinds, withFinds, type Find, type FillRun } from "./film-crew.ts";
import type { BlockRef } from "./film-needs.ts";
import { addFilmTake, filmTakes, readsIn, takeRules, type FilmTake } from "./film-takes.ts";
import type { TakeVoice } from "./film-voices.ts";
import { linesWithClips, shotOfLine, type FilmScene } from "./film-staged.ts";
import { OPENING_SAMPLE } from "./sample-scene2.ts";
import { needsDepth } from "./depth-move.ts";
import { carried, carriedKeys, carries, filesStart } from "./film-carry.ts";
import { ontoBest, CLIP_KINDS, clipOf, clipRules, clipSoundAt, filmClips, isPhoto, piecesOn, withClipSound, type FilmClip } from "./film-clips.ts";
import { isLook, LOOK_NAME, type Look } from "./picture-look.ts";
import { depthToRead, drawFailures, drawingNow, drawingRules, filmDrawings, type FilmDrawing } from "./film-drawings.ts";
import { huntRuns } from "./film-hunt-run.ts";
import { whereNow } from "./film-moved.ts";
import { ulid } from "./id.ts";
import type { LinkCheck } from "./link-check.ts";
import { addToPlan, scriptToFilm, type FilmOf, type ScriptIn } from "./film-script.ts";
import { asksIn } from "./film-finish.ts";
import { getWide, keepAsks, setWide, type Wide, type WideRule } from "./film-wide.ts";
import { planSitting, readSitting, type SitItem } from "./film-sitting.ts";
import { claimsOf, unbacked } from "./film-claims.ts";
import { createProject, type Project } from "./projects.ts";
import { ACTS, DRAWN, SEQ } from "./canvas-film.js";
import { sampleClaims } from "./sample-claims.ts";
import { daySays, RAMP_LEAST_S, rampable, readRamp, spanSays } from "./film-ramp.ts";
import { againsPlaced } from "./film-again.ts";
import { roomFor, toldSays, type Told } from "./film-told.ts";
import { cutsOut, withCutouts } from "./film-cutout.ts";
import { pointsAt, withPoints } from "./film-follow.ts";
import { breathe, exactIn, ROOM_OF, spaces, SPACE_MOST_S, type Exact } from "./film-pace.ts";
import { DOES, DOES_SAID, leastFor, MONTAGE_LEAST, MONTAGE_MOST } from "./film-montage.ts";
import { filmMusic } from "./film-music.ts";
import { startAs } from "./own-style.ts";
import { barS, beatOf, type Beat } from "./film-tempo.ts";

/**
 * WHICH SAMPLE FILM A COPY IS. 1 was design/next's eleven scenes; 2 is the
 * canvas's twenty-one (doc 22, row 9). A copy keeps the number it was made
 * with, so a person who has worked on an older sample keeps it, with
 * everything they did to it, and pressing for the sample opens the current
 * one alongside it — never written over (invariant 6).
 */
export const SAMPLE_VERSION = 2;

export async function saveFilmPlan(db: D1Database, projectId: string, plan: FilmPlan, opts: { sample?: boolean } = {}): Promise<void> {
  /* Parsed on the way in too: a plan that wouldn't read back is never written. */
  const clean = parseFilmPlan(plan);
  await db
    .prepare(
      `INSERT INTO film_plans (project_id, plan, sample, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(project_id) DO UPDATE SET plan = excluded.plan, updated_at = excluded.updated_at`,
    )
    .bind(projectId, JSON.stringify(clean), opts.sample ? SAMPLE_VERSION : 0, Date.now())
    .run();
}

/** The plan exactly as it was stored, before any shot was edited. Null when the project has none. */
export async function getPlannedFilm(db: D1Database, projectId: string): Promise<FilmPlan | null> {
  const row = await db.prepare("SELECT plan FROM film_plans WHERE project_id = ?").bind(projectId).first<{ plan: string }>();
  return row ? parseFilmPlan(JSON.parse(row.plan)) : null;
}

/**
 * The project's plan AS IT STANDS, or null when it has none: the stored plan
 * with the shots the person has edited as they now are (src/film-plan.ts,
 * `applyShotRules`). Everything reads the plan through here — the film, the
 * booth, the crew, the take that is checked against its line — so an edited
 * shot is the same shot everywhere. Throws PlanShapeError when the row is not
 * a plan.
 */
export async function getFilmPlan(db: D1Database, projectId: string): Promise<FilmPlan | null> {
  const plan = await getPlannedFilm(db, projectId);
  if (!plan) return null;
  /* How the film is told comes first, so a shot changed by hand since keeps the person's choice (src/film-plan.ts, `toldPlan`). */
  const wide = await getWide(db, projectId);
  return applyShotRules(toldPlan(plan, wide), await getFilmRules(db, projectId, plan.acts.length));
}

/**
 * "ACT 1 · THE PROMISE" → "The promise". The prototype writes its act labels
 * as eyebrows; the plan keeps the name, and the page decides how to set it.
 */
export const actName = (label: string): string => {
  const bare = label.replace(/^ACT\s+\d+\s*·\s*/i, "").trim().toLowerCase();
  return bare.charAt(0).toUpperCase() + bare.slice(1);
};

/**
 * The film the app opens with: the canvas's own (design/canvas/Studio.dc.html,
 * copied out as src/canvas-film.js) — twenty-one scenes in three acts.
 *
 * Two things the page does to its rows are done here too, on a copy:
 *
 *   - a drawing or a card Sketch hasn't made yet (not in DRAWN) is a ghost,
 *     described and not made — the canvas's own line under DRAWN;
 *   - "shoot", the canvas's word for a shot only you can film and haven't,
 *     is "wanted" on a shot of yours, which is what that already means here
 *     (an edited shot of yours is "wanted" until you film it — film-plan.ts).
 */
export function sampleFilmPlan(): FilmPlan {
  const sections = SEQ.map((s) => ({
    ...s,
    rows: s.rows.map((r, i) => {
      const row = [...r];
      if ((row[1] === "sketch" || row[1] === "card") && row[3] === "have" && !DRAWN.has(`${s.id}:${i}`)) row[3] = "ghost";
      if (row[3] === "shoot") row[3] = "wanted";
      return row;
    }),
  }));
  return parseFilmPlan({
    claim: "NASA is a medium",
    targetS: 1200,
    acts: ACTS.map((a) => actName(a)),
    sections: sections.map((s) => sectionFromRows(s, ACTS.length)),
  });
}

export const SAMPLE_TITLE = "NASA as a medium";

/**
 * A film from the person's own script (src/film-script.ts): a new project,
 * and the plan laid out from their words. Throws ScriptError, with nothing
 * written, when the script can't be laid out — the plan is made before the
 * project is.
 */
export async function createFilmFromScript(db: D1Database, userId: string, input: ScriptIn): Promise<string> {
  const { plan, links, music, over, told } = scriptToFilm(input);
  const project: Project = await createProject(db, { user_id: userId, title: input.title.trim(), kind: "essay", brief: plan.claim });
  await saveFilmPlan(db, project.id, plan);
  await putSaid(db, project.id, plan, { links, music, over, told });
  /* How they like their videos, and then what this one's script asks for, which has the last word. */
  await startAs(db, userId, project.id);
  await keepAsks(db, project.id, asksIn(input.script));
  return project.id;
}

/** The first part of a script, onto a project that has been collecting (src/material.ts): the same project, a film from here on. Throws ScriptError with nothing written. */
export async function writeOnto(db: D1Database, project: Pick<Project, "id" | "title">, script: string): Promise<void> {
  const { plan, links, music, over, told } = scriptToFilm({ title: project.title || "Untitled", script }), whose = await db.prepare("SELECT user_id FROM v2_projects WHERE id = ?").bind(project.id).first<{ user_id: string }>();
  await saveFilmPlan(db, project.id, plan);
  await putSaid(db, project.id, plan, { links, music, over, told });
  if (whose) await startAs(db, whose.user_id, project.id);
  await keepAsks(db, project.id, asksIn(script));
}

/** The clips a script itself names (src/film-cues.ts), each a link on its shot, as if pasted there; and what it says the music does. One statement, however many there are. */
export async function putSaid(db: D1Database, projectId: string, plan: FilmPlan, { links, music, over, told }: Pick<FilmOf, "links" | "music" | "over" | "told">, now = Date.now()): Promise<void> {
  if (!links.length && !music.length && !over.length && !told.length) return;
  const rows = [...links.map((l) => linkRule(plan, l)), ...music.map((m) => musicRule(plan, m)), ...over.map((o) => overRule(plan, o)), ...told.map((o) => { const l = links.find((x) => x.section === o.section && x.i === o.i)?.link; return toldRule(plan, o, roomFor(o.told, plan.sections.find((s) => s.id === o.section)!.blocks[o.i].dur, l ? 1 + (l.then?.length ?? 0) : 0)); })].map((r) => ({ id: ulid(now), rule: JSON.stringify(r) }));
  await db.prepare("INSERT INTO film_rules (id, project_id, rule, active, created_at) SELECT json_extract(m.value, '$.id'), ?2, json_extract(m.value, '$.rule'), 1, ?3 FROM json_each(?1) m ORDER BY m.key").bind(JSON.stringify(rows), projectId, now).run();
}
/** What a script asks of a clip that changes how long its shot is on for. The newest link on a shot is the one it plays. */
/** The shots that are a cut list, and how long each comes to (decision 286): every clip on it says how long it is on, and nobody talks. */
export function listsIn(film: Pick<ComputedFilm, "sections">, finds: readonly Find[]): Map<string, number> {
  const by = new Map(finds.map((f) => [`${f.ref.section}:${f.ref.i}`, f] as const)), out = new Map<string, number>();
  for (const s of film.sections) s.blocks.forEach((b, i) => {
    const f = ["breathe", "silence"].includes(b.sound.mode) ? by.get(`${s.id}:${i}`) : undefined, each = f ? clipsOfFind(f).map((c) => c.look?.for) : [];
    if (each.length && each.every((x) => x)) out.set(`${s.id}:${i}`, Math.round(each.reduce<number>((a, x) => a + x!, 0) * 1000) / 1000);
  });
  return out;
}
function marked(finds: Find[], clips: FilmClip[]): { cutIns: Set<string>; agains: Set<string>; lingers: Map<string, number> } {
  const by = new Map([...clips.filter((c) => !c.stock).map((c) => [`${c.ref.section}:${c.ref.i}`, c.look] as const), ...finds.map((f) => [`${f.ref.section}:${f.ref.i}`, f.look] as const)]), of = (k: "cutin" | "again") => new Set([...by].filter(([, l]) => l?.[k]).map(([at]) => at));
  return { cutIns: of("cutin"), agains: of("again"), lingers: new Map([...by].flatMap(([at, l]) => (l?.linger ? [[at, l.linger] as const] : []))) };
}
/** What the music does on a shot, to finish "the music …". */
export const MUSIC_SAYS: Record<MusicHere, string> = { up: "comes up", down: "goes down", none: "stops", out: "stops dead just before it and is out under it", hold: "is hold music from here to the end of the section", film: "is the video’s own again from here", plain: "does as the video has it" };
/** How a shot is told, as the script says it (src/film-told.ts), with the room it needs where it is shorter than that. */
export const toldRule = (plan: FilmPlan, o: { section: string; i: number; told: Told | null }, room: number | null = null): RuleBody => ({
  kind: "shot", section: o.section, block: o.i, device: o.told?.device ?? "held", ...(o.told?.ramp ? { ramp: o.told.ramp } : {}), ...(o.told?.montage ? { montage: o.told.montage } : {}), ...(room ? { secs: room } : {}),
  text: `“${plan.sections.find((s) => s.id === o.section)?.title ?? o.section}”, shot ${o.i + 1}: ${toldSays(o.told).replace(/^is /, "")}${room ? `, with ${room} seconds to do it in` : ""}.`,
});
export const overRule = (plan: FilmPlan, o: FilmOf["over"][number]): RuleBody => ({ kind: "shot", section: o.section, block: o.i, own: { over: o.over }, text: `“${plan.sections.find((s) => s.id === o.section)?.title ?? o.section}”, shot ${o.i + 1}: ${OVER_SAYS(o.over)}.` });
export const musicRule = (plan: FilmPlan, m: FilmOf["music"][number]): RuleBody => ({ kind: "shot", section: m.section, block: m.i, own: { music: m.music }, text: `“${plan.sections.find((s) => s.id === m.section)?.title ?? m.section}”, shot ${m.i + 1}: the music ${MUSIC_SAYS[m.music]}.` });
export const linkRule = (plan: FilmPlan, l: FilmOf["links"][number]): RuleBody => ({ kind: "link", section: l.section, block: l.i, link: l.link, text: `“${plan.sections.find((s) => s.id === l.section)?.title ?? l.section}”, shot ${l.i + 1}: linked to ${l.link.url}.` });

/**
 * The highest number a section of this film has ever had. Everything on a
 * shot is kept under its section's number, and a script changed for another
 * leaves sections behind (src/film-swap-store.ts): one of their numbers used
 * again would put their clips on somebody else's lines.
 */
export async function lastSection(db: D1Database, projectId: string): Promise<number> {
  const row = await db
    .prepare(
      `SELECT MAX(CAST(SUBSTR(id, 2) AS INTEGER)) AS n FROM (
         SELECT json_extract(s.value, '$.id') AS id FROM film_plans p, json_each(p.plan, '$.sections') s WHERE p.project_id = ?1
         UNION ALL SELECT json_extract(s.value, '$.id') FROM film_scripts w, json_each(w.was_plan, '$.sections') s WHERE w.project_id = ?1
         UNION ALL SELECT json_extract(rule, '$.section') FROM film_rules WHERE project_id = ?1
         UNION ALL SELECT json_extract(rule, '$.declared.id') FROM film_rules WHERE project_id = ?1
       ) WHERE id GLOB 's[0-9]*'`,
    )
    .bind(projectId)
    .first<{ n: number | null }>();
  return Number(row?.n ?? 0);
}

/** More of a film's script, laid out and put after what is there (src/film-script.ts, `addToPlan`). Onto the plan as stored: the rules lie on it as they did. Answers with the new sections' ids; throws ScriptError with nothing written. */
export async function addToFilm(db: D1Database, projectId: string, script: string): Promise<string[]> {
  const stored = await getPlannedFilm(db, projectId);
  if (!stored) return [];
  const { plan, added, links, music, over, told } = addToPlan(stored, script, await lastSection(db, projectId));
  await saveFilmPlan(db, projectId, plan);
  await putSaid(db, projectId, plan, { links, music, over, told });
  await keepAsks(db, projectId, asksIn(script));
  return added;
}

/**
 * The person's copy of the sample film: the one they already have, or a new
 * one. Pressing for it twice opens the same project, so the projects list
 * doesn't fill with copies of the same film. A copy of an older sample
 * (SAMPLE_VERSION) is not that copy: it stays where it is, and the current
 * sample is made beside it.
 */
export async function openSampleFilm(db: D1Database, userId: string): Promise<string> {
  const have = await db
    .prepare(
      `SELECT p.id FROM v2_projects p JOIN film_plans f ON f.project_id = p.id
       WHERE p.user_id = ? AND f.sample = ? AND p.deleted_at IS NULL
       ORDER BY p.created_at DESC LIMIT 1`,
    )
    .bind(userId, SAMPLE_VERSION)
    .first<{ id: string }>();
  if (have) return have.id;
  const plan = sampleFilmPlan();
  const project: Project = await createProject(db, { user_id: userId, title: SAMPLE_TITLE, kind: "essay", brief: plan.claim });
  await saveFilmPlan(db, project.id, plan, { sample: true });
  return project.id;
}

/** Which sample the scene film is: a new one is a new number, and the old stays where it is. */
/** A scene that opens as a film of its own: what it is called, its plan, the scene and its pictures. `by` marks the film made from it, so it opens once a person; a new one opens beside the old, which stays. */
export interface SceneSample { by: string; title: string; plan: () => FilmPlan; scene: unknown; pictures: Record<string, string>; /** The sample this one is the better version of, shot for shot. */ was?: string }

/**
 * The scene film, opened: the McLuhan section told as one continuous scene
 * (src/sample-scene.ts), the standard in design/look/ made by the app. One a
 * person, however often it is asked for.
 */
export async function openSampleScene(db: D1Database, userId: string, sample: SceneSample = OPENING_SAMPLE): Promise<string> {
  const have = await db
    .prepare("SELECT p.id FROM v2_projects p JOIN film_scenes s ON s.project_id = p.id WHERE p.user_id = ? AND s.made_by = ? AND p.deleted_at IS NULL ORDER BY p.created_at DESC LIMIT 1")
    .bind(userId, sample.by)
    .first<{ id: string }>();
  if (have) return have.id;
  const plan = sample.plan();
  const section = plan.sections[0].id;
  /* The version before, if the person has done no more than bring its clip (a link pasted and a shot's length are rules, and stay): the new words and scene go on that film, so a clip already on it isn't asked for twice. What is done to other parts is no reason not to. The old scene keeps its row. */
  const old = sample.was
    ? await db
      .prepare(
        `SELECT p.id FROM v2_projects p JOIN film_scenes s ON s.project_id = p.id
          WHERE p.user_id = ? AND s.made_by = ? AND p.deleted_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM film_scenes n WHERE n.project_id = p.id AND n.section = s.section AND n.created_at > s.created_at)
            AND NOT EXISTS (
              SELECT 1 FROM film_rules r WHERE r.project_id = p.id
                AND COALESCE(json_extract(r.rule, '$.section'), s.section) = s.section
                AND json_extract(r.rule, '$.kind') <> 'link'
                AND NOT (json_extract(r.rule, '$.kind') = 'shot' AND json_extract(r.rule, '$.secs') IS NOT NULL AND json_extract(r.rule, '$.device') IS NULL))
          ORDER BY p.created_at DESC LIMIT 1`,
      )
      .bind(userId, sample.was)
      .first<{ id: string }>()
    : null;
  if (old) {
    /* Only its own part is written again: a part the person has added since stays as it is. */
    const was = (await getPlannedFilm(db, old.id)) ?? plan;
    await saveFilmPlan(db, old.id, { ...was, sections: was.sections.map((x) => (x.id === section ? plan.sections[0] : x)) });
    await saveFilmScene(db, old.id, { section, scene: sample.scene, pictures: sample.pictures }, sample.by);
    return old.id;
  }
  const project: Project = await createProject(db, { user_id: userId, title: sample.title, kind: "essay", brief: plan.claim });
  await saveFilmPlan(db, project.id, plan);
  await saveFilmScene(db, project.id, { section: plan.sections[0].id, scene: sample.scene, pictures: sample.pictures }, sample.by);
  return project.id;
}

/**
 * A section told as one scene has its picture: none of its shots is waiting for one of its own.
 *
 * EXCEPT A SHOT CHANGED SINCE (decision 73). The scene was written for the
 * shots as they were. A shot whose picture a person changes after that is
 * theirs again: it keeps what it has and what it lacks, so its page asks
 * for what it needs (Scout, a clip, a drawing) and the film counts it, and
 * it is marked `apart` for the player. It used to be called made whatever
 * was asked of it: a shot changed to "found by Scout" in a scene said "the
 * picture is in" over an empty frame, with no way to send Scout. A scene
 * made again after the change is the newer word, and covers it again.
 */
function scenesMade(film: ComputedFilm, scenes: FilmScene[], rules: SectionRule[] = []): ComputedFilm {
  if (!scenes.length) return film;
  /* The newest scene on a section is the one that plays, and the shot whose clip it has a window for still wants its clip: only a file makes that one made. */
  const told = new Map(scenes.map((s) => [s.section, s.scene])), madeAt = new Map(scenes.map((s) => [s.section, s.at]));
  const changed = shotEditTimes(rules).picture;
  return {
    ...film,
    sections: film.sections.map((s) =>
      told.has(s.id)
        ? {
            ...s,
            blocks: s.blocks.map((b, i) =>
              (changed.get(`${s.id}:${i}`) ?? 0) > (madeAt.get(s.id) ?? 0)
                ? { ...b, apart: true as const }
                : linesWithClips(told.get(s.id)).some((l) => shotOfLine(s.blocks, l) === i) && CLIP_KINDS.includes(b.picture.kind)
                  ? b
                  : { ...b, picture: { ...b.picture, status: "approved" as const } },
            ),
          }
        : s,
    ),
  };
}

/** The film's scenes that are on, oldest first: the newest on a section is the one that plays. */
export async function filmScenes(db: D1Database, projectId: string): Promise<FilmScene[]> {
  const { results } = await db
    .prepare("SELECT id, section, scene, pictures, about, created_at FROM film_scenes WHERE project_id = ? AND off_at IS NULL ORDER BY created_at, rowid")
    .bind(projectId)
    .all<{ id: string; section: string; scene: string; pictures: string; about: string | null; created_at: number }>();
  return (results ?? []).map((r) => ({ id: r.id, section: r.section, scene: JSON.parse(r.scene), pictures: JSON.parse(r.pictures) as Record<string, string>, ...(r.about ? { about: JSON.parse(r.about) as FilmScene["about"] } : {}), at: r.created_at }));
}

/** A scene put on a section. A new row: the ones before it stay. */
export async function saveFilmScene(db: D1Database, projectId: string, s: { section: string; scene: unknown; pictures: Record<string, string>; about?: FilmScene["about"] }, by: string | null = null, now = Date.now()): Promise<void> {
  await db
    .prepare("INSERT INTO film_scenes (id, project_id, section, scene, pictures, about, made_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(ulid(now), projectId, s.section, JSON.stringify(s.scene), JSON.stringify(s.pictures), s.about && Object.keys(s.about).length ? JSON.stringify(s.about) : null, by, now)
    .run();
}

/** A section's scene taken off: every one it has had, so an older one doesn't come back. They keep their rows. Says how many were on. */
export async function dropFilmScene(db: D1Database, projectId: string, section: string, now = Date.now()): Promise<number> {
  return Number((await db.prepare("UPDATE film_scenes SET off_at = ? WHERE project_id = ? AND section = ? AND off_at IS NULL").bind(now, projectId, section).run()).meta?.changes ?? 0);
}

/**
 * A film-wide rule switched, from wherever it was said (the Rules lens, a
 * direction, the conversation). It is `setWide`, and one thing more: the
 * first time a sample film is told to check its facts, the canvas's
 * fact-check arrives with the rule (`seedSampleClaims`).
 */
export async function switchWide(db: D1Database, projectId: string, rule: WideRule, on: boolean, now = Date.now()): Promise<boolean> {
  const changed = await setWide(db, projectId, rule, on, now);
  if (changed && rule === "facts" && on) await seedSampleClaims(db, projectId, now);
  return changed;
}

/**
 * The canvas's fact-check, on the sample (src/sample-claims.ts): each claim
 * a rule on the line that makes it, with its source and how it stands.
 *
 * They arrive when "Check the facts" is switched on, not when the sample is
 * made: until then they would be twenty-five sentences in the film's rules
 * about something the film isn't doing. And they arrive once — only on a
 * sample, only where nobody has marked a claim, ever, and only on a line
 * that still says what the canvas's says. A sample somebody has rewritten
 * or fact-checked themselves is theirs. Returns how many landed.
 */
export async function seedSampleClaims(db: D1Database, projectId: string, now = Date.now()): Promise<number> {
  const row = await db.prepare("SELECT sample FROM film_plans WHERE project_id = ?").bind(projectId).first<{ sample: number }>();
  if (!row?.sample) return 0;
  const plan = await getFilmPlan(db, projectId);
  if (!plan) return 0;
  if ((await getFilmRules(db, projectId, plan.acts.length)).some((r) => r.kind === "claim")) return 0;
  let n = 0;
  for (const c of sampleClaims()) {
    const b = plan.sections.find((s) => s.id === c.section)?.blocks[c.block];
    if (!b || !hasWords(b) || b.sound.text !== c.line) continue;
    await addFilmRule(db, projectId, c.rule, plan.acts.length, now + n++);
  }
  return n;
}

/**
 * The person's films, newest first. A page the product cannot list is a page
 * nothing can find — scripts/surfaces.cjs reaches /p/:id/film through this,
 * the way it reaches a plan through /api/plans.
 */
export async function listFilms(db: D1Database, userId: string): Promise<Array<{ id: string; title: string; sample: boolean }>> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.title, f.sample FROM v2_projects p JOIN film_plans f ON f.project_id = p.id
       WHERE p.user_id = ? AND p.deleted_at IS NULL ORDER BY p.updated_at DESC`,
    )
    .bind(userId)
    .all<{ id: string; title: string; sample: number }>();
  /* `sample` says which is the person's copy of the current sample film, now that a film can be their own. */
  return (results ?? []).map((r) => ({ id: r.id, title: r.title, sample: r.sample === SAMPLE_VERSION }));
}

// ── the film's rules ─────────────────────────────────────────────────────

/** What a rule is, without the two things storage keeps beside it. */
export type RuleBody = Omit<SectionRule, "id" | "on">;

/** A new rule, on. Checked through the closed schema first, so a rule that wouldn't read back is never written. */
export async function addFilmRule(db: D1Database, projectId: string, rule: RuleBody, actCount: number, now = Date.now()): Promise<string> {
  const id = ulid(now);
  const clean = parseSectionRule(rule, id, true, actCount);
  const { id: _id, on: _on, ...body } = clean;
  await db
    .prepare("INSERT INTO film_rules (id, project_id, rule, active, created_at) VALUES (?, ?, ?, 1, ?)")
    .bind(id, projectId, JSON.stringify(body), now)
    .run();
  return id;
}

/**
 * Every rule the film has had, in the order they were said, on and off — as
 * the film obeys them: in a film set to Strict, a rule that would put a
 * generated picture over a claim or a real shot is held, which reads as off
 * (src/film-plan.ts, `heldByStrict`). Everything reads the rules through
 * here, so the plan, the film, the player and the export all see the same.
 */
export async function getFilmRules(db: D1Database, projectId: string, actCount: number): Promise<SectionRule[]> {
  const { results } = await db
    .prepare("SELECT id, rule, active, created_at FROM film_rules WHERE project_id = ? ORDER BY created_at, rowid")
    .bind(projectId)
    .all<{ id: string; rule: string; active: number; created_at: number }>();
  const rules = (results ?? []).map((r) => ({ .../* A rule that is off can be from a script with more acts than this one. */ parseSectionRule(JSON.parse(r.rule), r.id, r.active === 1, r.active === 1 ? actCount : Infinity), at: r.created_at }));
  /* Only a film with a rule that makes a shot generated has anything to hold. */
  if (!rules.some((r) => r.on && r.kind === "shot" && r.picture?.kind === "gen")) return rules;
  if (!(await getWide(db, projectId)).strict) return rules;
  const planned = await getPlannedFilm(db, projectId);
  return planned ? heldByStrict(planned, rules) : rules;
}

/**
 * THE MOMENTS MADE TO BE FELT, CHOSEN AS GENERATED STILLS (Fill's one
 * choice, src/ui/pages/fill.ts): each of those shots becomes a generated
 * shot by a rule of its own, showing what it already showed — the same rule
 * the shot's page writes, so each can be put back as planned on its own.
 * Only a drawing under a breath or a silence is a mood; anything else in
 * the list is left alone. Returns the shots that are now generated.
 */
export async function generateMoods(db: D1Database, projectId: string, plan: FilmPlan, refs: BlockRef[], now = Date.now()): Promise<BlockRef[]> {
  const out: BlockRef[] = [];
  for (const [k, ref] of refs.entries()) {
    const b = plan.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
    if (!b || b.picture.kind !== "sketch" || (b.sound.mode !== "breathe" && b.sound.mode !== "silence")) continue;
    await editShot(db, projectId, plan, ref, { kind: "gen", what: b.picture.what }, now + k);
    out.push(ref);
  }
  return out;
}

/**
 * THE SHOTS A DIRECTION ASKED TO HAVE GENERATED (src/film-direction.ts, its
 * `gen` step): each drawing among them becomes a generated shot by a rule
 * of its own, showing what it already showed; one already chosen as
 * generated is left as it is. Anything else — a card, whose words are its
 * picture, or a real shot — is not made generated by a direction. Returns
 * the shots that are generated now, in the order given, to be sent.
 */
export async function generateShots(db: D1Database, projectId: string, plan: FilmPlan, refs: BlockRef[], now = Date.now(), look?: Look): Promise<BlockRef[]> {
  const out: BlockRef[] = [];
  for (const [k, ref] of refs.entries()) {
    const b = plan.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
    if (!b || (b.picture.kind !== "sketch" && b.picture.kind !== "gen")) continue;
    /* A look asked for these shots alone (a direction given inside one scene) is each shot's own, by its rule; the film's rule is left alone. */
    if (b.picture.kind === "sketch" || look) await editShot(db, projectId, plan, ref, { kind: "gen", what: b.picture.what, ...(look ? { look } : {}) }, now + k * 3);
    out.push(ref);
  }
  return out;
}

/**
 * Why a strict film keeps a generated picture off this shot, or null — the
 * film isn't set to Strict, or nothing does (src/film-plan.ts, `strictShots`).
 * `rules` is the film's rules as `getFilmRules` gives them.
 */
export async function strictFor(db: D1Database, projectId: string, wide: Wide, rules: SectionRule[], ref: BlockRef): Promise<StrictWhy | null> {
  if (!wide.strict) return null;
  const planned = await getPlannedFilm(db, projectId);
  return planned ? strictShots(planned, rules).get(`${ref.section}:${ref.i}`) ?? null : null;
}

/** A second more or less before a section, on top of what it was asked to have (src/film-pace.ts). Back to nothing, its rules are switched off. */
export async function addSpace(db: D1Database, projectId: string, section: string, by: number, now = Date.now()): Promise<number> {
  const plan = await getFilmPlan(db, projectId);
  if (!plan) return 0;
  const rules = await getFilmRules(db, projectId, plan.acts.length), secs = Math.max(0, Math.min(SPACE_MOST_S, (spaces(rules).get(section) ?? 0) + by));
  for (const r of rules) if (r.on && r.kind === "space" && r.section === section) await setFilmRule(db, projectId, String(r.id), false);
  if (secs) await addFilmRule(db, projectId, { kind: "space", section, secs, text: `${secs} more ${secs === 1 ? "second" : "seconds"} before this section` }, plan.acts.length, now);
  return secs;
}

/** How the person who recorded the screen on a shot is in it: filling it, left out, or, with neither, in its corner (src/screen-me.ts). On the clip, and on the link it came by. */
export async function setClipMe(db: D1Database, projectId: string, plan: FilmPlan, ref: BlockRef, is: MeIs | null, now = Date.now()): Promise<boolean> {
  const clip = clipOf(await filmClips(db, projectId), ref);
  if (!clip?.me || (clip.look?.me ?? null) === is) return false;
  const turn = (k: ClipLook | null | undefined): ClipLook | null => { const { me: _was, ...rest } = k ?? {}, next: ClipLook = is ? { ...rest, me: is } : rest; return Object.keys(next).length ? next : null; };
  await db.prepare("UPDATE film_clips SET look = ? WHERE id = ? AND project_id = ?").bind(turn(clip.look) ? JSON.stringify(turn(clip.look)) : null, clip.id, projectId).run();
  const link = (await getFilmRules(db, projectId, plan.acts.length)).filter((r) => r.on && r.kind === "link" && r.section === ref.section && r.block === ref.i).at(-1)?.link;
  if (link && link.url === clip.stock?.url) {
    const { look, ...rest } = link, next = turn(look);
    await addFilmRule(db, projectId, linkRule(plan, { ...ref, link: { ...rest, ...(next ? { look: next } : {}) } }), plan.acts.length, now);
  }
  return true;
}

/** Stop the clip on a shot (decision 108), or make one that is heard a line cut in to answer what was just said (decision 116), or neither: on the clip, and on the link it came by, so the script says so too. */
export async function setClipMark(db: D1Database, projectId: string, plan: FilmPlan, ref: BlockRef, mark: "freeze" | "cutin" | "linger" | "whole" | "rant", on: boolean, now = Date.now()): Promise<boolean> {
  const clip = clipOf(await filmClips(db, projectId), ref);
  if (!clip || clip.ownSound !== (mark !== "freeze") || isPhoto(clip) || Boolean(clip.look?.[mark]) === on) return false;
  const turn = (k: ClipLook | null | undefined): ClipLook | null => { const { [mark]: _was, ...rest } = k ?? {}, next: ClipLook = on ? { ...rest, [mark]: mark === "linger" ? LINGER_S : true } : rest; return Object.keys(next).length ? next : null; };
  await db.prepare("UPDATE film_clips SET look = ? WHERE id = ? AND project_id = ?").bind(turn(clip.look) ? JSON.stringify(turn(clip.look)) : null, clip.id, projectId).run();
  const link = (await getFilmRules(db, projectId, plan.acts.length)).filter((r) => r.on && r.kind === "link" && r.section === ref.section && r.block === ref.i).at(-1)?.link;
  if (link && link.url === clip.stock?.url) {
    const { look, ...rest } = link, next = turn(look);
    await addFilmRule(db, projectId, linkRule(plan, { ...ref, link: { ...rest, ...(next ? { look: next } : {}) } }), plan.acts.length, now);
  }
  return true;
}

/** Hold the faces in a shot's clips, or don't (decision 114). Said on the link they came by, which is what the script reads, and on the file itself where there is no link. */
export const setClipFace = (db: D1Database, projectId: string, plan: FilmPlan, ref: BlockRef, on: boolean, now = Date.now()): Promise<boolean> => setAllClips(db, projectId, plan, ref, "face", on, now);
/** Start a shot's clips on the best moment of the face in them, or where they were told to (decision 161). With `cut`, only that one of them, and on its `n`th best. One that is heard starts on its words. */
export async function setClipBest(db: D1Database, projectId: string, plan: FilmPlan, ref: BlockRef, on: boolean, now = Date.now(), one?: { cut: number; n: number }): Promise<boolean> {
  const c = clipOf(await filmClips(db, projectId), ref);
  if (!c || c.ownSound) return false;
  if (!one) return setAllClips(db, projectId, plan, ref, "best", on, now);
  const link = (await getFilmRules(db, projectId, plan.acts.length)).filter((r) => r.on && r.kind === "link" && r.section === ref.section && r.block === ref.i).at(-1)?.link, n = Math.max(1, Math.min(BEST_MOST, Math.round(one.n)));
  if (!link || !c.stock) return setAllClips(db, projectId, plan, ref, "best", on, now, null, n);
  const say = <T extends { look?: ClipLook }>(l: T, k: number): T => (k === one.cut ? { ...l, look: { ...l.look, best: n } } : l);
  await addFilmRule(db, projectId, linkRule(plan, { ...ref, link: { ...say(link, 0), ...(link.then ? { then: link.then.map((l, k) => say(l, k + 1)) } : {}) } }), plan.acts.length, now);
  return true;
}
/** The clip that is heard on a shot, turned up or down (decision 252): by its link, which is what the script says, or on the clip where it came by none. 0 leaves it to Studio sound. */
export async function setClipVolume(db: D1Database, projectId: string, plan: FilmPlan, ref: BlockRef, volume: number, now = Date.now()): Promise<boolean> {
  const clip = clipOf(await filmClips(db, projectId), ref);
  if (!clip || isPhoto(clip) || !clip.ownSound || (volume !== 0 && !isVolume(volume))) return false;
  const put = (k: ClipLook | null | undefined): ClipLook | undefined => { const { volume: _was, ...kept } = k ?? {}, next: ClipLook = { ...kept, ...(volume ? { volume } : {}) }; return Object.keys(next).length ? next : undefined; };
  const link = (await getFilmRules(db, projectId, plan.acts.length)).filter((r) => r.on && r.kind === "link" && r.section === ref.section && r.block === ref.i).at(-1)?.link;
  if (link && clip.stock && link.url === clip.stock.url) { const { look: _look, ...rest } = link, look = put(link.look); await addFilmRule(db, projectId, linkRule(plan, { ...ref, link: { ...rest, ...(look ? { look } : {}) } }), plan.acts.length, now); }
  const look = put(clip.look);
  await db.prepare("UPDATE film_clips SET look = ? WHERE id = ? AND project_id = ?").bind(look ? JSON.stringify(look) : null, clip.id, projectId).run();
  return true;
}
/** All of a line's clips on at once, or one after another (decision 119). Only a line with several, all by link, has a script to say it in. */
export async function setClipsBeside(db: D1Database, projectId: string, plan: FilmPlan, ref: BlockRef, on: boolean, now = Date.now(), /** From side to side, where there are two (decision 156). */ /** Or on old screens. */ way: "swing" | "old" | null = null): Promise<boolean> {
  const link = (await getFilmRules(db, projectId, plan.acts.length)).filter((r) => r.on && r.kind === "link" && r.section === ref.section && r.block === ref.i).at(-1)?.link;
  return link?.then?.length && ![link, ...link.then].some((l) => l.look?.freeze || l.look?.place || l.look?.cover) ? (way !== "swing" || link.then.length === 1) ? setAllClips(db, projectId, plan, ref, "beside", on, now, way) : false : false;
}
async function setAllClips(db: D1Database, projectId: string, plan: FilmPlan, ref: BlockRef, key: "face" | "beside" | "best", on: boolean, now: number, way: "swing" | "old" | null = null, best = 1): Promise<boolean> {
  const clips = await filmClips(db, projectId), clip = clipOf(clips, ref);
  if (!clip || isPhoto(clip)) return false;
  const turn = (k: ClipLook | null | undefined): ClipLook | undefined => { const { [key]: _was, ...kept } = k ?? {}, { swing: _s, old: _o, ...flat } = kept as ClipLook, rest: ClipLook = key === "beside" ? flat : kept, next: ClipLook = on && !k?.freeze && !k?.place ? { ...rest, [key]: key === "best" ? best : true, ...(way ? { [way]: true as const } : {}) } : rest; return Object.keys(next).length ? next : undefined; };
  const link = (await getFilmRules(db, projectId, plan.acts.length)).filter((r) => r.on && r.kind === "link" && r.section === ref.section && r.block === ref.i).at(-1)?.link;
  if (link && clip.stock && [link.url, ...(link.then ?? []).map((n) => n.url)].includes(clip.stock.url)) {
    const say = <T extends { look?: ClipLook }>({ look, ...rest }: T) => { const next = turn(look); return { ...rest, ...(next ? { look: next } : {}) } as T; };
    await addFilmRule(db, projectId, linkRule(plan, { ...ref, link: { ...say(link), ...(link.then ? { then: link.then.map(say) } : {}) } }), plan.acts.length, now);
    return true;
  }
  const next = turn(clip.look);
  await db.prepare("UPDATE film_clips SET look = ? WHERE id = ? AND project_id = ?").bind(next ? JSON.stringify(next) : null, clip.id, projectId).run();
  return true;
}

/** Switch a rule off or back on. Never a delete (invariant 6). False when there's no such rule on this film. */
export async function setFilmRule(db: D1Database, projectId: string, ruleId: string, on: boolean): Promise<boolean> {
  const r = await db
    .prepare("UPDATE film_rules SET active = ? WHERE id = ? AND project_id = ?")
    .bind(on ? 1 : 0, ruleId, projectId)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

// ── the film as it stands: plan, rules and the crew's work ─────────────────


export interface FilmNow {
  /** What was done to its sound (src/film-studio.ts). Absent with Studio sound off: everything is heard as it came. */
  sounds?: Sounds;
  /** The music made out of somebody's own words, by its mark (src/film-rant.ts). */
  rants?: ReadonlyMap<string, string>;
  /** The files sent for the layers of its music (src/film-layers.ts). */
  layers?: LayerFile[];
  /** What was drawn for it from scratch, in code (src/film-pieces.ts). */
  pieces?: Pieces;
  /** Which of its recordings are distorted, as far as anybody has looked (src/film-redo.ts). */
  louds?: Sounds["louds"];
  hows?: Sounds["hows"];
  /** The sections told as one scene (src/film-staged.ts). */
  scenes: FilmScene[];
  film: ComputedFilm;
  rules: SectionRule[];
  finds: Find[];
  /** Fill's Scout runs, newest first — what a direction reads its progress off. */
  runs: FillRun[];
  /** Shots a run still working is out for, as "section:index". */
  busy: Set<string>;
  /** The newest fill run failed. */
  failed: boolean;
  /** Shots the newest finished run came back without. */
  missed: BlockRef[];
  /** Every take of every line, oldest first. */
  takes: FilmTake[];
  /** Every drawing Sketch has made or is making, oldest first. */
  drawings: FilmDrawing[];
  /** Every clip of the person's own still on a shot, oldest first (src/film-clips.ts). */
  clips: FilmClip[];
  /** Shots whose newest drawing failed, and why. */
  drawFailed: Array<{ ref: BlockRef; why: string }>;
  /** Where the film-wide rules stand: credits, dissolves, captions. */
  wide: Wide;
  /** The scenes watched through at least once (src/film-scenes.ts, the fifth step). */
  /** Names to be kept out of it, and where they are (src/film-names.ts). */
  names?: NamesOut;
  /** Whose the videos it is made from are, and when they were put up (src/video-about.ts). */
  abouts?: Abouts;
  /** The beat of the film's music, once listened to and found (src/film-tempo.ts): what a montage cut to music cuts on. */
  beat: Beat | null;
  watched: Set<string>;
}

/**
 * The film, from its plan and everything stored against it — THE one
 * composition, used by filmNow and by the film page, so the two can't put
 * things in a different order. Sketch's ghosts first, then the drawings, the
 * person's rules, the takes and the crew's finds, by time.
 */
export function filmFrom(base: FilmPlan, parts: { rules?: SectionRule[]; finds?: Find[]; takes?: FilmTake[]; drawings?: FilmDrawing[]; clips?: FilmClip[]; scenes?: FilmScene[]; /** The film-wide rules, for the ones that time it. */ wide?: Wide } = {}): ComputedFilm {
  const p = stillTrue(parts), scenes = parts.scenes ?? [];
  /* A shot heard in its clip's own sound is that in the plan, and a take of its line sizes nothing and marks nothing (src/film-clips.ts, `withClipSound`). */
  const own = clipSoundAt(base, p.clips);
  const plan = withClipSound(base, p.clips);
  const takes = own.size ? p.takes.filter((t) => !own.has(`${t.ref.section}:${t.ref.i}`)) : p.takes;
  const setAt = shotEditTimes(p.rules).length;
  /* A clip nobody talks over, told to a part of a second. */
  const quietPart = (section: string, i: number): Exact | null => {
    const l = p.rules.filter((r) => r.on && r.kind === "link" && r.section === section && r.block === i).at(-1)?.link, s = l?.tillS === undefined ? 0 : Math.round((l.tillS - (l.atS ?? 0)) * 100) / 100;
    return l && s > 0 && !Number.isInteger(s) && !l.then ? { s, from: l.url } : null;
  };
  /* Last of all, once every shot has its length: the breaths between them (src/film-pace.ts). */
  const timed = (film: ComputedFilm): ComputedFilm => breathe(film, { on: Boolean(parts.wide?.pace), room: ROOM_OF[parts.wide?.room ?? "usual"], scenes: new Set(scenes.map((s) => s.section)), rules: p.rules, ...marked(p.finds, p.clips), reads: readsIn(takes, setAt), lists: listsIn(film, p.finds), ...(parts.wide?.joins ? { exact: exactIn(film, (section, i) => { const c = clipOf(p.clips, { section, i }); return c?.ownSound && c.look?.stop ? { s: c.look.stop, from: c.stock?.url ?? c.key, ...(c.look.cutin || c.look.again ? { line: true as const } : {}) } : quietPart(section, i); }) } : {}) });
  const rules = [...drawingRules(plan, p.drawings), ...p.rules, ...pickKeeps(p.rules, p.drawings), ...takeRules(takes, plan, setAt)];
  /* A clip fills the shot it is on, where that shot is still one a clip can fill: worked out on the film as it stands without clips (src/film-clips.ts, `clipRules`). */
  if (!p.clips.length) return timed(scenesMade(computeFilm(plan, withFinds(rules, p.finds)), scenes, p.rules));
  return timed(scenesMade(computeFilm(plan, withFinds([...rules, ...clipRules(computeFilm(plan, withFinds(rules, p.finds)), p.clips)], p.finds)), scenes, p.rules));
}

/** The pick that stands for each shot, of one kind: the newest that is on. */
function picksOf(rules: SectionRule[], field: "take" | "drawing"): Map<string, SectionRule> {
  const out = new Map<string, SectionRule>();
  for (const r of rules) if (r.on && r.kind === "pick" && r[field] && r.block !== undefined) out.set(`${r.section}:${r.block}`, r);
  return out;
}

/**
 * THE ONE IN THE FILM, FIRST — then anything made since. Everything that
 * reads a line's take or a shot's drawing takes the last of its shot's in
 * the list (takeRules, drawingOf, the player). So the picked one is put
 * where it would be had it been made when it was picked: after everything
 * older than the pick, before anything newer. A take recorded after you
 * picked an old one is the newest again, as a new take should be.
 */
export function picked<T extends { id: string; ref: BlockRef; at: number }>(items: T[], rules: SectionRule[], field: "take" | "drawing"): T[] {
  const picks = picksOf(rules, field);
  const when = (x: T) => {
    const p = picks.get(`${x.ref.section}:${x.ref.i}`);
    return p && p[field] === x.id ? Math.max(x.at, p.at ?? 0) : x.at;
  };
  return items.map((x, k) => ({ x, k, t: when(x) })).sort((a, b) => a.t - b.t || a.k - b.k).map((y) => y.x);
}

/** A drawing picked is a drawing chosen: kept, as of when it was picked. */
function pickKeeps(rules: SectionRule[], drawings: FilmDrawing[]): SectionRule[] {
  return [...picksOf(rules, "drawing").values()]
    .filter((r) => drawings.some((d) => d.id === r.drawing && d.state === "done" && d.ref.section === r.section && d.ref.i === r.block))
    .map((r) => ({ id: `pick:${r.id}`, on: true, kind: "picture" as const, section: r.section, block: r.block, status: "approved" as const, at: r.at }));
}

type Parts = { rules?: SectionRule[]; finds?: Find[]; takes?: FilmTake[]; drawings?: FilmDrawing[]; clips?: FilmClip[] };

/** The words an edit put on a shot, the newest that is on. A line of somebody's recording stands only while they are its own words: switch that edit off, or write another, and the recording is off the shot with nothing else to undo (src/film-voices.ts). */
const lineNow = (rules: SectionRule[], ref: BlockRef): string | null => {
  let on: SectionRule | null = null;
  for (const r of rules) if (r.on && r.kind === "shot" && r.line !== undefined && r.section === ref.section && r.block === ref.i && (!on || (r.at ?? 0) >= (on.at ?? 0))) on = r;
  return on?.line ?? null;
};

/**
 * What is still true of the film once its shots have been edited. A drawing,
 * a find or a keep made before a shot's picture was changed was for the old
 * picture; a take recorded before a line was rewritten is of the old words.
 * They are left out — not deleted: switch the edit off and they are back
 * (src/film-plan.ts, `shotEditTimes`).
 */
export function stillTrue(parts: Parts): Required<Parts> {
  const rules = parts.rules ?? [];
  const t = shotEditTimes(rules);
  const k = (r: BlockRef) => `${r.section}:${r.i}`;
  const after = (m: Map<string, number>, ref: BlockRef, at: number) => at >= (m.get(k(ref)) ?? 0);
  return {
    rules: rules.filter((r) => r.kind !== "picture" || r.block === undefined || after(t.picture, { section: r.section, i: r.block }, r.at ?? Infinity)),
    finds: (parts.finds ?? []).filter((f) => after(t.picture, f.ref, f.at)),
    /* What is still true, with the one picked put first (`picked`). */
    drawings: picked((parts.drawings ?? []).filter((d) => after(t.picture, d.ref, d.at)), rules, "drawing"),
    takes: picked((parts.takes ?? []).filter((x) => after(t.line, x.ref, x.at) && (!x.voice || lineNow(rules, x.ref) === x.voice.says)), rules, "take"),
    /* A clip put on a shot before its picture was changed was put on another picture. */
    clips: (parts.clips ?? []).filter((c) => after(t.picture, c.ref, c.at)).map((c) => {
      /* One cut on its words goes out after the last of them, until somebody gives its shot a length. */
      if (!c.words || after(t.length, c.ref, c.words.at)) return c;
      const { stop: _stop, ...look } = c.look ?? {};
      return { ...c, look, words: { ...c.words, hand: true as const } };
    }),
  };
}

/** The ways a shot's picture can be changed to from the shot page. */
export const SHOT_KINDS = ["sketch", "wanted", "you", "card", "hold", "gen"] as const;
export type ShotKind = (typeof SHOT_KINDS)[number];

/** What a rule says the camera does, to finish "the camera …". */
export const MOVE_SAYS: Record<CameraMove, string> = { in: "pushes in slowly", left: "drifts left", right: "drifts right", punch: "punches in to a detail", still: "holds still", parallax: "slides past, near things moving more than far ones", rack: "pulls focus", read: "moves in on a passage to read", reveal: "pulls back from a detail", table: "drifts over it, lying on a table under a light" };

/** What the shot page asks of a shot's own choices: each as it was shown, and as it was left. */
export interface OwnAsk {
  credit?: { to: boolean; was: boolean };
  captions?: { to: boolean; was: boolean };
  tin?: { to: string; was: string };
  music?: { to: string; was: string };
}

/**
 * A shot edited: what its picture is, and the words of its line. Each is a
 * rule of its own, so the old words can be put back without undoing the
 * picture — and only what actually changed is written. `plan` is the plan as
 * it stands. Returns how many rules were added.
 */
export async function editShot(
  db: D1Database,
  projectId: string,
  plan: FilmPlan,
  ref: BlockRef,
  to: { kind?: string; what?: string; line?: string; device?: string; /** For a speed ramp: the stretch it races through, in the person's words, and the day it starts on (src/film-ramp.ts). */ rampSpan?: string; rampFrom?: string; /** For a montage: whether its cuts arrive torn, and whether it counts down (src/film-montage.ts). */ montage?: { does?: string; glitch?: boolean; count?: boolean; music?: boolean; beeps?: boolean }; secs?: number; secsWas?: number; own?: OwnAsk; move?: string; /** What the page showed the camera doing, for a shot with none of its own. */ moveWas?: string; focus?: { x: number; y: number }; noGen?: boolean; /** What is heard on it: "line", "music" or "silence". */ hear?: string; /** The shot has a photo of the person's own on it (src/film-clips.ts). */ still?: boolean; shape?: string; look?: string; lookWas?: string },
  now = Date.now(),
): Promise<number> {
  const sec = plan.sections.find((s) => s.id === ref.section);
  const b = sec?.blocks[ref.i];
  if (!sec || !b) return 0;
  const name = `“${sec.title}”, shot ${ref.i + 1}`;
  let n = 0;
  const what = (to.what ?? "").trim().slice(0, 400);
  /* A strict film keeps a generated picture off this shot (`strictFor`): the way isn't taken, and the page says why. */
  const kind = (SHOT_KINDS as readonly string[]).includes(to.kind ?? "") && !(to.kind === "gen" && to.noGen) ? (to.kind as PictureKind) : null;
  /* Something real that Scout has found, or is still out for, is the same kind as "wanted". */
  const same = (a: PictureKind, c: PictureKind) => a === c || (c === "wanted" && (a === "found" || a === "archive"));
  const repictured = Boolean(kind && what && (!same(b.picture.kind, kind as PictureKind) || what !== b.picture.what));
  if (kind && repictured) {
    await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, picture: { kind, what }, text: `${name}: the picture is now “${what}”.` }, plan.acts.length, now);
    n += 1;
  }
  const line = (to.line ?? "").replace(/\s+/g, " ").trim().slice(0, 2000);
  if (line && ownLine(b) && line !== b.sound.text) {
    await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, line, text: `${name}: the line is rewritten.` }, plan.acts.length, now + n);
    n += 1;
  }
  /* What is heard on it (src/film-plan.ts, HEARS): only a change is written, and the line can only be put back where there is one to put back. */
  const hear = (HEARS as readonly string[]).includes(to.hear ?? "") ? (to.hear as Hear) : null;
  const hearNow: Hear = b.sound.mode === "breathe" ? "music" : b.sound.mode === "silence" ? "silence" : "line";
  if (hear && b.sound.mode !== "sync" && hear !== hearNow && (hear !== "line" || b.heard)) {
    const says = hear === "music" ? "the music carries it" : hear === "silence" ? "silence" : "its line is back";
    await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, hear, text: `${name}: ${says}.` }, plan.acts.length, now + n);
    n += 1;
  }
  /* How it's told: only your own line can move, and only a change is written. */
  const device = to.device === "kinetic" || to.device === "held" ? to.device : null;
  if (device && (ownLine(b) || (device === "held" && b.device)) && device !== (b.device ?? "held")) {
    await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, device, text: `${name}: ${device === "kinetic" ? "told with words that move" : "held, as planned"}.` }, plan.acts.length, now + n);
    n += 1;
  }
  /* A speed ramp: the stretch it races through is read from the person's words. Words that say no stretch write nothing, and the page says so (rampAsk). */
  if (to.device === "ramp" && rampable(b)) {
    /* The stretch as the page showed it is the stretch unchanged: said back, 158 days reads "5 months", and reading that again would move it. */
    const same = b.device === "ramp" && b.ramp && (to.rampSpan ?? "").trim() === spanSays(b.ramp.span);
    const read = readRamp({ span: to.rampSpan, from: to.rampFrom });
    const ramp = same && b.ramp ? { span: b.ramp.span, ...(read?.from !== undefined ? { from: read.from } : {}) } : read;
    if (ramp && (b.device !== "ramp" || b.ramp?.span !== ramp.span || b.ramp?.from !== ramp.from)) {
      /* A shot too short to race a clock in is given the room, in the same rule, and the rule says so. A length typed in the same save is the person's, and stands. */
      const room = b.dur < RAMP_LEAST_S && b.device !== "ramp" && (to.secs === undefined || to.secs === to.secsWas);
      await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, device: "ramp", ramp, ...(room ? { secs: RAMP_LEAST_S } : {}), text: `${name}: a speed ramp through ${spanSays(ramp.span)}${ramp.from !== undefined ? `, from ${daySays(ramp.from)}` : ""}${room ? `, and ${RAMP_LEAST_S} seconds to run it in` : ""}.` }, plan.acts.length, now + n);
      n += 1;
    }
  }
  /* A montage: the shot's stills cut through on a beat. It needs two of them on the shot, the newest file among them; only a change is written. */
  if (to.device === "montage") {
    const clips = await filmClips(db, projectId);
    /* Pictures and videos alike, since a video can be a cut. */
    const stills = CLIP_KINDS.includes(b.picture.kind) ? piecesOn(clips, ref, MONTAGE_MOST).length : 0;
    const does = DOES.find((x) => x === to.montage?.does), glitch = Boolean(to.montage?.glitch), count = Boolean(to.montage?.count), beeps = Boolean(to.montage?.beeps);
    /* Cut on the music's bars: only where the film's music has a beat that was found (src/film-tempo.ts). Asked for without one, it isn't written. */
    const beat = to.montage?.music ? beatOf(await filmMusic(db, projectId)) : null;
    const music = Boolean(beat);
    if (stills >= MONTAGE_LEAST && (b.device !== "montage" || b.montage?.does !== does || Boolean(b.montage?.glitch) !== glitch || Boolean(b.montage?.count) !== count || Boolean(b.montage?.music) !== music || Boolean(b.montage?.beeps) !== beeps)) {
      /* A shot too short to see each picture in is given the room, as a speed ramp's is, and the rule says so: a bar a picture when it cuts on the music. */
      const need = Math.min(MAX_SHOT_S, Math.ceil(stills * (beat ? barS(beat.bpm) : leastFor({ does }))));
      const room = b.dur < need && (b.device !== "montage" || (music && !b.montage?.music) || (does && b.montage?.does !== does)) && (to.secs === undefined || to.secs === to.secsWas);
      const extra = [does ? DOES_SAID[does] : "", music ? "cut on the music’s bars" : "", glitch ? "each cut arriving torn" : "", count ? "counting down" : "", beeps ? "a beep on every cut" : ""].filter(Boolean).join(", ");
      await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, device: "montage", montage: { ...(does ? { does } : {}), ...(glitch ? { glitch: true as const } : {}), ...(count ? { count: true as const } : {}), ...(music ? { music: true as const } : {}), ...(beeps ? { beeps: true as const } : {}) }, ...(room ? { secs: need } : {}), text: `${name}: a montage of its ${stills} pictures${extra ? `, ${extra}` : ""}${room ? `, and ${need} seconds to cut through them in` : ""}.` }, plan.acts.length, now + n);
      n += 1;
    }
  }
  /* What its generated picture is for: a picture, or the surface of a globe.
     A generated shot's, and only a change is written. It is an edit to the
     picture — a different one is needed — so what was made for the other
     shape is left out, like any picture made before its shot was changed. */
  const shape = (SHAPES as readonly string[]).includes(to.shape ?? "") ? (to.shape as Shape) : null;
  if (shape && (kind ?? b.picture.kind) === "gen" && shape !== (b.shape ?? "flat")) {
    await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, shape, text: `${name}: its picture ${shape === "globe" ? "is wrapped on a globe that turns" : "is a picture to look at"}.` }, plan.acts.length, now + n);
    n += 1;
  }
  /* Its own look: a generated shot's, and only a change from what the page
     showed is written — which is the film's look until the shot has its
     own (`lookWas`), as a length is against what was shown. The picture it
     has stays: it is still a picture of the shot, and Generate another is
     how the new look is seen. */
  if (isLook(to.look) && (kind ?? b.picture.kind) === "gen" && to.look !== (b.look ?? to.lookWas)) {
    await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, look: to.look, text: `${name}: its generated picture is ${LOOK_NAME[to.look].toLowerCase()}.` }, plan.acts.length, now + n);
    n += 1;
  }
  /* The camera on its still: a generated shot's, or a photo of the person's
     own, and only a change is written. A punch and a rack focus carry the
     point they are aimed at; any other move has none. A photo has no depth
     read, so the two moves that need it aren't taken for one — and a photo
     on a shot whose picture is being changed in the same save was the other picture's. */
  const move = (CAMERA_MOVES as readonly string[]).includes(to.move ?? "") ? (to.move as CameraMove) : null;
  /* "Read it" is for a page or a screenshot the person brought, so it is taken for a photo and not for a generated picture. */
  if (move && (((kind ?? b.picture.kind) === "gen" && move !== "read") || (to.still === true && !repictured && !needsDepth(move)))) {
    /* What the shot does with no camera of its own is what the page showed: the slow push, or for a photo the film's rule (`moveWas`). Against anything else, choosing the slow push for a photo would read as no change. */
    const was = { move: b.camera?.move ?? ((CAMERA_MOVES as readonly string[]).includes(to.moveWas ?? "") ? to.moveWas : "in"), x: b.camera?.focus?.x ?? 0.5, y: b.camera?.focus?.y ?? 0.5 };
    const part = (v: number | undefined, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000 : d);
    const x = part(to.focus?.x, was.x), y = part(to.focus?.y, was.y);
    if (move !== was.move || (aimed(move) && (x !== was.x || y !== was.y))) {
      await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, camera: aimed(move) ? { move, focus: { x, y } } : { move }, text: `${name}: the camera ${MOVE_SAYS[move]}.` }, plan.acts.length, now + n);
      n += 1;
    }
  }
  /* How long: only a change from what the page showed is written. The page
     shows the shot as the film has it — fitted to a take, or resized by new
     words — which the plan here doesn't know, so "changed" is against what
     was shown (`secsWas`), never against the plan. Last, so it holds over
     words rewritten in the same press. */
  /* Its own choice against a film-wide rule: only what was changed from what
     the page showed, which is the rule's answer until the shot has its own.
     A credit is a found shot's; captions are a spoken line of yours. */
  const own: ShotOwn = {};
  const ask = to.own ?? {};
  if (ask.credit && ask.credit.to !== ask.credit.was && (b.picture.kind === "found" || b.picture.kind === "archive")) own.credit = ask.credit.to;
  if (ask.captions && ask.captions.to !== ask.captions.was && b.sound.mode === "vo") own.captions = ask.captions.to;
  if (ask.music && ask.music.to !== ask.music.was && (MUSIC_HERE as readonly string[]).includes(ask.music.to)) own.music = ask.music.to as MusicHere;
  if (ask.tin && ask.tin.to !== ask.tin.was && (TINS as readonly string[]).includes(ask.tin.to)) own.tin = ask.tin.to as Tin;
  if (Object.keys(own).length) {
    const says = [
      own.credit === undefined ? "" : own.credit ? "credited on its picture" : "no credit on its picture",
      own.captions === undefined ? "" : own.captions ? "captions on" : "captions off",
      own.music === undefined ? "" : `the music ${MUSIC_SAYS[own.music]}`,
      own.tin === undefined ? "" : own.tin === "dissolve" ? "dissolves in" : "cuts in",
    ].filter(Boolean).join(", ");
    await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, own, text: `${name}: its own choice — ${says}.` }, plan.acts.length, now + n);
    n += 1;
  }
  const secs = Number.isInteger(to.secs) ? Math.max(MIN_BLOCK_S, Math.min(MAX_SHOT_S, to.secs as number)) : null;
  if (secs !== null && Number.isInteger(to.secsWas) && secs !== to.secsWas) {
    await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, secs, text: `${name}: ${secs} seconds long.` }, plan.acts.length, now + n);
    n += 1;
  }
  return n;
}

/**
 * A LINE OF SOMEBODY'S RECORDING ON A SHOT (src/film-voices.ts): its words
 * become the shot's, as an edit does it, and its sound is a take of them.
 * The edit is written first and the take after, so the take is a take of
 * those words. Answers whether the shot has a line for it to take the place of.
 */
export async function voiceOnShot(db: D1Database, projectId: string, plan: FilmPlan, ref: BlockRef, v: { key: string; ms: number; voice: TakeVoice }, now = Date.now()): Promise<boolean> {
  const sec = plan.sections.find((s) => s.id === ref.section), b = sec?.blocks[ref.i];
  if (!sec || !b || !ownLine(b)) return false;
  await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, line: v.voice.says, text: `“${sec.title}”, shot ${ref.i + 1}: told by ${v.voice.who}.` }, plan.acts.length, now);
  await addFilmTake(db, { projectId, ref, r2Key: v.key, durMs: v.ms, mime: "audio/mp4", voice: v.voice }, now + 1);
  return true;
}

/** A recording taken off a shot: the edit that put its words there is switched off, and what was there before is back. */
export async function voiceOffShot(db: D1Database, projectId: string, ref: BlockRef, actCount: number): Promise<boolean> {
  const says = new Set((await filmTakes(db, projectId)).filter((t) => t.voice && t.ref.section === ref.section && t.ref.i === ref.i).map((t) => t.voice!.says));
  const mine = (await getFilmRules(db, projectId, actCount)).filter((r) => r.on && r.kind === "shot" && r.section === ref.section && r.block === ref.i && r.line !== undefined && says.has(r.line));
  for (const r of mine) await setFilmRule(db, projectId, String(r.id), false);
  return mine.length > 0;
}

/**
 * A line marked as a claim, with what backs it — or said not to be one
 * (src/film-claims.ts). Marking is a new rule, the newest being where the
 * claim stands; "not a claim" switches them off. Only a change is written.
 * Returns how many rules were added or switched off.
 */
export async function setClaim(
  db: D1Database,
  projectId: string,
  plan: FilmPlan,
  ref: BlockRef,
  to: { claim: boolean; receipt?: Receipt | null },
  now = Date.now(),
): Promise<number> {
  const sec = plan.sections.find((s) => s.id === ref.section);
  const b = sec?.blocks[ref.i];
  if (!sec || !b || !hasWords(b)) return 0;
  const mine = (await getFilmRules(db, projectId, plan.acts.length)).filter((r) => r.on && r.kind === "claim" && r.section === ref.section && r.block === ref.i);
  if (!to.claim) {
    for (const r of mine) await setFilmRule(db, projectId, String(r.id), false);
    return mine.length;
  }
  const stands = mine.at(-1);
  const receipt = to.receipt ?? null;
  if (stands && JSON.stringify(stands.receipt ?? null) === JSON.stringify(receipt)) return 0;
  await addFilmRule(
    db,
    projectId,
    { kind: "claim", section: ref.section, block: ref.i, ...(receipt ? { receipt } : {}), text: `“${sec.title}”, shot ${ref.i + 1}: a claim${receipt ? `, backed by ${receipt.from || receipt.url}` : " with nothing behind it yet"}.` },
    plan.acts.length,
    now,
  );
  return 1;
}

/**
 * A link the person pasted for a shot (the canvas's "Paste a link"): a
 * `link` rule, which the film reads as a find for that shot (src/film-crew.ts,
 * linkFinds). Only for a shot whose picture is something real; the same link
 * again writes nothing. Returns how many rules were written.
 */
export async function pasteLink(db: D1Database, projectId: string, plan: FilmPlan, ref: BlockRef, link: { url: string; atS?: number }, now = Date.now()): Promise<number> {
  const sec = plan.sections.find((s) => s.id === ref.section);
  const b = sec?.blocks[ref.i];
  if (!sec || !b || !isReal(b.picture.kind)) return 0;
  const mine = (await getFilmRules(db, projectId, plan.acts.length)).filter((r) => r.on && r.kind === "link" && r.section === ref.section && r.block === ref.i);
  if (JSON.stringify(mine.at(-1)?.link ?? null) === JSON.stringify(link)) return 0;
  await addFilmRule(db, projectId, { kind: "link", section: ref.section, block: ref.i, link, text: `“${sec.title}”, shot ${ref.i + 1}: linked to ${link.url}.` }, plan.acts.length, now);
  return 1;
}

/**
 * What Scout found by reading a video (src/film-hunt.ts), on its shot: the
 * same `link` rule, marked as his, with the words he chose it for. A shot of
 * somebody speaking is made as long as they speak for, as a rule that can be
 * switched off, unless its length was set by hand.
 */
export async function linkFound(db: D1Database, projectId: string, plan: FilmPlan, ref: BlockRef, link: NonNullable<SectionRule["link"]> & { atS: number; tillS: number }, heard: boolean, now = Date.now()): Promise<boolean> {
  const sec = plan.sections.find((s) => s.id === ref.section), b = sec?.blocks[ref.i];
  if (!sec || !b || !isReal(b.picture.kind)) return false;
  const name = `“${sec.title}”, shot ${ref.i + 1}`, long = link.tillS - link.atS;
  await addFilmRule(db, projectId, { kind: "link", section: ref.section, block: ref.i, link, text: `${name}: Scout found it in “${link.title ?? link.url}”.` }, plan.acts.length, now);
  if (heard && !(await getFilmRules(db, projectId, plan.acts.length)).some((r) => r.on && r.kind === "shot" && r.section === ref.section && r.block === ref.i && r.secs))
    await addFilmRule(db, projectId, { kind: "shot", section: ref.section, block: ref.i, secs: long, text: `${name}: as long as its clip, ${long} seconds.` }, plan.acts.length, now);
  return true;
}

/**
 * A line's take, or a shot's drawing, picked as the one in the film (the
 * canvas's "Use this one", "Pick one to put it back"): a `pick` rule. Only
 * one that is this shot's and still true of it — a take of the words it has
 * now, a drawing of the picture it has now — and only when it isn't the one
 * in the film already. Returns how many rules were written.
 */
export async function pick(db: D1Database, projectId: string, plan: FilmPlan, ref: BlockRef, which: { take: string } | { drawing: string }, now = Date.now()): Promise<number> {
  const sec = plan.sections.find((s) => s.id === ref.section);
  if (!sec || !sec.blocks[ref.i]) return 0;
  const n = await filmNow(db, projectId, plan);
  const mine = <T extends { ref: BlockRef }>(xs: T[]) => xs.filter((x) => x.ref.section === ref.section && x.ref.i === ref.i);
  const name = `“${sec.title}”, shot ${ref.i + 1}`;
  if ("take" in which) {
    const takes = mine(n.takes);
    const k = takes.findIndex((t) => t.id === which.take);
    if (k < 0 || takes.at(-1)!.id === which.take) return 0;
    const number = [...takes].sort((a, b) => a.at - b.at).findIndex((t) => t.id === which.take) + 1;
    await addFilmRule(db, projectId, { kind: "pick", section: ref.section, block: ref.i, take: which.take, text: `${name}: take ${number} is the one in the video.` }, plan.acts.length, now);
    return 1;
  }
  const drawings = mine(n.drawings).filter((d) => d.state === "done");
  if (!drawings.some((d) => d.id === which.drawing) || drawings.at(-1)!.id === which.drawing) return 0;
  await addFilmRule(db, projectId, { kind: "pick", section: ref.section, block: ref.i, drawing: which.drawing, text: `${name}: an earlier drawing is back in the video.` }, plan.acts.length, now);
  return 1;
}

/** Today's sitting as it stands: the newest plan for this film, or null when none has been made. */
export async function getSitting(db: D1Database, projectId: string): Promise<{ items: SitItem[]; at: number } | null> {
  const row = await db
    .prepare("SELECT items, created_at FROM film_sittings WHERE project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1")
    .bind(projectId)
    .first<{ items: string; created_at: number }>();
  return row ? { items: readSitting(row.items), at: row.created_at } : null;
}

/** Today's sitting on the film as it is now. A change of script moves shots (src/film-moved.ts): each thing goes where its shot went, and one whose shot is gone goes with it. Null when none was made or none of it is left. */
export async function sittingNow(db: D1Database, projectId: string, now: Pick<FilmNow, "film">): Promise<SitItem[] | null> {
  const kept = await getSitting(db, projectId);
  if (!kept) return null;
  const has = (r: BlockRef) => Boolean(now.film.sections.find((s) => s.id === r.section)?.blocks[r.i]);
  const items: SitItem[] = [];
  for (const it of kept.items) {
    if (has(it.ref)) { items.push(it); continue; }
    const at = await whereNow(db, projectId, `${it.ref.section}:${it.ref.i}`), [section, i] = (at ?? "").split(":"), ref = { section, i: Number(i) };
    if (at && has(ref)) items.push({ ...it, ref });
  }
  return items.length ? items : null;
}

/** A new plan for today's sitting, from the film as it stands. A new row; the old plans stay. */
export async function planNewSitting(db: D1Database, projectId: string, now: FilmNow, at = Date.now()): Promise<SitItem[]> {
  const items = planSitting(now.film, now.busy, unbackedNow(now), now.wide.facts, now.watched);
  await db.prepare("INSERT INTO film_sittings (id, project_id, items, created_at) VALUES (?, ?, ?, ?)").bind(ulid(at), projectId, JSON.stringify(items), at).run();
  return items;
}

/** The claims with nothing behind them, while the film checks its facts. */
export const unbackedNow = (now: FilmNow): Set<string> => (now.wide.facts ? unbacked(claimsOf(now.film, now.rules)) : new Set());

/**
 * A shot put back: every edit of it switched off, or only the edits of its
 * words. Nothing is deleted. Returns how many rules were switched off.
 */
export async function shotBack(db: D1Database, projectId: string, ref: BlockRef, which: "all" | "line", actCount: number): Promise<number> {
  const mine = (await getFilmRules(db, projectId, actCount)).filter((r) => r.on && r.kind === "shot" && r.section === ref.section && r.block === ref.i && (which === "all" || r.line !== undefined));
  for (const r of mine) await setFilmRule(db, projectId, String(r.id), false);
  return mine.length;
}

/** Everything a film page draws from, worked out from what is stored. One place, so the three pages can't disagree. */
/** Everything `getFilmPlan` and `filmNow` read, to be asked for at once by a page that is about to want them (src/read-ahead.ts). */
export const filmReads = (db: D1Database, projectId: string): Array<() => Promise<unknown>> => [() => getPlannedFilm(db, projectId), () => getWide(db, projectId), () => getFilmRules(db, projectId, 1), () => crewFinds(db, projectId), () => fillRuns(db, projectId), () => huntRuns(db, projectId), () => filmTakes(db, projectId), () => filmDrawings(db, projectId), () => linkChecks(db, projectId), () => watchedScenes(db, projectId), () => filmClips(db, projectId), () => filmMusic(db, projectId), () => filmScenes(db, projectId)];
export async function filmNow(db: D1Database, projectId: string, plan: FilmPlan, /** For a version of it (src/film-versions.ts): its rules as they were, and when it stopped being the film. What came in after that was for another. */ then?: { rules: SectionRule[]; till: number; /** For one that isn't in (src/film-swap-store.ts, asIfIn): what would be carried to which shot, by its id. */ onto?: Record<"clips" | "takes" | "drawings" | "finds", ReadonlyArray<{ from: string; id: string; s: string; i: number }>> }): Promise<FilmNow> {
  const [rules, scouted0, runs, takes0, drawings0, wide, checks, watched, clips0, music, scenes0, abouts, names, sounds, rants, pieces, layers] = await Promise.all([
    then?.rules ?? getFilmRules(db, projectId, plan.acts.length),
    crewFinds(db, projectId),
    /* Both ways Scout is sent, newest first: with the person's own computer (src/film-hunt-run.ts) and without. */
    Promise.all([fillRuns(db, projectId), huntRuns(db, projectId)]).then((x) => x.flat().sort((a, b) => b.createdAt - a.createdAt)),
    filmTakes(db, projectId),
    filmDrawings(db, projectId),
    getWide(db, projectId),
    linkChecks(db, projectId),
    watchedScenes(db, projectId),
    filmClips(db, projectId),
    filmMusic(db, projectId),
    filmScenes(db, projectId),
    aboutsFor(db, projectId),
    namesOut(db, projectId),
    soundsOf(db, projectId),
    rantsOf(db, projectId),
    piecesOf(db, projectId),
    filmLayers(db, projectId),
  ]);
  /* What is on a section this film no longer has, since its script was changed (src/film-swap-store.ts), is kept and is not in the film. */
  const live = new Set([...plan.sections.map((s) => s.id), ...rules.flatMap((r) => (r.on && r.declared ? [r.declared.id] : []))]);
  const here = <T extends { ref: BlockRef; at?: number }>(xs: T[]): T[] => xs.filter((x) => live.has(x.ref.section) && !(then && (x.at ?? 0) > then.till));
  const on_ = <T extends { ref: BlockRef; at?: number }>(xs: T[], kind: "clips" | "takes" | "drawings" | "finds", id: keyof T): T[] => here([...xs, ...(then?.onto?.[kind] ?? []).flatMap((m) => xs.filter((x) => x[id] === m.from).slice(0, 1).map((x) => ({ ...x, [id]: m.id, ref: { section: m.s, i: m.i } })))]);
  const scouted = on_(scouted0, "finds", "ledgerId"), takes = on_(takes0, "takes", "id"), drawings = on_(drawings0, "drawings", "id"), clipsHere = on_(clips0, "clips", "id"), clips1 = pointsAt(rules) ? await withPoints(db, projectId, clipsHere) : clipsHere, clips2 = againsPlaced(plan, cutsOut(rules) ? await withCutouts(db, projectId, clips1) : clips1), scenes = scenes0.filter((s) => live.has(s.section));
  /* Scout's finds and the links the person pasted, one a shot, the newest — a link with what checking it found (src/link-check.ts). */
  const finds1 = newestFinds([...scouted, ...linkFinds(rules).map((f) => (checks.has(f.url) ? { ...f, check: checks.get(f.url)! } : f))]);
  const clips3 = ontoBest(clips2, finds1);
  /* The person's rules, the crew's finds, the takes and Sketch's drawings, in
     the order they happened. */
  const film0 = filmFrom(plan, { rules, finds: finds1, takes, drawings, clips: clips3, scenes, wide });
  /* What goes on from where it was last left (src/film-carry.ts) is placed by how long everything before it is on for, so it is worked out from the film and then the film is what it is with it. */
  const on = carries(finds1) ? carried(film0, finds1, clips3, await filesStart(db, carriedKeys(finds1, clips3))) : null, finds = on?.finds ?? finds1, clips = on?.clips ?? clips3;
  const film = on ? filmFrom(plan, { rules, finds, takes, drawings, clips, scenes, wide }) : film0;
  /* What every page is handed is what is still true: nothing made for a shot
     before it was edited (`stillTrue`). The rules are all of them, on and off. */
  const now = stillTrue({ rules, finds, takes, drawings, clips });
  const busy = new Set([...busyShots(runs), ...drawingNow(now.drawings)]);
  return { ...(layers.length ? { layers } : {}), ...(pieces.list.length ? { pieces: { ...pieces, list: pieces.list.filter((p) => !p.ref || live.has(p.ref.section)) } } : {}), film: picturesMade(film, pieces), rules, finds: now.finds, runs, busy, failed: lastRunFailed(runs), missed: missedShots(runs, film, now.finds), takes: wide.studio ? now.takes.map((t) => (sounds.voices.has(t.r2Key) ? { ...t, studio: sounds.voices.get(t.r2Key)! } : t)) : now.takes, ...(wide.studio ? { sounds } : {}), louds: sounds.louds, hows: sounds.hows, drawings: now.drawings, clips: now.clips, drawFailed: drawFailures(now.drawings), wide, watched, beat: beatOf(music), scenes, abouts, ...(names.names.length ? { names } : {}), ...(rants.made.size ? { rants: rants.made } : {}) };
}

/**
 * THE PICTURE WHOSE DEPTH A SHOT IS WAITING ON, as the film stands this
 * moment (src/film-drawings.ts, `depthToRead`). It reads the plan again
 * rather than taking one: the press that chooses parallax is the press that
 * asks, and a plan read before that press doesn't have the move on it yet.
 */
export async function depthWaiting(db: D1Database, projectId: string, ref: BlockRef, now = Date.now()): Promise<string | null> {
  const plan = await getFilmPlan(db, projectId);
  if (!plan) return null;
  const at = await filmNow(db, projectId, plan);
  return depthToRead(at.film, at.drawings, ref, now);
}

// ── scenes watched through ───────────────────────────────────────────────

/** The scenes of a film watched through at least once (src/film-scenes.ts, the fifth step). */
export async function watchedScenes(db: D1Database, projectId: string): Promise<Set<string>> {
  const { results } = await db.prepare("SELECT DISTINCT section FROM film_watched WHERE project_id = ?").bind(projectId).all<{ section: string }>();
  return new Set((results ?? []).map((r) => r.section));
}

/** A scene watched through: kept, every time, like everything else here. */
export async function markWatched(db: D1Database, projectId: string, section: string, now = Date.now()): Promise<void> {
  await db.prepare("INSERT INTO film_watched (id, project_id, section, created_at) VALUES (?,?,?,?)").bind(ulid(), projectId, section, now).run();
}

// ── pasted links, checked ────────────────────────────────────────────────

/** What checking a pasted link found (src/link-check.ts), kept, every check. */
export async function recordLinkCheck(db: D1Database, projectId: string, url: string, check: LinkCheck, now = Date.now()): Promise<void> {
  await db.prepare("INSERT INTO film_link_checks (id, project_id, url, state, result, created_at) VALUES (?,?,?,?,?,?)").bind(ulid(), projectId, url, check.state, JSON.stringify(check), now).run();
}

/** The newest check of each link in a film, by its address. */
export async function linkChecks(db: D1Database, projectId: string): Promise<Map<string, LinkCheck>> {
  const { results } = await db.prepare("SELECT url, result FROM film_link_checks WHERE project_id = ? ORDER BY created_at, rowid").bind(projectId).all<{ url: string; result: string }>();
  const out = new Map<string, LinkCheck>();
  for (const r of results ?? []) {
    try {
      out.set(r.url, JSON.parse(r.result) as LinkCheck);
    } catch {
      /* A row that won't read is a check nobody can show; the link stays unchecked. */
    }
  }
  return out;
}

/** When each scene of a film was watched through, since a moment: the Today card counts them (src/film-scenes.ts). */
export async function watchedSince(db: D1Database, projectId: string, since: number): Promise<number[]> {
  const { results } = await db.prepare("SELECT created_at FROM film_watched WHERE project_id = ? AND created_at >= ?").bind(projectId, since).all<{ created_at: number }>();
  return (results ?? []).map((r) => r.created_at);
}
