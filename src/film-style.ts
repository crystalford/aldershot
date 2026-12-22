/**
 * THE FILM'S STYLE, IN THE PERSON'S OWN WORDS — and the conversation acting
 * on it.
 *
 * The owner, 22 Dec: "how to tell it to, you know, change the style… could
 * you tell it to make it professional… what we made via here, we made it
 * with you, so it's almost like it needs… an LLM to kind of direct it." He
 * had got the opening's pace by saying "slower, more deliberate.. like more
 * like dune" to a person who then rewrote a prompt. The product had no place
 * to say that. A made scene ended its message with "Play it, and say what
 * should change", and saying it pinned a note.
 *
 * TWO THINGS A SENTENCE ABOUT LOOK OR FEEL CAN DO, in a film told as scenes
 * (src/scene-write.ts):
 *
 *   - with one scene open, it is what should be different about that scene:
 *     an offer to make it again with those words, at what it costs;
 *   - with none open, it is how the whole film should look and move: kept as
 *     the film's style, a rule (invariant 1), free, and every scene made
 *     from then on is made to it. Scenes already made aren't touched until
 *     the person says so: making one again is their key's money.
 *
 * THE WORDS ARE THEIRS AND GO TO THE WRITER AS THEY ARE (invariant 10). Not
 * read, not sorted into a list of looks: "like Dune" means what it means to
 * the model that writes the scene, held to the same lints as any scene.
 *
 * A film whose parts are shots, not scenes, is directed as it always was
 * (src/film-direction.ts): this answers only where every part a sentence
 * covers is told as a scene.
 *
 * PURE but for the two store functions at the foot. A new row, never an
 * update; clearing it is a row that says nothing.
 */
import type { ComputedFilm } from "./film-plan.ts";
import type { TalkAnswer, TalkOffer } from "./film-talk.ts";
import { ulid } from "./id.ts";

/** The longest a style is kept: a few sentences. */
export const STYLE_MAX = 400;
export const STYLE_RULE = { name: "How the scenes look and move", line: "In your own words: the pace, the mood, a film it should feel like. Every scene made from now on is made to it.", placeholder: "Slow and deliberate, like the opening of Dune. Dark, with long dissolves.", save: "Keep it", clear: "Clear it" } as const;

/** What it could be said of. */
export interface SceneRoom {
  /** The parts told as one scene, by section id. */
  told: ReadonlySet<string>;
  /** Whether this account can have one made: its own Claude key. */
  can: boolean;
  /** What making one costs, in cents. */
  cents: number;
}

const quote = (t: string): string => `“${t}”`;
const money = (cents: number): string => (cents < 100 ? `${cents}¢` : `$${(cents / 100).toFixed(2)}`);
const whole = (t: string): boolean => /(whole film|the film|everything|all of it|every (scene|part)|all the (scenes|parts)|everywhere|throughout)/i.test(t);
/** As it is kept: one line, no longer than STYLE_MAX. */
export const tidyStyle = (text: string): string => text.replace(/\s+/g, " ").trim().slice(0, STYLE_MAX);

export const STYLE_NO_KEY = "Making a scene runs on your own Claude key. Add it in Settings and say it again.";
export const SCENE_OFFER = { yes: "Make it again (Recommended)", yesMany: "Make them again", no: "Not now", going: "Making it again. It takes a few minutes; this page says when it’s done.", left: "Left as it is." } as const;

/**
 * What a direction means in a film told as scenes, or null when it isn't
 * this module's to answer (a part it covers is told as shots).
 */
export function sceneDirection(film: ComputedFilm, text: string, scope: string | null, room: SceneRoom): (TalkAnswer & { style?: string }) | null {
  const spoken = film.sections.filter((s) => s.blocks.some((b) => (b.sound.mode === "vo" || b.sound.mode === "sync") && b.sound.text.trim()));
  const here = scope && !whole(text) ? film.sections.find((s) => s.id === scope) ?? null : null;
  const none = { go: null, pin: false, ask: false, about: here?.id ?? null };
  if (here) {
    if (!room.told.has(here.id)) return null;
    if (!room.can) return { ...none, says: STYLE_NO_KEY, offer: null };
    const offer: TalkOffer = { kind: "scene", scene: here.id, head: `Make ${quote(here.title)} again that way?`, yes: SCENE_OFFER.yes, no: SCENE_OFFER.no, diff: `about ${money(room.cents)} on your Claude key`, sections: [here.id], note: tidyStyle(text) };
    return { ...none, says: `${quote(here.title)} is told as one scene, so changing how it looks means making it again with what you said.`, offer };
  }
  if (!spoken.length || !spoken.every((s) => room.told.has(s.id))) return null;
  const style = tidyStyle(text), n = spoken.length;
  const kept = `That’s the film’s style now: ${quote(style)}. Every scene made from here on is made to it; it’s under Rules if you want to change it.`;
  if (!room.can) return { ...none, about: null, says: kept, offer: null, style };
  const offer: TalkOffer = { kind: "scene", scene: null, head: n === 1 ? `Make ${quote(spoken[0].title)} again to it?` : `Make the ${n} scenes again to it?`, yes: n === 1 ? SCENE_OFFER.yes : SCENE_OFFER.yesMany, no: SCENE_OFFER.no, diff: `about ${money(room.cents * n)} on your Claude key`, sections: spoken.map((s) => s.id), note: "" };
  return { ...none, about: null, says: kept, offer, style };
}

/** The film's style as it stands: the newest thing said, or nothing. */
export async function getStyle(db: D1Database, projectId: string): Promise<string> {
  const row = await db.prepare("SELECT value FROM film_wide_rules WHERE project_id = ? AND rule = 'style' ORDER BY created_at DESC, rowid DESC LIMIT 1").bind(projectId).first<{ value: string | null }>();
  return tidyStyle(row?.value ?? "");
}

/** Set it, or clear it with nothing. A new row; where it already stands, nothing is written. True when it changed. */
export async function setStyle(db: D1Database, projectId: string, text: string, now = Date.now()): Promise<boolean> {
  const style = tidyStyle(text);
  if ((await getStyle(db, projectId)) === style) return false;
  await db.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, value, created_at) VALUES (?, ?, 'style', ?, ?, ?)").bind(ulid(now), projectId, style ? 1 : 0, style, now).run();
  return true;
}
