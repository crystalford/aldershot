/**
 * GDELT, AS ONE HOST: the rules both of its searches keep (its television,
 * src/scout-gdelt.ts, and its news, src/scout-news.ts). A module of its own
 * so neither has to load the other first.
 */

/**
 * GDELT's longest phrase. Longer, it answers with a sentence instead of
 * results ("Phrases are limited to five words or less"): three of a real
 * run's searches on 21 Dec. A longer query goes as its words, all of which
 * must be there, in any order.
 */
export const PHRASE_MOST = 5;

/** The words as GDELT takes them: a phrase of up to five, otherwise each word. */
export function gdeltWords(query: string): string {
  const words = query.replace(/["()]/g, " ").replace(/\s+/g, " ").trim();
  const n = words ? words.split(" ").length : 0;
  return n > 1 && n <= PHRASE_MOST ? `"${words}"` : words;
}

/**
 * ONE TURN AT A TIME FOR EVERYTHING SENT TO GDELT. Its television and its
 * news are one host, which asks for no more than one request every five
 * seconds from an address, and Scout searches both at once. Each kept its
 * own spacing, so together they went twice as fast as asked: eleven of a
 * real run's news searches were turned away with a 429 (21 Dec). Every
 * search to GDELT, from either, now waits its turn here.
 */
export const GDELT_GAP_MS = 5_200;
let gdeltLast: number | null = null;
let gdeltQueue: Promise<void> = Promise.resolve();
export function gdeltTurn(clock: { now?: () => number; sleep?: (ms: number) => Promise<void> } = {}): Promise<void> {
  const now = clock.now ?? Date.now;
  const sleep = clock.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const mine = gdeltQueue.then(async () => {
    const wait = gdeltLast === null ? 0 : gdeltLast + GDELT_GAP_MS - now();
    if (wait > 0) await sleep(wait);
    gdeltLast = now();
  });
  gdeltQueue = mine.catch(() => undefined);
  return mine;
}
/** For the tests: as if nothing had been sent. */
export const forgetGdeltTurns = (): void => {
  gdeltLast = null;
  gdeltQueue = Promise.resolve();
};
