#!/usr/bin/env node
/**
 * Does the rendered film hold the film the page shows?
 *
 * check:render watches a cut come out of the encoder. This watches a FILM
 * (src/film-render.ts): it starts one from a script through the real form,
 * records a take for its first line (a tone, so it can be heard in the file),
 * presses Render the film, and reads the file back:
 *
 *   - it is as long as the film, to the frame — a held frame's audio ends on
 *     an AAC frame, and the encoder once let that push every later shot ~21ms
 *     per shot, a second over a twenty-minute film;
 *   - every shot is its own picture, changing where the film says it does;
 *   - the take is heard under its line and nowhere else;
 *   - a drawing moves, drawn moment by moment by the player's own engine,
 *     and a shot with no picture is its line, lighting as it is said
 *     (decision 93);
 *   - a clip of the person's own on a shot plays, and holds its last frame
 *     when it is shorter than the shot;
 *   - a section's first shot dissolves in, as the player does it: darker at
 *     its first frame than once it has cleared. (Every scene here is one
 *     shot, so every shot is a section's first.)
 *
 * NEEDS what check:render needs (see its header), run after it: the encoder,
 * the fixture host it starts with --serve, and a dev server with
 * MEDIA_PUBLIC_BASE pointing at that host — plus rsvg-convert, which the
 * encoder uses to turn a frame into pixels.
 */
const { execFileSync, spawnSync } = require('node:child_process');
const { mkdirSync, writeFileSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const os = require('node:os');

const BASE = process.env.BASE || 'http://localhost:8787';
const ENCODER = process.env.RENDER_URL || 'http://127.0.0.1:8080';
const ROOT = process.env.FIXTURES || path.join(os.tmpdir(), 'aldershot-render-check');

/* Twelve scenes of one short line each: twelve shots, so a picture that
   slips by a frame a shot is a third of a second out by the end. */
const SCRIPT = [
  'A probe sent home numbers.', 'Somebody coloured them in.', 'The strips came back slowly.', 'Then a picture.',
  'Craters, not canals.', 'Nobody had expected that.', 'The papers ran it anyway.', 'A world, by hand.',
  'Numbers became a face.', 'Then the face became a fact.', 'And the fact became old.', 'Nobody remembers the numbers.',
].map((line, i) => `# Scene ${i + 1}\n\n${line}`).join('\n\n');

function db() {
  const dir = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject';
  const files = require('node:fs').readdirSync(dir).filter((f) => f.endsWith('.sqlite'));
  const d = new DatabaseSync(path.join(dir, files[0]));
  /* The app writes to this file too (a track being listened to, a render finishing). Wait for it instead of failing with "database is locked". */
  d.exec('PRAGMA busy_timeout = 10000');
  return d;
}

const probe = (file, entries) =>
  execFileSync('ffprobe', ['-v', 'error', '-show_entries', entries, '-of', 'default=noprint_wrappers=1:nokey=1', file], { encoding: 'utf8' }).trim();

/** How different two moments of the file look: the mean difference of their pixels, 0 to 255, at a small size. */
function frameDiff(file, a, b) {
  const at = (t) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=96:54', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 20 });
  const x = at(a), y = at(b);
  let sum = 0;
  for (let i = 0; i < Math.min(x.length, y.length); i++) sum += Math.abs(x[i] - y[i]);
  return sum / Math.max(1, Math.min(x.length, y.length));
}

/** How bright a moment of the file is: its mean grey, 0 to 255. */
function brightness(file, t) {
  const x = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=96:54', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 20 });
  let sum = 0;
  for (const v of x) sum += v;
  return sum / Math.max(1, x.length);
}

/** Mean loudness of a stretch of the file, in dB; -91 is digital silence. */
function meanDb(file, from, to) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-ss', String(from), '-to', String(to), '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /mean_volume: (-?[\d.]+) dB/.exec(r.stderr);
  return m ? Number(m[1]) : null;
}

