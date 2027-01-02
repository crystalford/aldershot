"""
HOW SOMEBODY IS SITTING OR STANDING, a few times a second, for cutting from one
person to another in the same pose (src/film-same-pose.ts, decision 258).

  python pose.py W H < frames     each frame W x H, three bytes a pixel
  prints {"ok": true, "poses": [[x, y, sure, …13 points] | null, …], "cuts": [n, …]}

ONE MODEL, MoveNet Thunder (Google, Apache 2.0), run by the onnxruntime already
here: 25 thousandths of a second a frame. It finds one person and says where
the nose, eyes, ears, shoulders, elbows, wrists and hips are, and how sure it
is of each. The frame is looked at whole, and then again close on whoever was
found, which puts the hands where they are. Points are parts of the frame, by
ten thousand; sureness is by a hundred. `cuts` is the frames where the picture
changes all at once: a pose each side of one isn't the same shot.
"""
import json
import os
import sys

import cv2
import numpy as np
import onnxruntime as ort

MODEL = os.environ.get("POSE_MODEL", "/opt/pose/movenet-thunder.onnx")
SIDE, POINTS, CUT = 256, 13, 0.55


def net():
    o = ort.SessionOptions()
    o.intra_op_num_threads = int(os.environ.get("POSE_THREADS", "4"))
    return ort.InferenceSession(MODEL, o, providers=["CPUExecutionProvider"])


def square(s, px, x, y, side):
    """The points in a square of the frame, black where it runs off the edge, in the frame's own pixels."""
    k = SIDE / side
    into = cv2.warpAffine(px, np.float32([[k, 0, -x * k], [0, k, -y * k]]), (SIDE, SIDE), flags=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)
    p = s.run(None, {"input": into[None].astype(np.int32)})[0][0, 0][:POINTS]
    return np.stack([p[:, 1] * side + x, p[:, 0] * side + y, p[:, 2]], 1)


def pose(s, px):
    h, w = px.shape[:2]
    side = max(w, h)
    p = square(s, px, (w - side) / 2, (h - side) / 2, side)
    there = p[p[:, 2] > 0.25][:, :2]
    if len(there) < 4:
        return None
    a, b = there.min(0), there.max(0)
    near, mid = max(float((b - a).max()) * 1.5, side / 5), (a + b) / 2
    q = square(s, px, mid[0] - near / 2, mid[1] - near / 2, near)
    return q if q[:11, 2].mean() >= p[:11, 2].mean() - 0.05 else p


def same(a, b):
    """How well two small grey pictures line up, 1 for the same one."""
    a, b = a - a.mean(), b - b.mean()
    n = float(np.linalg.norm(a) * np.linalg.norm(b))
    return 1.0 if n < 1e-6 else float((a * b).sum()) / n


if __name__ == "__main__":
    try:
        w, h = int(sys.argv[1]), int(sys.argv[2])
        size, s, poses, cuts, was, n = w * h * 3, None, [], [], None, 0
        while True:
            raw = sys.stdin.buffer.read(size)
            if len(raw) < size:
                break
            s = s or net()
            px = np.frombuffer(raw, np.uint8).reshape(h, w, 3)
            small = cv2.resize(cv2.cvtColor(px, cv2.COLOR_RGB2GRAY), (32, 18), interpolation=cv2.INTER_AREA).astype(np.float32)
            if was is not None and same(was, small) < CUT:
                cuts.append(n)
            was, n = small, n + 1
            p = pose(s, px)
            poses.append(None if p is None else [int(v) for k in p for v in (np.clip(k[0] / w, -1, 2) * 10000, np.clip(k[1] / h, -1, 2) * 10000, k[2] * 100)])
        print(json.dumps({"ok": True, "poses": poses, "cuts": cuts}, separators=(",", ":")))
    except Exception as e:  # said to the caller, which says it to the job
        print(json.dumps({"ok": False, "error": str(e)[:200]}))
        sys.exit(1)
