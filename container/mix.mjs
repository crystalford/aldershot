/**
 * WHAT IS LAID UNDER A FINISHED FILM: its music, its scenes' own music, a
 * montage's beeps, and the house look's low bed and rushes of air.
 *
 * Here and not in the middle of the encoder because two things lay it. A film
 * made in one go has it laid under the finished file, the picture copied as it
 * is. A long film (src/film-long.ts, decision 163) is made a section at a time
 * and its sound is done once, over the whole of it, with no picture anywhere
 * near: `picture: false`, and the file is plain samples from pass to pass, so
 * nothing is squeezed twice.
 */
import { sum } from "./sum.mjs";
import { rename, unlink } from "node:fs/promises";
import { makeAll } from "./music.mjs";

const SAME = "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo";
const UNDER = "duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.84:level=false[a]";

/** What comes out of a pass: the file as it was with its new sound, or the sound alone. */
const outOf = (picture, rate = "160k") => picture
  ? ["-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", rate, "-ar", "48000", "-ac", "2", "-movflags", "+faststart"]
  : ["-map", "[a]", "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2"];

/**
 * How loud the music is at any moment, as ffmpeg's own sum: each run of the
 * film's level, moving to it from the one before over `over` seconds.
 *
 * One term for each run, added in pairs (sum.mjs). It was one run inside another, and
 * ffmpeg gives up a hundred deep: any film whose music changed level more than
 * about ninety-five times failed at its last step (found on a film of 250
 * clips, 29 Dec 2026).
 */
export function musicCurve(music) {
  const ramp = Math.max(0.05, Number(music.ramp) || 0.5);
  const spans = music.spans
    .map((x) => ({ start: Number(x.start), end: Number(x.end), level: Math.max(0, Math.min(1, Number(x.level))), over: x.dead ? 0.02 : ramp }))
    .filter((x) => Number.isFinite(x.start) && Number.isFinite(x.end) && Number.isFinite(x.level) && x.end > x.start);
  const terms = spans.flatMap((x, i) => {
    const from = i ? spans[i - 1].level : 0, to = x.level;
    if (!from && !to) return [];
    const here = from === to ? to.toFixed(3) : `(${from.toFixed(3)}+(${(to - from).toFixed(3)})*min(1,max(0,(t-${x.start.toFixed(3)})/${x.over.toFixed(3)})))`;
    return [`gte(t,${x.start.toFixed(3)})*lt(t,${x.end.toFixed(3)})*${here}`];
  });
  let curve = sum(terms);
  /* And out at the film's end: over its last `out` seconds the level falls to nothing, so the film ends and the track isn't cut off. */
  const endS = Number(music.end), outS = Number(music.out);
  if (Number.isFinite(endS) && Number.isFinite(outS) && outS > 0 && endS > 0) curve = `(${curve})*min(1,max(0,(${endS.toFixed(3)}-t)/${outS.toFixed(3)}))`;
  return curve;
}

/** How loud a layer is at any moment of its own: a straight line from each point to the next, and the last one held. */
export function layerCurve(vol) {
  const p = vol.map(([t, v]) => [Number(t), Math.max(0, Math.min(1, Number(v)))]).filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v));
  const terms = p.flatMap(([t, v], i) => {
    const next = p[i + 1];
    if (!next) return v ? [`gte(t,${t.toFixed(3)})*${v.toFixed(3)}`] : [];
    if (next[0] <= t || (!v && !next[1])) return [];
    return [`gte(t,${t.toFixed(3)})*lt(t,${next[0].toFixed(3)})*(${v.toFixed(3)}+(${(next[1] - v).toFixed(3)})*(t-${t.toFixed(3)})/${(next[0] - t).toFixed(3)})`];
  });
  return terms.length ? sum(terms) : "0";
}

