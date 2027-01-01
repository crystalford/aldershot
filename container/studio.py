"""A voice as a studio would have heard it (decision 247; the owner, 1 Jan 2027:
"like, a studio sound... sort of like, create its own version of Descript studio
sound, and it actually produced a great result").

The same thing, from the same hands, as his other app has: Canopticon's
montage/studio.py and the voice half of its montage/sound.py, which he heard
beside two others and chose.

TWO STEPS. Sidon (Nakata and Saito, MIT licence) listens to a recording and says
it again clean: no room, no clicks, no hiss, no thin digital edge. It makes the
sound afresh, so what it made is held against what was recorded before it is
used: the loud and the quiet have to fall where they fell, or it is refused and
the recording itself is used. Then the room between the words is turned down,
the tone is brought a little way towards a full voice, the quiet words are
brought up to the rest, and all of it is set at one loudness, so a line read near
the microphone and one read far from it sit together.

NOTHING MOVES IN TIME: the file is as long as the recording, and every word is
where it was.

python3 studio.py IN.wav OUT.wav  one recording, mono at 48 kHz, same length out
"""
import os
import subprocess
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import fftconvolve, firwin2, lfilter, resample_poly

SR = 48000
HOME = os.environ.get("STUDIO_HOME", "/opt/studio")
# It answers this much late, in samples: put back so his lips match.
LATE = 384
# At most this long at once, parted where he is quietest.
LONG = 26
# How alike the loud and the quiet must be. A clean reading gives 0.97; the same one made thin, far away and noisy, 0.85.
ALIKE = 0.7


def parts(x):
    """Where to part a long recording: the quietest moment in its last ten seconds."""
    at, out = 0, []
    while len(x) - at > LONG * SR:
        lo = at + (LONG - 10) * SR
        hop = SR // 20
        e = [float((x[i : i + hop] ** 2).mean()) for i in range(lo, at + LONG * SR - hop, hop)]
        cut = lo + int(np.argmin(e)) * hop + hop // 2
        out.append((at, cut))
        at = cut
    return out + [(at, len(x))]


def shape(x):
    """How loud it is every 20 ms, in dB, nothing below the room."""
    hop = SR // 50
    n = len(x) // hop
    e = 10 * np.log10((x[: n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12)
    return np.maximum(e, e.max() - 45)


def alike(a, b):
    a, b = shape(a), shape(b)
    a, b = a - a.mean(), b - b.mean()
    return float((a @ b) / (np.sqrt((a @ a) * (b @ b)) + 1e-9))


def studio(x):
    import torch
    from transformers import SeamlessM4TFeatureExtractor

    hear = SeamlessM4TFeatureExtractor(
        feature_size=80, num_mel_bins=80, sampling_rate=16000, stride=2, padding_value=1.0
    )
    fe = torch.jit.load(os.path.join(HOME, "feature_extractor_cpu.pt"), map_location="cpu")
    de = torch.jit.load(os.path.join(HOME, "decoder_cpu.pt"), map_location="cpu")
    top = np.abs(x).max()
    if top < 1e-4:
        return x
    out = np.zeros(len(x))
    for a, b in parts(x):
        y = resample_poly(0.9 * x[a:b] / top, 1, 3).astype(np.float32)
        y = np.pad(y, (160, 24160))
        with torch.inference_mode():
            f = hear(y, sampling_rate=16000, return_tensors="pt")["input_features"]
            h = fe(f)
            h = h["last_hidden_state"] if isinstance(h, dict) else h
            z = de(h.transpose(1, 2)).view(-1).numpy()
        z = z[LATE : LATE + b - a]
        out[a : a + len(z)] = z
    return out * top / 0.9

# How loud a voice is set. Clips are 2 dB under it (src/film-studio.ts, VOICE_LUFS).
VOICE_LUFS = float(os.environ.get("STUDIO_LUFS", "-17.5"))
# Where the sound of a full voice sits, by band.
BANDS = [(80, 160), (160, 300), (300, 600), (600, 1200), (1200, 2500), (2500, 5000), (5000, 9000)]
FULL_VOICE = np.array([-9.6, -3.9, -5.2, -12.6, -12.8, -14.9, -13.6])
WARM = (
    "highpass=f=65,equalizer=f=140:t=q:w=0.9:g=2,equalizer=f=350:t=q:w=1:g=-1.5,"
    "equalizer=f=4200:t=q:w=0.9:g=1.5,highshelf=f=9500:g=2,deesser=i=0.25:f=0.3"
)
HELD = "acompressor=threshold=-20dB:ratio=2:attack=15:release=180:knee=8:makeup=1"


def blocks(x):
    """Loudness of each 0.4 s, every 0.1 s, as an ear weighs it."""
    y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x)
    y = lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], y)
    n, hop = int(0.4 * SR), int(0.1 * SR)
    if len(y) < n:
        y = np.pad(y, (0, n - len(y)))
    c = np.concatenate([[0], np.cumsum(y**2)])
    at = np.arange(0, len(y) - n + 1, hop)
    return -0.691 + 10 * np.log10((c[at + n] - c[at]) / n + 1e-12)


def lufs(x):
    """How loud somebody is while they talk: the gaps do not count."""
    b = blocks(x)
    b = b[b > -65]
    if not len(b):
        return None
    mean = lambda v: 10 * np.log10(np.mean(10 ** (v / 10)))
    b = b[b > mean(b) - 10]
    return float(mean(b))


