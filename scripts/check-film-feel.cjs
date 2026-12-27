#!/usr/bin/env node
/**
 * Does the rendered file stop somebody, and play hold music? (decisions 108, 109)
 *
 *   - the shot of a line with [freeze] under it opens on the frame his own
 *     shot went out on: nothing moves in it but a slow push in, though his
 *     clip was moving;
 *   - the colour goes out of it, and is back with the next clip of him;
 *   - he is heard in his own shots and not in it;
 *   - hold music is there under him, lower than under the line, and is a tune
 *     down a telephone: what there is of it is in the middle of the range.
 *
 * NEEDS what check:film-render needs (see its header).
 */
const { execFileSync, spawnSync } = require('node:child_process');
const { mkdirSync, readdirSync, writeFileSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const os = require('node:os');

const BASE = process.env.BASE || 'http://localhost:8787', ENCODER = process.env.RENDER_URL || 'http://127.0.0.1:8080', ROOT = process.env.FIXTURES || path.join(os.tmpdir(), 'aldershot-render-check');
const link = 'https://www.youtube.com/watch?v=feelcheck01';
const SCRIPT = `# The queue

[hold music]

"Nobody has said one word to me in here."
[clip: Him | ${link} | 0:03-0:07 | A | public domain | own sound]

Three people had, and he had walked away from every one of them.
[freeze]

"It is the worst shop I have ever been in."
[clip: Him again | ${link} | 0:10-0:13 | A | public domain | own sound]`;

const frame = (file, t, vf) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', vf, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 24 });
/** How much colour there is in the middle of a frame, 0 to 1, and where across it the white bar is. */
function look(file, t) {
  const x = frame(file, t, 'scale=192:108'), row = 54 * 192;
  let colour = 0, sum = 0, n = 0;
  for (let i = 0; i < 192; i++) { const [r, g, b] = [x[(row + i) * 3], x[(row + i) * 3 + 1], x[(row + i) * 3 + 2]], hi = Math.max(r, g, b), lo = Math.min(r, g, b); if (lo > 120 && hi - lo < 40) { sum += i; n++; } else colour = Math.max(colour, hi ? (hi - lo) / hi : 0); }
  return { colour, bar: n ? sum / n : null, wide: n };
}
const db = (file, from, to, f) => { const m = /mean_volume: (-?[\d.]+) dB/.exec(spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-ss', String(from), '-to', String(to), '-i', file, '-af', `${f ? `${f},` : ''}volumedetect`, '-f', 'null', '-'], { encoding: 'utf8' }).stderr); return m ? Number(m[1]) : -91; };

async function main() {
  for (const bin of ['ffmpeg', 'ffprobe', 'rsvg-convert']) if (spawnSync(bin, [bin === 'rsvg-convert' ? '--version' : '-version']).status !== 0) return console.log(`\n⚠ SKIPPED — ${bin} is not on PATH.`);
  for (const [what, url] of [['dev server', `${BASE}/api/health`], ['encoder', `${ENCODER}/render`], ['fixture host', 'http://127.0.0.1:8099/__alive']])
    if (!(await fetch(url).then((r) => r.status < 500).catch(() => false))) return console.log(`\n⚠ SKIPPED — no ${what} at ${url}.`);
  const dir = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject', d = new DatabaseSync(path.join(dir, readdirSync(dir).filter((f) => f.endsWith('.sqlite'))[0]));
  d.exec('PRAGMA busy_timeout = 10000');
  const user = d.prepare('SELECT id FROM v2_users LIMIT 1').get();
  if (!user) return console.log('\n⚠ SKIPPED — no account in the local database.');
  const made = await fetch(`${BASE}/film/new`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ title: 'The feel check', claim: '', script: SCRIPT, told: 'asis', asis: '1' }) });
  const id = /\/p\/([^/]+)\/film/.exec(made.headers.get('location') || '')?.[1];
  if (!id) { console.log(`\n✘ film feel — couldn't start a film from a script (${made.status})`); process.exitCode = 1; return; }
  const film = async () => JSON.parse(/id="film-play">([\s\S]*?)<\/script>/.exec(await (await fetch(`${BASE}/p/${id}/film`)).text())[1]);
  const sec = (await film()).shots[0].section, key = `u/${user.id}/films/${id}/clips/feel.mp4`, file = path.join(ROOT, 'media', key);
  mkdirSync(path.dirname(file), { recursive: true });
  /* Him: orange, a white bar crossing the frame at a steady rate, and one high note all the way through. */
  execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=0xe06010:s=640x360:r=30', '-f', 'lavfi', '-i', 'color=c=white:s=24x360:r=30', '-f', 'lavfi', '-i', 'aevalsrc=0.3*sin(2*PI*6000*t):s=48000', '-filter_complex', "[0][1]overlay=x='140+t*36'[v]", '-map', '[v]', '-map', '2:a', '-t', '15', '-c:v', 'libx264', '-g', '15', '-pix_fmt', 'yuv420p', '-c:a', 'aac', file]);
  const put = d.prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, credit, from_url, licence, look, quiet) VALUES (?,?,?,?,?,'video/mp4',15000,0,?,?,?,'A',?,'public domain',?,?)");
  put.run(`feel-0-${id}`, id, sec, 0, key, Date.now() + 1, 3000, 1, link, '{"stop":3.6}', '[]');
  put.run(`feel-1-${id}`, id, sec, 1, key, Date.now() + 2, 7000, 0, link, '{"freeze":true}', null);
  put.run(`feel-2-${id}`, id, sec, 2, key, Date.now() + 3, 10000, 1, link, '{"stop":2.6}', '[]');
  await new Promise((ok) => setTimeout(ok, 250));
  const page = await film(), [him, still, back] = page.shots;
  process.stdout.write('rendering a film with somebody stopped in it, and hold music… ');
  await fetch(`${BASE}/p/${id}/film/render`, { method: 'POST', redirect: 'manual' });
  let r;
  for (let i = 0; i < 240; i++) {
    await new Promise((ok) => setTimeout(ok, 1000));
    r = d.prepare("SELECT state, r2_key, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1").get(id);
    if (r && r.state !== 'queued' && r.state !== 'running') break;
  }
  if (!r || r.state !== 'ready') { console.log(`\n\n✘ film feel — ${(r && r.error) || 'never finished'}`); process.exitCode = 1; return; }
  const out = path.join(ROOT, 'film-feel.mp4');
  writeFileSync(out, Buffer.from(await (await fetch(`${BASE}/media/${r.r2_key}`)).arrayBuffer()));
  console.log('done');
  const bad = [], S = still.startS, near = (a, b, by) => a !== null && b !== null && Math.abs(a - b) <= by;
  const was = look(out, S - 0.05), first = look(out, S + 0.02), gone = look(out, S + 1.4), late = look(out, S + still.dur - 0.1), again = look(out, back.startS + 0.4), moving = look(out, him.startS + 0.5);
  if (!(was.bar - moving.bar > 15)) bad.push(`his own shot should be moving: ${moving.bar} then ${was.bar}`);
  if (!near(first.bar, was.bar, 1.6)) bad.push(`he should stop where he had got to: the bar is at ${was.bar}, then ${first.bar}`);
  /* A push of 0.12 about the middle and nothing else. */
  const pushed = 96 + (first.bar - 96) * 1.12;
  if (!near(late.bar, pushed, 1.6) || !(late.wide >= first.wide)) bad.push(`he should be moved in on and not move: ${first.bar} to ${late.bar}, not ${pushed.toFixed(1)}`);
  if (!(first.colour > 0.75 && gone.colour < 0.3 && again.colour > 0.75)) bad.push(`the colour should go and come back: ${[was, first, gone, again].map((x) => x.colour.toFixed(2))}`);
  const HIS = 'highpass=f=5000,highpass=f=5000', TUNE = 'highpass=f=300,lowpass=f=3000,lowpass=f=3000';
  const heard = db(out, him.startS + 0.4, him.startS + 3, HIS), hush = db(out, S + 0.3, S + still.dur - 0.3, HIS), under = db(out, him.startS + 0.8, him.startS + 3, TUNE), over = db(out, S + 0.8, S + still.dur - 0.3, TUNE), low = db(out, S + 0.8, S + still.dur - 0.3, 'lowpass=f=120,lowpass=f=120');
  if (!(heard > -30 && hush < heard - 30)) bad.push(`he should be heard in his own shot and not when he is stopped: ${heard} then ${hush} dB`);
  if (!(under > -50 && over > under + 3)) bad.push(`hold music should be under him and come up under the line: ${under} then ${over} dB`);
  if (!(low < over - 12)) bad.push(`it should sound like a telephone: ${low} dB below 120 Hz against ${over}`);
  console.log(`  the bar ${moving.bar?.toFixed(1)} → ${was.bar?.toFixed(1)} | ${first.bar?.toFixed(1)} → ${late.bar?.toFixed(1)}; colour ${was.colour.toFixed(2)} → ${gone.colour.toFixed(2)} → ${again.colour.toFixed(2)}; music ${under} dB under him, ${over} under the line`);
  if (bad.length) { console.log(`\n✘ film feel — ${bad.join('; ')}`); process.exitCode = 1; }
  else console.log('\n✔ film feel — he stops on the frame he had got to, moves in and loses his colour, and comes back with it; hold music is under him and comes up under the line');
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
