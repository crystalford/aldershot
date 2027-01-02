/**
 * USE THE STYLE OF ANOTHER VIDEO (decision 224).
 *
 * The owner, 30 Dec 2026: "save a look: colour, glow, dark edges, grain." A
 * look worth saving is one that is on a video already, so there is nothing to
 * name and nothing to keep: pick the video, and this one is cut and looks the
 * same way.
 *
 * WHAT COMES ACROSS is how a video is cut and looks. What it is ABOUT stays
 * its own: whether you are on camera, whether its facts are checked, what it
 * counts, what its pictures may cost, whether it loops. And the two that stop
 * something going out are never turned on or off from here.
 *
 * Each is a rule like any other, so every one can be switched afterwards, and
 * one press puts all of them back as they were.
 */
import { changeSettings, getSettings, readSettings, type Changed, type Settings } from "./film-settings.ts";
import type { WideRule } from "./film-wide.ts";
import { WIDE_TEXT } from "./film-wide.ts";

/** The switches that are style. */
export const STYLE_SWITCHES = ["house", "sections", "match", "score", "joins", "pace", "touches", "studio", "photos", "credits", "dates", "age", "dissolve", "captions"] as const satisfies readonly WideRule[];
const OTHERS = { finish: "The finish", room: "How much room after each line", look: "How generated pictures look", caps: "How the captions look" } as const;

/** As the settings of another video would be asked for here. Two that can't be asked for together are never on together in a video, so this can always be read. */
const askOf = (s: Settings): Record<string, unknown> => ({
  switches: Object.fromEntries(STYLE_SWITCHES.map((r) => [r, s.wide[r]])),
  ...(s.wide.house || s.finish === "house" ? { finish: s.finish } : {}),
  ...(s.wide.pace || s.room === "usual" ? { room: s.room } : {}),
  generated_look: s.look,
  captions_look: s.caps,
});

/** What was different before, short enough for an address: "captions.0,finish.house". */
export function wasOf(was: Settings, now: Settings): string {
  return [
    ...STYLE_SWITCHES.filter((r) => was.wide[r] !== now.wide[r]).map((r) => `${r}.${was.wide[r] ? 1 : 0}`),
    ...(["finish", "room", "look", "caps"] as const).filter((k) => was[k] !== now[k]).map((k) => `${k}.${was[k]}`),
  ].join(",");
}
const pairs = (was: string): Array<[string, string]> => was.slice(0, 400).split(",").map((x) => x.split(".") as [string, string]).filter((x) => x.length === 2);
/** Their names on the page, for a sentence that says what changed. Anything that isn't one is nothing. */
export const namesOf = (was: string): string[] => pairs(was).flatMap(([k]) => ((STYLE_SWITCHES as readonly string[]).includes(k) ? [WIDE_TEXT[k as WideRule].name] : k in OTHERS ? [OTHERS[k as keyof typeof OTHERS]] : []));

/** This video cut and looking like that one. What it was, for putting back; "" when nothing was different. */
export async function styleFrom(db: D1Database, toId: string, fromId: string, now = Date.now()): Promise<string> {
  const was = await getSettings(db, toId), ask = readSettings(askOf(await getSettings(db, fromId)));
  if ("problem" in ask) return "";
  await changeSettings(db, toId, ask, now);
  return wasOf(was, await getSettings(db, toId));
}

/** Put back as it was. */
export async function stylePutBack(db: D1Database, projectId: string, was: string, now = Date.now()): Promise<Changed[]> {
  const p = pairs(was), by = Object.fromEntries(p), ask = readSettings({
    switches: Object.fromEntries(p.filter(([k]) => (STYLE_SWITCHES as readonly string[]).includes(k)).map(([k, v]) => [k, v === "1"])),
    /* Kept while the switch it lies on was off: it can't be asked for beside that, and it isn't seen. */
    ...(by.finish && (by.finish === "house" || by.house !== "0") ? { finish: by.finish } : {}), ...(by.room && (by.room === "usual" || by.pace !== "0") ? { room: by.room } : {}), ...(by.look ? { generated_look: by.look } : {}), ...(by.caps ? { captions_look: by.caps } : {}),
  });
  return "problem" in ask ? [] : changeSettings(db, projectId, ask, now);
}