def toned(x, like=FULL_VOICE, part=0.5, most=3):
    """A microphone brought part of the way towards how a full voice sounds."""
    n = int(0.1 * SR)
    f = x[: len(x) // n * n].reshape(-1, n)
    if len(f) < 4:
        return x
    e = np.sqrt((f**2).mean(1))
    f = f[e > e.max() * 0.08]
    p = (np.abs(np.fft.rfft(f * np.hanning(n))) ** 2).mean(0)
    fr = np.fft.rfftfreq(n, 1 / SR)
    have = np.array([p[(fr >= a) & (fr < b)].sum() for a, b in BANDS]) + 1e-15
    want = like - 10 * np.log10(have / have.sum())
    want = np.clip(part * (want - want.mean()), -most, most)
    # An s is not turned up with the words.
    want[-1] = min(want[-1], 2)
    mid = [np.sqrt(a * b) for a, b in BANDS]
    grid = np.linspace(0, SR / 2, 1025)
    g = np.interp(np.log(np.maximum(grid, 20)), np.log(mid), want)
    h = firwin2(2047, grid, 10 ** (g / 20), fs=SR)
    return fftconvolve(x, h)[1023 : 1023 + len(x)]


def ridden(x, most, part=1.0):
    """The quiet words of a line brought up to the rest of it, as a hand on the
    fader would, and the loud ones down. Breaths and the room are left."""
    now = lufs(x)
    if now is None or len(x) < SR:
        return x
    b = blocks(x)
    at = (np.arange(len(b)) * 0.1 + 0.2) * SR
    said = b > now - 16
    if said.sum() < 3:
        return x
    g = np.interp(np.arange(len(b)), np.flatnonzero(said), np.clip(part * (now - b[said]), -most, most))
    g = np.convolve(np.pad(g, 3, "edge"), np.hanning(7) / np.hanning(7).sum(), "same")[3:-3]
    return x * 10 ** (np.interp(np.arange(len(x)), at, g) / 20)


def set_at(x, target):
    now = lufs(x)
    if now is None:
        return x
    x = x * 10 ** (min(30, target - now) / 20)
    # Nothing past here: a shout is rounded off before it is cut.
    top = 0.75
    over = np.abs(x) > top * 0.7
    y = x.copy()
    y[over] = np.sign(x[over]) * (top * 0.7 + top * 0.3 * np.tanh((np.abs(x[over]) - top * 0.7) / (top * 0.3)))
    return y


def through(x, af):
    """A sound through ffmpeg's filters, as long as it was."""
    got = subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-af", af]
        + ["-f", "f32le", "-"],
        input=x.astype(np.float32).tobytes(),
        capture_output=True,
    ).stdout
    y = np.frombuffer(got, np.float32).copy()
    return y[: len(x)] if len(y) >= len(x) else x


def hushed(x, by=16.0):
    """Between his words, turned down: the room, and the click of the button he
    started and stopped with. What is loud for less than a word is not one."""
    hop = int(0.01 * SR)
    n = len(x) // hop
    if n < 30:
        return x
    y = lfilter([1, -1], [1, -0.97], x)
    e = 10 * np.log10((y[: n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12)
    e = np.convolve(np.pad(e, 2, "edge"), np.ones(5) / 5, "valid")
    on = e > np.percentile(e, 95) - 32
    edge = np.flatnonzero(np.diff(np.concatenate([[0], on.astype(int), [0]])))
    keep = np.zeros(n, bool)
    runs = list(zip(edge[::2], edge[1::2]))
    for a, b in runs:
        # A short sound close to a word is the end or the start of it.
        near = any(d - c >= 12 and c - 20 < b and a < d + 20 for c, d in runs)
        if b - a >= 12 or near:
            keep[max(0, a - 8) : b + 16] = True
    if not keep.any():
        return x
    g = np.where(keep, 0.0, -by)
    k = np.hanning(13)[1:-1]
    g = np.convolve(np.pad(g, 5, "edge"), k / k.sum(), "valid")
    return x * 10 ** (np.interp(np.arange(len(x)), (np.arange(n) + 0.5) * hop, g) / 20)


def voice(x):
    """A line, clean, warm and even, and otherwise as it was said."""
    now = lufs(x)
    if now is None:
        return x
    x = hushed(x) * 10 ** ((-20 - now) / 20)
    x = through(toned(x), WARM)
    return set_at(through(ridden(x, 4, 0.6), HELD), VOICE_LUFS)


def main():
    sr, x = wavfile.read(sys.argv[1])
    if sr != SR or x.ndim != 1:
        sys.exit("mono at 48 kHz, please")
    x = x / 32768.0
    y = studio(x)
    like = alike(x, y)
    if not like >= ALIKE:
        sys.exit(f"it does not follow what was said ({like:.2f})")
    y = voice(y)
    if len(y) != len(x) or not np.isfinite(y).all():
        sys.exit("it came out another length")
    wavfile.write(sys.argv[2], SR, (np.clip(y, -1, 1) * 32767).astype(np.int16))
    now = lufs(y)
    print(f"{like:.3f} {-99 if now is None else now:.2f}")


if __name__ == "__main__":
    main()
