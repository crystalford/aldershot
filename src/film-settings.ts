/**
 * HOW THE WHOLE FILM IS CUT AND LOOKS, READ AND CHANGED FROM A CHAT
 * (decision 211).
 *
 * The owner, 31 Dec, of the Style page: "designed like a bunch of
 * checkboxes, and forms and stuff which might be good for AI (machine) but
 * bad for the user". His plan is to keep building the whole of it and make a
 * simple editor on top afterwards. That only works if everything on that
 * page can be done by name, and until now a connected chat could turn on
 * five of these from a script and turn off none.
 *
 * ONE CHANGE CAN BRING ANOTHER: a finish is laid over the house look, so
 * asking for one puts that back on. So what is said to have changed is what
 * differs between before and after, never what was asked for (CLAUDE.md,
 * "never trust the model's claim of success").
 *
 * WHAT A CHAT CAN'T DO HERE. Turn off the two that are there to stop
 * something going out: reading each line about a real person first, and
 * keeping generated pictures off the facts. And change what the pictures may
 * cost. Those are a person's press on the film's Style page.
 */
import { BUDGET_TEXT, getBudget } from "./film-budget.ts";
import { COUNT_LETTERS } from "./film-count.ts";
import { CAPS_LOOKS, type CapsLook, isCapsLook } from "./film-captions.ts";
import { SIGN_LETTERS } from "./film-sign.ts";
import { FINISH, FINISH_DEFAULT, FINISHES, isFinish, setFinish, type FinishName } from "./film-finish.ts";
import { isRoom, ROOMS, ROOM_SAYS, type Room } from "./film-pace.ts";
import { getStyle, setStyle, STYLE_MAX } from "./film-style.ts";
import { switchWide } from "./film-store.ts";
import { getWide, isWideRule, setCaps, setCount, setSign, setRoom, setWide, standsAs, WIDE_DEFAULT, WIDE_RULES, WIDE_TEXT, type Wide, type WideRule } from "./film-wide.ts";
import { getLook, isLook, LOOK_DEFAULT, LOOK_NAME, LOOK_RULE, LOOKS, setLook, type Look } from "./picture-look.ts";

/** The two a chat can turn on and never off. */
export const PERSONS_OFF: readonly WideRule[] = ["read", "strict"];

export interface Settings { wide: Wide; finish: FinishName; room: Room; count: string; sign: string; caps: CapsLook; look: Look; words: string }
export interface SettingsAsk { switches: Partial<Record<WideRule, boolean>>; finish?: FinishName; room?: Room; count?: string; sign?: string; caps?: CapsLook; look?: Look; words?: string }

export async function getSettings(db: D1Database, projectId: string): Promise<Settings> {
  const wide = await getWide(db, projectId);
  return { wide, finish: wide.finish ?? FINISH_DEFAULT, room: wide.room ?? "usual", count: wide.count ?? "", sign: wide.sign ?? "", caps: wide.caps ?? "usual", look: await getLook(db, projectId), words: await getStyle(db, projectId) };
}

/** What was asked for, or the sentence that says why none of it is done. All of it is read before any of it is changed. */
export function readSettings(a: Record<string, unknown>): SettingsAsk | { problem: string } {
  const out: SettingsAsk = { switches: {} };
  if (a.switches !== undefined) {
    if (!a.switches || typeof a.switches !== "object" || Array.isArray(a.switches)) return { problem: "switches is a name and true or false for each one to change." };
    for (const [k, v] of Object.entries(a.switches)) {
      if (!isWideRule(k)) return { problem: `There is no switch called “${k.slice(0, 40)}”. film_style lists them.` };
      if (typeof v !== "boolean") return { problem: `${k} is true or false.` };
      if (!v && PERSONS_OFF.includes(k)) return { problem: `“${WIDE_TEXT[k].name}” can only be turned off by the person, on the video's Style page.` };
      out.switches[k] = v;
    }
  }
  const one = <T extends string>(key: string, is: (v: unknown) => v is T, all: readonly T[]): T | undefined | { problem: string } =>
    a[key] === undefined ? undefined : is(a[key]) ? (a[key] as T) : { problem: `${key} is one of: ${all.join(", ")}.` };
  const finish = one("finish", isFinish, FINISHES), room = one("room", isRoom, ROOMS), look = one("generated_look", isLook, LOOKS), caps = one("captions_look", isCapsLook, CAPS_LOOKS);
  for (const x of [finish, room, look, caps]) if (x && typeof x === "object") return x;
  if (finish) out.finish = finish as FinishName;
  if (room) out.room = room as Room;
  if (look) out.look = look as Look;
  if (caps) out.caps = caps as CapsLook;
  for (const [key, to, most] of [["running_count", "count", COUNT_LETTERS], ["signature", "sign", SIGN_LETTERS], ["scene_words", "words", STYLE_MAX]] as const) {
    if (a[key] === undefined) continue;
    const t = a[key];
    if (typeof t !== "string" || t.trim().length > most) return { problem: `${key} is words, ${most} letters at most. Give it empty to clear it.` };
    out[to] = t.trim();
  }
  if (out.finish && out.finish !== FINISH_DEFAULT && out.switches.house === false) return { problem: "A finish is part of the house look, so it can't be chosen with house off. Leave one of them out." };
  if (out.sign && out.switches.house === false) return { problem: "The name in the corner is laid on with the house look, so it can't be there with house off. Leave one of them out." };
  if (out.room && out.room !== "usual" && out.switches.pace === false) return { problem: "Room after a line is what pace lays, so it can't be chosen with pace off. Leave one of them out." };
  if (out.switches.dates && out.switches.credits === false) return { problem: "The dates are on the credits, so they can't be shown with credits off. Leave one of them out." };
  if (!Object.keys(out.switches).length && Object.keys(out).length === 1) return { problem: "Nothing was asked for. film_style lists what can be changed." };
  return out;
}

