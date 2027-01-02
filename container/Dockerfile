# Aldershot render container — ffmpeg cutter for the Transcript Editor export,
# plus audio extraction (transcription), audio enhancement ("Enhance audio")
# forced alignment (container/align.py) and reading how deep a generated
# still is (container/depth.py).
# Wired to a Cloudflare Container binding; the Worker hands it {url} and reads
# the result back into R2.
# TWO IMAGES OUT OF ONE FILE (decision 243).
#
# Lining words up with a voice needs torch and a 1.26 GB model. Nothing else
# here does, and every machine had them: a machine that has never run this
# image has to fetch all of it before its first answer, which was over a
# minute on 1 Jan 2027 for five of the nine machines a video asked for. So
# the one that makes videos, reads light, finds faces and cuts out people is
# built without them (ON=base), and the one that aligns has everything.
#
#   docker build --build-arg ON=base container/     what makes videos
#   docker build container/                         what aligns: all of it
ARG ON=aligns
# Pinned, because everything under it is built again when it moves: a few
# gigabytes sent again, for a deploy that changed nothing here
# (scripts/deploy-image.mjs). Moved by hand, which is also when apt's packages
# are brought up to date. This one is from 1 Jan 2027.
FROM debian:bookworm-slim@sha256:8fc23199a66929a35c183c2592c022cd5a99f07fd512fc0e1b9cee4b7329fe2c AS base
RUN apt-get update && apt-get install -y --no-install-recommends \
  ffmpeg nodejs ca-certificates curl python3 python3-venv libsndfile1 \
  librsvg2-bin fontconfig tesseract-ocr tesseract-ocr-eng \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# Python, for what reads pictures and sound. PIP IS UPGRADED FIRST: bookworm's
# venv bundles 23.0.1, which builds from source what a newer one has a wheel for.
RUN python3 -m venv /opt/venv \
  && /opt/venv/bin/pip install --no-cache-dir --upgrade pip \
  && /opt/venv/bin/pip install --no-cache-dir numpy soundfile
# ── How deep a generated still is ─────────────────────────────
#
# container/depth.py reads which parts of a generated still are near and
# which are far, so code can move it with parallax and pull its focus
# (decision 47). Depth Anything V2, THE SMALL ONE: it is Apache-2.0, and the
# base and large ones are CC-BY-NC, which a paid product cannot ship.
#
# ONNX, not torch: onnxruntime is a 15 MB wheel next to the torch already
# here, and the model is one 99 MB file with no Python package that has to
# agree with it. Pillow reads the picture, whatever a picture maker sent.
#
# PINNED TO A REVISION AND CHECKED. A model fetched by name is whatever that
# name points at on the day the image is built; this is one file, at one
# commit, and the build fails if its bytes are not the ones that were tried.
RUN /opt/venv/bin/pip install --no-cache-dir onnxruntime pillow \
  && mkdir -p /opt/depth \
  && curl -fsSL --retry 5 --retry-all-errors --retry-delay 3 -o /opt/depth/model.onnx \
     https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model.onnx \
  && echo "afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c  /opt/depth/model.onnx" | sha256sum -c -
# ── Where the faces are, for a short that follows the speaker ─
#
# container/faces.py finds faces in a few frames a second so a vertical short
# of a wide recording can keep the speaker in it (container/follow.mjs).
# Ultra-Light-Fast-Generic-Face-Detector-1MB, RFB-320: MIT, 1.2 MB, ONNX, run
# by the onnxruntime already here. Pinned to one commit and checked by hash,
# as the depth model is.
RUN mkdir -p /opt/faces \
  && curl -fsSL --retry 5 --retry-all-errors --retry-delay 3 -o /opt/faces/rfb320.onnx \
     https://raw.githubusercontent.com/Linzaer/Ultra-Light-Fast-Generic-Face-Detector-1MB/dffdddda9794a50607cba8f318507a28c1c27cab/models/onnx/version-RFB-320.onnx \
  && echo "34cd7e60aeff28744c657de7a3dc64e872d506741de66987f3426f2b79f88017  /opt/faces/rfb320.onnx" | sha256sum -c -
