"""
THE PEOPLE IN A CLIP, CUT OUT OF IT: for words to stand behind them, or for
them to stay in colour while the rest goes grey (src/film-cutout.ts, decision
149).

  python cutout.py '{"url": "...", "from": 12.4, "for": 5.0, "out": "/tmp/x.mp4"}'
  writes  a video with the clip's own frames in its top half and how much of
          each pixel is a person in its bottom half, thirty frames a second
  prints  {"ok": true, "w", "h", "frames", "there", "grid": "0037…"}
  or      {"ok": false, "error": "..."}   and exits 1

One video of both and not two, so a page can draw a frame and what is cut out
of it from the same moment: from two they drift apart by a frame, and the edge
of a moving arm has a ghost beside it. `there` is how much of the picture is
people, from 0 to 1. `grid` is how much of each square of it is, in whichever
third of the time it is most, a digit a square from 0 to 9, by rows of 32 from the top: where words
can go and still be read.

ONE MODEL, U2-Net trained on people (Qin and others, Apache 2.0), run by the
onnxruntime already here. It is asked seven or eight times a second. Each answer
is put to a vote with the ones nearest it, brought to where the people in them
have got to, so a frame it got wrong is outvoted; and the frames between take the
two either side the same way. Every edge is then drawn to the picture's own at
the size it goes out in.
"""
import json
import math
import os
import subprocess
import sys

import cv2
import numpy as np
import onnxruntime as ort

MODEL = os.environ.get("CUTOUT_MODEL", "/opt/cutout/u2net-human.onnx")
SIDE, FPS, EVERY, MOST_S = 320, 30, 4, 30.0
# The widest it goes out: what a page shows. The film's own file has the clip itself, and only the edge comes from here.
WIDE = 960
CUT = 22
# How much closer somebody is brought when the room is pulled away: PICKED.stretch.close in src/film-cutout.ts.
CLOSE = 1.34
COLS, ROWS = 32, 18


def pulled(small):
    """
    For the room pulled away behind somebody (src/film-cutout.ts, decision 267):
    the line to pull it along, and how much of them would be seen twice,
    the parts of them in the room that they, brought closer, aren't in front
    of. In the worst frames and not in the middle one: a second head for half a
    second is a second head.
    """
    all_ = np.stack(small) if small else np.zeros((1, 90, 160), bool)
    y, x = np.mgrid[0:90, 0:160]
    sy = np.clip((90 + (y + 0.5 - 90) / CLOSE).astype(int), 0, 89)
    best = (1.0, 0.5)
    # The line it is pulled along is the one that hides the most: up through the head, more often than up the middle of an armchair.
    for k in range(15):
        mid = 0.15 + k * 0.05
        sx = np.clip((mid * 160 + (x + 0.5 - mid * 160) / CLOSE).astype(int), 0, 159)
        out = [float((m & ~m[sy, sx]).sum()) / max(1, m.sum()) for m in all_]
        best = min(best, (round(float(np.percentile(out, 92)), 4), round(mid, 4)))
    return best[1], best[0]


def net():
    o = ort.SessionOptions()
    o.log_severity_level = 3
    o.intra_op_num_threads = int(os.environ.get("CUTOUT_THREADS", "0")) or (os.cpu_count() or 2)
    s = ort.InferenceSession(MODEL, o, providers=["CPUExecutionProvider"])
    return s, s.get_inputs()[0].name


