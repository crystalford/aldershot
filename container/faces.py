"""
WHERE THE FACES ARE, frame by frame: for a short that follows the speaker.

A wide recording made vertical keeps a third of its width. Cropped from the
middle, a speaker sitting left of centre is half out of frame; this says where
the faces are in a handful of frames so the crop can follow the one talking
(container/follow.mjs solves the pan; container/render.mjs draws it).

  python faces.py <frames dir>
  prints  {"ok": true, "frames": [{"file": "f-0001.jpg", "faces": [[cx, cy, w, h, score], ...]}, ...]}
  or      {"ok": false, "error": "..."}   and exits 1

Positions are fractions of the frame (0 to 1), the centre of each face and
its size, so nothing downstream needs to know the frame's pixels.

THE MODEL is Ultra-Light-Fast-Generic-Face-Detector-1MB, version RFB-320
(MIT licence), one 1.2 MB ONNX file fetched at build time at one commit and
checked by its hash. It reads a 320x240 picture and answers 4,420 candidate
boxes with a score each; the boxes already come out in corner form, as
fractions of the picture. It finds faces, not who is speaking: the pan takes
the largest face, held steady (follow.mjs), which for one person talking to a
camera is the speaker.
"""
import glob
import json
import os
import sys

import numpy as np
import onnxruntime as ort
from PIL import Image

MODEL = os.environ.get("FACES_MODEL", "/opt/faces/rfb320.onnx")
W, H = 320, 240
# What counts as a face, and how much two boxes may overlap before they are one.
SCORE, OVERLAP = 0.7, 0.3


def nms(boxes, scores):
    """Keep the strongest box of each cluster of overlapping ones."""
    order = scores.argsort()[::-1]
    keep = []
    while order.size:
        i = order[0]
        keep.append(i)
        if order.size == 1:
            break
        rest = order[1:]
        x1 = np.maximum(boxes[i, 0], boxes[rest, 0])
        y1 = np.maximum(boxes[i, 1], boxes[rest, 1])
        x2 = np.minimum(boxes[i, 2], boxes[rest, 2])
        y2 = np.minimum(boxes[i, 3], boxes[rest, 3])
        inter = np.clip(x2 - x1, 0, None) * np.clip(y2 - y1, 0, None)
        area = lambda b: (b[..., 2] - b[..., 0]) * (b[..., 3] - b[..., 1])
        iou = inter / (area(boxes[i]) + area(boxes[rest]) - inter + 1e-9)
        order = rest[iou <= OVERLAP]
    return keep


def faces_in(session, name, path):
    img = Image.open(path).convert("RGB").resize((W, H), Image.BILINEAR)
    x = (np.asarray(img, dtype=np.float32) - 127.0) / 128.0
    x = np.transpose(x, (2, 0, 1))[None, ...]
    scores, boxes = session.run(None, {name: x})
    s = scores[0, :, 1]
    b = np.clip(boxes[0], 0.0, 1.0)
    hit = s > SCORE
    if not hit.any():
        return []
    b, s = b[hit], s[hit]
    out = []
    for i in nms(b, s):
        x1, y1, x2, y2 = (float(v) for v in b[i])
        if x2 <= x1 or y2 <= y1:
            continue
        out.append([round((x1 + x2) / 2, 4), round((y1 + y2) / 2, 4), round(x2 - x1, 4), round(y2 - y1, 4), round(float(s[i]), 3)])
    return out


def main():
    if len(sys.argv) != 2 or not os.path.isdir(sys.argv[1]):
        print(json.dumps({"ok": False, "error": "usage: faces.py <frames dir>"}))
        sys.exit(1)
    files = sorted(glob.glob(os.path.join(sys.argv[1], "*.jpg")))
    if not files:
        print(json.dumps({"ok": False, "error": "no frames to read"}))
        sys.exit(1)
    try:
        opts = ort.SessionOptions()
        opts.log_severity_level = 3
        session = ort.InferenceSession(MODEL, opts, providers=["CPUExecutionProvider"])
        name = session.get_inputs()[0].name
        frames = [{"file": os.path.basename(f), "faces": faces_in(session, name, f)} for f in files]
    except Exception as e:  # said, not raised: the caller reads one line of JSON
        print(json.dumps({"ok": False, "error": f"the faces could not be read: {e}"}))
        sys.exit(1)
    print(json.dumps({"ok": True, "frames": frames}))


if __name__ == "__main__":
    main()
