/**
 * EVERY VOICE AT ONE LEVEL, IN THE FILE (decision 247).
 *
 * A film of five shots goes through the real encoder: somebody in a clip who
 * is far too loud, a line of his, somebody in a clip who can hardly be heard,
 * and the same line read far from the microphone. What comes out is measured,
 * shot by shot: his lines within a decibel and a bit of each other, the clips
 * just under them, and nothing over the peak. Then the same film with nothing
 * turned, which has to fail the same measure, or the measure measures nothing.
 *
 * It starts an encoder of its own. With STUDIO_HOME, STUDIO_PYTHON and READING
 * (a recording of somebody reading) set, his line goes through the real studio
 * first, near the microphone and far from it.
 *
 *   node scripts/check-levels.cjs
 */
const { execFileSync, spawn, spawnSync } = require('node:child_process');
const { createServer } = require('node:http');
const { mkdtempSync, readFileSync, writeFileSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ENC = 8097, FILES = 8096, tap = (n) => new Promise((r) => setTimeout(r, n));
const VOICE = -17.5, CLIP = -19.5, RAISED = 4;

async function main() {
  for (const b of ['ffmpeg', 'rsvg-convert']) if (spawnSync(b, [b === 'ffmpeg' ? '-version' : '--version']).error) return console.log(`\n⚠ SKIPPED — ${b} is not on PATH.`);
  const { levelFor } = await import('../src/film-studio.ts');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'levels-')), f = (n) => path.join(dir, n), ff = (...a) => execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', ...a]);
  const reading = process.env.READING, studio = Boolean(reading && process.env.STUDIO_HOME);
  /* Somebody talking, as far as a loudness meter can tell: noise in the shape of a voice, in words. */
  const talk = ['-f', 'lavfi', '-i', "anoisesrc=c=pink:r=48000:d=8:seed=7,highpass=f=120,lowpass=f=4000,volume='0.15+0.85*gt(sin(2*PI*2.3*t),-0.3)':eval=frame"];
  const src = reading ? ['-i', reading] : talk, far = 'aecho=0.9:0.5:23|41|67:0.35|0.25|0.18,highpass=f=300,equalizer=f=3500:t=q:w=1:g=7,volume=-22dB';
  ff(...src, '-t', '8', '-ac', '1', '-ar', '48000', f('near.wav')); ff(...src, '-t', '8', '-af', studio ? far : 'volume=-10dB', '-ac', '1', '-ar', '48000', f('far.wav'));
  for (const [n, db] of [['loud', 8], ['quiet', -12]]) ff('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=25', ...talk, '-af', `volume=${db}dB,alimiter=limit=0.95:level=false`, '-t', '8', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', f(`${n}.mp4`));
  const host = createServer((q, r) => { try { const b = readFileSync(f(path.basename(q.url))), m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), a = m ? +m[1] : 0, z = m && m[2] ? +m[2] : b.length - 1; r.writeHead(m ? 206 : 200, { 'accept-ranges': 'bytes', 'content-length': z - a + 1, ...(m ? { 'content-range': `bytes ${a}-${z}/${b.length}` } : {}) }); r.end(b.subarray(a, z + 1)); } catch { r.writeHead(404); r.end(); } }).listen(FILES);
  const url = (n) => `http://127.0.0.1:${FILES}/${n}`, enc = spawn(process.execPath, ['container/render.mjs'], { env: { ...process.env, PORT: String(ENC), STUDIO_SCRIPT: path.resolve('container/studio.py') }, stdio: ['ignore', 'ignore', 'inherit'] });
  const post = (p, b) => fetch(`http://127.0.0.1:${ENC}${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  const bad = [], measure = (file, from, secs) => { const e = spawnSync('ffmpeg', ['-hide_banner', '-ss', String(from), '-t', String(secs), '-i', file, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, j = JSON.parse(/\{[^{}]*"input_i"[\s\S]*?\}/.exec(e)[0]); return { lufs: Number(j.input_i), peak: Number(j.input_tp) }; };
  try {
    for (let n = 0; n < 50 && !(await fetch(`http://127.0.0.1:${ENC}/render/status?id=x`).then(() => true).catch(() => false)); n++) await tap(100);
    const names = ['loud.mp4', 'near.wav', 'quiet.mp4', 'far.wav'], of = (n) => (n.endsWith('.mp4') ? 'clip' : 'voice');
    if (studio) for (const n of ['near', 'far']) {
      const t0 = Date.now(), r = await post('/studio', { url: url(`${n}.wav`) });
      if (!r.ok) throw new Error(`the studio: ${await r.text()}`);
      writeFileSync(f(`${n}.flac`), Buffer.from(await r.arrayBuffer()));
      const secs = (x) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', x], { encoding: 'utf8' }));
      console.log(`   ${n}: ${((Date.now() - t0) / 1000).toFixed(0)}s in the studio, ${r.headers.get('x-alike')} like what was read, ${measure(f(`${n}.flac`), 0, 8).lufs} LUFS`);
      if (Math.abs(secs(f(`${n}.flac`)) - secs(f(`${n}.wav`))) > 0.002) bad.push(`${n} came back another length`);
      names[names.indexOf(`${n}.wav`)] = `${n}.flac`;
    }
    const got = (await (await post('/loudness', { spans: names.map((n) => ({ url: url(n), from: 0.5, seconds: 5 })) })).json()).spans;
    const turned = names.map((n, i) => (n.endsWith('.flac') ? 0 : levelFor(got[i].lufs, of(n))));
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="#123"/></svg>', clear = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080"></svg>';
    const film = async (levels) => {
      const cuts = names.map((n, i) => ({ start_s: 0, end_s: 5, ...(levels[i] ? { level: levels[i] } : {}), ...(of(n) === 'clip' ? { svg, url: url(n), key: n, clip: { over: clear, from: 0.5, sound: true } } : { svg, voiceUrl: url(n), voiceIn: { from: 0.5, to: 5.5 } }) }));
      const r = await post('/render', { cuts, format: 'mp4_1080', aspect: '16:9', enhance: true, steady: [[0, 50]] }), { id } = await r.json();
      for (let n = 0; n < 600; n++) { const s = await (await fetch(`http://127.0.0.1:${ENC}/render/status?id=${id}`)).json(); if (s.error) throw new Error(s.error); if (s.ready) break; await tap(300); }
      const out = f(`out-${levels.some(Boolean) ? 1 : 0}.mp4`); writeFileSync(out, Buffer.from(await (await fetch(`http://127.0.0.1:${ENC}/render/result?id=${id}`)).arrayBuffer()));
      return names.map((_, i) => measure(out, i * 5 + 0.1, 4.8));
    };
    const wrong = (m) => m.flatMap((x, i) => { const want = (of(names[i]) === 'clip' ? CLIP : VOICE) + RAISED; return Math.abs(x.lufs - want) > 1.3 ? [`${names[i]} is ${x.lufs} and should be ${want}`] : x.peak > -0.9 ? [`${names[i]} peaks at ${x.peak}`] : []; });
    const plain = await film(names.map(() => 0)), even = await film(turned);
    console.log(`   came in at ${got.map((g) => g.lufs).join(', ')}; turned ${turned.join(', ')}; went out at ${even.map((x) => x.lufs).join(', ')}`);
    bad.push(...wrong(even));
    if (!wrong(plain).length) bad.push('with nothing turned it passes too, so this measures nothing');
  } finally { enc.kill(); host.close(); }
  if (bad.length) { console.log(`\n✘ levels\n${bad.map((b) => `   - ${b}`).join('\n')}`); process.exitCode = 1; } else console.log('\n✔ levels — every line of his at one level, and the clips just under it, in the finished file');
}
main().catch((e) => { console.log(`\n✘ levels — ${e.message}`); process.exitCode = 1; });
