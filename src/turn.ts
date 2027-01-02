/**
 * YOUR TURN (decision 214): the things in a project only a person can do, one
 * at a time — look at what Claude changed, decide something, record.
 *
 * The owner, 31 Dec: "let's really make the user experience of what the user
 * has to do versus what the machine is going to do… super clean", "you always
 * ask me like 3 options, and then you go also just decide for me. Those are
 * same thing with like decisions that need to be made about the film".
 *
 * A QUESTION COMES FROM ONE OF TWO PLACES. Claude asks it, from a connected
 * chat, with each choice carrying the change it would make: pressing it makes
 * it there and then, with Claude nowhere near. Or the checks on the picture
 * ask it (src/film-picture-lints.ts): what they found, what can be done about
 * it here, what Claude can do about it later, and leaving it.
 *
 * IN THIS ORDER, because each can undo the next: what was changed, then what
 * is still to decide, then the lines to read, which should be the last ones.
 *
 * PURE. src/turn-store.ts keeps the answers and does what they say.
 */
import type { EditDo } from "./film-edit.ts";
import type { PictureCheck, PictureFinding, PictureItem } from "./film-picture-lints.ts";
import type { FilmNow } from "./film-store.ts";
import { partsOf } from "./film-write.ts";
import { markOf } from "./film-rev.ts";

/** One shot's part of the script, and what it becomes. Found by its words: shots move. */
export interface TurnChange { find: string; text: string }
export interface TurnOption {
  label: string;
  /** What choosing it means, in a few words. */
  says?: string;
  /** What "Decide for me" picks. One of them is. */
  best?: true;
  changes?: TurnChange[];
  edit?: { do: EditDo; text?: string };
  /** It is right as it is, and isn't asked about again while it stays that way. */
  leave?: true;
  /** Nothing here can do it: kept for Claude, who is told of it. */
  tell?: true;
  /** It is done on another page. */
  href?: string;
}
export interface TurnQuestion { /** The row's, or for one of the checks' its key. */ id: string; by: "claude" | "check"; ask: string; why: string; /** The shots it is about, as "section:i". */ refs: string[]; options: TurnOption[] }

export const OPTIONS_MOST = 3, QUESTIONS_MOST = 8, EACH_MOST = 3, SAY_LETTERS = 600, /** Shots one choice may change: a scene of them. */ CHANGES_MOST = 12;
export const TELL_SAYS = "Claude does it the next time you talk to it about this video.";
export const LEAVE = "Leave it like this";
export const bestOf = (o: readonly TurnOption[]): number => Math.max(0, o.findIndex((x) => x.best));

/** What a check is known by once it is answered: the kind of it and the words of the shots it is about, so it is asked again only when they change. */
export const keyer = (now: Pick<FilmNow, "film" | "rules">): ((kind: string, item: Pick<PictureItem, "ref" | "was">) => string) => {
  const text = new Map(partsOf(now).map((p) => [`${p.section}:${p.i}`, p.text]));
  return (kind, x) => `${kind}.${markOf(JSON.stringify([text.get(x.ref) ?? x.ref, x.was ? text.get(x.was) ?? x.was : ""]))}`;
};

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
/** What each check asks, and what Claude could do about it. */
const ASKS: Record<PictureCheck, { ask: (note: string) => string; tell: string | null }> = {
  held: { ask: (n) => `This picture stays up for ${n}.`, tell: "Show something else halfway" },
  drawn: { ask: () => "Drawings play one after another from here.", tell: "Put real footage between them" },
  design: { ask: () => "The drawings from here all have the same design.", tell: "Give one a different design" },
  read: { ask: () => "This has more words than anybody can read in the time.", tell: "Cut the words down" },
  untold: { ask: (n) => (n.startsWith("one clip") ? "This is cut as a montage, and it has only one clip." : "This has a clock racing on it that can’t be seen, because a clip is playing."), tell: null },
  talk: { ask: (n) => `You talk for ${n.replace(/ from here$/, "")} here before anybody else is heard.`, tell: "Put some of their words in the middle" },
  uncut: { ask: (n) => `One clip stays on for ${n} here.`, tell: "Cut to another clip partway through" },
  again: { ask: () => "This moment of a video is used twice.", tell: "Use a different moment here" },
  brief: { ask: () => "These words are gone before anybody can read them.", tell: "Keep them up longer" },
  closer: { ask: () => "The picture jumps in here, soon after the last time it did.", tell: null },
  cutins: { ask: () => "A line from something else is cut in here, soon after the last one.", tell: null },
  worn: { ask: (n) => `${cap(n)} is used here, and it’s used a lot in this video.`, tell: "Do something else here" },
  beat: { ask: () => "The effects from here come at very even gaps, which can look automatic.", tell: "Move them to where the words need them" },
  busy: { ask: () => "A lot happens at once here.", tell: "Keep only the best of them" },
  same: { ask: (n) => `One video stays on for ${n.replace(/ from here$/, "")} from here.`, tell: "Cut away to something else" },
  order: { ask: () => "This clip is from earlier than the one before it.", tell: "Move it to where it belongs" },
  undated: { ask: () => "This clip has no year on the screen, and the others do.", tell: "Put the year in the corner" },
  back: { ask: (n) => `${cap(n)}.`, tell: "Use something else here" },
  short: { ask: (n) => `This clip is cut short: ${n}.`, tell: "Play all of what they say" },
  gap: { ask: (n) => `They stop talking in the middle of this, and ${n.replace(/ of it$/, "")} could go.`, tell: null },
};
/** An effect, by how a check names it, and how it is taken off. */
const OFFS: Array<[RegExp, string]> = [[/jumps in|soon after/, "closer"], [/^a hold/, "hold"], [/^a freeze/, "freeze"], [/^a stutter/, "stutter"], [/^words behind/, "words_behind"], [/lifted out/, "lift"], [/^a line round/, "outline"], [/whip pan/, "whip_pan"], [/through an eye/, "through_eye"], [/into a frame/, "through_frame"], [/light sweep/, "light_sweep"], [/^a ring/, "ring"], [/^a name/, "label"], [/^an arrow/, "arrow"], [/^one clip/, "montage"], [/^a clip is playing/, "speed_ramp"]];
export function fixFor(kind: PictureCheck, note: string): TurnOption | null {
  if (kind === "cutins" || /^(?:a line cut in|run back)/.test(note)) return { label: "Take it out", edit: { do: "take_out" } };
  if (!["closer", "worn", "beat", "busy", "untold"].includes(kind)) return null;
  const off = OFFS.find(([re]) => re.test(note))?.[1];
  return off ? { label: kind === "untold" ? (off === "montage" ? "Play it as one clip" : "Take the clock off") : "Take the effect off here", edit: { do: "undo_move", text: off } } : null;
}