async function main() {
  for (const bin of ['ffmpeg', 'ffprobe', 'rsvg-convert']) {
    if (spawnSync(bin, [bin === 'rsvg-convert' ? '--version' : '-version']).status !== 0) {
      console.log(`\n⚠ SKIPPED — ${bin} is not on PATH. See the header of this file.`);
      return;
    }
  }
  for (const [what, url] of [['dev server', `${BASE}/api/health`], ['encoder', `${ENCODER}/render`], ['fixture host', 'http://127.0.0.1:8099/__alive']]) {
    const ok = await fetch(url).then((r) => r.status < 500).catch(() => false);
    if (!ok) {
      console.log(`\n⚠ SKIPPED — no ${what} at ${url}. See the header of this file.`);
      return;
    }
  }
  const d = db();
  const user = d.prepare('SELECT id FROM v2_users LIMIT 1').get();
  if (!user) return console.log('\n⚠ SKIPPED — no account in the local database.');

  /* 1. A film from a script, through the form a person uses. */
  const made = await fetch(`${BASE}/film/new`, {
    method: 'POST',
    redirect: 'manual',
    body: new URLSearchParams({ title: 'The render check', claim: '', script: SCRIPT }),
  });
  const id = /\/p\/([^/]+)\/film/.exec(made.headers.get('location') || '')?.[1];
  if (!id) {
    console.log(`\n✘ film render — couldn't start a film from a script (${made.status})`);
    process.exitCode = 1;
    return;
  }

  /* 2. A take for the first line: a tone, put where the encoder will be sent for it. */
  const key = `u/${user.id}/film-takes/render-check.wav`;
  mkdirSync(path.join(ROOT, 'media', path.dirname(key)), { recursive: true });
  execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=2', '-ar', '48000', path.join(ROOT, 'media', key)]);
  d.prepare('INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at) VALUES (?,?,?,?,?,?,?)').run(`check-take-${id}`, id, 's1', 0, key, 2000, Date.now());

  /* And a drawing for the second shot, as Sketch would leave it: a bar chart, whose bars grow. */
  d.prepare('INSERT OR REPLACE INTO film_drawings (id, project_id, section, block, state, drawing, why, model, created_at) VALUES (?,?,?,?,?,?,?,?,?)').run(
    `check-drawing-${id}`, id, 's2', 0, 'done', JSON.stringify({ design: 'chart', words: { items: '1960: 2\n1965: 9\n1970: 14', unit: ' probes', caption: 'Probes launched' } }), null, null, Date.now(),
  );

  /* And a clip of the person's own on the sixth shot (src/film-clips.ts): the shot made one of you, as its
     page does it, and most of a second of a moving test picture where the encoder will be sent for it.
     Shorter than the shot, so the file has to play it and then hold its last frame. */
  const CLIP_AT = 5, CLIP_S = 0.8;
  await fetch(`${BASE}/p/${id}/film/shot`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ at: `s${CLIP_AT + 1}:0`, kind: 'you', what: 'You, saying it' }) });
  const clipKey = `u/${user.id}/films/${id}/clips/render-check.mp4`;
  mkdirSync(path.join(ROOT, 'media', path.dirname(clipKey)), { recursive: true });
  execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', String(CLIP_S), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', path.join(ROOT, 'media', clipKey)]);
  d.prepare('INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at) VALUES (?,?,?,?,?,?,?,0,?)').run(`check-clip-${id}`, id, `s${CLIP_AT + 1}`, 0, clipKey, 'video/mp4', CLIP_S * 1000, Date.now() + 1000);
  /* And the clip is heard: "Use its own sound", as the shot's page asks for it. The clip has a tone in it, so the
     file has to carry the tone while the clip plays and nothing once it has run out. */
  await fetch(`${BASE}/p/${id}/film/shot/clip/sound`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ at: `s${CLIP_AT + 1}:0`, own: '1' }) });
  if (d.prepare('SELECT own_sound AS o FROM film_clips WHERE id = ?').get(`check-clip-${id}`).o !== 1) throw new Error("the shot's page couldn't switch the clip's own sound on");

  /* 3. What the page says the film is: the export page's own length. */
  const page = await (await fetch(`${BASE}/p/${id}/film/export`)).text();
  const shown = /data-export-length>One video file \(\.mp4\), (\d+):(\d\d)/.exec(page);
  if (!shown) {
    console.log('\n✘ film render — the export page has no "Export video" button');
    process.exitCode = 1;
    return;
  }

  /* 4. Render it, as the button does. */
  process.stdout.write('rendering the film… ');
  /* The house look (src/house.ts) lays a bed and a rush of air under the film, which is sound where this check listens for silence. This check is about the takes, the clips and the pictures, so it renders with the look off; the real run (scripts/first-run.cjs) renders with it on. */
  /* And the film's own music, small sounds and breaths, for the same reason: check:film-flow is the film with all of them on. */
  for (const rule of ['house', 'score', 'touches', 'pace']) await fetch(`${BASE}/p/${id}/film/wide/${rule}`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ on: '0' }) });
  await fetch(`${BASE}/p/${id}/film/render`, { method: 'POST', redirect: 'manual' });
  let row;
  for (let i = 0; i < 180; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    row = d.prepare("SELECT state, r2_key, duration_s, promised_s, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1").get(id);
    if (row && row.state !== 'queued' && row.state !== 'running') break;
  }
  if (!row || row.state !== 'ready') {
    console.log('\n\n✘ film render — ' + ((row && row.error) || 'never finished'));
    process.exitCode = 1;
    return;
  }
  const file = path.join(ROOT, 'film.mp4');
  writeFileSync(file, Buffer.from(await (await fetch(`${BASE}/media/${row.r2_key}`)).arrayBuffer()));
  const plan = JSON.parse(d.prepare('SELECT plan FROM film_plans WHERE project_id=?').get(id).plan);
  const shots = plan.sections.flatMap((s) => s.blocks.map((b) => b.dur));
  const total = shots.reduce((a, b) => a + b, 0);
  console.log(`${row.duration_s}s`);

  const bad = [];
  /* Its length: the film's, to within a frame or two. */
  const length = Number(probe(file, 'format=duration'));
  if (Math.abs(length - total) > 0.1) bad.push(`it is ${length.toFixed(3)}s long and the film is ${total}s`);
  const [w, h] = probe(file, 'stream=width,height').split('\n').filter(Boolean).map(Number);
  if (w !== 1920 || h !== 1080) bad.push(`it is ${w}x${h}, not 1920x1080`);

  /* Every shot its own picture, changing where the film's shots start. */
  const cuts = (spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vf', "select='gt(scene,0.003)',showinfo", '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/pts_time:([\d.]+)/g) || []).map((m) => Number(m.slice(9)));
  let at = 0;
  const starts = shots.slice(0, -1).map((s) => (at += s));
  const missing = starts.filter((t) => !cuts.some((c) => Math.abs(c - t) < 0.1));
  if (missing.length) bad.push(`no change of picture at ${missing.map((t) => t.toFixed(2) + 's').join(', ')} (changes at ${cuts.map((t) => t.toFixed(2)).join(', ')})`);

  /* The take under its line, and silence where nothing is recorded. */
  const under = meanDb(file, 0.1, 1.9);
  const after = meanDb(file, shots[0] + 0.2, shots[0] + shots[1] - 0.2);
  if (under === null || under < -40) bad.push(`the take isn't heard under the first line (${under} dB)`);
  if (after === null || after > -80) bad.push(`there is sound under the second shot, which has no take (${after} dB)`);

  /* The drawing moves; so does the shot after it, which has no picture and is its line, lighting word by word. */
  const second = shots[0], third = shots[0] + shots[1];
  const moved = frameDiff(file, second + 0.15, third - 0.15);
  const held = frameDiff(file, third + 0.9, third + shots[2] - 0.15);
  const dark = brightness(file, third + 0.02), clear = brightness(file, third + 1.2);
  if (!(dark < clear * 0.8)) bad.push(`the third shot doesn't dissolve in: ${dark.toFixed(1)} at its start, ${clear.toFixed(1)} once clear`);
  if (!(moved > 2)) bad.push(`the drawing in the second shot doesn't move (${moved.toFixed(2)})`);
  if (!(held > 1)) bad.push(`the third shot has no picture, and its line doesn't light as it is said (${held.toFixed(2)})`);

  /* The clip: it plays, then its last frame holds to the end of its shot, and the shot is still its own length. */
  const clipStart = shots.slice(0, CLIP_AT).reduce((a, b) => a + b, 0), clipLen = shots[CLIP_AT];
  const played = frameDiff(file, clipStart + 0.2, clipStart + CLIP_S - 0.2);
  const frozen = clipLen > CLIP_S + 0.8 ? frameDiff(file, clipStart + CLIP_S + 0.3, clipStart + clipLen - 0.15) : 0;
  const bright = brightness(file, clipStart + 0.5);
  if (!(played > 1)) bad.push(`the clip on shot ${CLIP_AT + 1} doesn't play (${played.toFixed(2)})`);
  if (!(frozen < 0.5)) bad.push(`the clip on shot ${CLIP_AT + 1} doesn't hold its last frame once it has run out (${frozen.toFixed(2)})`);
  const heard = meanDb(file, clipStart + 0.1, clipStart + CLIP_S - 0.1);
  const quiet = clipLen > CLIP_S + 0.8 ? meanDb(file, clipStart + CLIP_S + 0.3, clipStart + clipLen - 0.15) : -91;
  if (!(heard > -40)) bad.push(`the clip on shot ${CLIP_AT + 1} is set to its own sound and isn't heard (${heard.toFixed(1)} dB)`);
  if (!(quiet < -58)) bad.push(`there is sound on shot ${CLIP_AT + 1} after its clip has run out (${quiet.toFixed(1)} dB)`);
  if (!(bright > 60)) bad.push(`shot ${CLIP_AT + 1} isn't the clip: it is as dark as a card (${bright.toFixed(1)})`);
  /* And the picture is really there for the whole film: every thirtieth of a second has its frame. A clip that
     ran out and wasn't held leaves the sound running over no picture, which a player hides by freezing and an
     editor shows as a gap. */
  const frames = Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-of', 'default=noprint_wrappers=1:nokey=1', file], { encoding: 'utf8' }).trim());
  /* A part can end a frame over its shot, so a frame a shot is allowed; a clip not held is short by most of a second. */
  if (Math.abs(frames - total * 30) > shots.length + 3) bad.push(`the file has ${frames} frames of picture and ${total}s at 30 a second is ${total * 30}`);
  if (!(clipLen > CLIP_S + 0.8)) bad.push(`shot ${CLIP_AT + 1} is ${clipLen}s, too short to show a ${CLIP_S}s clip holding`);

  /*
   * 6. THE SAME FILM WITH MUSIC (src/film-music.ts). A track goes up through the film's own route; one shot is
   * made a shot music carries and the next a planned silence, as a plan can have them; and it is rendered again.
   * The track is a steady tone, so its level in the file is the level it was mixed at: low under a line, a good
   * deal louder where it carries the shot, gone in the silence, and the film no longer or shorter for it.
   */
  const tone = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=880:duration=7:sample_rate=48000', '-f', 'wav', '-'], { maxBuffer: 1 << 26 });
  const sent = await fetch(`${BASE}/api/films/${id}/music`, { method: 'POST', headers: { 'content-type': 'audio/wav', 'x-file-name': encodeURIComponent('render check.wav'), 'x-duration-ms': '7000' }, body: tone });
  if (!sent.ok) bad.push(`the film's music couldn't be uploaded (${sent.status})`);
  /* The route kept it in storage; the encoder here is sent to this check's own file host, so the same bytes go there under the key the route chose. */
  const tune = d.prepare('SELECT r2_key AS k FROM film_music WHERE project_id=? AND off=0 ORDER BY created_at DESC LIMIT 1').get(id);
  if (!tune) throw new Error("the film's music route kept no row");
  mkdirSync(path.join(ROOT, 'media', path.dirname(tune.k)), { recursive: true });
  writeFileSync(path.join(ROOT, 'media', tune.k), tone);
  const withModes = JSON.parse(d.prepare('SELECT plan FROM film_plans WHERE project_id=?').get(id).plan);
  const flat = withModes.sections.flatMap((x) => x.blocks);
  const FULL_AT = 2, NONE_AT = 3;
  flat[FULL_AT].sound.mode = 'breathe';
  flat[NONE_AT].sound.mode = 'silence';
  d.prepare('UPDATE film_plans SET plan=? WHERE project_id=?').run(JSON.stringify(withModes), id);
  process.stdout.write('rendering it again, with music… ');
  await fetch(`${BASE}/p/${id}/film/render`, { method: 'POST', redirect: 'manual' });
  let again;
  for (let i = 0; i < 180; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    again = d.prepare("SELECT id, state, r2_key, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1").get(id);
    if (again && again.r2_key !== row.r2_key && again.state !== 'queued' && again.state !== 'running') break;
  }
  let musicLine = '', loopLine = '';
  if (!again || again.state !== 'ready' || again.r2_key === row.r2_key) bad.push('the film with music ' + ((again && again.error) || 'never finished rendering'));
  else {
    const tuned = path.join(ROOT, 'film-music.mp4');
    writeFileSync(tuned, Buffer.from(await (await fetch(`${BASE}/media/${again.r2_key}`)).arrayBuffer()));
    const startOf = (k) => shots.slice(0, k).reduce((a, b) => a + b, 0);
    /* Past the half second a change of level takes, and short of the next one. */
    const level = (k) => meanDb(tuned, startOf(k) + 0.9, startOf(k) + shots[k] - 0.2);
    const low = level(1), full = level(FULL_AT), none = level(NONE_AT);
    const tunedLen = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', tuned], { encoding: 'utf8' }));
    if (!(low > -50 && low < -25)) bad.push(`music under a line should sit low and be there; it is at ${low.toFixed(1)} dB`);
    if (!(full - low > 9)) bad.push(`music carrying a shot (${full.toFixed(1)} dB) isn't well above music under a line (${low.toFixed(1)} dB)`);
    if (!(none < -58)) bad.push(`there is music in a shot planned as silence (${none.toFixed(1)} dB)`);
    if (Math.abs(tunedLen - length) > 0.1) bad.push(`with music the file is ${tunedLen.toFixed(3)}s and without it ${length.toFixed(3)}s`);
    /* The track is seven seconds and the film is longer: it has to have come round again. */
    const late = meanDb(tuned, Math.max(8, total - 3.6), total - 2.2);
    if (!(late > -50)) bad.push(`the music stopped when the track ran out (${late.toFixed(1)} dB near the end)`);
    /* And it fades out over the film's last two seconds: the last third of a second is well under where it was. */
    const last = meanDb(tuned, tunedLen - 0.35, tunedLen - 0.05);
    if (!(last < late - 10)) bad.push(`the music doesn't fade out at the film's end (${last.toFixed(1)} dB in its last moments, ${late.toFixed(1)} dB before)`);
    /* Two renders now: both kept, both listed on the export page with what the film was at each (src/film-render.ts, filmRenders). */
    const keptRows = d.prepare("SELECT made, shots, recorded, lines FROM renders WHERE project_id=? AND kind='film' AND state='ready' ORDER BY created_at DESC").all(id);
    if (keptRows.length !== 2) bad.push(`two renders finished and ${keptRows.length} are kept`);
    else if (keptRows.some((k) => k.shots !== shots.length || k.made == null || k.made < 1 || k.made > k.shots)) bad.push(`a kept render doesn't say what the film was: ${JSON.stringify(keptRows)}`);
    const exportPage = await (await fetch(`${BASE}/p/${id}/film/export`)).text();
    const listed = (exportPage.match(/>Watch<\/a>/g) || []).length;
    /* The newest is the one there is to download, and the one before it is in the list under it (decision 280). */
    if (!exportPage.includes('Earlier exports') || listed !== 1) bad.push(`the export page lists ${listed} earlier exports, and there is 1`);
    else if (!/Your video is ready/.test(exportPage) || !/>Download video</.test(exportPage)) bad.push("the newest export is of the video as it is, and the page doesn't offer it");
    musicLine = `\n  with music: under a line ${low.toFixed(1)} dB, carrying a shot ${full.toFixed(1)} dB, in a silence ${none.toFixed(1)} dB, near the end ${late.toFixed(1)} dB, fading to ${last.toFixed(1)} dB; the file ${tunedLen.toFixed(3)}s`;
    /*
     * THE END RUNS BACK INTO THE START (the loop rule, src/film-wide.ts;
     * container/render.mjs's last pass). A third render with the rule on:
     * the file is the film and two seconds; the film's last frame holds;
     * the file stops on the frame it starts on; and the tail is silent.
     */
    process.stdout.write('and again, ending by running back into its start… ');
    await fetch(`${BASE}/p/${id}/film/wide/loop`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ on: '1' }) });
    await fetch(`${BASE}/p/${id}/film/render`, { method: 'POST', redirect: 'manual' });
    let third;
    for (let i = 0; i < 180; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      third = d.prepare("SELECT id, state, r2_key, duration_s, promised_s, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1").get(id);
      if (third && third.r2_key !== again.r2_key && third.state !== 'queued' && third.state !== 'running') break;
    }
    if (!third || third.state !== 'ready' || third.r2_key === again.r2_key) bad.push('the film that runs back into its start ' + ((third && third.error) || 'never finished rendering'));
    else {
      const looped = path.join(ROOT, 'film-loop.mp4');
      writeFileSync(looped, Buffer.from(await (await fetch(`${BASE}/media/${third.r2_key}`)).arrayBuffer()));
      const HOLD = 1.2, TURN = 0.8;
      const loopLen = Number(probe(looped, 'format=duration'));
      if (Math.abs(loopLen - (total + HOLD + TURN)) > 0.12) bad.push(`ending on its start, the file is ${loopLen.toFixed(3)}s and should be the film's ${total}s and ${HOLD + TURN}s`);
      if (third.promised_s !== Math.round(total + HOLD + TURN)) bad.push(`it was promised as ${third.promised_s}s, not the film and its run back (${Math.round(total + HOLD + TURN)}s)`);
      /* The two ends of the film have to differ for any of this to be seen: the first frame is a dissolve's dark, the last is a lit card. */
      const apart = frameDiff(looped, 0, total - 0.1);
      const holds = frameDiff(looped, total - 0.1, total + HOLD - 0.3);
      const lands = frameDiff(looped, 0, loopLen - 0.04);
      const turning = frameDiff(looped, total + HOLD + TURN / 2, total - 0.1);
      const tailDb = meanDb(looped, total + 0.2, loopLen - 0.05);
      if (!(apart > 4)) bad.push(`the film's first and last frames are too alike (${apart.toFixed(2)}) for its end running into its start to be seen`);
      if (!(holds < 1)) bad.push(`the last frame doesn't hold before the turn (it moved ${holds.toFixed(2)})`);
      if (!(lands < apart / 8)) bad.push(`the file doesn't stop on the frame it starts on (${lands.toFixed(2)} apart, and the film's two ends are ${apart.toFixed(2)})`);
      if (!(turning > apart / 8 && turning < apart)) bad.push(`half way through the turn the picture should be between the two frames (${turning.toFixed(2)} from the last, of ${apart.toFixed(2)})`);
      if (!(tailDb === null || tailDb < -58)) bad.push(`there is sound in the run back into the start (${tailDb} dB)`);
      loopLine = `\n  running back into its start: the file ${loopLen.toFixed(3)}s; the last frame held (${holds.toFixed(2)}), half way ${turning.toFixed(2)} of ${apart.toFixed(2)}, and it stops ${lands.toFixed(2)} from its first frame; the tail at ${tailDb} dB`;
    }
  }

  console.log(`\n  the clip played ${played.toFixed(2)}, then held ${frozen.toFixed(2)}, at ${bright.toFixed(0)} bright; heard at ${heard.toFixed(1)} dB, then ${quiet.toFixed(1)} dB`);
  console.log(`\n  ${shots.length} shots, ${total}s; the file ${length.toFixed(3)}s; take ${under} dB, the next shot ${after} dB; the drawing moved ${moved.toFixed(2)}, the shot after ${held.toFixed(2)}; it dissolves in from ${dark.toFixed(1)} to ${clear.toFixed(1)}`);
  if (musicLine) console.log(musicLine);
  if (loopLine) console.log(loopLine);
  if (bad.length) {
    console.log('\n✘ film render — ' + bad.join('; '));
    process.exitCode = 1;
  } else {
    console.log('\n✔ film render — the file is the film: its length, its shots where they start, the take under its line, the drawing moving, the dissolve, a clip of your own playing and then holding, heard in its own sound, music under it at its three levels, both renders kept and listed, and its end run back into its start');
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
