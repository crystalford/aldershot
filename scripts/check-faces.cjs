#!/usr/bin/env node
/**
 * Does the render machine find a face, and know when there isn't one?
 * (container/facemap.py, for Face Lock, decision 114)
 *
 * On the machine's own image: the model, its reader and OpenCV are only
 * together there. The clip is test/fixtures/face-in-a-corner.mp4: two seconds
 * of an actor in "The Relaxed Wife" (1957, public domain, from the Internet
 * Archive's Prelinger films), made small and slid along the bottom of the
 * frame, then a second of a test pattern.
 *
 *   FACES_URL=http://127.0.0.1:8080/faces  FACES_CLIP=http://127.0.0.1:9000/face-in-a-corner.mp4
 */
const at = process.env.FACES_URL, url = process.env.FACES_CLIP;
async function main() {
  if (!at || !url) return console.log('\n⚠ SKIPPED — set FACES_URL and FACES_CLIP (see this file).');
  const ask = async (spans) => { const r = await fetch(at, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url, spans }) }); return { status: r.status, body: await r.json() }; };
  const { status, body } = await ask([{ from: 0, for: 3, use: [0.2, 1.5] }, { from: 2.2, for: 0.7, use: [2.3, 0.4] }]), bad = [];
  if (status !== 200 || !body.ok) throw new Error(`it said ${status}: ${JSON.stringify(body).slice(0, 300)}`);
  const [him, pattern] = body.spans;
  if (!him) throw new Error('no face was found where there is one');
  /* He is slid 60 pixels a second across a frame 640 wide: his eyes go with him. */
  const x = (s) => him.x[Math.round(s * him.fps)], slid = (x(1.7) - x(0.3)) * 640;
  if (!(him.held >= 0.9)) bad.push(`he should be read surely nearly all the time he is on: ${him.held}`);
  if (!(Math.abs(slid - 84) < 14)) bad.push(`his eyes should go as far as he does, 84 pixels: ${slid.toFixed(1)}`);
  if (!(x(0.3) > 0.18 && x(0.3) < 0.32 && him.y[5] > 0.5 && him.y[5] < 0.75)) bad.push(`and be where they are: ${x(0.3)}, ${him.y[5]}`);
  if (!(him.cuts.length === 1 && Math.abs(him.cuts[0] - 2) < 0.1)) bad.push(`the cut at two seconds: ${JSON.stringify(him.cuts)}`);
  if (/1/.test(him.sure.slice(31))) bad.push('nothing after the cut is him');
  if (pattern !== null) bad.push('there is no face in a test pattern');
  const wrong = await ask([]);
  if (wrong.status !== 400) bad.push(`nothing to look in should be refused: ${wrong.status}`);
  if (bad.length) { console.log(`✘ faces — ${bad.join('; ')}`); process.exitCode = 1; }
  else console.log(`✔ faces — his eyes followed ${slid.toFixed(0)} of 84 pixels across the frame, the cut seen, and no face found in a test pattern`);
}
main().catch((e) => { console.error(`✘ faces — ${e.message}`); process.exitCode = 1; });
