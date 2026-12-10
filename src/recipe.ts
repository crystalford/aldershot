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
 * This is the half of Recipes that needs no naming: the rules go straight
 * from one cut to another. Saving a set under a name, to start from on
 * Home, is the other half and is not built (12-DEFERRED.md).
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
  opts: { userId: string; kind: ProjectKind; rules: Rule[]; source: { id: string; title: string } },
): Promise<{ projectId: string; rules: number; kept: number } | { error: string }> {
  const rules = carryRules(opts.rules);
  if (!rules.length) return { error: NO_RULES };
  const scope = [opts.source.id];
  const would = await previewFromRules(env, { userId: opts.userId, rules, scope });
  if (!would) return { error: NO_MOMENTS };
  if (!would.kept) return { error: NOTHING_KEPT };
  const project = await createProject(env.DB, { user_id: opts.userId, title: opts.source.title, kind: opts.kind, source_id: null, scope });
  await saveRules(env.DB, project.id, rules);
  const out = await recomputeFromRules(env, { userId: opts.userId, projectId: project.id, rules, scope });
  return { projectId: project.id, rules: rules.length, kept: out?.kept ?? 0 };
}
