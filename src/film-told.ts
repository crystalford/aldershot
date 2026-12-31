/**
 * HOW A SHOT IS TOLD, FROM THE SCRIPT (decision 153).
 *
 * Words that move, a speed ramp and a montage were only ever on the shot's
 * page, so a chat that writes the film couldn't ask for one, and a script
 * read from the film left out that one was there. Each is a cue now, under
 * the words it is for:
 *
 *   [words that move]
 *   [speed ramp: five months | from 2023-11-14]
 *   [montage: building up | on the music | counting down | torn | beeps]
 *
 * ONE AT A TIME. A shot is told one way, as it is on the page.
 *
 * WHAT IS THERE COMES BACK AS IT IS. A ramp's stretch is said back rounded
 * ("5 months"), so a script that wasn't changed is compared as it is written
 * and the stretch that was set is the one that stays.
 */
import { DOES, DOES_SAID, MONTAGE_LEAST, leastFor, type Does, type Montage } from "./film-montage.ts";
import type { Device } from "./film-plan.ts";
import { dayField, dayOf, daySays, RAMP_LEAST_S, spanIn, spanSays, type Ramp } from "./film-ramp.ts";

export interface Told { device: Exclude<Device, "held">; ramp?: Ramp; montage?: Montage }

export const TOLD_CUES = ["words that move", "speed ramp", "montage"] as const;
export const isToldCue = (h: string): boolean => (TOLD_CUES as readonly string[]).includes(h);

/** What a montage can have beyond being one, as a script says it and as somebody might. */
const EXTRAS: Array<[Exclude<keyof Montage, "does">, string, RegExp]> = [
  ["music", "on the music", /^(?:cut )?(?:on|to) the (?:music|beat)$/],
  ["count", "counting down", /^(?:count(?:ing|s)? down|count ?down)$/],
  ["glitch", "torn", /^(?:torn|glitch(?:es|ing|y)?)$/],
  ["beeps", "beeps", /^(?:with )?beeps?$/],
];
/** And what one can be for (decision 205). One of them. */
const FOR: Record<Does, RegExp> = { build: /^(?:building(?: up)?|build(?:s)?(?: up)?|(?:getting )?faster)$/, list: /^(?:(?:a |the )?list|on each (?:thing|name))$/, pass: /^(?:time (?:passing|passes|going by)|dissolves?|melting)$/, then: /^then (?:and|&) now$/ };

/** A cue, read. A string is what is wrong with it, to go after the cue itself. */
export function toldIn(name: string, body: string | undefined): Told | string {
  const parts = (body ?? "").split("|").map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  if (name === "words that move") return parts.length ? "takes nothing after it: it is the line above it that moves." : { device: "kinetic" };
  if (name === "montage") {
    const montage: Montage = {};
    for (const p of parts.flatMap((x) => x.split(",").map((y) => y.trim()))) {
      const e = EXTRAS.find(([, , re]) => re.test(p.toLowerCase())), does = DOES.find((d) => FOR[d].test(p.toLowerCase()));
      if (does) { if (montage.does && montage.does !== does) return `is for one thing at a time: ${DOES_SAID[montage.does]} or ${DOES_SAID[does]}.`; montage.does = does; continue; }
      if (!e) return `can’t have “${p.slice(0, 40)}”. It can be ${[...DOES.map((d) => DOES_SAID[d]), ...EXTRAS.map(([, s]) => s)].join(", ").replace(/, ([^,]*)$/, " or $1")}.`;
      montage[e[0]] = true;
    }
    return { device: "montage", montage };
  }
  const [stretch, ...rest] = parts, span = spanIn(stretch ?? "");
  if (!span) return "needs the stretch of time it races through, a minute to a hundred years, like [speed ramp: five months].";
  if (!rest.length) return { device: "ramp", ramp: { span: span.secs } };
  const from = rest.length === 1 ? dayOf(/^from (\S+)$/i.exec(rest[0])?.[1] ?? "") : null;
  return from === null ? "can only say the day it starts on after the stretch, like | from 2023-11-14." : { device: "ramp", ramp: { span: span.secs, from } };
}

/** How a shot is told, off the shot itself. Null: held, as most are. */
export const shotTold = (b: { device?: Device; ramp?: Ramp; montage?: Montage }): Told | null =>
  b.device === "kinetic" ? { device: "kinetic" } : b.device === "ramp" && b.ramp ? { device: "ramp", ramp: b.ramp } : b.device === "montage" ? { device: "montage", montage: b.montage ?? {} } : null;

/** The same as a script says it. Nothing where the shot is held. */
export function toldSaid(t: Told | null): string {
  if (!t) return "";
  if (t.device === "kinetic") return "[words that move]";
  if (t.device === "ramp") return `[speed ramp: ${[spanSays(t.ramp!.span), ...(t.ramp!.from !== undefined ? [`from ${dayField(t.ramp!.from)}`] : [])].join(" | ")}]`;
  const extras = [...(t.montage?.does ? [DOES_SAID[t.montage.does]] : []), ...EXTRAS.filter(([k]) => t.montage?.[k]).map(([, s]) => s)];
  return extras.length ? `[montage: ${extras.join(" | ")}]` : "[montage]";
}

/** And in a sentence, after the shot's name. */
export function toldSays(t: Told | null): string {
  if (!t) return "is held, as planned";
  if (t.device === "kinetic") return "is told with words that move";
  if (t.device === "ramp") return `is a speed ramp through ${spanSays(t.ramp!.span)}${t.ramp!.from !== undefined ? `, from ${daySays(t.ramp!.from)}` : ""}`;
  const extras = [...(t.montage?.does ? [DOES_SAID[t.montage.does]] : []), ...EXTRAS.filter(([k]) => t.montage?.[k]).map(([, s]) => s)];
  return `is a montage${extras.length ? `, ${extras.join(", ")}` : ""}`;
}

/** The room a shot needs to be told this way, when it is shorter: a clock has to race, and each cut has to be seen. The same as the shot's page gives (src/film-store.ts). */
export function roomFor(t: Told | null, durS: number, clips: number): number | null {
  const need = t?.device === "ramp" ? RAMP_LEAST_S : t?.device === "montage" && clips >= MONTAGE_LEAST ? Math.ceil(clips * leastFor(t.montage)) : 0;
  return durS < need ? need : null;
}
