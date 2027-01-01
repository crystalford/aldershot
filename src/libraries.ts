/**
 * THE LIBRARIES — every outside collection Aldershot can copy from, in one
 * list (decision 66).
 *
 * WHY A LIST. Each library was built as its own block with its own heading:
 * NASA, then the Internet Archive, then Pixabay, then the Library of
 * Congress as "A real voice" on every shot of every film. The owner, of the
 * last: "it literally only applies to our dust bowl video… is this more like
 * an integrations thing so you can search the integrations that are linked
 * up (what is the list btw)". Nothing could answer "what is the list".
 *
 * So: one search on a shot asks every library that is on, and Settings shows
 * all of them, what each has, on what terms, and a switch. A library that is
 * off is not asked, by a shot's search or by Scout.
 *
 * A library is in this list only once something asks it: a row that
 * switches nothing isn't shown.
 */
export const LIBRARY_IDS = ["commons", "nasa", "archive", "loc"] as const;
export type LibraryId = (typeof LIBRARY_IDS)[number];
export const isLibrary = (v: unknown): v is LibraryId => typeof v === "string" && (LIBRARY_IDS as readonly string[]).includes(v);

export const LIBRARIES: Record<LibraryId, { name: string; has: string; terms: string }> = {
  commons: { name: "Wikimedia Commons", has: "Photographs of people, places and things: portraits, buildings, old engravings, book pages.", terms: "Only the ones in the public domain or under a licence that lets a video use them, credited to who made them." },
  nasa: { name: "NASA", has: "Pictures and video of space, the Earth and NASA’s own history.", terms: "Free to use in a video when NASA is credited." },
  archive: { name: "The Internet Archive", has: "Old films, newsreels and home movies. One can be gone through shot by shot.", terms: "Only the ones in the public domain, or under a licence that lets a video use and change them." },
  loc: { name: "The Library of Congress", has: "Recordings of people talking: interviews, oral histories and speeches. Scout looks here too.", terms: "Only the ones whose record says there are no known restrictions on using them." },
};

export const LIBRARIES_HEAD = "Libraries";
export const LIBRARIES_SAYS = "Collections a video can copy from, free. A shot’s search asks every one that is on.";
/** Where Scout looks, said in the same place: these are searched and linked, never copied. */
/** Over the libraries that need a key of the person's own. */
export const OWN_KEY_HEAD = "With a key of your own";
export const SCOUT_LOOKS_HEAD = "Where Scout looks";
export const SCOUT_LOOKS: Array<[string, string]> = [
  ["YouTube", "The newest videos of a channel he already knows. Searching all of YouTube by words needs a key from Google that isn’t set up yet, and he can’t read what is said in a video."],
  ["Podcasts", "Episodes of a show whose feed he has, and their words when the show publishes them."],
  ["Television news", "What was said on American news channels since 2010, by its words."],
  ["News articles", "Articles from around the world, by their words."],
];

/** The libraries a person has switched off. */
export async function librariesOff(db: D1Database, userId: string): Promise<Set<LibraryId>> {
  const { results } = await db.prepare("SELECT library FROM library_off WHERE user_id = ?").bind(userId).all<{ library: string }>();
  return new Set((results ?? []).map((r) => r.library).filter(isLibrary));
}

/** Switch one on or off. Off is a row; on is no row. */
export async function setLibrary(db: D1Database, userId: string, id: LibraryId, on: boolean, now = Date.now()): Promise<void> {
  if (on) await db.prepare("DELETE FROM library_off WHERE user_id = ? AND library = ?").bind(userId, id).run();
  else await db.prepare("INSERT OR IGNORE INTO library_off (user_id, library, at) VALUES (?, ?, ?)").bind(userId, id, now).run();
}

/** "NASA, the Internet Archive and the Library of Congress": the ones that are on, as a sentence says them. */
export function librariesSay(off: ReadonlySet<LibraryId>, also: string[] = []): string {
  const names = [...LIBRARY_IDS.filter((id) => !off.has(id)).map((id) => LIBRARIES[id].name.replace(/^The /, "the ")), ...also];
  if (!names.length) return "";
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