# ── Where the eyes are, for Face Lock ─
#
# container/facemap.py reads the 478 points of a face with MediaPipe's model,
# kept here as ONNX (models/README.md says how it was made and whose it is) so
# the onnxruntime above runs it. OpenCV cuts and turns the square it reads:
# the headless build, which has no windows in it. The build fails if the model
# doesn't load.
RUN /opt/venv/bin/pip install --no-cache-dir opencv-python-headless
# ── Whoever is in a clip, cut out of it ─
#
# container/cutout.py says how much of each pixel is a person, for words to
# stand behind them (src/film-cutout.ts). U2-Net trained on people (Qin and
# others), Apache 2.0, ONNX, run by the onnxruntime already here. MODNet, a
# seventh of the size, left holes in dark clothes and hair. Pinned to one
# revision and checked by hash, as the others are.
RUN mkdir -p /opt/cutout \
  && curl -fsSL --retry 5 --retry-all-errors --retry-delay 3 -o /opt/cutout/u2net-human.onnx \
     https://huggingface.co/tomjackson2023/rembg/resolve/cd3a3d6767a7859efea31ef0f2f373582cf06d82/u2net_human_seg.onnx \
  && echo "01eb6a29a5c4d8edb30b56adad9bb3a2a0535338e480724a213e0acfd2d1c73c  /opt/cutout/u2net-human.onnx" | sha256sum -c -
# ── Which clips are the same place ────────────────────────────
#
# container/place.py says what a picture looks like, in numbers that can be
# compared (src/film-place.ts). DINOv2 small (Meta), Apache 2.0, ONNX, run by
# the onnxruntime already here. Pinned to one revision and checked by hash.
RUN mkdir -p /opt/place \
  && curl -fsSL --retry 5 --retry-all-errors --retry-delay 3 -o /opt/place/dinov2-small.onnx \
     https://huggingface.co/Xenova/dinov2-small/resolve/c2bb04a51fab207c420665f1946016107bffc701/onnx/model_quantized.onnx \
  && echo "3afdc8bc63b50558d6e5770f5b799bb82455c2311183a2de43803f343a29d917  /opt/place/dinov2-small.onnx" | sha256sum -c -
# ── How somebody is sitting or standing ───────────────────────
#
# container/pose.py finds where somebody's head, arms and hands are, for a cut
# from one person to another in the same pose (src/film-same-pose.ts). MoveNet
# Thunder (Google), Apache 2.0, ONNX, run by the onnxruntime already here.
# Pinned to one revision and checked by hash.
RUN mkdir -p /opt/pose \
  && curl -fsSL --retry 5 --retry-all-errors --retry-delay 3 -o /opt/pose/movenet-thunder.onnx \
     https://huggingface.co/Xenova/movenet-singlepose-thunder/resolve/38296077a99667cdad67af5096ce7eeb9b327453/onnx/model.onnx \
  && echo "3dca9f6e5f8a64dc9935a5be06fd8bf81bf01e696c9c05c6f2a650e0a401b763  /opt/pose/movenet-thunder.onnx" | sha256sum -c -
# ── What a picture shows ──────────────────────────────────────
#
# container/seen.py matches what somebody asks to see ("him laughing") with
# the frames of their footage (src/seen.ts). CLIP ViT-B/32 (OpenAI), MIT, ONNX,
# run by the onnxruntime already here. Pinned to one revision and checked by hash.
RUN mkdir -p /opt/seen \
  && /opt/venv/bin/pip install --no-cache-dir --no-deps tokenizers==0.22.1 \
  && curl -fsSL --retry 5 --retry-all-errors --retry-delay 3 -o /opt/seen/vision.onnx \
     https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/onnx/vision_model_quantized.onnx \
  && echo "583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299  /opt/seen/vision.onnx" | sha256sum -c - \
  && curl -fsSL --retry 5 --retry-all-errors --retry-delay 3 -o /opt/seen/text.onnx \
     https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/onnx/text_model_quantized.onnx \
  && echo "73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a  /opt/seen/text.onnx" | sha256sum -c - \
  && curl -fsSL --retry 5 --retry-all-errors --retry-delay 3 -o /opt/seen/tokenizer.json \
     https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/tokenizer.json \
  && echo "f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd  /opt/seen/tokenizer.json" | sha256sum -c -