/** The three of them, one after another, over `file`, which is replaced by what comes out. `whole` answers the filter that makes a file's sound as long as it is. */
export async function laySounds({ plan, dir, file, run, threads, whole, say, picture }) {
  const quiet = ["-hide_banner", "-loglevel", "error", "-threads", threads], ext = picture ? "mp4" : "mov";
  const pass = async (name, inputs, graph, rate) => {
    const to = `${dir}/out-${name}.${ext}`;
    await run([...quiet, "-i", file, ...inputs, "-filter_complex", graph, ...outOf(picture, rate), "-y", to]);
    await unlink(file).catch(() => {});
    await rename(to, file);
  };

  /*
   * THE FILM'S MUSIC, laid under the finished timeline (src/film-music.ts).
   *
   * The Worker says how loud it is over each run of the film: full where
   * a shot has no words, low under a line, nothing where the plan says
   * silence. Here that becomes one volume curve, moving between levels
   * over `ramp` seconds and never in a step. The track comes round again
   * if the film outlasts it, and ends with the film. The picture is a
   * stream copy; a limiter keeps the sum under the peak the sound was
   * brought to. Done before the loudness is measured, so the number the
   * export page shows is the file's, music included. One section of a film
   * has the stretch of the track that section has in the film (`from`).
   */
  if (plan.music && plan.music.url && Array.isArray(plan.music.spans) && plan.music.spans.length) {
    say("laying the music under it");
    const from = Number(plan.music.from) > 0 ? `atrim=start=${Number(plan.music.from).toFixed(3)},asetpts=PTS-STARTPTS,` : "";
    await pass("music", ["-stream_loop", "-1", "-i", plan.music.url],
      `[1:a]${from}${SAME},volume='${musicCurve(plan.music)}':eval=frame[m];` + (await whole(file)) + `[film][m]amix=inputs=2:${UNDER}`);
  }

  /*
   * THE SCENES' OWN MUSIC (src/scene-score.ts), laid under the finished
   * timeline as a track would be. The Worker sends what sounds and when,
   * and the instrument's source; the samples are made here, by the same
   * code the page plays. How far it drops under a voice is already in
   * them. A plan carries this or a track, never both.
   */
  const scores = Array.isArray(plan.scores) && typeof plan.scoreEngine === "string" ? plan.scores : [];
  if (scores.length > SCORES_MOST) throw new Error(`there is music for ${scores.length} stretches of it, and ${SCORES_MOST} is as many as can be laid`);
  if (scores.length) {
    say("making the music");
    /* A few at a time: a film of many sections has more of them than one pass should hold open. */
    for (let a = 0; a < scores.length; a += SCORES_AT_ONCE) {
      const files = [];
      for (const [k, s] of scores.slice(a, a + SCORES_AT_ONCE).entries()) {
        const at = Number(s && s.at);
        if (!Number.isFinite(at) || at < 0 || !(Number(s.score && s.score.dur) > 0) || s.score.dur > 900) throw new Error("a scene's music has no place in the film");
        const hz = [16000, 24000, 32000].includes(Number(s.score.rate)) ? Number(s.score.rate) : 48000;
        files.push({ path: `${dir}/score-${a + k}.f32`, hz, ms: Math.round(at * 1000), score: s.score });
      }
      /* Never on this thread, which has to go on answering (container/music.mjs). */
      await makeAll(files.map((f) => ({ engine: plan.scoreEngine, score: f.score, hz: f.hz, path: f.path })));
      await pass("score", files.flatMap((f) => ["-f", "f32le", "-ar", String(f.hz), "-ac", "2", "-i", f.path]),
        files.map((f, k) => `[${k + 1}:a]${f.hz === 48000 ? "" : "aresample=48000,"}adelay=${f.ms}|${f.ms}[s${k}];`).join("") +
          (await whole(file)) + `[film]${files.map((_, k) => `[s${k}]`).join("")}amix=inputs=${files.length + 1}:${UNDER}`, "192k");
      for (const f of files) await unlink(f.path).catch(() => {});
    }
  }

  /*
   * WHAT SOMEBODY SAID, AS THE MUSIC (src/film-rant.ts): each a file as long
   * as it is heard for, already as loud as it should be at every moment of it.
   */
  const rants = (Array.isArray(plan.rants) ? plan.rants : []).filter((x) => x && x.url && Number(x.at) >= 0 && Number(x.dur) > 0).slice(0, 12);
  if (rants.length) {
    say("laying what they said under it");
    await pass("rants", rants.flatMap((x) => ["-i", x.url]),
      rants.map((x, k) => `[${k + 1}:a]atrim=0:${Number(x.dur).toFixed(3)},${SAME},adelay=${Math.round(Number(x.at) * 1000)}|${Math.round(Number(x.at) * 1000)}[r${k}];`).join("") +
        (await whole(file)) + `[film]${rants.map((_, k) => `[r${k}]`).join("")}amix=inputs=${rants.length + 1}:${UNDER}`, "192k");
  }

  /*
   * THE MUSIC'S LAYERS (src/film-layers.ts): each a file, from a place in it,
   * and how loud it is as straight lines between points, which is how the page
   * plays it. A few at a time, as the scenes' music is.
   */
  const layers = (Array.isArray(plan.layers) ? plan.layers : []).filter((x) => x && x.url && Number(x.at) >= 0 && Number(x.dur) > 0 && Array.isArray(x.vol) && x.vol.length);
  if (layers.length > SCORES_MOST) throw new Error(`there are ${layers.length} layers of music on it, and ${SCORES_MOST} is as many as can be laid`);
  for (let a = 0; a < layers.length; a += SCORES_AT_ONCE) {
    say("laying the music under it");
    const some = layers.slice(a, a + SCORES_AT_ONCE);
    await pass("layers", some.flatMap((x) => [...(x.round ? ["-stream_loop", "-1"] : []), "-i", x.url]),
      some.map((x, k) => `[${k + 1}:a]${SAME},atrim=start=${Math.max(0, Number(x.from) || 0).toFixed(3)}:duration=${Number(x.dur).toFixed(3)},asetpts=PTS-STARTPTS,asetnsamples=n=480:p=0,volume='${layerCurve(x.vol)}':eval=frame,adelay=${Math.round(Number(x.at) * 1000)}|${Math.round(Number(x.at) * 1000)}[l${k}];`).join("") +
        (await whole(file)) + `[film]${some.map((_, k) => `[l${k}]`).join("")}amix=inputs=${some.length + 1}:${UNDER}`, "192k");
  }

  /*
   * THE TELEMETRY BEEPS of a montage that asks for them (src/film-montage.ts):
   * a short tone at each time the Worker sends, its volume rising and
   * falling over its length as half a sine so it starts and stops without
   * a click. Laid over everything else, music included, and under the
   * same limiter. The picture is a stream copy.
   */
  const beeps = plan.beeps && Array.isArray(plan.beeps.times)
    ? plan.beeps.times.map(Number).filter((t) => Number.isFinite(t) && t >= 0).slice(0, 400)
    : [];
  if (beeps.length) {
    say("adding the beeps");
    const hz = Math.max(100, Math.min(4000, Number(plan.beeps.hz) || 1000));
    const len = Math.max(0.02, Math.min(0.5, Number(plan.beeps.len) || 0.09));
    const level = Math.max(0, Math.min(1, Number(plan.beeps.level) || 0.22));
    const end = Math.max(0.1, Number(plan.beeps.end) || beeps[beeps.length - 1] + 1);
    const env = sum(beeps.map((t) => `between(t,${t.toFixed(3)},${(t + len).toFixed(3)})*sin(PI*(t-${t.toFixed(3)})/${len.toFixed(3)})`));
    await pass("beeps", ["-f", "lavfi", "-i", `aevalsrc=exprs='${level.toFixed(3)}*sin(2*PI*${hz}*t)*(${env})':s=48000:d=${end.toFixed(3)}`],
      `[1:a]${SAME}[b];` + (await whole(file)) + `[film][b]amix=inputs=2:${UNDER}`);
  }
}
/** As many stretches of its own music as a film may have, and as many as are laid in one pass. */
const SCORES_MOST = 200, SCORES_AT_ONCE = 20;

