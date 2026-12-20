/**
 * HOW THE CONVERSATION OPENS — the canvas's first three messages
 * (design/canvas/Cut.dc.html, `opening()`):
 *
 *   1. what the footage is about — the archive summary;
 *   2. what was read and what the rules made of it — "I read all three once —
 *      2:31:40, 14 moments, five threads. Your four rules make a 5:59 cut from
 *      8 of them, one thread at a time, with 4 spaces for you…";
 *   3. one thing it would change — a moment left out that no rule keeps, with
 *      a recommended yes and a no.
 *
 * The build's conversation opened on "Press one, or say it in your own
 * words." — the verbs under it say what it can do, but nothing said what it
 * had already done, which is the whole of the canvas's opening.
 *
 * ALL OF IT COUNTED, NONE OF IT A MODEL CALL. The first message is
 * src/archive.ts's sentence over this project's own moments, the second is
 * arithmetic over what the page already has, and the third is chosen by a
 * rule a person can check:
 *
 *   - left out, and by nothing: no drop rule, no length cap, no hand took it
 *     out (the engine's dropId is null) — so "no rule keeps it" is the true
 *     reason, and the one the canvas gives;
 *   - strong: the scorer marked it densely interesting (src/moment-tags.ts,
 *     heat 2 — the same tag the length cap may never drop);
 *   - of those, the longest, which is how the engine picks the strongest
 *     moment to open on (src/rules.ts, `ord === "open"`).
 *
 * The canvas's third message is about one moment of its sample — "the moment
 * where you land it" — and its yes adds a keep rule for a tag this build
 * doesn't have. Here the yes keeps that one moment by hand, which is a rule
 * (invariant 1) and the same decision Footage's "click to keep" makes, so it
 * is undone the same way.
 *
 * WHAT THE YES WOULD DO, BEFORE IT IS PRESSED. The canvas puts "Would be
 * 6:13" beside its two buttons (`wouldBe`): the engine run with the change
 * made, measured, and nothing saved. Here the server does the same —
 * compute() with the hand rule added, against the same footage set — and
 * `lengthChange` turns the moments that came in and went out into the
 * milliseconds the cut's clips would gain or lose. A hand keep can push a
 * length rule into dropping something else, which is why it is measured
 * rather than added up.
 *
 * NEVER A MOMENT OF THE CUT'S OWN VIDEO. A cut made from a video's own
 * transcript already has every moment of that video as a block, and a clip
 * beat from the same video is not drawn (src/projects.ts, pulledClips) — so
 * "isn't in the cut" is not true of it, and keeping it by hand changes nothing
 * you could see. A proposal whose yes does nothing is worse than none. A
 * moment from another video attached to the same cut is drawn, as its own
 * block, so that one can still be proposed.
 */
import { archiveSentence } from "./archive.ts";
import { fmt, ORDERS, type Order } from "./rules.ts";

export interface OpeningMoment {
  id: string;
  quote: string;
  source_title: string;
  in: boolean;
  thread?: string | null;
  strong?: boolean;
  /** Out, and nothing took it out: no keep rule reached it. */
  free?: boolean;
  sourceId?: string | null;
  startMs?: number;
  durMs?: number;
  /** The cut's length if this one were kept by hand — measured by the server, for the proposal only. */
  wouldMs?: number;
}

export interface OpeningFacts {
  /** The project's listed sources, for their lengths. */
  sources: Array<{ id: string; duration_s: number | null }>;
  /**
   * The project's own video, when the cut is a cut of one video with no
   * rules. Its blocks are that video's transcript, so the cut isn't made
   * "from k of" the moments and has no order — the second message says
   * neither. Null for one whose rules make it (decision 53): its blocks are
   * its moments in the engine's order, as a library cut's are.
   */
  ownSource: string | null;
  moments: OpeningMoment[];
  rules: Array<{ on: boolean; hand: boolean; kind?: string; order?: Order }>;
  runtimeMs: number;
  /** Spaces to camera in the cut, recorded or not. */
  voice: number;
}

export interface Opening {
  /** What the footage is about; "" when it runs through no thread. */
  about: string;
  read: string;
  propose: { momentId: string; text: string; would: string } | null;
}

/**
 * THE ONE MOMENT IT WOULD PUT IN: out, and by nothing (`free`); strong; and
 * of those, the longest. Exported because the server measures what keeping
 * it would do, and it must measure the one the page proposes.
 */
export function pickProposal<T extends Pick<OpeningMoment, "in" | "free" | "strong" | "durMs" | "sourceId">>(
  moments: T[],
  ownSource: string | null,
): T | undefined {
  return moments
    .filter((m) => !m.in && m.free && m.strong && !(ownSource && m.sourceId === ownSource))
    .sort((a, b) => (b.durMs ?? 0) - (a.durMs ?? 0))[0];
}

/**
 * How much longer the cut's clips get, in milliseconds, going from one
 * judgement of the moments to another: what came in, less what went out.
 * The same durations the clip beats are written with (end − start), so it is
 * the change a recompute would make to them. A moment whose length is
 * unknown makes the whole change unknown — null, rather than part of a sum.
 */
