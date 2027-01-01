/**
 * A VOICE CLEANED, AND HOW LOUD THINGS ARE (src/film-studio.ts, decision 247).
 *
 *   POST /studio    { url }            -> the recording as a studio would have heard it (studio.py), as FLAC
 *   POST /loudness  { spans: [{ url, from, seconds }] } -> { lufs: [n | null] }
 *
 * One voice at a time on a machine: the model takes a few gigabytes while it
 * works, and all of the machine.
 */
import { spawn } from "node:child_process";
import { createReadStream, existsSync } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loudnessIn, whyFailed } from "./voice.mjs";

const PY = process.env.STUDIO_PYTHON || "/opt/venv/bin/python", SCRIPT = process.env.STUDIO_SCRIPT || "/app/studio.py";
/** Whether this machine has the model: only the kind that lines words up does (Dockerfile). */
export const hasStudio = () => existsSync(process.env.STUDIO_HOME || "/opt/studio");
export const SPANS_MOST = 60;

const run = (bin, args) => new Promise((ok, no) => {
  const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
  let out = "", log = "";
  p.stdout.on("data", (d) => (out += d));
  p.stderr.on("data", (d) => (log = (log + d).slice(-12000)));
  p.on("error", no);
  p.on("close", (code) => (code === 0 ? ok({ out, log }) : no(new Error(whyFailed(log) || `stopped (${code})`))));
});
const FF = ["-hide_banner", "-nostdin", "-y"];

let turn = Promise.resolve();
const inTurn = (fn) => { const mine = turn.then(fn, fn); turn = mine.catch(() => {}); return mine; };

export async function studioVoice(body, res, jsonError) {
  if (!hasStudio()) return jsonError(res, 501, { error: "this machine hasn't the model for it" });
  const dir = await mkdtemp(join(tmpdir(), "studio-")), raw = `${dir}/in.wav`, clean = `${dir}/out.wav`, flac = `${dir}/out.flac`;
  try {
    /* From nothing, whatever the recording says its first sample's time is: the film counts from the file's start. */
    await run("ffmpeg", [...FF, "-i", body.url, "-map", "0:a:0", "-af", "aresample=48000:async=1:first_pts=0", "-ac", "1", "-c:a", "pcm_s16le", raw]);
    const said = (await inTurn(() => run(PY, [SCRIPT, raw, clean]))).out.trim().split(/\s+/).map(Number);
    await run("ffmpeg", [...FF, "-i", clean, "-c:a", "flac", flac]);
    res.writeHead(200, { "content-type": "audio/flac", "content-length": String((await stat(flac)).size), "x-alike": String(said[0]), "x-lufs": String(said[1]) });
    await new Promise((ok) => { const s = createReadStream(flac); s.on("close", ok); s.on("error", ok); s.pipe(res); });
  } catch (e) {
    /* Nothing of the address it was read from. */
    jsonError(res, 500, { error: String(e?.message ?? e).replace(/https?:\/\/\S+/g, "the recording").slice(-300) });
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** How loud each stretch is, by the measure broadcasters use. Null for one with nothing to hear in it; the whole ask fails where one can't be read. */
export async function loudnessOf(body, res, json, jsonError) {
  const spans = Array.isArray(body.spans) ? body.spans.slice(0, SPANS_MOST) : [];
  if (!spans.length || spans.some((s) => typeof s?.url !== "string" || !(Number(s.from) >= 0) || !(Number(s.seconds) > 0))) return jsonError(res, 400, { error: "which stretches?" });
  const lufs = [];
  for (const s of spans) {
    try {
      const { log } = await run("ffmpeg", [...FF, "-ss", Number(s.from).toFixed(3), "-t", Math.min(600, Number(s.seconds)).toFixed(3), "-i", s.url, "-vn", "-map", "0:a:0?", "-af", "loudnorm=print_format=json", "-f", "null", "-"]);
      lufs.push({ lufs: loudnessIn(log) });
    } catch (e) {
      const why = String(e?.message ?? e).replace(/https?:\/\/\S+/g, "the clip").slice(-200);
      lufs.push(/does not contain any stream|matches no streams/i.test(why) ? { lufs: null } : { why });
    }
  }
  return json(res, 200, { spans: lufs });
}
