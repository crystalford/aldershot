#!/usr/bin/env node
/**
 * Does the rendered film flow the way the page says it does? (decision 100)
 *
 * check:film-render asks whether a film's shots are where they should be,
 * with the film's own music, breaths and small sounds switched off so that
 * silence can be listened for. This is the other half: a film of clips with
 * all of it on, rendered, and read back out of the file:
 *
 *   - it is as long as the page's player says, breaths and all;
 *   - somebody's clip stops at the gap after his word, and the start of his
 *     next word is nowhere in the file;
 *   - the title is over the next line's picture, comes up out of the clip
 *     before it, and that picture is still there under the line;
 *   - the word bleeped is gone, with a tone where it was;
 *   - a quiet clip moves in slowly;
 *   - two moments of one video, cut straight together, each on for exactly as
 *     long as it is heard; then a recorded line starts while he is still on
 *     screen and low under it, and the picture goes to the line's own;
 *   - that line starts on its first word and stops on its last, with nothing
 *     else the microphone heard before or after (decision 103), and its shot
 *     is on for that and a breath;
 *   - after eight cuts, sound and picture are where they were (filmSound,
 *     container/render.mjs);
 *   - a clip told to sit in one part of a black screen, slowed, with a year
 *     in its corner, is all three, by itself and cut together with another,
 *     and the part of a clip that is covered is a grey bar;
 *   - there is music under the title, and less of it under the line;
 *   - and nothing in the film is digital silence.
 *
 * NEEDS what check:film-render needs (see its header).
 */
const { execFileSync, spawnSync } = require('node:child_process');
const { mkdirSync, writeFileSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const os = require('node:os');

const BASE = process.env.BASE || 'http://localhost:8787';
const ENCODER = process.env.RENDER_URL || 'http://127.0.0.1:8080';
const ROOT = process.env.FIXTURES || path.join(os.tmpdir(), 'aldershot-render-check');
const link = (n) => `https://www.youtube.com/watch?v=flowcheck0${n}`;
const SCRIPT = `# Opening

"Tips are what I use on my day off."
[clip: Asking | ${link(1)} | 0:03-0:08 | A | public domain | own sound | bleep 0:04-0:04.6]

[title: THE DAY OFF / Part one | 4 seconds]

It has become part of who he is.
[clip: A card held up | ${link(2)} | 0:03-0:07 | B | public domain | crop 10 10 90 90]

There may have been a time when he needed it, but he has never stopped speaking as that man.
[clip: The first | ${link(3)} | 0:03-0:07 | C | public domain]
[then: The second | ${link(4)} | 0:03-0:07 | D | public domain]

He laughs at himself, a little too long.
[clip: Laughing | ${link(5)} | 0:03-0:07 | E | public domain | on black 60 20 95 80 | slow 50 | corner 2013]

And he went on doing it for years, in the same chair, with the same face.
[clip: One year | ${link(6)} | 0:03-0:07 | F | public domain | on black 60 20 95 80 | slow 50 | corner 2013]
[then: Another | ${link(7)} | 0:03-0:07 | G | public domain | cover 0 50 20 100]

"So we go to the car wash."
[clip: Him | ${link(8)} | 0:03-0:05.6 | H | public domain | own sound]

"And only the top got clean."
[clip: Him, later | ${link(8)} | 0:08-0:09.4 | H | public domain | own sound]

This is projection, and there is almost nothing left of the filter.
[clip: Quiet | ${link(9)} | 0:03-0:07 | I | public domain]`;

const run = (args) => spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8' });
const probe = (file, entries) => execFileSync('ffprobe', ['-v', 'error', '-show_entries', entries, '-of', 'default=noprint_wrappers=1:nokey=1', file], { encoding: 'utf8' }).trim();
/** The mean colour of the middle of a frame, away from the title's words. */
function colour(file, t) {
  const x = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'crop=iw/3:ih/4:iw/2:ih/8,scale=16:9', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 20 });
  const s = [0, 0, 0];
  for (let i = 0; i < x.length; i++) s[i % 3] += x[i];
  return s.map((v) => Math.round(v / (x.length / 3)));
}
function frameDiff(file, a, b) {
  const at = (t) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=192:108', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 20 });
  const x = at(a), y = at(b);
  let sum = 0;
  for (let i = 0; i < Math.min(x.length, y.length); i++) sum += Math.abs(x[i] - y[i]);
  return sum / Math.max(1, Math.min(x.length, y.length));
}
/** How loud a stretch is, or how loud one note in it is: his voice here is a single high tone. */
function db(file, from, to, only = 0) {
  const m = /mean_volume: (-?[\d.]+) dB/.exec(run(['-ss', String(from), '-to', String(to), '-i', file, '-af', `${only ? `bandpass=f=${only}:width_type=h:w=60,bandpass=f=${only}:width_type=h:w=60,` : ''}volumedetect`, '-f', 'null', '-']).stderr);
  return m ? Number(m[1]) : -91;
}