export function lengthChange(
  before: Array<{ id: string | number; in: boolean }>,
  after: Array<{ id: string | number; in: boolean }>,
  durOf: (id: string) => number | undefined,
): number | null {
  const was = new Set(before.filter((m) => m.in).map((m) => String(m.id)));
  const now = new Set(after.filter((m) => m.in).map((m) => String(m.id)));
  let ms = 0;
  for (const id of now) if (!was.has(id)) { const d = durOf(id); if (d === undefined) return null; ms += d; }
  for (const id of was) if (!now.has(id)) { const d = durOf(id); if (d === undefined) return null; ms -= d; }
  return ms;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A position in a recording: 44:02, or 1:04:02. */
const at = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${String(m).padStart(2, "0")}:${ss}`;
};

/** A length: 5:59, or 2:31:40. */
const len = (secs: number) => {
  const s = Math.max(0, Math.round(secs));
  return s >= 3600 ? `${Math.floor(s / 3600)}:${fmt(s % 3600).padStart(5, "0")}` : fmt(s);
};

/** The first few words of a line, with the ellipsis the canvas puts on it. */
const opening = (q: string, words = 9) => {
  const w = q.trim().split(/\s+/);
  return w.length > words ? `${w.slice(0, words).join(" ")}…` : w.join(" ");
};

export function cutOpening(f: OpeningFacts): Opening | null {
  if (!f.moments.length) return null;

  const counts = new Map<string, number>();
  for (const m of f.moments) {
    const t = m.thread?.trim();
    if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  const threads = [...counts].map(([name, moments]) => ({ name, moments })).sort((a, b) => b.moments - a.moments);
  /* The videos are the ones the moments come from — what was read — not only the ones the project lists. */
  const vids = [...new Set(f.moments.map((m) => m.sourceId).filter((x): x is string => !!x))];
  const n = Math.max(1, vids.length || f.sources.length);
  /* The archive sentence falls back to a count with no threads, and the next message says the count. */
  const about = threads.length ? archiveSentence({ sources: n, moments: f.moments.length, threads }) : "";

  const all = n === 1 ? "it" : n === 2 ? "both" : `all ${n}`;
  /* A length only when every video's is known: part of a sum is a wrong number. */
  const lengths = (vids.length ? vids : f.sources.map((s) => s.id)).map((id) => f.sources.find((s) => s.id === id)?.duration_s ?? 0);
  const known = lengths.length > 0 && lengths.every((x) => x > 0);
  const total = lengths.reduce((a, x) => a + x, 0);
  const what = [known ? len(total) : "", plural(f.moments.length, "moment"), threads.length ? plural(threads.length, "thread") : ""].filter(Boolean).join(", ");

  const rules = f.rules.filter((r) => r.on && !r.hand);
  const kept = f.moments.filter((m) => m.in).length;
  const order = f.ownSource ? undefined : rules.find((r) => r.kind === "order")?.order;
  const how = [order ? ORDERS[order]?.name : "", f.voice ? `with ${plural(f.voice, "space")} to camera` : ""].filter(Boolean);
  const made = `a ${len(f.runtimeMs / 1000)} cut${f.ownSource ? "" : ` from ${kept} of them`}${how.length ? `, ${how.join(", ")}` : ""}.`;
  const did = f.ownSource
    ? rules.length
      ? `${rules.length === 1 ? "Your rule makes" : `Your ${rules.length} rules make`} ${made}`
      : `It makes ${made}`
    : !kept
    ? rules.length
      ? `${rules.length === 1 ? "Your rule keeps" : `Your ${rules.length} rules keep`} none of them yet.`
      : "No rule is on yet, so nothing is kept."
    : rules.length
    ? `${rules.length === 1 ? "Your rule makes" : `Your ${rules.length} rules make`} ${made}`
    : `Kept by hand, they make ${made}`;
  const read = `I read ${all} once — ${what}. ${did}`;

  const pick = pickProposal(f.moments, f.ownSource);
  const propose = pick
    ? {
        momentId: pick.id,
        text: `One thing I’d change. ${[pick.source_title, pick.startMs !== undefined ? `at ${at(pick.startMs)}` : ""].filter(Boolean).join(" ")} — “${opening(pick.quote)}” — isn’t in the cut. No rule keeps it, and it’s one of the strong ones.`,
        would: pick.wouldMs !== undefined ? `Would be ${len(pick.wouldMs / 1000)}` : "",
      }
    : null;

  return { about, read, propose };
}

/**
 * SCOUT'S PROPOSAL — the canvas's second (`SCOUT_LINE`), offered once the
 * first is answered: "Scout found someone else making your trade, on “what
 * it costs”: The Backseat Show, March 2024 — “Nobody tells you the rent is
 * the cheap part.”" and a recommended Put it in.
 *
 * The canvas's find is cleared and plays from its own link. Here a find is
 * neither until its file is brought, so the sentence's last clause says what
 * yes makes it — a ghost — rather than the canvas's "cleared to use with a
 * credit". `about` is what Scout was looking for, its beat's name, where the
 * canvas names your thread: a find here has no thread of yours.
 *
 * The first find not in the cut, in the order Scout found them.
 */
export function scoutProposal(finds: Array<{ id: string; quote: string; where: string; state: string; about?: string }>): { findId: string; text: string } | null {
  const f = finds.find((x) => x.state === "linked");
  if (!f) return null;
  return {
    findId: f.id,
    text: `Scout found someone else making the same point${f.about ? `, on “${f.about}”` : ""}: ${f.where} — “${opening(f.quote, 14)}” It’s found, not cleared, so in the cut it would be a ghost until you bring the file.`,
  };
}