def people(n, img):
    """How much of each pixel is a person, at the model's own size."""
    s, name = n
    x = cv2.resize(img, (SIDE, SIDE), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
    x = (x - np.float32([0.485, 0.456, 0.406])) / np.float32([0.229, 0.224, 0.225])
    a = s.run(None, {name: x.transpose(2, 0, 1)[None]})[0][0, 0]
    return np.clip(a, 0, 1)


def whole(a):
    """The people, and not what was taken for one: a clock on the wall, a lamp. Anything on its own and a small part of the size of the largest."""
    n, lab, stats, _ = cv2.connectedComponentsWithStats((a > 0.3).astype(np.uint8), connectivity=8)
    if n < 3:
        return a
    size = stats[1:, cv2.CC_STAT_AREA]
    small = np.isin(lab, 1 + np.flatnonzero(size < size.max() * 0.12)).astype(np.uint8)
    return a * (1 - cv2.dilate(small, np.ones((5, 5), np.uint8)))


def reader(url, start, dur):
    p = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:stream_side_data=rotation", "-of", "json", url], capture_output=True, text=True, timeout=60)
    found = json.loads(p.stdout or "{}").get("streams") or []
    if not found:
        raise RuntimeError("the clip couldn't be opened")
    w, h = found[0]["width"], found[0]["height"]
    if any(abs(int(d.get("rotation", 0))) % 180 == 90 for d in found[0].get("side_data_list", [])):
        w, h = h, w
    k = min(1.0, WIDE / max(w, h))
    w, h = int(w * k) // 2 * 2, int(h * k) // 2 * 2
    cmd = ["ffmpeg", "-nostdin", "-v", "error"] + (["-ss", f"{start:.3f}"] if start > 0 else []) + ["-i", url, "-t", f"{dur:.3f}", "-vf", f"fps={FPS},scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, bufsize=w * h * 3)
    out = []
    while True:
        b = p.stdout.read(w * h * 3)
        if len(b) < w * h * 3:
            break
        out.append(np.frombuffer(b, np.uint8).reshape(h, w, 3))
    p.kill()
    p.wait()
    return w, h, out


def drawn(a, guide, r, eps):
    """An edge moved to the picture's own (a guided filter: He and others, 2013)."""
    b = lambda x: cv2.blur(x, (2 * r + 1, 2 * r + 1))
    mg, ma = b(guide), b(a)
    k = (b(guide * a) - mg * ma) / (b(guide * guide) - mg * mg + eps)
    return b(k) * guide + b(ma - k * mg)


def moved(a, flow):
    h, w = a.shape
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return cv2.remap(a, x + flow[..., 0], y + flow[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def shots(frames):
    """Where the picture cuts to something else: nothing is carried over one."""
    cuts, was = [0], None
    for i, f in enumerate(frames):
        s = cv2.resize(f, (32, 18), interpolation=cv2.INTER_AREA).astype(np.int16)
        if was is not None and np.abs(s - was).mean() > CUT:
            cuts.append(i)
        was = s
    return cuts + [len(frames)]


def cut(url, start, dur, out):
    w, h, frames = reader(url, start, min(MOST_S, dur))
    if not frames:
        raise RuntimeError("there is nothing to look at there")
    n, ends = net(), shots(frames)
    # Followed in a small grey copy.
    sw, sh = 480, max(2, int(480 * h / w) // 2 * 2)
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST)
    grey = [cv2.cvtColor(cv2.resize(f, (sw, sh), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY) for f in frames]
    enc = subprocess.Popen(["ffmpeg", "-nostdin", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h * 2}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-g", "15", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-y", out], stdin=subprocess.PIPE)
    grid, there, small = np.zeros((3, ROWS, COLS)), 0.0, []
    r = max(3, round(w / 160))
    for a0, z0 in zip(ends, ends[1:]):
        keys = sorted(set(list(range(a0, z0, EVERY)) + [z0 - 1]))
        seen = {k: cv2.resize(whole(people(n, frames[k])), (sw, sh), interpolation=cv2.INTER_CUBIC) for k in keys}
        # Put to a vote: it, and the four nearest it in time.
        calm = {}
        for i, k in enumerate(keys):
            near = sorted((j for j in range(max(0, i - 4), min(len(keys), i + 5)) if j != i), key=lambda j: abs(j - i))[:4]
            calm[k] = np.median([seen[k]] + [moved(seen[keys[j]], dis.calc(grey[k], grey[keys[j]], None)) for j in near], 0).astype(np.float32)
        for i in range(a0, z0):
            b = min(len(keys) - 1, int(np.searchsorted(keys, i)))
            if keys[b] == i:
                m = calm[i]
            else:
                p, q = keys[b - 1], keys[b]
                t = (i - p) / (q - p)
                m = moved(calm[p], dis.calc(grey[i], grey[p], None)) * (1 - t) + moved(calm[q], dis.calc(grey[i], grey[q], None)) * t
            g = cv2.cvtColor(frames[i], cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
            m = cv2.resize(m.astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
            m = np.clip((drawn(m, g, r, 1e-3) - 0.36) / 0.56, 0, 1)
            there += float(m.mean())
            if i % 3 == 0:
                small.append(cv2.resize(m, (160, 90), interpolation=cv2.INTER_AREA) > 0.5)
            grid[i * 3 // len(frames)] += cv2.resize(m, (COLS, ROWS), interpolation=cv2.INTER_AREA)
            enc.stdin.write(np.vstack([frames[i], np.repeat((m * 255).astype(np.uint8)[..., None], 3, 2)]).tobytes())
    enc.stdin.close()
    if enc.wait() != 0:
        raise RuntimeError("what was cut out couldn't be written")
    k = len(frames)
    mid, twice = pulled(small)
    return {"w": w, "h": h, "frames": k, "mid": mid, "twice": twice, "there": round(there / k, 4), "grid": "".join(str(int(round(min(1.0, float(v)) * 9))) for v in (grid / np.maximum(1, np.bincount(np.arange(k) * 3 // k, minlength=3))[:, None, None]).max(0).ravel())}


if __name__ == "__main__":
    try:
        ask = json.loads(sys.argv[1])
        print(json.dumps({"ok": True, **cut(ask["url"], max(0.0, float(ask["from"])), float(ask["for"]), ask["out"])}, separators=(",", ":")))
    except Exception as e:  # noqa: BLE001 — whatever it was, the caller is told
        print(json.dumps({"ok": False, "error": str(e)[:300] or type(e).__name__}))
        sys.exit(1)
