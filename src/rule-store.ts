/**
 * Rules, stored and read back.
 *
 * A cut is what a rule set produces (invariant 1), so the rule set is the
 * thing that has to persist. Beats are the outcome and are rewritten every
 * time the rules change; these are the input and are the record.
 *
 * WHY `on_` AND `ord`. `on` and `order` are both SQLite keywords, and a column
 * called `order` turns every query into a quoting puzzle that works until
 * somebody writes one without the quotes. The engine's field names stay
 * `on` and `order`; the translation happens here, once, in two functions
 * nobody has to think about again.
 */

import { isOrder, type Rule } from "./rules.ts";
import { ulid } from "./id.ts";

interface Row {
  key: string;
  kind: string;
  on_: number;
  text: string | null;
  tag: string | null;
  clip_ids: string | null;
  ord: string | null;
  secs: number | null;
  params: string | null;
  hand: number;
  wins: number;
}


/**
 * The fields that are not a tag, a cid, an order or a `secs`.
 *
 * Everything a kind carries on its own: `len`'s window, `count`'s number, a
 * subject rule's words. They went unwritten until the params column existed,
 * and what came back was a `len` rule with no window and a "no politics" rule
 * matching no words — rules compute() walks straight past while the sentence
 * sits in the pane looking like it works.
 */
function packParams(r: Rule): string | null {
  const p: Record<string, unknown> = {};
  if (r.words?.length) p.words = r.words;
  if (typeof r.minSecs === "number") p.minSecs = r.minSecs;
  if (typeof r.maxSecs === "number") p.maxSecs = r.maxSecs;
  if (typeof r.n === "number") p.n = r.n;
  if (r.retired) p.retired = true;
  return Object.keys(p).length ? JSON.stringify(p) : null;
}

/**
 * Reads them back onto the rule.
 *
 * A malformed blob throws, deliberately. Nothing but packParams writes this
 * column, so JSON we wrote ourselves failing to parse means something is
 * badly wrong — and the alternative is the bug this column exists to fix:
 * carrying on with the window dropped, which produces a different cut and
 * says nothing. The `ord` column below is read the other way round because
 * its vocabulary is closed and a renamed value is a thing that happens.
 */
function unpackParams(rule: Rule, raw: string): void {
  const p = JSON.parse(raw) as Record<string, unknown>;
  const words = Array.isArray(p.words) ? p.words.filter((w): w is string => typeof w === "string") : [];
  if (words.length) rule.words = words;
  if (typeof p.minSecs === "number") rule.minSecs = p.minSecs;
  if (typeof p.maxSecs === "number") rule.maxSecs = p.maxSecs;
  if (typeof p.n === "number") rule.n = p.n;
  if (p.retired === true) rule.retired = true;
}

/**
 * Writes the rule set, replacing whatever was there.
 *
 * Replace rather than merge, for the same reason putBeats does: the rule set
 * IS the list, in order, and a merge would need a notion of identity across
 * two lists that the pane does not have. The caller holds the list.
 */
export async function saveRules(db: D1Database, projectId: string, rules: Rule[]): Promise<void> {
  /*
   * ONE NAME, ONE RULE, CHECKED BEFORE ANYTHING IS TOUCHED.
   *
   * The table keeps one row a name, so a list with a name twice cannot be
   * saved. It used to be found out by the insert, after the delete: the old
   * rules were gone, the new ones were refused, and the cut had none. Now it
   * is refused here, and the delete and the inserts below are one batch, so
   * a save that fails for any reason leaves the rules that were there.
   */
  const names = rules.map((r) => String(r.id));
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice !== undefined) throw new Error(`two rules are named "${twice}"; a cut keeps one rule a name`);
  const clear = db.prepare(`DELETE FROM rules WHERE project_id=?`).bind(projectId);
  if (!rules.length) {
    await clear.run();
    return;
  }

  const now = Date.now();
  const stmt = db.prepare(
    `INSERT INTO rules (id,project_id,key,idx,kind,on_,text,tag,clip_ids,ord,secs,params,hand,wins,created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  );
  await db.batch([
    clear,
    ...rules.map((r, i) =>
      stmt.bind(
        /* The ROW id, re-minted because saving replaces the list. The rule's
           own name is the next column and is what anything else holds. */
        ulid(),
        projectId,
        String(r.id),
        i,
        r.kind,
        r.on ? 1 : 0,
        r.text ?? null,
        r.tag ?? null,
        /* cid and cids are one column: a rule naming one moment and a rule
           naming six differ in length, not in kind. */
        r.cids?.length ? JSON.stringify(r.cids) : r.cid !== undefined ? JSON.stringify([r.cid]) : null,
        r.order ?? null,
        r.secs ?? null,
        packParams(r),
        r.hand ? 1 : 0,
        r.wins ? 1 : 0,
        now,
      ),
    ),
  ]);
}

/** Reads the rule set back, in the order it was written. */
export async function loadRules(db: D1Database, projectId: string): Promise<Rule[]> {
  const { results } = await db
    .prepare(
      `SELECT key, kind, on_, text, tag, clip_ids, ord, secs, params, hand, wins
         FROM rules WHERE project_id=? ORDER BY idx`,
    )
    .bind(projectId)
    .all<Row>();

  return (results ?? []).map((r) => {
    const ids = r.clip_ids ? (JSON.parse(r.clip_ids) as Array<string | number>) : null;
    const rule: Rule = {
      /* Its own name, not the row's — see the `key` column's comment. */
      id: r.key,
      kind: r.kind as Rule["kind"],
      on: !!r.on_,
    };
    if (r.text) rule.text = r.text;
    if (r.tag) rule.tag = r.tag;
    /* One id comes back as `cid`, several as `cids`, because that is what the
       engine's matcher reads and a one-element array would make every
       single-moment rule take the slower path for no reason. */
    if (ids?.length === 1) rule.cid = ids[0];
    else if (ids?.length) rule.cids = ids;
    /* A stored order the engine doesn't know is dropped rather than passed
       through: compute() would fall back to chronological silently, and a
       cut built in an order nobody chose is worse than an error.
       WHICH ORDERS THE ENGINE KNOWS IS ASKED OF THE ENGINE (`isOrder`). This
       had its own list of three, so the two orders added since were written
       and then dropped on the way back: a plan's own order ("given") was
       lost the first time its cut was recomputed from the store, and
       "calmest first" never took. Found 10 Dec by saying "calmest first" to
       a real cut and seeing it stay one thread at a time. */
    if (r.ord && isOrder(r.ord)) rule.order = r.ord;
    if (r.secs !== null) rule.secs = r.secs;
    if (r.params) unpackParams(rule, r.params);
    if (r.hand) rule.hand = true;
    if (r.wins) rule.wins = true;
    return rule;
  });
}
