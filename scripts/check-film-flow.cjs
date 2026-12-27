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
 *   - a quiet clip moves in slowly;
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
[clip: Asking | ${link(1)} | 0:03-0:08 | A | public domain | own sound]

[title: THE DAY OFF / Part one | 4 seconds]

It has become part of who he is.
[clip: A card held up | ${link(2)} | 0:03-0:07 | B | public domain | crop 10 10 90 90]

There may have been a time when he needed it, but he has never stopped speaking as that man.
[clip: The first | ${link(3)} | 0:03-0:07 | C | public domain]
[then: The second | ${link(4)} | 0:03-0:07 | D | public domain]`;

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
  const put = d.prepare('INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, credit, from_url, licence, cut, crop, quiet) VALUES (?,?,?,?,?,?,?,0,?,?,?,?,?,?,?,?,?)');
  const row = (n, block, key, seconds, start, o = {}) => put.run(`flow-${n}-${id}`, id, sec, block, key, 'video/mp4', seconds * 1000, Date.now() + n, start * 1000, o.own ? 1 : 0, 'Somebody', link(n), 'public domain', o.cut ?? null, o.crop ?? null, o.quiet ?? null);
  /* Cut at 8.4 in the file, in the middle of a word that ends at 8.7. */
  row(1, 0, file(1, 'red', 14, WORDS), 14, 3.4, { own: true, quiet: JSON.stringify(Array.from({ length: 13 }, (_, i) => [i + 0.7, i + 1])) });
  row(2, 2, file(2, 'green', 11, 'anullsrc=r=48000:cl=stereo'), 11, 3, { crop: '[0.1,0.1,0.9,0.9]' });
  row(3, 3, file(3, 'blue', 11, 'anullsrc=r=48000:cl=stereo'), 11, 3, { cut: 0 });
  row(4, 3, file(4, 'purple', 11, 'anullsrc=r=48000:cl=stereo'), 11, 3, { cut: 1 });

  const page = await film(), [his, title, line, many] = page.shots;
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
    /* The music. */
    const under = db(out, title.startS + 0.8, title.startS + title.dur - 0.3), low = db(out, line.startS + 1, line.startS + line.dur), none = Array.from({ length: Math.floor(length) - 2 }, (_, i) => db(out, i + 0.5, i + 1)).filter((x) => x < -70);
    if (!(under > -38)) bad.push(`there is no music under the title (${under} dB)`);
    if (!(low < under - 2)) bad.push(`it doesn't drop under the line (${low} dB, and ${under} under the title)`);
    if (none.length) bad.push(`${none.length} half seconds of the film are dead silent`);
    console.log(`\n  his last word ${last} dB, then ${after} dB; the title ${at.first} → ${at.half} → ${at.up}, under the line ${at.line}; moved ${push.toFixed(2)} (${jump.toFixed(2)} at the join); music ${under} dB, under the line ${low} dB`);
  }
  if (bad.length) { console.log(`\n✘ film flow — ${bad.join('; ')}`); process.exitCode = 1; }
  else console.log('\n✔ film flow — he stops on a finished word, the title comes up over the next picture and leaves it there, clips come in on a phrase and move, and there is music under all of it');
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