/** What the checks found, as questions: a few of each, and only choices that can be done (`can` tries one). */
export function checkQuestions(findings: readonly PictureFinding[], key: ReturnType<typeof keyer>, can: (ref: string, edit: NonNullable<TurnOption["edit"]>) => boolean, /** The shot without the quiet in it, for the one thing found that is a change of its words' own part. */ quiet: (ref: string) => TurnChange | null = () => null): TurnQuestion[] {
  const out: TurnQuestion[] = [];
  for (const f of findings) {
    /* An even beat and a crowd are one thing each, however many shots they run over. */
    const whole = f.kind === "beat" || f.kind === "busy", items = whole ? f.items.slice(0, 1) : f.items.slice(0, EACH_MOST);
    for (const x of items) {
      const a = ASKS[f.kind], fix = fixFor(f.kind, x.note), options: TurnOption[] = [];
      if (fix && can(x.ref, fix.edit!)) options.push(fix);
      const without = f.kind === "gap" ? quiet(x.ref) : null;
      if (without) options.push({ label: "Take the quiet out", says: "Every word stays. It becomes two shots, the second a little closer.", changes: [without] });
      if (a.tell) options.push({ label: a.tell, says: TELL_SAYS, tell: true });
      if (!options.length) continue;
      options[0].best = true;
      out.push({ id: key(f.kind, x), by: "check", ask: a.ask(x.note), why: "", refs: x.was ? [x.was, x.ref] : [x.ref], options: [...options, { label: LEAVE, leave: true }] });
    }
  }
  return out;
}

/** What a chat may ask, read closely, or why not. Its changes come as the shot's number, its first words and its new part, and are kept by the part as it stands. */
export function readOptions(raw: unknown): Array<{ label: string; says: string; best: boolean; leave: boolean; changes: Array<{ shot: number; starts: string; text: string }> }> | { problem: string } {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > OPTIONS_MOST) return { problem: "Give two or three options." };
  const out: Exclude<ReturnType<typeof readOptions>, { problem: string }> = [];
  for (const [k, o] of raw.entries()) {
    const x = (o ?? {}) as Record<string, unknown>, label = typeof x.label === "string" ? x.label.trim() : "";
    if (!label || label.length > 80) return { problem: `Option ${k + 1} needs a label of at most 80 letters.` };
    if (/^decide for me$/i.test(label)) return { problem: "Decide for me is there already. Give only real choices." };
    const changes = x.changes === undefined ? [] : x.changes;
    if (!Array.isArray(changes) || changes.length > CHANGES_MOST || !changes.every((c) => c && Number.isInteger((c as { shot: unknown }).shot) && typeof (c as { starts: unknown }).starts === "string" && typeof (c as { text: unknown }).text === "string")) return { problem: `Option ${k + 1}'s changes each need a shot, how it starts, and its new part.` };
    out.push({ label, says: typeof x.says === "string" ? x.says.trim().slice(0, 160) : "", best: x.recommended === true, leave: x.leave === true, changes: changes as Array<{ shot: number; starts: string; text: string }> });
  }
  if (out.filter((x) => x.best).length !== 1) return { problem: "Mark one option recommended: it is what Decide for me picks." };
  if (new Set(out.map((x) => x.label.toLowerCase())).size !== out.length) return { problem: "Two of the options are the same." };
  return out;
}
