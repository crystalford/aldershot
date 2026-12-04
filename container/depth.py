"""
HOW DEEP A PICTURE IS, read once: which parts of a generated still are near
and which are far, as a small grey picture the same shape as the still.

A generated still moves by code (decision 46). The camera on a flat picture
can push in or drift; with this, near things can move more than far ones as
the camera slides (parallax), and the focus can pull from one distance to
another (rack focus). Both are drawn by src/depth-move.ts, on the page and
in the render alike, from the still and this one grey picture.

  python depth.py <picture in> <png out>
  prints  {"ok": true, "w": 924, "h": 518}
  or      {"ok": false, "error": "..."}   and exits 1

WHAT COMES OUT. An 8-bit grey PNG, white for the nearest thing in the
picture and black for the farthest, stretched so each picture uses the whole
range. It says which is nearer, never how far in metres: the model's answer
is relative, and a camera move only needs the order and the spacing.

THE MODEL is Depth Anything V2, the small one, which is Apache-2.0 (the
larger ones are not for commercial use). It is in the image, fetched and
checked at build time, and this never asks the network for anything.

A SCRIPT, NOT A PROCESS. The model is a hundred megabytes and loads in about
a second; one picture is read in about two. A film has a handful of these
and each is read once, so there is nothing to keep warm.
"""
import json
import os
import sys

import numpy as np
import onnxruntime as ort
from PIL import Image

MODEL = os.environ.get("DEPTH_MODEL", "/opt/depth/model.onnx")
# What the model was trained to look at: the short side at 518, both sides a
# multiple of its 14-pixel patch.
SHORT, PATCH = 518, 14
# The longest side it is asked to read. A picture four times wider than tall
# would otherwise be most of a gigabyte of working memory.
LONGEST = 1036
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def size_for(w, h):
    """The size the model reads a w-by-h picture at: its shape kept, as nearly as whole patches allow."""
    k = SHORT / min(w, h)
    k = min(k, LONGEST / max(w, h))
    rw = max(PATCH, int(round(w * k / PATCH)) * PATCH)
    rh = max(PATCH, int(round(h * k / PATCH)) * PATCH)
    return rw, rh


def read(src):
    img = Image.open(src)
    img.load()
    # A picture with see-through parts is read over the film's own dark.
    if img.mode in ("RGBA", "LA", "P"):
        rgba = img.convert("RGBA")
        back = Image.new("RGBA", rgba.size, (14, 14, 17, 255))
        img = Image.alpha_composite(back, rgba)
    img = img.convert("RGB")
    w, h = img.size
    if w < 16 or h < 16:
        raise ValueError("the picture is too small to read")
    rw, rh = size_for(w, h)
    small = img.resize((rw, rh), Image.BICUBIC)
    x = (np.asarray(small, dtype=np.float32) / 255.0 - MEAN) / STD
    x = x.transpose(2, 0, 1)[None]
    opts = ort.SessionOptions()
    opts.log_severity_level = 3
    sess = ort.InferenceSession(MODEL, sess_options=opts, providers=["CPUExecutionProvider"])
    out = sess.run(None, {sess.get_inputs()[0].name: x})[0]
    d = np.asarray(out, dtype=np.float32).reshape(out.shape[-2], out.shape[-1])
    if not np.all(np.isfinite(d)):
        raise ValueError("the model's answer was not a number everywhere")
    # Stretched between the 1st and 99th hundredths, so one stray pixel does
    # not squeeze everything else into a few greys.
    lo, hi = np.percentile(d, 1), np.percentile(d, 99)
    if hi - lo < 1e-6:
        # Nothing nearer than anything else: a flat wall. Said as mid grey,
        # which moves nothing — the truth about a picture with no depth.
        g = np.full(d.shape, 128, dtype=np.uint8)
    else:
        g = (np.clip((d - lo) / (hi - lo), 0, 1) * 255 + 0.5).astype(np.uint8)
    return g


def main():
    if len(sys.argv) != 3:
        print(json.dumps({"ok": False, "error": "usage: depth.py <picture> <png out>"}))
        return 1
    try:
        g = read(sys.argv[1])
        Image.fromarray(g, mode="L").save(sys.argv[2], format="PNG", optimize=True)
        print(json.dumps({"ok": True, "w": int(g.shape[1]), "h": int(g.shape[0])}))
        return 0
    except Exception as e:  # said as one line; the caller turns it into a sentence
        print(json.dumps({"ok": False, "error": str(e)[:300]}))
        return 1


if __name__ == "__main__":
    sys.exit(main())
