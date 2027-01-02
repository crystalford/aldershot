/**
 * WHAT THEY CHOSE BEFORE, IN FRONT OF WHOEVER PLANS THE NEXT ONE (decision 293).
 *
 * The director upgrade, 2 Jan 2027: "Keeping which version he chose and why,
 * and using it in the next treatment." Both were kept already, each with the
 * video it was about: what he picked when a chat asked him, and what he turned
 * down and why (src/film-treatment.ts). The next video began as if neither had
 * been said.
 *
 * So a chat that reads the plan of one video is given, in the person's own
 * words, what they said about the others: the rules in more than one plan, what
 * they turned down, and their latest answers. It is what they chose THERE. It is
 * never written into this plan for them, and it says so, because a rule that
 * was right for a film about a factory can be wrong for the next one. Only what
 * they said counts: a plan nobody agreed to is a chat's words and not theirs.
 */
import type { TurnOption } from "./turn.ts";
import type { Treatment } from "./film-treatment.ts";

const ANSWERS_MOST = 6, DROPPED_MOST = 8, RULES_MOST = 6;
export interface Past { rules: Array<{ says: string; films: string[] }>; dropped: Array<{ what: string; why: string; film: string }>; answers: Array<{ ask: string; answer: string; film: string }> }
const flat = (t: string): string => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export async function pastOf(db: D1Database, userId: string, but: string): Promise<Past> {
  const [plans, asked] = await Promise.all([
    /* The newest plan of each, where the person agreed to it or wrote it. */
    db.prepare("SELECT t.body, p.title FROM film_treatments t JOIN v2_projects p ON p.id = t.project_id WHERE p.user_id = ?1 AND p.deleted_at IS NULL AND t.project_id <> ?2 AND (t.agreed_at IS NOT NULL OR t.made_by = 'person') AND NOT EXISTS (SELECT 1 FROM film_treatments u WHERE u.project_id = t.project_id AND (u.agreed_at IS NOT NULL OR u.made_by = 'person') AND (u.created_at > t.created_at OR (u.created_at = t.created_at AND u.id > t.id))) ORDER BY t.created_at DESC LIMIT 40").bind(userId, but).all<{ body: string; title: string | null }>(),
    db.prepare("SELECT q.ask, q.options, q.pick, q.words, p.title FROM film_questions q JOIN v2_projects p ON p.id = q.project_id WHERE p.user_id = ?1 AND p.deleted_at IS NULL AND q.project_id <> ?2 AND q.by_ = 'claude' AND q.answered_at IS NOT NULL AND q.off_at IS NULL ORDER BY q.answered_at DESC LIMIT 30").bind(userId, but).all<{ ask: string; options: string; pick: number | null; words: string | null; title: string | null }>(),
  ]);
  const name = (t: string | null): string => t || "Untitled", rules = new Map<string, { says: string; films: Set<string> }>(), dropped: Past["dropped"] = [], had = new Set<string>();
  for (const r of plans.results ?? []) {
    const t = JSON.parse(r.body) as Treatment;
    for (const x of t.rules) { const k = flat(x.says), on = rules.get(k) ?? { says: x.says, films: new Set<string>() }; on.films.add(name(r.title)); rules.set(k, on); }
    for (const d of t.dropped.slice().reverse()) if (!had.has(flat(d.what))) { had.add(flat(d.what)); dropped.push({ ...d, film: name(r.title) }); }
  }
  const answers = (asked.results ?? []).flatMap((q) => { const o = q.pick === null ? null : (JSON.parse(q.options) as TurnOption[])[q.pick], answer = [o?.label, q.words].filter(Boolean).join(". "); return answer && !had.has(flat(q.ask)) ? (had.add(flat(q.ask)), [{ ask: q.ask, answer, film: name(q.title) }]) : []; });
  return { rules: [...rules.values()].filter((r) => r.films.size > 1).sort((a, b) => b.films.size - a.films.size).slice(0, RULES_MOST).map((r) => ({ says: r.says, films: [...r.films] })), dropped: dropped.slice(0, DROPPED_MOST), answers: answers.slice(0, ANSWERS_MOST) };
}

/** As a chat is told it. "" where there is nothing yet. */
export function pastSays(p: Past): string {
  const part = (head: string, rows: string[]): string => (rows.length ? `${head}\n${rows.map((r) => `- ${r}`).join("\n")}` : "");
  const parts = [
    part("In the plans of more than one of their videos:", p.rules.map((r) => `${r.says} (${r.films.map((f) => `“${f}”`).join(", ")})`)),
    part("Turned down:", p.dropped.map((d) => `${d.what}${d.why ? `, because: ${d.why}` : ""} (“${d.film}”)`)),
    part("What they said when they were asked:", p.answers.map((a) => `${a.ask} ${a.answer} (“${a.film}”)`)),
  ].filter(Boolean);
  return parts.length ? `WHAT THEY CHOSE IN OTHER VIDEOS. Use it to make better suggestions here, and don't bring back what they turned down. It was about those videos, so where it matters to this one, ask; don't write it into this plan as theirs.\n${parts.join("\n")}` : "";
}