export interface Changed { what: string; was: string; now: string }
const quoted = (t: string): string => (t ? `“${t}”` : "none");

/** Every setting that differs, by the name a chat would give to change it back. */
export function settingsDiffer(was: Settings, now: Settings): Changed[] {
  const out: Changed[] = WIDE_RULES.filter((r) => was.wide[r] !== now.wide[r]).map((r) => ({ what: `${r} (${WIDE_TEXT[r].name})`, was: was.wide[r] ? "on" : "off", now: now.wide[r] ? "on" : "off" }));
  if (was.finish !== now.finish) out.push({ what: "finish", was: was.finish, now: now.finish });
  if (was.room !== now.room) out.push({ what: "room", was: was.room, now: now.room });
  if (was.look !== now.look) out.push({ what: "generated_look", was: was.look, now: now.look });
  if (was.count !== now.count) out.push({ what: "running_count", was: quoted(was.count), now: quoted(now.count) });
  if (was.caps !== now.caps) out.push({ what: "captions_look", was: was.caps, now: now.caps });
  if (was.sign !== now.sign) out.push({ what: "signature", was: quoted(was.sign), now: quoted(now.sign) });
  if (was.words !== now.words) out.push({ what: "scene_words", was: quoted(was.words), now: quoted(now.words) });
  return out;
}

/** Change them, each a rule as it is from the page, and say what came of it by looking again. */
export async function changeSettings(db: D1Database, projectId: string, ask: SettingsAsk, now = Date.now()): Promise<Changed[]> {
  const was = await getSettings(db, projectId);
  for (const [r, on] of Object.entries(ask.switches)) await switchWide(db, projectId, r as WideRule, on, now);
  if (ask.finish) {
    await setFinish(db, projectId, ask.finish, was.finish, now);
    if (ask.finish !== FINISH_DEFAULT) await setWide(db, projectId, "house", true, now);
  }
  if (ask.room) await setRoom(db, projectId, ask.room, now);
  if (ask.count !== undefined) await setCount(db, projectId, ask.count, now);
  if (ask.caps) await setCaps(db, projectId, ask.caps, now);
  if (ask.sign !== undefined) await setSign(db, projectId, ask.sign, now);
  if (ask.look) await setLook(db, projectId, ask.look, now);
  if (ask.words !== undefined) await setStyle(db, projectId, ask.words, now);
  return settingsDiffer(was, await getSettings(db, projectId));
}

/** All of it as it stands, for a chat: the name to change each by, where it is, and what it does. */
export async function settingsSay(db: D1Database, projectId: string): Promise<string> {
  const s = await getSettings(db, projectId), budget = await getBudget(db, projectId);
  return [
    "Switches:",
    ...WIDE_RULES.map((r) => `- ${r}: ${s.wide[r] ? "on" : "off"}. ${WIDE_TEXT[r].name}. ${WIDE_TEXT[r].line}${PERSONS_OFF.includes(r) ? " You can turn this on. Only the person can turn it off, on the video's Style page." : ""}`),
    `\nfinish: ${s.finish}. One look over the whole video.\n${FINISHES.map((f) => `- ${f}: ${FINISH[f].says}`).join("\n")}`,
    `\nroom: ${s.room}. ${ROOM_SAYS[s.room]}. It can be ${ROOMS.join(", ")}.`,
    `\nrunning_count: ${quoted(s.count)}. What a number in the corner counts. It goes up on the shots with [count up] in the script.`,
    `\ncaptions_look: ${s.caps}. How the captions look, where they are on. It can be usual (big, on a dark bar) or quiet (small and low, with nothing behind them).`,
    `\nsignature: ${quoted(s.sign)}. A small faint name in the bottom corner of the whole video. Only when they ask for one, and only what they say it should be.`,
    `\ngenerated_look: ${s.look} (${LOOK_NAME[s.look]}). ${LOOK_RULE.line} It can be ${LOOKS.join(", ")}. Pictures already made stay as they are.`,
    `\nscene_words: ${quoted(s.words)}. How parts told as one scene should look and move, in the person's own words. Used the next time one is made.`,
    `\nWhat the pictures can cost: ${BUDGET_TEXT[budget].name}. ${BUDGET_TEXT[budget].line} Only the person can change this, on the video's Style page.`,
  ].join("\n");
}

/** What is set for the whole film that isn't how every film starts, in a sentence each. Nothing when nothing is. */
export function settingsBrief(s: Pick<Settings, "wide" | "finish" | "room" | "look">): string {
  const out = WIDE_RULES.filter((r) => s.wide[r] !== WIDE_DEFAULT[r]).map((r) => standsAs(r, s.wide[r]));
  if (s.finish !== FINISH_DEFAULT) out.push(`The finish is ${FINISH[s.finish].name}.`);
  if (s.room !== "usual") out.push(`${ROOM_SAYS[s.room]}.`);
  if (s.look !== LOOK_DEFAULT) out.push(`Generated pictures are ${LOOK_NAME[s.look].toLowerCase()}.`);
  return out.length ? `Set for the whole video: ${out.join(" ")}` : "";
}
