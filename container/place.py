"""
WHAT A PLACE LOOKS LIKE, as numbers that can be compared (src/film-place.ts,
decision 235).

  python place.py < frames     each frame 224 x 224, three bytes a pixel
  prints  {"ok": true, "looks": ["base64…" | null, …]}   one a frame

ONE MODEL, DINOv2 small (Meta, Apache 2.0), run by the onnxruntime already
here. It was taught to tell pictures apart with nobody naming what is in them,
so two looks at one barn come out close and two barns don't. What is kept is
its word for the whole picture and the middle of its words for the parts, each
brought to one length, as 768 numbers of a byte each. A frame with next to
nothing in it has no look: every black frame is like every other.
"""
import base64
import json
import os
import sys

import numpy as np
import onnxruntime as ort

MODEL = os.environ.get("PLACE_MODEL", "/opt/place/dinov2-small.onnx")
SIDE, EMPTY = 224, 8.0


def net():
    o = ort.SessionOptions()
    o.intra_op_num_threads = int(os.environ.get("PLACE_THREADS", "4"))
    return ort.InferenceSession(MODEL, o, providers=["CPUExecutionProvider"])


def unit(v):
    return v / max(1e-9, float(np.linalg.norm(v)))


def look(s, px):
    if float(px.mean(axis=2).std()) < EMPTY:
        return None
    x = (px.astype(np.float32) / 255 - np.array([0.485, 0.456, 0.406], np.float32)) / np.array([0.229, 0.224, 0.225], np.float32)
    o = s.run(None, {"pixel_values": x.transpose(2, 0, 1)[None]})[0][0]
    v = unit(np.concatenate([unit(o[0]), unit(o[1:].mean(axis=0))]))
    v = v / max(1e-9, float(np.abs(v).max()))
    return base64.b64encode(np.round(v * 127).astype(np.int8).tobytes()).decode()


if __name__ == "__main__":
    try:
        raw = sys.stdin.buffer.read()
        n = len(raw) // (SIDE * SIDE * 3)
        s = net() if n else None
        print(json.dumps({"ok": True, "looks": [look(s, np.frombuffer(raw, np.uint8, SIDE * SIDE * 3, k * SIDE * SIDE * 3).reshape(SIDE, SIDE, 3)) for k in range(n)]}))
    except Exception as e:  # said to the caller, which says it to the job
        print(json.dumps({"ok": False, "error": str(e)[:200]}))
        sys.exit(1)
