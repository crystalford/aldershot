/**
 * ONE LINE OUT OF AN OLD RECORDING, ready to be heard in a film
 * (src/film-voices.ts).
 *
 * The first film told by old voices was cut by hand, and the owner heard the
 * voices "duck in and out" and "clip". Both came from the tools used on them:
 * a loudness filter that rides the level as it goes, which on six seconds of
 * a scratched disc pulls the first words up and the hiss with them; and cuts
 * made tight against the words. So:
 *
 *   ONE LEVEL, HELD. The line is measured whole, then moved by a single
 *   amount, up or down. A limiter catches the odd shout. Nothing rides.
 *   ROOM. The cut it is given has the quiet either side of the words in it,
 *   and the fades are over that quiet.
 *   A LIGHT HAND. The rumble under a voice and the hiss over it come off,
 *   and some of the noise between. It is a tape from 1940, and stays one.
 */
import { sum } from "./sum.mjs";
export const VOICE_MOST_S = 60;
/** How loud a line is set, and the most it is turned up: past this it is the noise that gets louder. */
export const VOICE_LUFS = -18;
export const VOICE_GAIN_MOST = 20;
export const VOICE_CLEAN = "highpass=f=90,lowpass=f=9000,afftdn=nr=8:nf=-40";
/**
 * And the clean-up with only what every ffmpeg has. The render machine's
 * ffmpeg is older than the one this was written against, and it refused the
 * first lines cut on the live site with "Invalid argument" and no filter's
 * name (23 Dec). So a step that fails is tried again with this, and a line
 * that could only be cut this way says so (`x-voice-note`), which the Worker
 * keeps where the owner can read it: a line cut plainly is better than none,
 * and nobody finding out is worse than either (invariant 7).
 */
export const VOICE_PLAIN = "highpass=f=90,lowpass=f=9000";
/** What ffmpeg said went wrong: its lines that say so, the last of them. */
export function whyFailed(log) {
  const lines = String(log).split(/\r?\n/).filter((l) => /error|invalid|unable|not found|cannot|no such|failed/i.test(l));
  return (lines.length ? lines.join(" | ") : String(log)).replace(/\s+/g, " ").trim().slice(-400);
}

/**
 * How it is measured: the filter the film's own levels are measured with
 * (levels.mjs), which the render machine's ffmpeg is known to have. The first
 * version asked `ebur128` to keep quiet with an option that ffmpeg only
 * learned later; this machine's refused it, and the first line cut on the
 * live site failed there (23 Dec).
 */
export const voiceMeasure = (clean = VOICE_CLEAN) => `${clean},loudnorm=print_format=json`;
export const VOICE_MEASURE = voiceMeasure();
/** What was measured, out of that filter's report. Null when it heard nothing. */
export function loudnessIn(log) {
  const block = String(log).match(/\{[^{}]*"input_i"[\s\S]*?\}/);
  if (!block) return null;
  try {
    const n = Number(JSON.parse(block[0]).input_i);
    return Number.isFinite(n) && n > -69 ? n : null;
  } catch {
    return null;
  }
}
export const gainFor = (lufs) => (lufs === null ? 0 : Math.max(-VOICE_GAIN_MOST, Math.min(VOICE_GAIN_MOST, VOICE_LUFS - lufs)));

/** The one pass that makes it: cleaned, moved by one amount, held under the peak, faded over the quiet at its ends. */
export function voiceFilter(gain, seconds, clean = VOICE_CLEAN, /** Shorter ones, for a line cut close to its words (src/film-lift.ts). */ fade = { in: 0.12, out: 0.3 }) {
  const fadeOut = Math.min(fade.out, seconds / 4), fadeIn = Math.min(fade.in, seconds / 4);
  return `${clean},volume=${gain.toFixed(2)}dB,alimiter=limit=0.8:level=false:attack=3:release=120,afade=t=in:d=${fadeIn.toFixed(3)},afade=t=out:st=${(seconds - fadeOut).toFixed(3)}:d=${fadeOut.toFixed(3)}`;
}

const softness = (f) => (f && [f.in, f.out].every((n) => Number.isFinite(n) && n >= 0.005 && n <= 1) ? { in: f.in, out: f.out } : null);
/** Whether what was asked for is a stretch of a recording. */
export function voiceAsk(body) {
  const from = Number(body.from), to = Number(body.to);
  return Number.isFinite(from) && Number.isFinite(to) && from >= 0 && to - from >= 0.3 && to - from <= VOICE_MOST_S ? { from, seconds: to - from, ...(softness(body.fade) ? { fade: softness(body.fade) } : {}) } : null;
}

/**
 * THE FILM'S LAST CLEAN-UP, WITH A RECORDING IN IT. The chain every film's
 * sound goes through at the end (ENHANCE_FILTERS) is made for a line said
 * into a phone: it presses the level flat and rides it to a target. Over
 * these voices it moved the level by nine decibels inside one sentence
 * (measured 23 Dec on the 1940 tape), which is the ducking the owner heard.
 * So where a recording is speaking the film takes a second copy of the sound
 * that has only been turned up by one amount, and everywhere else it is the
 * chain's, as it always was. The two change places at the shots' edges,
 * where nobody is talking.
 *
 * Answers ffmpeg's arguments: `-af` as before when there is no recording.
 */
export const FILM_LUFS = -14;
export function enhanceArgs(chain, steady, /** For a sound that has itself cleaned up beside it already, in its third and fourth channels (parts.mjs): what is left of the chain is done to that, and the voices are taken from the other. */ beside = false) {
  const spans = (Array.isArray(steady) ? steady : []).map((x) => [Number(x && x[0]), Number(x && x[1])]).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b > a).slice(0, 200);
  const mine = "pan=stereo|c0=c2|c1=c3", was = "pan=stereo|c0=c0|c1=c1";
  if (!spans.length) return ["-af", beside ? `${mine},${chain}` : chain];
  const on = sum(spans.map(([a, b]) => `between(t,${a.toFixed(3)},${b.toFixed(3)})`));
  const same = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo";
  return [
    "-filter_complex",
    (beside ? `[0:a]asplit=2[p0][p1];[p0]${mine}[e0];[p1]${was}[s0];` : "[0:a]asplit=2[e0][s0];") + `[e0]${chain},${same},volume=0:enable='${on}'[e1];` +
      `[s0]${same},highpass=f=80,volume=${(FILM_LUFS - VOICE_LUFS).toFixed(1)}dB,alimiter=limit=-1.5dB:level=false:attack=3:release=150,volume=0:enable='not(${on})'[s1];` +
      "[e1][s1]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[aout]",
    "-map", "0:v?", "-map", "[aout]",
  ];
}
