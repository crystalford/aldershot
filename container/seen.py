"""
WHAT A PICTURE SHOWS, AND WHAT A PERSON ASKED TO SEE, in numbers that can be
held against each other (src/seen.ts, decision 262).

  python seen.py frames DIR          every DIR/<k>.rgb, 224 x 224 frames of three bytes a pixel
  prints {"ok": true, "files": [[{"n": frame, "v": "...", "b": "..."}, ...], ...]}
  python seen.py words < ["somebody laughing", ...]
  prints {"ok": true, "words": [{"v": "...", "same": [3, 41]}, ...]}

ONE MODEL, CLIP ViT-B/32 (OpenAI, MIT), run by the onnxruntime already here: 30
thousandths of a second a frame. `v` is 512 signed bytes (see `small`).

A NUMBER BY ITSELF SAYS NOTHING. On old films, "an elephant", with none in
them, scored higher than "crying", with two. So each frame is also held against
a list of ordinary things, and the ten it is most like are kept with it (`b`:
ten places in the list, a byte each, then how alike, two bytes each, by ten
thousand). What was asked for is found where it beats nearly all of those, and
"nothing looks like that" can be said and be true. `same` is which of the list
mean what was asked, and are left out of it.

A frame that is nearly the one before it, or nearly black, isn't kept.
"""
import base64
import glob
import json
import os
import sys

import numpy as np
import onnxruntime as ort

AT = os.environ.get("SEEN_MODELS", "/opt/seen")
SIDE, KEPT, ALIKE, MEANS_IT, MEANS_MOST = 224, 10, 0.965, 0.93, 6
MEAN, STD = np.array([0.48145466, 0.4578275, 0.40821073], np.float32), np.array([0.26862954, 0.26130258, 0.27577711], np.float32)
BANK = """
a person talking to the camera|a man sitting at a desk|a woman smiling|a man standing in a room|a group of people talking|an empty room|a close-up of
a face|a person from behind|two people sitting together|a crowd of people|a child playing|a baby|a teacher in front of a class|a doctor with a
patient|a man in a suit|a woman in a dress|a person wearing a hat|a person wearing glasses|a person wearing headphones|a man with a beard|a
microphone|a person playing a video game|a video game|a computer screen|a phone screen|a laptop on a table|a television|a keyboard|a chart with
numbers|a map|a page of text|a title card|a newspaper|a handwritten letter|a book|a photograph on a wall|a cartoon|a drawing|a logo|a black screen|a
white wall|a blurry picture|a kitchen|a living room|a bedroom|a bathroom|an office|a classroom|a hallway|a staircase|a shop|a restaurant|a factory|a
warehouse|a hospital|a church|a stage|a courtroom|a parliament|a street with cars|a car|a truck|a bus|a train|an airplane|a boat|a bicycle|a
motorcycle|a road|a bridge|a house|a tall building|a city at night|a farm|a field|a garden|a forest|a tree|flowers|a river|a lake|the sea|a beach|a
mountain|snow|rain|a cloudy sky|a sunset|the moon|stars|a fire|smoke|an explosion|a dog|a cat|a bird|a horse|a cow|a fish|an insect|an elephant|a
plate of food|a pizza|a hamburger|a cup of coffee|a bottle|a glass of water|a cake|fruit|vegetables|meat|money|coins|a credit card|a box|a bag|a
clock|a door|a window|a chair|a table|a bed|a sofa|a lamp|a mirror|a shelf|a machine|tools|a wheel|a flag|a sign|a gun|a knife|a ball|a toy|a guitar|a
piano|a person singing|people dancing|a person running|a person walking|a person sleeping|a person eating|a person drinking|a person reading|a person
writing|a person typing|a person cooking|a person driving|a person on the phone|a person laughing|a person crying|an angry person|a surprised person|a
sad person|a tired person|a person yelling|a person pointing|a person waving|a person clapping|a person with their hands up|a person covering their
face|a person scratching their head|a person looking down|a person looking away|a person holding something up|a person holding paper|a
handshake|people hugging|people arguing|people eating together|people working|soldiers|a police officer|a football game|a swimming pool|a snowy
street|a rocket|a robot|a statue|a painting|hands|feet|an eye|a mouth|hair|a shirt|shoes
""".replace("\n", " ").strip().split("|")


def net(name):
    o = ort.SessionOptions()
    o.intra_op_num_threads = int(os.environ.get("SEEN_THREADS", "4"))
    return ort.InferenceSession(f"{AT}/{name}.onnx", o, providers=["CPUExecutionProvider"])


def unit(x):
    return x / np.maximum(1e-9, np.linalg.norm(x, axis=-1, keepdims=True))


def said(words):
    """Each as the model hears it. "A photo of" is how what it learned from was written."""
    from tokenizers import Tokenizer

    t, m = Tokenizer.from_file(f"{AT}/tokenizer.json"), net("text")
    return unit(np.stack([m.run(["text_embeds"], {"input_ids": np.array([t.encode("a photo of " + w.strip()).ids[:77]], np.int64)})[0][0] for w in words]))


def bank():
    """The list, worked out once a machine."""
    f = f"/tmp/seen-bank-{len(BANK)}.npy"
    try:
        return np.load(f)
    except Exception:
        b = said(BANK)
        np.save(f + ".tmp.npy", b)
        os.replace(f + ".tmp.npy", f)
        return b


def small(v):
    """A byte each, by its square root: one or two of the 512 are twenty times the rest, and a plain scale would round those away."""
    return base64.b64encode(np.round(np.sign(v) * np.sqrt(np.abs(v) / max(1e-9, np.abs(v).max())) * 127).astype(np.int8).tobytes()).decode()


def frames(d):
    m, b, out = net("vision"), bank(), []
    for f in sorted(glob.glob(f"{d}/*.rgb"), key=lambda p: int(os.path.basename(p)[:-4])):
        x = np.fromfile(f, np.uint8)
        x = x[: len(x) // (SIDE * SIDE * 3) * SIDE * SIDE * 3].reshape(-1, SIDE, SIDE, 3)
        keep, was = [], None
        for k in range(0, len(x), 16):
            some = x[k : k + 16]
            e = unit(m.run(["image_embeds"], {"pixel_values": ((some.astype(np.float32) / 255 - MEAN) / STD).transpose(0, 3, 1, 2)})[0])
            for i, v in enumerate(e):
                if some[i].mean() < 12 and some[i].std() < 12:
                    continue
                if was is not None and float(was @ v) > ALIKE:
                    continue
                was = v
                s = b @ v
                top = np.argsort(-s)[:KEPT]
                keep.append({"n": k + i, "v": small(v), "b": base64.b64encode(top.astype(np.uint8).tobytes() + np.clip(np.round(s[top] * 10000), 0, 65535).astype("<u2").tobytes()).decode()})
        out.append(keep)
    return {"ok": True, "files": out}


def words(ask):
    b, out = bank(), []
    for v in said(ask):
        s = b @ v
        out.append({"v": small(v), "same": [int(i) for i in np.argsort(-s)[:MEANS_MOST] if s[i] > MEANS_IT]})
    return {"ok": True, "words": out}


if __name__ == "__main__":
    try:
        r = frames(sys.argv[2]) if sys.argv[1] == "frames" else words(json.load(sys.stdin))
    except Exception as e:
        r = {"ok": False, "error": str(e)[:200]}
    print(json.dumps(r, separators=(",", ":")))