# RNNoise model for the arnndn denoise filter (enhance-audio) — a general-
# purpose model, not fine-tuned per-user; bundled at build time so no network
# fetch happens per request. See https://github.com/richardpl/arnndn-models.
RUN curl -fsSL --retry 5 --retry-all-errors --retry-delay 3 -o std.rnnn https://raw.githubusercontent.com/richardpl/arnndn-models/master/std.rnnn
# ── The generated picture ─────────────────────────────────────
#
# "Graphics are code, never pixels" (invariant 8), so a generated picture
# arrives as SVG and rsvg-convert turns it into a frame. librsvg is two
# megabytes against Chromium's three hundred, and what actually decides
# whether the render matches what the person approved is not the engine — it
# is the FONTS.
#
# THE SAME TYPEFACES THE BROWSER USED, FROM THE SAME FILES. src/ui/fonts holds
# the woff2 the app serves, so the render sets its type in byte-identical
# faces rather than in whatever fontconfig falls back to. Doc 08 calls the
# generated still "the approval checkpoint": a picture approved in Instrument
# Sans and rendered in DejaVu Sans is not the picture that was approved.
#
# Measured before it was written: neither named face is in this image, and
# with a fallback the quote card's widest line reached 1739px of a 1920 frame
# — inside it, and outside the margin the rest of the picture keeps.
# scripts/check-graphics.cjs rasterises across five fonts and fails on any
# overflow.
#
# woff2 is a web container that fontconfig cannot read, so each face is
# decompressed to TTF at build time with fonttools — into the venv already
# here for the aligner, so this adds a wheel rather than a runtime.
COPY fonts/ /tmp/fonts/
RUN /opt/venv/bin/pip install --no-cache-dir fonttools brotli \
  && mkdir -p /usr/local/share/fonts/aldershot \
  && /opt/venv/bin/python -c "import glob,os;from fontTools.ttLib import TTFont;[(lambda f: (setattr(f,'flavor',None), f.save('/usr/local/share/fonts/aldershot/'+os.path.basename(s).replace('.woff2','.ttf'))))(TTFont(s)) for s in glob.glob('/tmp/fonts/*.woff2')]" \
  && fc-cache -f \
  && rm -rf /tmp/fonts \
  && fc-list | grep -qi "Instrument Sans" \
  && fc-list | grep -qi "IBM Plex Mono"

# ── A section told as one scene ───────────────────────────────
#
# src/scene.ts draws on a canvas, in the page and here. @napi-rs/canvas is
# that canvas: Skia, MIT, one 35 MB binary, against three hundred for a
# browser. Two files, pinned and checked by hash as the models are; there is
# no npm in this image and nothing else here needs one.
RUN mkdir -p /app/node_modules/@napi-rs/canvas /app/node_modules/@napi-rs/canvas-linux-x64-gnu \
  && curl -fsSL --retry 5 --retry-all-errors --retry-delay 3 -o /tmp/c.tgz https://registry.npmjs.org/@napi-rs/canvas/-/canvas-1.2.1.tgz \
  && curl -fsSL --retry 5 --retry-all-errors --retry-delay 3 -o /tmp/b.tgz https://registry.npmjs.org/@napi-rs/canvas-linux-x64-gnu/-/canvas-linux-x64-gnu-1.2.1.tgz \
  && echo "75314960a8b8784f58afd1652e2ee137f43ed795559a99c0d47aca913cc642e5a2570e4c5812f6ade2d701a5d4304366ccac6d96a602b42a75348790ab1fae10  /tmp/c.tgz" | sha512sum -c - \
  && echo "d7fef2f18c79f3d3dc404f17baf73464b47012c8c0d45a277d5f995944b8b3ea7023a01ae62f951d4840bfea51d7af7603e9888ee687e45a47f3df8214ad0d9e  /tmp/b.tgz" | sha512sum -c - \
  && tar -xzf /tmp/c.tgz -C /app/node_modules/@napi-rs/canvas --strip-components=1 \
  && tar -xzf /tmp/b.tgz -C /app/node_modules/@napi-rs/canvas-linux-x64-gnu --strip-components=1 \
  && rm /tmp/c.tgz /tmp/b.tgz \
  && node -e "const {createCanvas}=require('@napi-rs/canvas');const c=createCanvas(8,8);c.getContext('2d').fillRect(0,0,8,8);if(c.getContext('2d').getImageData(4,4,1,1).data[3]!==255)process.exit(1)"

FROM base AS aligns
# Forced alignment (decision 43). Three layers, each cached separately,
# because the model is 1.26 GB and nothing about editing it should push it
# again: the wheels change when torch does, the model when the bundle does,
# and align.py whenever we like.
#
# The CPU index, explicitly: the default wheel carries CUDA and is several
# gigabytes of driver this machine has no card for.
#
# PIP IS UPGRADED FIRST, AND THAT LINE IS LOAD-BEARING. bookworm's venv
# bundles pip 23.0.1, which resolves one of torch's dependencies to a SOURCE
# distribution and then needs flit_core to build it — and `--index-url` means
# the pytorch index is the only index there is, so:
#
#   Looking in indexes: https://download.pytorch.org/whl/cpu
#   ERROR: Could not find a version that satisfies the requirement
#          flit_core<4,>=3.11 (from versions: none)
#
# Four seconds into the build, the first time this image was ever built (CI
# run #15). A newer pip takes the wheel and never asks for a build backend.
#
# `--extra-index-url` would also fix the resolution and is the WRONG fix: it
# puts PyPI back in the running for torch itself, which is the multi-gigabyte
# CUDA build this line exists to avoid.
RUN /opt/venv/bin/pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu \
     'torch==2.8.*' 'torchaudio==2.8.*'
