#!/usr/bin/env node
/**
 * DOES THE RENDER MACHINE ACTUALLY READ HOW DEEP A PICTURE IS?
 *
 * Everything else about a still's depth is tested without a model: when it
 * is asked for, where it is kept, what the page says while it is read, the
 * frames the engine draws from it. That leaves the one question nobody else
 * asks. The container could hand back a blank picture, the wrong shape, far
 * as white instead of near, or JSON where the PNG should be, and every test
 * in this repo would still pass.
 *
 * So this posts a real generated still — the Earth in front of the moon, on
 * black, made by the product's own picture maker (3 Dec 2026) — to a running
 * container's /depth and reads the answer: a grey PNG, the still's shape,
 * with the Earth nearer than the moon and the moon nearer than the black
 * behind them.
 *
 * IT IS NOT IN `npm run check`: it needs the model and onnxruntime, which
 * are in the image and not on a laptop. CI's `container` job runs it against
 * the image it has just built. By hand:
 *
 *   pip install onnxruntime pillow numpy
 *   curl -fsSLo /tmp/depth.onnx https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model.onnx
 *   DEPTH_PYTHON=python3 DEPTH_SCRIPT=container/depth.py DEPTH_MODEL=/tmp/depth.onnx PORT=8093 node container/render.mjs &
 *   DEPTH_URL=http://127.0.0.1:8093/depth node scripts/check-depth.cjs
 *
 * Exits non-zero on any finding. With no DEPTH_URL it says it was skipped.
 */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const URL_ = process.env.DEPTH_URL;
if (!URL_) {
  console.log("⚠ depth — SKIPPED: set DEPTH_URL to a running container's /depth. See the header of this file.");
  process.exit(0);
}

/** An 8-bit grey PNG as its pixels. Anything else — colour, 16-bit, interlaced — is a finding, not something to read around. */
function greyPng(buf) {
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(4) !== 0x0d0a1a0a) throw new Error("not a PNG");
  let at = 8, w = 0, h = 0;
  const idat = [];
  while (at + 8 <= buf.length) {
    const len = buf.readUInt32BE(at), type = buf.toString("latin1", at + 4, at + 8), data = buf.subarray(at + 8, at + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 0 || data[12] !== 0) throw new Error(`expected 8-bit grey, not interlaced; got depth ${data[8]}, colour type ${data[9]}, interlace ${data[12]}`);
    } else if (type === "IDAT") idat.push(data);
    at += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  if (raw.length !== (w + 1) * h) throw new Error("the PNG's pixels are the wrong length");
  const px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (w + 1)];
    for (let x = 0; x < w; x++) {
      const v = raw[y * (w + 1) + 1 + x];
      const a = x ? px[y * w + x - 1] : 0, b = y ? px[(y - 1) * w + x] : 0, c = x && y ? px[(y - 1) * w + x - 1] : 0;
      let p = 0;
      if (f === 1) p = a;
      else if (f === 2) p = b;
      else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      else if (f !== 0) throw new Error("a PNG row filter this doesn't know: " + f);
      px[y * w + x] = (v + p) & 255;
    }
  }
  return { w, h, px };
}

(async () => {
  const findings = [];
  const still = fs.readFileSync(path.join(__dirname, "..", "test", "fixtures", "still-earth-moon.jpg"));
  const post = (picture) => fetch(URL_, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ picture }) });

  const res = await post("data:image/jpeg;base64," + still.toString("base64"));
  if (res.status !== 200 || res.headers.get("content-type") !== "image/png") {
    console.log(`✗ depth — the container answered ${res.status} ${res.headers.get("content-type")}: ${(await res.text()).slice(0, 300)}`);
    process.exit(1);
  }
  let d;
  try {
    d = greyPng(Buffer.from(await res.arrayBuffer()));
  } catch (e) {
    console.log("✗ depth — what came back isn't a grey PNG: " + e.message);
    process.exit(1);
  }
  /* The still is 512 × 288; read at 518 on its short side in whole 14s, that is 924 × 518. */
  if (d.w !== 924 || d.h !== 518) findings.push(`the depth picture is ${d.w}×${d.h}, expected 924×518`);
  /* The middle of a patch around a point given as fractions of the picture. */
  const at = (fx, fy) => {
    const cx = Math.round(fx * d.w), cy = Math.round(fy * d.h);
    let s = 0, n = 0;
    for (let y = cy - 6; y <= cy + 6; y++) for (let x = cx - 6; x <= cx + 6; x++) if (x >= 0 && y >= 0 && x < d.w && y < d.h) { s += d.px[y * d.w + x]; n++; }
    return s / n;
  };
  /* Read off the still: the Earth's middle, the moon's clear right side, the black top-left corner. */
  const earth = at(0.46, 0.6), moon = at(0.72, 0.45), black = at(0.06, 0.1);
  console.log(`  the Earth ${earth.toFixed(0)}, the moon ${moon.toFixed(0)}, the black behind them ${black.toFixed(0)}  (255 is nearest)`);
  if (!(earth > moon + 15)) findings.push(`the Earth (${earth.toFixed(0)}) should read nearer than the moon behind it (${moon.toFixed(0)})`);
  if (!(moon > black + 60)) findings.push(`the moon (${moon.toFixed(0)}) should read nearer than the black behind it (${black.toFixed(0)})`);
  if (!(earth > 180)) findings.push(`the nearest thing in the picture should be near white, and the Earth is ${earth.toFixed(0)}`);
  if (!(black < 60)) findings.push(`the farthest thing should be near black, and the background is ${black.toFixed(0)}`);

  /* And what isn't a picture is refused in words, never answered with a picture. */
  const bad = await post("data:image/png;base64,AAAA");
  const said = await bad.text();
  if (bad.status === 200) findings.push("four bytes that aren't a picture were answered with a 200");
  else if (!/"error":"[^"]{3,}/.test(said)) findings.push("a picture that can't be read is refused without saying why: " + said.slice(0, 120));
  const none = await post("");
  if (none.status !== 400) findings.push("a request with no picture should be a 400, and was " + none.status);

  if (findings.length) {
    for (const f of findings) console.log("✗ depth — " + f);
    process.exit(1);
  }
  console.log("✓ depth — the container reads a real still: its shape, near as white, the Earth in front of the moon in front of the black");
})().catch((e) => { console.log("✗ depth — " + (e && e.message)); process.exit(1); });
