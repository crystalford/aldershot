#!/usr/bin/env node
/**
 * DOES THE RENDER MACHINE ACTUALLY MEASURE A VIDEO'S SOUND?
 *
 * test/sound.test.ts runs the meter's arithmetic on signals it makes itself.
 * That leaves what only a real ffmpeg can answer: that the audio is decoded
 * to what the meter expects, that this build of ffmpeg has the Chromaprint
 * muxer at all (the fingerprint is ffmpeg's own; a build without it fails
 * every measurement), that the editing copy's pass hands the sound over, and
 * that a video with no audio is refused in words.
 *
 * So this has a running container measure a clip whose answers are known —
 * three seconds of a 220 Hz tone, two of silence, three of a 110 Hz tone —
 * directly, and again through the pass that makes the editing copy.
 *
 * The clips are made by ffmpeg ON THE MACHINE BEING CHECKED and named by
 * path, so nothing is fetched and nothing of anyone's is used:
 *
 *   ffmpeg -f lavfi -i "testsrc=d=8:s=320x180:r=25" -f lavfi -i "aevalsrc='if(lt(t,3),0.25*sin(2*PI*220*t),if(lt(t,5),0,0.25*sin(2*PI*110*t)))':d=8:s=44100" -c:v libx264 -c:a aac -b:a 128k -movflags +faststart -y /tmp/sound-check.mp4
 *   ffmpeg -f lavfi -i "testsrc=d=2:s=320x180:r=25" -c:v libx264 -y /tmp/sound-check-mute.mp4
 *
 * IT IS NOT IN `npm run check`. CI's `container` job runs it against the
 * image it has just built, with the clips made inside the container. By hand:
 *
 *   PORT=8093 node container/render.mjs &
 *   SOUND_URL=http://127.0.0.1:8093 SOUND_CLIP=/tmp/sound-check.mp4 SOUND_MUTE=/tmp/sound-check-mute.mp4 node scripts/check-sound.cjs
 *
 * Exits non-zero on any finding. With no SOUND_URL it says it was skipped.
 */
const BASE = process.env.SOUND_URL, CLIP = process.env.SOUND_CLIP, MUTE = process.env.SOUND_MUTE;
if (!BASE || !CLIP || !MUTE) {
  console.log("⚠ sound — SKIPPED: set SOUND_URL, SOUND_CLIP and SOUND_MUTE. See the header of this file.");
  process.exit(0);
}

/* The same two formulas as container/sound.mjs and src/sound.ts. */
const loudDb = (code) => code / 2.5 - 100;
const semitones = (code) => (code > 0 ? (code - 1) / 6 : null);
const st = (hz) => 12 * Math.log2(hz / 50);
const post = (path, url) => fetch(BASE + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) });

/** What a measurement of the clip has to say. */
function judge(m, how, level) {
  const f = [];
  const say = (s) => f.push(`${how}: ${s}`);
  if (m.v !== 1) say(`version ${m.v}`);
  if (!(Math.abs(m.seconds - 8) < 0.15)) say(`the clip is 8 seconds and was measured as ${m.seconds}`);
  const loud = Buffer.from(String(m.loud), "base64"), pitch = Buffer.from(String(m.pitch), "base64"), raw = Buffer.from(String(m.print), "base64");
  if (loud.length !== 8) say(`${loud.length} loudness values for 8 seconds`);
  if (Math.abs(pitch.length - 80) > 1) say(`${pitch.length} pitch values for 8 seconds`);
  for (const i of [0, 1, 2, 5, 6, 7]) if (!(Math.abs(loudDb(loud[i]) - level) <= 0.75)) say(`second ${i} read ${loudDb(loud[i]).toFixed(1)} dB, wanted ${level.toFixed(1)}`);
  /* The silence in the middle: nothing, or 40 dB under the tones. Not lower: the copy's AAC leaves a trace of
     a tone in the second after it stops, and the real image's encoder read −69 there. */
  for (const i of [3, 4]) if (!(loud[i] === 0 || loudDb(loud[i]) < -58)) say(`the silent second ${i} read ${loudDb(loud[i]).toFixed(1)} dB`);
  /* The tones, away from where they start and stop. */
  const height = (from, to, hz) => {
    for (let k = from; k < to; k++) {
      const s = semitones(pitch[k]);
      if (s === null || Math.abs(s - st(hz)) > 0.3) { say(`at ${(k / 10).toFixed(1)}s the ${hz} Hz tone read ${s === null ? "as no voice" : s.toFixed(1) + " semitones"}, wanted ${st(hz).toFixed(1)}`); return; }
    }
  };
  height(2, 28, 220);
  height(52, 78, 110);
  for (let k = 32; k < 48; k++) if (pitch[k]) { say(`a voice was found in the silence at ${(k / 10).toFixed(1)}s`); break; }
  /* The fingerprint: whole 32-bit values, about eight a second less its first frames, and not one value repeated. */
  if (raw.length % 4) say("the fingerprint is cut mid-value");
  const n = raw.length >> 2, seen = new Set();
  for (let i = 0; i < n; i++) seen.add(raw.readUInt32LE(i * 4));
  if (!(n >= 30 && n <= 70)) say(`${n} fingerprint values for 8 seconds, expected about 55`);
  if (seen.size < 3) say(`the fingerprint is ${seen.size} value${seen.size === 1 ? "" : "s"} repeated`);
  console.log(`  ${how}: ${m.seconds}s, ${loud.length} loudness values, ${pitch.length} pitch values, ${n} fingerprint values`);
  return { f, raw };
}