# torch is held at 2.8: what the studio's model (below) is kept as can't be
# opened by 2.16, which no longer reads TorchScript (found 1 Jan 2027).
#
# The model, at build time. A container that fetched it on first use would
# make one unlucky upload wait ten minutes and would need the network at
# request time to align anything at all.
ENV TORCH_HOME=/opt/torch
RUN /opt/venv/bin/python -c "import torchaudio; torchaudio.pipelines.MMS_FA.get_model()"

# ── A voice as a studio would have heard it ───────────────────
#
# container/studio.py (decision 247). Sidon, MIT licence: two files, 1 GB, at
# one revision and checked by hash, and tried once, so a library that has moved
# on stops the build and not somebody's recording.
RUN /opt/venv/bin/pip install --no-cache-dir 'transformers==5.27.*' scipy
RUN mkdir -p /opt/studio \
  && curl -fsSL --retry 8 --retry-all-errors --retry-delay 20 -o /opt/studio/feature_extractor_cpu.pt \
     https://huggingface.co/sarulab-speech/sidon-v0.1/resolve/b3b02d8bbd55fdbc410e6e46e76ef95ace4fbf52/feature_extractor_cpu.pt \
  && curl -fsSL --retry 8 --retry-all-errors --retry-delay 20 -o /opt/studio/decoder_cpu.pt \
     https://huggingface.co/sarulab-speech/sidon-v0.1/resolve/b3b02d8bbd55fdbc410e6e46e76ef95ace4fbf52/decoder_cpu.pt \
  && echo "fd9abc906a9048b3c047bd3d246a25f6485d09c2d6bb85e098f527f844efc019  /opt/studio/feature_extractor_cpu.pt" | sha256sum -c - \
  && echo "34dcc80fab75bd1336369ba5b2063f6da475887aa824db94b495c4059c5fdea4  /opt/studio/decoder_cpu.pt" | sha256sum -c - \
  && /opt/venv/bin/python -c "import torch, scipy.signal; from transformers import SeamlessM4TFeatureExtractor; [torch.jit.load('/opt/studio/' + n, map_location='cpu') for n in ('decoder_cpu.pt', 'feature_extractor_cpu.pt')]"

# ── What runs on it, the same on both ─────────────────────────
FROM ${ON} AS app
COPY align.py .
COPY depth.py .
COPY faces.py .
COPY align.mjs .
COPY sound.mjs .
COPY tempo.mjs .
COPY shots.mjs .
COPY voice.mjs .
COPY studio.mjs .
COPY studio.py .
COPY captions.mjs .
COPY levels.mjs .
COPY sum.mjs .
COPY even.mjs .
COPY clock.mjs .
COPY heard.mjs .
COPY follow.mjs .
COPY tall.mjs .
COPY hold.mjs .
# Where things happened on a recording of a screen, for the zoom.
COPY moves.mjs .
COPY trim.mjs .
COPY mix.mjs .
COPY music.mjs .
COPY pieces.mjs .
COPY watch.mjs .
COPY names.mjs .
COPY parts.mjs .
COPY leave.mjs .
COPY facemap.py .
COPY frame.py .
COPY frame.mjs .
COPY page.mjs .
COPY crosses.py .
COPY pointmap.py .
COPY cutout.py .
COPY place.py .
COPY pose.py .
COPY rant.py .
COPY seen.py .
COPY models/ models/
RUN /opt/venv/bin/python -c "import cutout, facemap, place, pointmap; facemap.detector(); facemap.Marks(); cutout.net(); place.net()"
COPY soft.mjs .
COPY slow.mjs .
COPY render.mjs .
EXPOSE 8080
# The programs that do the work, each behind steady.sh under its own name, so an
# ask to stop reaches only render.mjs, which waits for them (leave.mjs).
COPY steady.sh /opt/steady/steady.sh
RUN chmod +x /opt/steady/steady.sh \
  && for b in ffmpeg ffprobe rsvg-convert python; do ln -s steady.sh /opt/steady/$b; done \
  && /opt/steady/ffmpeg -version > /dev/null && /opt/steady/ffprobe -version > /dev/null && /opt/steady/rsvg-convert --version > /dev/null && /opt/steady/python -c "import numpy"
ENV PATH="/opt/steady:${PATH}" ALIGN_PYTHON=/opt/steady/python STUDIO_PYTHON=/opt/steady/python DEPTH_PYTHON=/opt/steady/python FACES_PYTHON=/opt/steady/python
CMD ["node", "render.mjs"]
