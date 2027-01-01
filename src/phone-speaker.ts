/**
 * HEARD AS A PHONE PLAYS IT (decision 222).
 *
 * The owner, 30 Dec 2026, of a score nobody could hear: it was nearly all deep
 * bass. Headphones and a desk speaker play that; the speaker in a phone is the
 * size of a fingernail and plays next to nothing under about 400 Hz, and a
 * phone is where most people watch. So the player can be heard that way before
 * anything is exported: the low end gone, a push in the middle, the very top
 * gone, and one speaker in place of two.
 *
 * It is only for listening. Nothing about the video or its export changes.
 */

/** What a phone's speaker keeps, in Hz: under the first there is next to nothing, and over the second not much. */
export const PHONE_HZ = { low: 420, high: 9500, mid: 2600 } as const;

/** As much of a browser's audio as this uses: the server's types have none of it. */
interface Node_ { connect(to: Node_): unknown; channelCount: number; channelCountMode: string; channelInterpretation: string }
interface Filter extends Node_ { type: string; frequency: { value: number }; Q: { value: number }; gain: { value: number } }
export interface AudioCtx { createBiquadFilter(): Filter; createGain(): Node_ }

/** The speaker, as a chain: what goes into `in` comes out of `out`. Put in the page as it is written here. */
export function phoneChain(ctx: AudioCtx, hz: { low: number; high: number; mid: number }): { in: Node_; out: Node_ } {
  const one = (type: string, f: number, q: number, gain = 0): Filter => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; return b; };
  /* Two of them, twice as steep: 24 dB an octave, level down to where it falls. */
  const chain = [one("highpass", hz.low, -5.3), one("highpass", hz.low, 2.3), one("peaking", hz.mid, 0.8, 4), one("lowpass", hz.high, -3)];
  const mono = ctx.createGain();
  mono.channelCount = 1; mono.channelCountMode = "explicit"; mono.channelInterpretation = "speakers";
  chain.forEach((n, k) => { if (k) chain[k - 1].connect(n); });
  chain[chain.length - 1].connect(mono);
  return { in: chain[0], out: mono };
}