(async () => {
  const findings = [];

  /* Asked for directly: how a video that already has its editing copy is measured. */
  const res = await post("/sound", CLIP);
  if (res.status !== 200) {
    console.log(`✗ sound — the container answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    process.exit(1);
  }
  /* A sine at a quarter of full scale: −15.05 dBFS. */
  const direct = judge(await res.json(), "asked for directly", -15.05);
  findings.push(...direct.f);

  /* Measured twice, the fingerprint is the same fingerprint. */
  const again = await (await post("/sound", CLIP)).json();
  if (again.print !== Buffer.from(direct.raw).toString("base64")) findings.push("the same clip measured twice has two different fingerprints");

  /* With the editing copy: the pass names a sound, and hands it over once. */
  const copy = await post("/proxy", CLIP);
  const bytes = copy.ok ? (await copy.arrayBuffer()).byteLength : 0;
  const id = copy.headers.get("x-sound");
  if (!copy.ok || !bytes) findings.push(`the editing copy wasn't made (${copy.status})`);
  else if (!id) findings.push("the editing copy's pass named no sound");
  else {
    const got = await fetch(`${BASE}/sound?id=${encodeURIComponent(id)}`);
    if (got.status !== 200) findings.push(`collecting the sound answered ${got.status}`);
    else {
      /* The clip is mono and the copy is stereo: one channel made two and mixed back to one comes out 3 dB down.
         Loudness is only ever compared within one video (src/sound.ts), so the step is the same for all of it. */
      const withCopy = judge(await got.json(), "with the editing copy", -18.06);
      findings.push(...withCopy.f);
      /* The copy's audio is re-encoded, so its fingerprint is nearly the direct one: under a twentieth of its bits apart. */
      const n = Math.min(direct.raw.length, withCopy.raw.length);
      let bits = 0;
      for (let i = 0; i < n; i++) { let x = direct.raw[i] ^ withCopy.raw[i]; while (x) { bits += x & 1; x >>= 1; } }
      if (!(n > 0 && bits / (n * 8) < 0.05)) findings.push(`the copy's fingerprint is ${((100 * bits) / (n * 8)).toFixed(1)}% of its bits away from the original's`);
      else console.log(`  the copy's fingerprint is ${((100 * bits) / (n * 8)).toFixed(1)}% of its bits from the original's`);
    }
    const twice = await fetch(`${BASE}/sound?id=${encodeURIComponent(id)}`);
    if (twice.status !== 404) findings.push(`a sound already collected was handed over again (${twice.status})`);
    await twice.arrayBuffer().catch(() => {});
  }

  /* A video with no audio has no sound, and is told so in words. */
  const mute = await post("/sound", MUTE);
  const said = await mute.text();
  if (mute.status === 200) findings.push("a video with no audio was answered with a measurement");
  else if (!/"error":"[^"]{3,}/.test(said)) findings.push("a video with no audio is refused without saying why: " + said.slice(0, 120));
  /* And its editing copy is still made, naming no sound. */
  const muteCopy = await post("/proxy", MUTE);
  const muteBytes = muteCopy.ok ? (await muteCopy.arrayBuffer()).byteLength : 0;
  if (!muteCopy.ok || !muteBytes) findings.push(`a video with no audio got no editing copy (${muteCopy.status})`);
  if (muteCopy.headers.get("x-sound")) findings.push("a video with no audio was said to have a sound");

  if (findings.length) {
    for (const f of findings) console.log("✗ sound — " + f);
    process.exit(1);
  }
  console.log("✓ sound — the machine measures loudness, pitch and a fingerprint, alone and with the editing copy");
})().catch((e) => { console.log("✗ sound — " + (e && e.message ? e.message : e)); process.exit(1); });
