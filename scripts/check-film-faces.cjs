#!/usr/bin/env node
/**
 * Does the saved film hold faces on one point? (Face Lock, decision 114)
 *
 *   - three clips of different sizes, each with a white disc moving about in
 *     it where somebody's eyes would be, two under one line and one under the
 *     next: in the saved file the disc is on one point of the screen, on
 *     every frame looked at, in all three;
 *   - it is one size in all three;
 *   - a fourth clip, not marked for it, moves as it was shot.
 *
 * The discs' places are written straight into the database: this is the
 * planner, the player's plan and the encoder, not the finding of faces, which
 * needs a face (container/facemap.py).
 *
 * NEEDS what check:film-render needs (see its header).
 */
const { execFileSync, spawnSync } = require('node:child_process');
const { mkdirSync, readdirSync, writeFileSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const os = require('node:os');

const BASE = process.env.BASE || 'http://localhost:8787', ENCODER = process.env.RENDER_URL || 'http://127.0.0.1:8080', ROOT = process.env.FIXTURES || path.join(os.tmpdir(), 'aldershot-render-check');
const v = (k) => `https://www.youtube.com/watch?v=facecheck0${k}`;
const SCRIPT = `# Faces

He said it at the start and then he said it again on a stage.
[clip: Him | ${v(0)} | 0:02-0:06 | A | public domain]
[then: Him, later | ${v(1)} | 0:02-0:06 | A | public domain]
[face lock]

By the end he was saying it to nobody.
[clip: Him, last | ${v(2)} | 0:02-0:06 | A | public domain]
[face lock]

And the street went by outside.
[clip: The street | ${v(3)} | 0:02-0:06 | A | public domain]`;
/** Where each disc is, as parts of its frame, `t` seconds in; how large its picture is; and how wide the disc is. */
const CLIPS = [
  { w: 1280, h: 720, x: (t) => 0.38 + 0.03 * Math.sin(t * 2.1), y: (t) => 0.4 + 0.02 * Math.cos(t * 1.7), X: '0.38+0.03*sin(t*2.1)', Y: '0.4+0.02*cos(t*1.7)', tall: 0.4 },
  { w: 640, h: 480, x: (t) => 0.58 - 0.025 * Math.sin(t * 1.5), y: () => 0.36, X: '0.58-0.025*sin(t*1.5)', Y: '0.36', tall: 0.42 },
  { w: 1920, h: 1080, x: (t) => 0.5 + 0.02 * t / 8, y: (t) => 0.42 - 0.02 * t / 8, X: '0.5+0.02*t/8', Y: '0.42-0.02*t/8', tall: 0.36 },
  { w: 1280, h: 720, x: (t) => 0.3 + 0.05 * t, y: () => 0.4, X: '0.3+0.05*t', Y: '0.4', tall: 0.4 },
];
/** The middle of the white in the top of a frame, above the section's title, to a part of a pixel of a 1920 screen, and how wide it is. */
function disc(file, t) {
  const W = 960, H = 540, g = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', t.toFixed(3), '-i', file, '-frames:v', '1', '-vf', `scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 });
  let n = 0, x = 0, y = 0;
  for (let j = 0; j < H * 0.68; j++) for (let i = 0; i < W; i++) { const on = Math.max(0, g[j * W + i] - 90); n += on; x += on * i; y += on * j; }
  return n ? { x: (x / n) * 2, y: (y / n) * 2, wide: 4 * Math.sqrt(n / 140 / Math.PI) } : null;
}

async function main() {
  for (const bin of ['ffmpeg', 'ffprobe', 'rsvg-convert']) if (spawnSync(bin, [bin === 'rsvg-convert' ? '--version' : '-version']).status !== 0) return console.log(`\n⚠ SKIPPED — ${bin} is not on PATH.`);
  for (const [what, url] of [['dev server', `${BASE}/api/health`], ['encoder', `${ENCODER}/render`], ['fixture host', 'http://127.0.0.1:8099/__alive']])
    if (!(await fetch(url).then((r) => r.status < 500).catch(() => false))) return console.log(`\n⚠ SKIPPED — no ${what} at ${url}.`);
  const dir = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject', d = new DatabaseSync(path.join(dir, readdirSync(dir).filter((f) => f.endsWith('.sqlite'))[0]));
  d.exec('PRAGMA busy_timeout = 10000');
  const user = d.prepare('SELECT id FROM v2_users LIMIT 1').get();
  if (!user) return console.log('\n⚠ SKIPPED — no account in the local database.');
  const made = await fetch(`${BASE}/film/new`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ title: 'The face check', claim: '', script: SCRIPT, told: 'asis', asis: '1' }) });
  const id = /\/p\/([^/]+)\/film/.exec(made.headers.get('location') || '')?.[1];
  if (!id) { console.log(`\n✘ film faces — couldn't start a film from a script (${made.status})`); process.exitCode = 1; return; }
  const film = async () => JSON.parse(/id="film-play">([\s\S]*?)<\/script>/.exec(await (await fetch(`${BASE}/p/${id}/film`)).text())[1]);
  const sec = (await film()).shots[0].section;
  const put = d.prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, credit, from_url, licence, cut, face) VALUES (?,?,?,?,?,'video/mp4',12000,0,?,2000,0,'A',?,'public domain',?,?)");
  CLIPS.forEach((c, k) => {
    const key = `u/${user.id}/films/${id}/clips/face${k}.mp4`, file = path.join(ROOT, 'media', key), n = 12 * 15;
    mkdirSync(path.dirname(file), { recursive: true });
    /* A disc whose size is the face's: the same part of a face in every one. */
    const r = (c.tall * c.h * 0.15).toFixed(2);
    execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=0x303438:s=${c.w}x${c.h}:r=30`, '-t', '12', '-vf', `format=gray,geq=lum='if(lte(hypot(X-(${c.X.replace(/\bt\b/g, 'T')})*W,Y-(${c.Y.replace(/\bt\b/g, 'T')})*H),${r}),235,p(X,Y))',format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-g', '15', file]);
    const face = { from: 0, till: 12.5, at: Date.now(), track: { w: c.w, h: c.h, fps: 15, from: 0, held: 1, turned: 4, tall: c.tall, sure: '1'.repeat(n), cuts: [], x: Array.from({ length: n }, (_, i) => c.x(i / 15)), y: Array.from({ length: n }, (_, i) => c.y(i / 15)) } };
    put.run(`face-${k}-${id}`, id, sec, [0, 0, 1, 2][k], key, Date.now() + k, v(k), k < 2 ? k : null, k < 3 ? JSON.stringify(face) : null);
  });
  await new Promise((ok) => setTimeout(ok, 250));
  const page = await film(), [two, one, street] = page.shots;
  process.stdout.write('rendering a film with three faces held on one point… ');
  await fetch(`${BASE}/p/${id}/film/render`, { method: 'POST', redirect: 'manual' });
  let r;
  for (let i = 0; i < 300; i++) {
    await new Promise((ok) => setTimeout(ok, 1000));
    r = d.prepare("SELECT state, r2_key, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1").get(id);
    if (r && r.state !== 'queued' && r.state !== 'running') break;
  }
  if (!r || r.state !== 'ready') { console.log(`\n\n✘ film faces — ${(r && r.error) || 'never finished'}`); process.exitCode = 1; return; }
  const out = path.join(ROOT, 'film-faces.mp4');
  writeFileSync(out, Buffer.from(await (await fetch(`${BASE}/media/${r.r2_key}`)).arrayBuffer()));
  console.log('done');
  const bad = [], cutAt = two.montage ? two.montage.edges?.[1] ?? two.dur / 2 : two.dur / 2;
  const times = [[two.startS + 0.6, two.startS + cutAt - 0.4], [two.startS + cutAt + 0.15, two.startS + two.dur - 0.5], [one.startS + 0.15, one.startS + one.dur - 0.5]];
  const seen = times.map(([a, b]) => Array.from({ length: 7 }, (_, i) => disc(out, a + ((b - a) * i) / 6)));
  const all = seen.flat(), mid = (k) => all.map((p) => p?.[k] ?? NaN).sort((a, b) => a - b)[Math.floor(all.length / 2)], at = { x: mid('x'), y: mid('y'), wide: mid('wide') };
  const off = Math.max(...all.map((p) => (p ? Math.hypot(p.x - at.x, p.y - at.y) : Infinity))), size = Math.max(...all.map((p) => (p ? Math.abs(p.wide / at.wide - 1) : Infinity)));
  if (!(off <= 2)) bad.push(`the eyes should stay on one point: up to ${off.toFixed(1)} pixels from it, ${seen.map((s) => s.map((p) => p && `${p.x.toFixed(0)},${p.y.toFixed(0)}`).join(' ')).join(' | ')}`);
  if (!(size <= 0.05)) bad.push(`they should be one size: up to ${(size * 100).toFixed(0)}% off`);
  if (!(at.x > 560 && at.x < 1360 && at.y > 280 && at.y < 560)) bad.push(`and where a face is usually framed, not ${at.x.toFixed(0)},${at.y.toFixed(0)}`);
  const a = disc(out, street.startS + 0.6), b = disc(out, street.startS + street.dur - 0.6);
  if (!(a && b && b.x - a.x > 30)) bad.push(`the clip that isn't marked should move as it was shot: ${a?.x} to ${b?.x}`);
  console.log(`  eyes at ${at.x.toFixed(0)},${at.y.toFixed(0)} in 21 frames of three clips, at most ${off.toFixed(2)} pixels off and ${(size * 100).toFixed(1)}% in size`);
  if (bad.length) { console.log(`\n✘ film faces — ${bad.join('; ')}`); process.exitCode = 1; }
  else console.log('\n✔ film faces — three clips shot differently have the eyes on one point at one size, across the cuts and while they move');
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
