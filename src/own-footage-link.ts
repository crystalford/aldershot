/** The id of one of the person's own videos, out of the address of its page. On its own here so that a script can be read without the rest of what fetches (src/home-fetch.ts). */
export const ownFootage = (url: string): string | null => /^https?:\/\/(?:www\.)?(?:aldershot\.io|localhost(?::\d+)?|127\.0\.0\.1(?::\d+)?)\/sources\/([\w-]{6,64})\/?(?:[?#].*)?$/i.exec(url)?.[1] ?? null;
