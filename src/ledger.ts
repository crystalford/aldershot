/**
 * THE CUT'S LEDGER — every moment, in or out, and the rule that decided.
 *
 * The canvas's package carries it as `ledger.md` (design/canvas/Cut.dc.html,
 * the package; the Manual: "What was left out, and the rule that left it
 * out"). The provenance record (src/manifest.ts) holds the same facts as
 * JSON for a machine. This is the one written to be read: the rules as the
 * pane numbers them, then the moments that are in, then the ones that are
 * out, each with its reason in the canvas's words.
 *
 * Made from the rules and the moments each time it is asked for (invariant
 * 1): nothing here is stored.
 */
import type { Judged, Rule } from "./rules.ts";

type LedgerRule = Rule;

/** A rule's sentence without its full stop, for quoting inside another sentence. */
const quoted = (r: LedgerRule): string => (r.text ?? "").trim().replace(/\.$/, "");

/**
 * Why a moment is where it is, as the canvas says it (`reason` in
 * Cut.dc.html). Rules are numbered as the pane numbers them: decisions made
 * by hand are not rules and have no number.
 */
export function reasonOf(m: Pick<Judged, "in" | "byId" | "dropId" | "contest">, rules: LedgerRule[]): string {
  const main = rules.filter((r) => !r.hand);
  const find = (id: unknown) => (id === null || id === undefined ? undefined : rules.find((r) => String(r.id) === String(id)));
  const n = (r: LedgerRule) => main.findIndex((x) => String(x.id) === String(r.id)) + 1;
  const says = (r: LedgerRule) => (quoted(r) ? ` (“${quoted(r)}”)` : "");
  if (m.in) {
    const k = find(m.byId);
    if (!k) return "kept";
    return k.hand ? "you put it back by hand" : `rule ${n(k)} keeps it${says(k)}`;
  }
  const d = find(m.dropId);
  if (!d) return "no rule keeps it";
  if (d.hand) return "you cut it by hand";
  const k = m.contest && String(m.contest.d) === String(d.id) ? find(m.contest.k) : undefined;
  if (k && !k.hand) return `rule ${n(k)} keeps it and rule ${n(d)} cuts it — the later rule wins`;
  if (d.kind === "cap") return `rule ${n(d)} — it didn’t fit the length; the longest quieter moments go first`;
  return `rule ${n(d)} cuts it${says(d)}`;
}

export interface LedgerMoment extends Pick<Judged, "in" | "byId" | "dropId" | "contest"> {
  /** The video it is from, and where in it: "Tuesday's stream 12:04". */
  where: string;
  text: string;
}

/** One line of text: a moment's words can hold line breaks, and a list item can't. */
const oneLine = (s: string): string => s.replace(/\s+/g, " ").trim();

/** The ledger, as Markdown. */
export function cutLedger(title: string, rules: LedgerRule[], moments: LedgerMoment[]): string {
  const main = rules.filter((r) => !r.hand);
  const line = (m: LedgerMoment) => `- ${m.where} — “${oneLine(m.text)}” — ${reasonOf(m, rules)}`;
  const ins = moments.filter((m) => m.in), outs = moments.filter((m) => !m.in);
  const list = (ms: LedgerMoment[], none: string) => (ms.length ? ms.map(line).join("\n") : none);
  return [
    `# The cut ledger — ${title}`,
    "",
    main.length ? "The cut is made from these rules:" : "This cut has no rules: its lines were struck by hand.",
    "",
    ...(main.length ? [main.map((r, i) => `- ${i + 1}. ${oneLine(r.text ?? "")}${r.on ? "" : " (off)"}`).join("\n"), ""] : []),
    "## In",
    "",
    list(ins, "Nothing is in."),
    "",
    "## Out",
    "",
    list(outs, "Nothing was left out."),
    "",
  ].join("\n");
}
