/**
 * A CLIP THAT MUTTERS AND SHOUTS, EVENED OUT (decision 252).
 *
 * Studio sound measured a clip by its average, as broadcasters do, and turned
 * it to where the others are. Two of the owner's were still much quieter than
 * the line before them: in one he talks at around -27 and barks a few words
 * fifteen decibels over that, and the barks are what the average is made of.
 * So "it is at its level" was true of the shouting and not of the talking, and
 * the second was turned down by five.
 *
 * So how loud it USUALLY is is measured too: the middle of its loudness,
 * four-tenths of a second at a time. Where its loudest parts are further over
 * that than people talking are (his lines in the studio are two or three over,
 * an even clip four), what is usual is put at the level, what is over it is
 * held down, and the whole is brought to where the others are.
 */
const db = (x) => 10 ** (x / 20);
/** How far its loudest twentieth is over its middle before it is evened out. */
export const UNEVEN_DB = 5;
/** The most its middle is raised past what its average asks for: a middle lower than that is the room. */
export const PAST_MOST = 6;
/** What is held, and how hard: everything over this, to a quarter of what it was over by. Set against a middle that has been put at the level. */
export const evenChain = ({ gain, lift }) => `volume=${gain}dB,acompressor=threshold=${db(-23).toFixed(5)}:ratio=4:attack=5:release=200:detection=rms,volume=${lift}dB,alimiter=limit=0.9:level=false:attack=3:release=120`;
/** Its middle and its loudest twentieth, from ffmpeg's loudness a tenth of a second at a time. Null for too little to tell. The first three are of a window not yet full, and what is well under its average is a pause and not somebody talking. */
export function usualIn(text, lufs) {
  const all = [...String(text).matchAll(/lavfi\.r128\.M=(-?[\d.]+)/g)].map((m) => Number(m[1])).slice(3).filter((x) => Number.isFinite(x) && x > Math.max(-70, lufs - 14)).sort((a, b) => b - a);
  return all.length < 10 ? null : { usual: all[Math.floor(all.length * 0.5)], top: all[Math.floor(all.length * 0.05)] };
}