async function main() {
  for (const bin of ['ffmpeg', 'ffprobe', 'rsvg-convert']) if (spawnSync(bin, [bin === 'rsvg-convert' ? '--version' : '-version']).status !== 0) return console.log(`\n⚠ SKIPPED — ${bin} is not on PATH.`);
  for (const [what, url] of [['dev server', `${BASE}/api/health`], ['encoder', `${ENCODER}/render`], ['fixture host', 'http://127.0.0.1:8099/__alive']])
    if (!(await fetch(url).then((r) => r.status < 500).catch(() => false))) return console.log(`\n⚠ SKIPPED — no ${what} at ${url}.`);
  const dir = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject', d = new DatabaseSync(path.join(dir, require('node:fs').readdirSync(dir).filter((f) => f.endsWith('.sqlite'))[0]));
  d.exec('PRAGMA busy_timeout = 10000');
  const user = d.prepare('SELECT id FROM v2_users LIMIT 1').get();
  if (!user) return console.log('\n⚠ SKIPPED — no account in the local database.');

  const made = await fetch(`${BASE}/film/new`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ title: 'The flow check', claim: '', script: SCRIPT, told: 'asis', asis: '1' }) });
  const id = /\/p\/([^/]+)\/film/.exec(made.headers.get('location') || '')?.[1];
  if (!id) { console.log(`\n✘ film flow — couldn't start a film from a script (${made.status})`); process.exitCode = 1; return; }
  const film = async () => JSON.parse(/id="film-play">([\s\S]*?)<\/script>/.exec(await (await fetch(`${BASE}/p/${id}/film`)).text())[1]);
  const sec = (await film()).shots[0].section;

  /* Four files: his is red, with a word of 0.7 s and a gap of 0.3 over and over; the others are still pictures with an edge to see moving. */
  const file = (n, colourOf, seconds, sound) => {
    const key = `u/${user.id}/films/${id}/clips/flow-${n}.mp4`, out = path.join(ROOT, 'media', key);
    mkdirSync(path.dirname(out), { recursive: true });
    execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=${colourOf}:s=640x360:r=25,drawbox=x=60:y=60:w=80:h=240:color=white:t=fill`, '-f', 'lavfi', '-i', sound, '-t', String(seconds), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', out]);
    return key;
  };
  const WORDS = "aevalsrc=exprs='0.4*sin(2*PI*3000*t)*lt(mod(t,1),0.7)':s=48000";
  const put = d.prepare('INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, credit, from_url, licence, cut, crop, quiet, look) VALUES (?,?,?,?,?,?,?,0,?,?,?,?,?,?,?,?,?,?)');
  const row = (n, block, key, seconds, start, o = {}) => put.run(`flow-${n}-${id}`, id, sec, block, key, 'video/mp4', seconds * 1000, Date.now() + n, start * 1000, o.own ? 1 : 0, 'Somebody', link(n), 'public domain', o.cut ?? null, o.crop ?? null, o.quiet ?? null, o.look ?? null);
  /* Cut at 8.4 in the file, in the middle of a word that ends at 8.7. */
  row(1, 0, file(1, 'red', 14, WORDS), 14, 3.4, { own: true, look: JSON.stringify({ bleep: [[1, 1.6]] }), quiet: JSON.stringify(Array.from({ length: 13 }, (_, i) => [i + 0.7, i + 1])) });
  row(2, 2, file(2, 'green', 11, 'anullsrc=r=48000:cl=stereo'), 11, 3, { crop: '[0.1,0.1,0.9,0.9]' });
  row(3, 3, file(3, 'blue', 11, 'anullsrc=r=48000:cl=stereo'), 11, 3, { cut: 0 });
  row(4, 3, file(4, 'purple', 11, 'anullsrc=r=48000:cl=stereo'), 11, 3, { cut: 1 });

  /* Two that turn from orange to cyan at 4 in the file, which is a second in at its own speed and two at half. */
  const TURNS = JSON.stringify({ place: [0.6, 0.2, 0.95, 0.8], rate: 0.5, corner: '2013' });
  const turning = (n) => { const key = `u/${user.id}/films/${id}/clips/flow-${n}.mp4`; execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', "color=c=orange:s=640x360:r=25,drawbox=color=cyan:t=fill:enable='gte(t,4)'", '-t', '11', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(ROOT, 'media', key)]); return key; };
  row(5, 4, turning(5), 11, 3, { look: TURNS });
  row(6, 5, turning(6), 11, 3, { cut: 0, look: TURNS });
  row(7, 5, file(7, 'green', 11, 'anullsrc=r=48000:cl=stereo'), 11, 3, { cut: 1, look: JSON.stringify({ cover: [[0, 0.5, 0.2, 1]] }) });

  /* Him: orange until 7 in his file, magenta after it, one note all the way through. A recorded line after him, a lower note. */
  const story = `u/${user.id}/films/${id}/clips/flow-8.mp4`, take = `u/${user.id}/films/${id}/takes/flow.m4a`;
  mkdirSync(path.dirname(path.join(ROOT, 'media', take)), { recursive: true });
  execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', "color=c=orange:s=640x360:r=25,drawbox=color=magenta:t=fill:enable='gte(t,7)'", '-f', 'lavfi', '-i', 'aevalsrc=0.4*sin(2*PI*3000*t):s=48000', '-t', '20', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', path.join(ROOT, 'media', story)]);
  execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', "aevalsrc=exprs='0.3*sin(2*PI*if(between(t,1,3.6),600,1500)*t)':s=48000", '-t', '5', '-c:a', 'aac', path.join(ROOT, 'media', take)]);
  row(8, 6, story, 20, 3, { own: true, look: '{"stop":2.6}' });
  put.run(`flow-8b-${id}`, id, sec, 7, story, 'video/mp4', 20000, Date.now() + 9, 8000, 1, 'Somebody', link(8), 'public domain', null, null, null, '{"stop":1.4}');
  row(9, 8, file(9, 'green', 11, 'anullsrc=r=48000:cl=stereo'), 11, 3);
  d.prepare('INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at, in_ms, out_ms) VALUES (?,?,?,8,?,5000,?,1050,3480)').run(`flow-take-${id}`, id, sec, take, Date.now() + 10);

  /* Making the files holds everything up for longer than the server keeps a connection open: let it be seen to have closed before it is used again. */
  await new Promise((ok) => setTimeout(ok, 250));
  const page = await film(), [his, title, line, many, laugh, years, story1, story2, spoken] = page.shots;
  process.stdout.write('rendering a film with its breaths, joins, music and sounds on… ');
  await fetch(`${BASE}/p/${id}/film/render`, { method: 'POST', redirect: 'manual' });
  let r;
  for (let i = 0; i < 240; i++) {
    await new Promise((ok) => setTimeout(ok, 1000));
    r = d.prepare("SELECT state, r2_key, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1").get(id);
    if (r && r.state !== 'queued' && r.state !== 'running') break;
  }
  if (!r || r.state !== 'ready') { console.log(`\n\n✘ film flow — ${(r && r.error) || 'never finished'}`); process.exitCode = 1; return; }
  const out = path.join(ROOT, 'film-flow.mp4');
  writeFileSync(out, Buffer.from(await (await fetch(`${BASE}/media/${r.r2_key}`)).arrayBuffer()));

  const bad = [], length = Number(probe(out, 'format=duration')), red = (c) => c[0] > 90 && c[1] < 60, green = (c) => c[1] > 60 && c[0] < 50;
  console.log(`${length.toFixed(2)}s`);
  if (Math.abs(length - page.totalS) > 0.12) bad.push(`it is ${length.toFixed(3)}s and the page plays ${page.totalS}s`);
  if (!(title.title && title.mix && his.heard && line.clip && many.montage)) bad.push(`the page's film isn't the one this checks: ${JSON.stringify({ title: !!title.title, mix: title.mix, heard: his.heard })}`);
  else {
    /* His word is let finish, and the next one is never started: the gap after it is 8.7 to 9 in the file. */
    /* Inside his own shot, or over the title's first moment when the word runs past the cut. */
    const gone = his.startS + (his.tail ? his.dur + his.tail : his.heard.to + his.heard.go), last = db(out, gone - 0.6, gone - 0.3, 3000), after = db(out, gone + 0.05, title.startS + title.dur, 3000);
    if (Math.abs(3.4 + his.heard.to - 8.75) > 0.06) bad.push(`his sound should go at 8.75 in the file and goes at ${(3.4 + his.heard.to).toFixed(2)}`);
    if (!(last > -35)) bad.push(`his last word isn't heard to its end (${last} dB)`);
    if (!(after < -55)) bad.push(`he is still heard after it (${after} dB)`);
    /* The word bleeped: his second, 1 to 1.6 seconds in, which is his note at 3 kHz gone and one at 1 kHz there; the word after it is his again. */
    const b0 = his.startS, gone1 = db(out, b0 + 1.15, b0 + 1.5, 3000), tone1 = db(out, b0 + 1.15, b0 + 1.5, 1000), back = db(out, b0 + 2, b0 + 2.2, 3000), clear = db(out, b0 + 2, b0 + 2.2, 1000);
    if (!(gone1 < -50 && tone1 > -35)) bad.push(`the word should be bleeped: he is at ${gone1} dB there and the tone at ${tone1}`);
    if (!(back > -35 && clear < -45)) bad.push(`the bleep should end with the word: after it he is at ${back} dB and the tone at ${clear}`);
    /* The title: up out of the red, over the green, and the green is still there under the line. */
    const at = { first: colour(out, title.startS + 0.04), half: colour(out, title.startS + title.mix.dur / 2), up: colour(out, title.startS + 1.5), line: colour(out, line.startS + 1) };
    if (!red(at.first)) bad.push(`the title should start on the clip before it, red, and is ${at.first}`);
    if (!green(at.up) || !green(at.line)) bad.push(`the title and its line should share the green picture: ${at.up} and ${at.line}`);
    if (!(at.half[0] > at.up[0] + 20 && at.half[1] > at.first[1] + 10)) bad.push(`half way through the dissolve should be some of each: ${at.half} between ${at.first} and ${at.up}`);
    const jump = frameDiff(out, line.startS - 0.05, line.startS + 0.05), push = frameDiff(out, line.startS + 0.1, line.startS + line.dur - 0.1);
    if (!(push > 0.6)) bad.push(`the clip under the line doesn't move in (${push.toFixed(2)})`);
    /* Two clips under one line, the second where its phrase starts. */
    const cut = many.startS + many.montage.edges[1], blue = colour(out, cut - 0.2), purple = colour(out, cut + 0.2);
    if (!(blue[2] > blue[0] + 40 && purple[0] > blue[0] + 20)) bad.push(`the second clip should come in at ${cut.toFixed(2)}: ${blue} then ${purple}`);
    /* Nothing written over clips cut together: the frame is one blue from side to side, away from the bar at its left. */
    const mid = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(many.startS + 0.6), '-i', out, '-frames:v', '1', '-vf', 'crop=iw/2:ih/3:iw/3:ih/4', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 });
    const brightest = Math.max(...mid.filter((_, i) => i % 3 === 0)), usual = [...mid].reduce((n, v) => n + v, 0) / mid.length;
    if (brightest - usual > 60) bad.push(`something is written over the clips cut together (${brightest} against ${usual.toFixed(0)})`);
    /* In one part of a black screen, at half its speed, with a year in its corner. */
    const part = (t, w, h, x, y) => { const p = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', out, '-frames:v', '1', '-vf', `crop=iw*${w}:ih*${h}:iw*${x}:ih*${y},scale=24:24`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 20 }); const s = [0, 0, 0]; let most = 0; for (let i = 0; i < p.length; i++) { s[i % 3] += p[i]; most = Math.max(most, p[i]); } return { c: s.map((v) => Math.round(v / (p.length / 3))), most }; };
    for (const [name, s] of [['by itself', laugh], ['cut together', years]]) {
      const inside = (t) => part(s.startS + t, 0.25, 0.3, 0.65, 0.4).c, left = part(s.startS + 1, 0.5, 0.8, 0.02, 0.1), edge = part(s.startS + 1, 0.02, 0.3, 0.965, 0.4), year = part(s.startS + 1, 0.08, 0.07, 0.88, 0.07);
      const early = inside(1.5), late = inside(2.4);
      if (left.most > 45 || edge.most > 45) bad.push(`${name}, the screen round it should be black (${left.most} at its left, ${edge.most} at its right)`);
      if (!(early[0] > 120 && early[2] < 60)) bad.push(`${name}, at half speed it should still be orange a second and a half in: ${early}`);
      if (!(late[2] > 120 && late[0] < 60)) bad.push(`${name}, it should be cyan two seconds and more in: ${late}`);
      if (!(year.most > 180)) bad.push(`${name}, there is no year in its corner (${year.most})`);
    }
    const then = years.startS + (years.montage.edges ? years.montage.edges[1] : years.dur / 2);
    const bar = part(then + 0.4, 0.14, 0.3, 0.03, 0.6).c;
    if (!(Math.max(...bar) - Math.min(...bar) < 20 && bar[1] > 70 && bar[1] < 170)) bad.push(`the part covered should be plain grey: ${bar}`);
    if (part(then + 0.4, 0.4, 0.4, 0.3, 0.3).c[1] < 60) bad.push('the clip after it should have the whole screen again');
    /* The story, cut down, and handed over. */
    if (Math.abs(story1.dur - 2.6) > 0.011 || Math.abs(story2.dur - 1.65) > 0.011 || !spoken.mix || !spoken.mix.hold || !spoken.sound.take) bad.push(`his two moments should be on for 2.6 and 1.65 seconds and the line should start over him: ${story1.dur}, ${story2.dur}, ${JSON.stringify(spoken.mix || null)}`);
    else {
      const o = (c) => c[0] > 120 && c[1] > 60 && c[2] < 60, m = (c) => c[0] > 90 && c[2] > 90 && c[1] < 60, S = spoken.startS, H = spoken.mix.dur;
      const seen = { a: colour(out, story1.startS + 2.5), b: colour(out, story2.startS + 0.08), still: colour(out, S + H - 0.15), own: colour(out, S + H + 0.15) };
      if (!o(seen.a) || !m(seen.b)) bad.push(`one moment of his should cut straight to the other: ${seen.a} then ${seen.b}`);
      if (!m(seen.still) || !green(seen.own)) bad.push(`he should stay ${H}s as the line starts and then go: ${seen.still} then ${seen.own}`);
      const full = db(out, story2.startS + 0.3, story2.startS + 1.2, 3000), low = db(out, S + 0.02, S + 0.3, 3000), gone = db(out, S + H + 0.1, S + H + 0.6, 3000), voice = db(out, S + 0.1, S + 0.9, 600), joinS = db(out, story2.startS - 0.15, story2.startS + 0.15, 3000);
      if (!(low < full - 12 && low > full - 34)) bad.push(`he should be low under the voice: ${full} dB then ${low}`);
      if (!(gone < full - 38)) bad.push(`and gone after it (${gone} dB)`);
      if (!(voice > -30)) bad.push(`the line should be heard from the start of its shot (${voice} dB)`);
      /* Its file has another note before the first word and after the last: neither is in the film, and the last word is whole. */
      const first = db(out, S, S + 0.12, 600), end = db(out, S + 2.4, S + 2.55, 600), stray = db(out, S, length - 0.05, 1500);
      if (!(first > voice - 8 && end > voice - 4)) bad.push(`the line should start on its first word and be heard to its last: ${first} and ${end} dB, ${voice} between`);
      /* Sound and picture still together eight cuts in: the line is there where its shot starts, to a fiftieth of a second. */
      const early = db(out, S - 0.06, S - 0.02, 600);
      if (!(early < voice - 25)) bad.push(`the line is heard before its shot (${early} dB)`);
      if (!(stray < -50)) bad.push(`what the microphone heard outside the words is in the film (${stray} dB)`);
      if (Math.abs(spoken.dur - 3.1) > 0.011) bad.push(`2.6 seconds are read, and at the end of the film the shot should be on for those and half a second: ${spoken.dur}`);
      if (!(joinS > full - 6)) bad.push(`there is a hole between his two moments (${joinS} dB)`);
      console.log(`\n  his story ${seen.a} → ${seen.b}, on for ${H}s of the line ${seen.still} → ${seen.own}; he is at ${full} dB, ${low} under the voice, ${gone} after`);
    }
    /* The music. */
    const under = db(out, title.startS + 0.8, title.startS + title.dur - 0.3), low = db(out, line.startS + 1, line.startS + line.dur), none = Array.from({ length: Math.floor(length) - 2 }, (_, i) => db(out, i + 0.5, i + 1)).filter((x) => x < -70);
    if (!(under > -38)) bad.push(`there is no music under the title (${under} dB)`);
    if (!(low < under - 2)) bad.push(`it doesn't drop under the line (${low} dB, and ${under} under the title)`);
    if (none.length) bad.push(`${none.length} half seconds of the film are dead silent`);
    console.log(`\n  his last word ${last} dB, then ${after} dB; the title ${at.first} → ${at.half} → ${at.up}, under the line ${at.line}; moved ${push.toFixed(2)} (${jump.toFixed(2)} at the join); music ${under} dB, under the line ${low} dB`);
  }
  if (bad.length) { console.log(`\n✘ film flow — ${bad.join('; ')}`); process.exitCode = 1; }
  else console.log('\n✔ film flow — he stops on a finished word, the title comes up over the next picture and leaves it there, clips come in on a phrase and move, and there is music under all of it; a word is bleeped, and a clip told to be slow, dated and in one part of a black screen is all three; his story is cut straight together, and the line after it starts while he is still there');
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
