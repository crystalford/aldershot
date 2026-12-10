/**
 * THE SAME RULES ON ANOTHER VIDEO (the canvas's "Use on another video":
 * "It opens with all N rules applied. Nothing about this cut changes.").
 *
 * A cut is its rules and its footage (invariant 1), so cutting next week's
 * video the way this one was cut is the same rules run over different
 * footage. Nothing is copied but the rules: the new cut is produced from
 * them by the engine, like any cut.
 *
 * WHAT TRAVELS. A rule that describes footage in general does: keep the
 * working out, lose the hellos, one thread at a time, under three minutes,
 * no politics. A rule that names moments does not: a fix by hand ("keep
 * this one"), or a rule tying particular moments together, is about this
 * video's moments, and the other video has none of them. Each rule keeps
 * whether it was on, and a retired rule arrives retired.
 *
 * SAVED UNDER A NAME, it is a recipe (the canvas's "Save the recipe":
 * "any new video can start from them — a weekly show gets cut like last
 * week's"). A recipe is the rules that travel, kept as they were when it
 * was saved: changing the cut afterwards doesn't change the recipe, and
 * changing nothing about a cut made from it. Saving again under the same
 * name replaces what the name holds. On Home, a recipe opens a new cut of
 * whatever footage is attached.
 */
import type { Env } from "./env.ts";
import type { Rule } from "./rules.ts";
import { previewFromRules, recomputeFromRules } from "./assemble.ts";
import { createProject, type ProjectKind } from "./projects.ts";
import { saveRules } from "./rule-store.ts";

/** The rules of a cut that mean something on other footage: none by hand, none that name a moment. */
export function carryRules(rules: Rule[]): Rule[] {
  return rules.filter((r) => !r.hand && r.cid === undefined && !r.cids?.length).map((r) => ({ ...r }));
}

export const NO_MOMENTS = "That video has no moments to cut from yet. It may still be being read.";
export const NO_RULES = "This cut has no rules that would mean anything on another video.";
export const NOTHING_KEPT = "These rules keep nothing from that video. Switch one off and try again.";

/**
 * Open a new cut of one video with another cut's rules. Looked at before
 * anything is written: a video with no moments, or rules that keep nothing
 * of it, make no project. Answers the new cut's id, or why there isn't one.
 */
export async function useRulesOn(
  env: Env,
  opts: { userId: string; kind: ProjectKind; rules: Rule[]; source: { id: string; title: string }; /** More videos than the one, for a recipe opened on several attached at once. */ also?: string[] },
): Promise<{ projectId: string; rules: number; kept: number } | { error: string }> {
  const rules = carryRules(opts.rules);
  if (!rules.length) return { error: NO_RULES };
  const scope = [...new Set([opts.source.id, ...(opts.also ?? [])])];
  const would = await previewFromRules(env, { userId: opts.userId, rules, scope });
  if (!would) return { error: NO_MOMENTS };
  if (!would.kept) return { error: NOTHING_KEPT };
  const project = await createProject(env.DB, { user_id: opts.userId, title: opts.source.title, kind: opts.kind, source_id: null, scope });
  await saveRules(env.DB, project.id, rules);
  const out = await recomputeFromRules(env, { userId: opts.userId, projectId: project.id, rules, scope });
  return { projectId: project.id, rules: rules.length, kept: out?.kept ?? 0 };
}

/* ── recipes: a set of rules, saved under a name ───────────────────────── */

export const RECIPE_NAME_MAX = 60;
/** A recipe's name as kept: one line, trimmed, not too long. Empty when there is nothing left to call it. */
export const recipeName = (typed: string): string => typed.replace(/\s+/g, " ").trim().slice(0, RECIPE_NAME_MAX).trim();

export interface Recipe { id: string; name: string; rules: Rule[]; at: number }

/**
 * Save a cut's rules under a name. Only what travels is kept. The same
 * name again (whatever its capitals) replaces what it held: a recipe is
 * what its name says it is now. Null when the name is empty or no rule
 * travels.
 */
export async function saveRecipe(db: D1Database, userId: string, typed: string, rules: Rule[], now = Date.now()): Promise<Recipe | null> {
  const name = recipeName(typed);
  const kept = carryRules(rules);
  if (!name || !kept.length) return null;
  const was = await db.prepare("SELECT id FROM recipes WHERE user_id = ? AND lower(name) = lower(?) AND deleted_at IS NULL").bind(userId, name).first<{ id: string }>();
  const id = was?.id ?? `rcp_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  if (was) await db.prepare("UPDATE recipes SET name = ?, rules = ?, updated_at = ? WHERE id = ? AND user_id = ?").bind(name, JSON.stringify(kept), now, id, userId).run();
  else await db.prepare("INSERT INTO recipes (id, user_id, name, rules, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, userId, name, JSON.stringify(kept), now, now).run();
  return { id, name, rules: kept, at: now };
}

const read = (r: { id: string; name: string; rules: string; updated_at: number }): Recipe | null => {
  try {
    const rules = JSON.parse(r.rules) as unknown;
    if (!Array.isArray(rules)) return null;
    /* Through the same filter on the way out: a recipe never hands a cut a rule that names another video's moments, whatever was stored. */
    return { id: r.id, name: r.name, rules: carryRules(rules.filter((x): x is Rule => !!x && typeof x === "object" && typeof (x as Rule).kind === "string")), at: Number(r.updated_at) };
  } catch {
    return null;
  }
};

/** This person's recipes, the one saved most lately first. One that can't be read isn't listed. */
export async function recipesOf(db: D1Database, userId: string): Promise<Recipe[]> {
  const { results } = await db.prepare("SELECT id, name, rules, updated_at FROM recipes WHERE user_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 40").bind(userId).all<{ id: string; name: string; rules: string; updated_at: number }>();
  return (results ?? []).map(read).filter((r): r is Recipe => !!r && r.rules.length > 0);
}
export async function recipeOf(db: D1Database, userId: string, id: string): Promise<Recipe | null> {
  const r = await db.prepare("SELECT id, name, rules, updated_at FROM recipes WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(id, userId).first<{ id: string; name: string; rules: string; updated_at: number }>();
  const got = r ? read(r) : null;
  return got && got.rules.length ? got : null;
}
/** Take a recipe off the list. The row stays (invariant 6); cuts made from it are their own and don't change. */
export async function dropRecipe(db: D1Database, userId: string, id: string, now = Date.now()): Promise<boolean> {
  const r = await db.prepare("UPDATE recipes SET deleted_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(now, id, userId).run();
  return (r.meta?.changes ?? 0) > 0;
}