const clamp = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : d);

/**
 * The house look's sound (src/house.ts): a rush of air into each section and,
 * where the film has no music, a quiet low bed that ducks under the voice.
 * Answers what to read, `n` being the first input that is free, and the graph
 * from the film's own sound, `[0:a]`, to `[a]`.
 */
export function houseSound(house, n) {
  const inputs = [], g = [], whS = clamp(house.whooshS, 0.2, 2, 0.7);
  const whooshes = (Array.isArray(house.whooshes) ? house.whooshes : []).map(Number).filter((t) => Number.isFinite(t) && t >= 0).slice(0, 200);
  const bed = house.bed && Number(house.bed.end) > 0 ? { level: clamp(house.bed.level, 0, 0.2, 0.05), end: Number(house.bed.end) } : null;
  /* Where the bed stops: the shots planned as silence, as the music stops for them. */
  const hush = (house.bed && Array.isArray(house.bed.silent) ? house.bed.silent : [])
    .map((r) => [Number(r && r[0]), Number(r && r[1])])
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a)
    .slice(0, 1000);
  const wIn = whooshes.length ? n++ : -1;
  if (wIn >= 0) inputs.push("-f", "lavfi", "-i", `anoisesrc=d=${whS.toFixed(3)}:c=pink:a=0.6:r=48000`);
  const bIn = bed ? n++ : -1;
  if (bed) {
    const L = bed.level.toFixed(4);
    inputs.push("-f", "lavfi", "-i", `aevalsrc=exprs='${L}*(0.5*sin(2*PI*55*t)+0.35*sin(2*PI*82.41*t)+0.25*sin(2*PI*110*t)+0.12*sin(2*PI*164.81*t))*(0.75+0.25*sin(2*PI*0.07*t))':s=48000:d=${bed.end.toFixed(3)}`);
  }
  const mixes = ["[main]"];
  g.push(`[0:a]${SAME},asplit=2[main][sc]`);
  if (bed) {
    const mute = hush.length ? `,volume=0:enable='${sum(hush.map(([a, b]) => `between(t,${a.toFixed(3)},${b.toFixed(3)})`))}'` : "";
    g.push(`[${bIn}:a]lowpass=f=700,afade=t=in:d=3,afade=t=out:st=${Math.max(0, bed.end - 3).toFixed(3)}:d=3${mute},${SAME}[bedraw]`);
    g.push("[bedraw][sc]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=500[bed]");
    mixes.push("[bed]");
  } else {
    g.push("[sc]anullsink");
  }
  if (wIn >= 0) {
    g.push(
      `[${wIn}:a]highpass=f=300,lowpass=f=5200,afade=t=in:d=${(whS * 0.6).toFixed(3)},afade=t=out:st=${(whS * 0.6).toFixed(3)}:d=${(whS * 0.4).toFixed(3)},volume=0.8,` +
        `${SAME},asplit=${whooshes.length}` + whooshes.map((_, k) => `[w${k}]`).join(""),
    );
    whooshes.forEach((t, k) => {
      const ms = Math.round(t * 1000);
      g.push(`[w${k}]adelay=${ms}|${ms}[wd${k}]`);
    });
    if (whooshes.length > 1) {
      g.push(whooshes.map((_, k) => `[wd${k}]`).join("") + `amix=inputs=${whooshes.length}:duration=longest:dropout_transition=0:normalize=0[wh]`);
    } else {
      g.push("[wd0]anull[wh]");
    }
    mixes.push("[wh]");
  }
  g.push(mixes.length > 1 ? mixes.join("") + `amix=inputs=${mixes.length}:${UNDER}` : "[main]anull[a]");
  return { inputs, graph: g, plain: mixes.length === 1 };
}
