/**
 * GDELT, AS ONE HOST: the rules both of its searches keep (its television,
 * src/scout-gdelt.ts, and its news, src/scout-news.ts). A module of its own
 * so neither has to load the other first.
 */

/**
 * GDELT's longest phrase. Longer, it answers with a sentence instead of
 * results ("Phrases are limited to five words or less"), and it counts the
 * halves of a hyphenated or contracted word as words.
 */
export const PHRASE_MOST = 5;
/** How many words of a longer query are asked for: every one must be in the same few seconds, or the same article. */
export const WORDS_MOST = 4;

/** Words GDELT turns a search away for ("too short", "too common"), or that say nothing about the subject. */
const COMMON = new Set("about above after again against almost along already also although always among another around because been before being below between both came come could does doing done down during each even ever every from gets give given goes going have having here himself herself into itself just know like made make many might more most much must never only other over people really said same says should since some something still such take than that their them then there these they thing things this those through under until upon very want were what when where which while whose will with within without would your yours".split(" "));

/** The words of a sentence that say what it is about, in its order, each once. */
export function tellingWords(text: string): string[] {
  const telling: string[] = [];
  for (const w of text.match(/[\p{L}\p{N}]+/gu) ?? []) if (w.length >= 4 && !COMMON.has(w.toLowerCase()) && !telling.some((t) => t.toLowerCase() === w.toLowerCase())) telling.push(w);
  return telling;
}

/**
 * The words as GDELT takes them. Up to five go as a phrase. A longer query
 * goes as the first few of its words that carry its meaning: sent whole and
 * loose, a real run's were refused for a keyword too short and another too
 * common (21 Dec).
 */
export function gdeltWords(query: string): string {
  const tokens = query.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (tokens.length <= 1) return tokens.join("");
  if (tokens.length <= PHRASE_MOST) return `"${query.replace(/["()]/g, " ").replace(/\s+/g, " ").trim()}"`;
  const telling = tellingWords(query);
  return telling.length ? telling.slice(0, WORDS_MOST).join(" ") : `"${tokens.slice(0, PHRASE_MOST).join(" ")}"`;
}

/** How many searches one round sends to each of GDELT's sources. */
export const GDELT_ROUND = 5;

/**
 * A ROUND'S SHARE OF GDELT. At one request every five seconds, a round that
 * sent every query to both sources held Scout for five and a half minutes
 * (a real run, 21 Dec) before anything was read. Each source gets a few, one
 * for each shot in turn before any shot gets a second; other sources get
 * everything they were asked. What is left out was never asked, so a later
 * round still can.
 */
export function gdeltShare<T extends { adapter: string; beatId: string | null }>(requests: T[], most = GDELT_ROUND): T[] {
  const keep = new Set<T>();
  for (const name of ["gdelt_tv", "gdelt_news"]) {
    const byBeat = new Map<string | null, T[]>();
    for (const r of requests) if (r.adapter === name) byBeat.set(r.beatId, [...(byBeat.get(r.beatId) ?? []), r]);
    const rows = [...byBeat.values()];
    let n = 0;
    for (let k = 0; n < most && rows.some((x) => x.length > k); k++) for (const x of rows) if (n < most && x[k]) { keep.add(x[k]); n++; }
  }
  return requests.filter((r) => !r.adapter.startsWith("gdelt_") || keep.has(r));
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
