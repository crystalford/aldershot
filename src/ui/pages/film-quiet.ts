/**
 * THE PAGE LISTENS FOR THE GAPS in the clips that are heard in their own
 * sound (src/clip-quiet.ts), once for each, so a clip can stop on a finished
 * word. The browser already has to read these files to play them; it works
 * out how loud each moment is, sends where the quiet stretches are, and the
 * player takes the new endings where it stands. Nothing is said about it:
 * there is nothing for anybody to do.
 */
import { QUIET_LEAST_S, QUIET_MOST, QUIET_STEP_S, quietIn } from "../../clip-quiet.ts";
import { clipSrc, type FilmClip } from "../../film-clips.ts";
import { esc } from "../shell.ts";

export function quietScript(projectId: string, clips: FilmClip[]): string {
  if (!clips.length) return "";
  return `<div id="film-listen" data-project="${esc(projectId)}" data-clips="${esc(JSON.stringify(clips.map((c) => ({ id: c.id, src: clipSrc(c) }))))}" hidden></div><script type="module">
const __name = (f) => f;
const QUIET_STEP_S = ${QUIET_STEP_S}, QUIET_LEAST_S = ${QUIET_LEAST_S}, QUIET_MOST = ${QUIET_MOST};
const quietIn = ${quietIn.toString()};
const at = document.getElementById("film-listen"), Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
const listen = async (src) => {
  const r = await fetch(src);
  if (!r.ok) return null;
  /* One channel at eight thousand a second is plenty to hear a gap in, and a tenth of the memory. */
  const b = await new Ctx(1, 1, 8000).decodeAudioData(await r.arrayBuffer());
  const n = Math.round(b.sampleRate * QUIET_STEP_S), xs = [], chans = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, k) => b.getChannelData(k));
  for (let i = 0; i + n <= b.length; i += n) {
    let e = 0;
    for (const c of chans) for (let j = i; j < i + n; j++) e += c[j] * c[j];
    xs.push(10 * Math.log10(e / (n * chans.length) + 1e-10));
  }
  return quietIn(xs);
};
const run = async () => {
  let any = false;
  for (const c of JSON.parse(at.getAttribute("data-clips"))) {
    try {
      const quiet = await listen(c.src);
      if (!quiet) continue;
      const r = await fetch("/api/films/" + encodeURIComponent(at.getAttribute("data-project")) + "/clips/" + encodeURIComponent(c.id) + "/quiet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quiet }) });
      any = r.ok || any;
    } catch (e) {}
  }
  if (!any) return;
  /* What the player plays, from the page the server draws now. */
  const r = await fetch(location.href), play = document.getElementById("film-play");
  if (!r.ok || !play) return;
  const now = new DOMParser().parseFromString(await r.text(), "text/html").getElementById("film-play");
  if (now && now.textContent !== play.textContent) { play.textContent = now.textContent; document.dispatchEvent(new Event("film-play-changed")); }
};
if (at && Ctx) run();
</script>`;
}
