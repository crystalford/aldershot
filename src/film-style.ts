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
 * A PICTURE TO GO BY. The owner, the same day: "can you send it like a
 * screenshot of what you want it to look like". Some looks are quicker shown
 * than said. One picture a film, given in the conversation or on Rules, kept
 * beside the words as a rule of its own. Whoever writes a scene is shown it
 * first and told what it is (src/scene-write.ts): something to take the
 * light, the colour and the room from, never a picture in the film. Where it
 * and the words disagree, the words win; they are the person's.
 *
 * PURE but for the store functions at the foot. A new row, never an update;
 * clearing it is a row that says nothing, and the picture itself stays in
 * storage (invariant 6).
 */
import { hasWords } from "./film-plan.ts";
import type { ComputedFilm } from "./film-plan.ts";
import type { TalkAnswer, TalkOffer } from "./film-talk.ts";
import { ulid } from "./id.ts";

/** The longest a style is kept: a few sentences. */
export const STYLE_MAX = 400;
export const STYLE_RULE = { name: "How the scenes look and move", line: "In your own words: the pace, the mood, a video it should feel like. Every scene made from now on is made to it.", placeholder: "Slow and deliberate, like the opening of Dune. Dark, with long dissolves.", save: "Keep it", clear: "Clear it" } as const;

/** The picture to go by: what it is called, and what may be given. As big as the model that looks at it will take. */
export const REF_RULE = { name: "A picture to go by", line: "A still from a video, a screenshot, a frame you like. Whoever writes your scenes looks at it for the light, the colour and how much is on screen. It never appears in your video.", add: "Add a picture", change: "Change it", clear: "Take it away", shown: "The picture your scenes are made to" } as const;
export const REF_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;
export const REF_BYTES = 3_500_000;
export const REF_PROBLEMS = { kind: "That isn’t a picture this can look at. A JPEG, a PNG or a WebP works.", big: "That picture is over 3.5 MB. Save a smaller copy of it and give that.", empty: "The picture was empty." } as const;
/** What kind of picture these bytes are, by how they begin, or null: what a browser calls a file isn't what it is. */
export function pictureKind(bytes: ArrayBuffer): (typeof REF_MIMES)[number] | null {
  const b = new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength)), at = (i: number, ...v: number[]): boolean => v.every((x, j) => b[i + j] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}
/** Why a picture given can't be taken, or null when it can. */
export const refProblem = (bytes: ArrayBuffer | null): keyof typeof REF_PROBLEMS | null => (!bytes ? "kind" : !bytes.byteLength ? "empty" : bytes.byteLength > REF_BYTES ? "big" : pictureKind(bytes) ? null : "kind");

/** What the person's side of the conversation says when a picture is what they gave. */
export const REF_SAID = "Here’s a picture of how it should look.";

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
const whole = (t: string): boolean => /(whole (?:film|video)|the (?:film|video(?! (?:of|from|where|with|that|about|in shot|on shot|clip)))\b|everything|all of it|every (scene|part)|all the (scenes|parts)|everywhere|throughout)/i.test(t);
/** As it is kept: one line, no longer than STYLE_MAX. */
export const tidyStyle = (text: string): string => text.replace(/\s+/g, " ").trim().slice(0, STYLE_MAX);

export const STYLE_NO_KEY = "Making a scene runs on your own Claude key. Add it in Settings and say it again.";
export const SCENE_OFFER = { yes: "Make it again (Recommended)", yesMany: "Make them again", no: "Not now", going: "Making it again. It takes a few minutes; this page says when it’s done.", left: "Left as it is." } as const;

/**
 * What a direction means in a film told as scenes, or null when it isn't
 * this module's to answer (a part it covers is told as shots).
 */
export function sceneDirection(film: ComputedFilm, text: string, scope: string | null, room: SceneRoom): (TalkAnswer & { style?: string }) | null {
  const spoken = film.sections.filter((s) => s.blocks.some((b) => hasWords(b) && b.sound.text.trim()));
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
  const kept = `That’s the video’s style now: ${quote(style)}. Every scene made from here on is made to it; it’s under Rules if you want to change it.`;
  if (!room.can) return { ...none, about: null, says: kept, offer: null, style };
  const offer: TalkOffer = { kind: "scene", scene: null, head: n === 1 ? `Make ${quote(spoken[0].title)} again to it?` : `Make the ${n} scenes again to it?`, yes: n === 1 ? SCENE_OFFER.yes : SCENE_OFFER.yesMany, no: SCENE_OFFER.no, diff: `about ${money(room.cents * n)} on your Claude key`, sections: spoken.map((s) => s.id), note: "" };
  return { ...none, about: null, says: kept, offer, style };
}

/**
 * What the conversation says to a picture given as how the film should look.
 * It is kept either way, free; where the film has scenes and they can be
 * made, the offer to make them again with it in view, at what that costs.
 */
export function refGiven(film: ComputedFilm, room: SceneRoom): TalkAnswer {
  const told = film.sections.filter((s) => room.told.has(s.id)), n = told.length;
  const kept = "That picture is what your scenes are made to now: its light, its colour, how much is on screen. It’s under Rules if you want to change it or take it away.";
  const none = { go: null, pin: false, ask: false, about: null };
  if (!n || !room.can) return { ...none, says: n ? kept : `${kept} It’s looked at whenever a part is made into a scene.`, offer: null };
  const offer: TalkOffer = { kind: "scene", scene: null, head: n === 1 ? `Make ${quote(told[0].title)} again with it in view?` : `Make the ${n} scenes again with it in view?`, yes: n === 1 ? SCENE_OFFER.yes : SCENE_OFFER.yesMany, no: SCENE_OFFER.no, diff: `about ${money(room.cents * n)} on your Claude key`, sections: told.map((s) => s.id), note: "" };
  return { ...none, says: kept, offer };
}

/** Where a film's picture to go by is kept: under the person's own storage, so only they can read it (src/media-auth.ts). */
export const refKey = (userId: string, projectId: string, id: string, mime: string): string => `u/${userId}/films/${projectId}/look/${id}.${mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg"}`;

/** The picture the film's scenes are made to, as its key in storage, or nothing. */
export async function getRef(db: D1Database, projectId: string): Promise<string> {
  const row = await db.prepare("SELECT value FROM film_wide_rules WHERE project_id = ? AND rule = 'reference' ORDER BY created_at DESC, rowid DESC LIMIT 1").bind(projectId).first<{ value: string | null }>();
  return (row?.value ?? "").trim();
}

/** Set it, or take it away with nothing. A new row, like the style. True when it changed. */
export async function setRef(db: D1Database, projectId: string, key: string, now = Date.now()): Promise<boolean> {
  if ((await getRef(db, projectId)) === key) return false;
  await db.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, value, created_at) VALUES (?, ?, 'reference', ?, ?, ?)").bind(ulid(now), projectId, key ? 1 : 0, key, now).run();
  return true;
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
