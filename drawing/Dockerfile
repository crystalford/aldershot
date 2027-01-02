# What draws code written for a video (decision 274, src/film-pieces.ts): a
# browser, ffmpeg and nothing else. No key, no address and nobody's work is on
# it, the browser runs as a user that owns nothing, and it can reach nothing
# (browser.mjs). Its own folder, so a change here rebuilds no other image.
#
# Pinned to the same base as container/Dockerfile.
FROM debian:bookworm-slim@sha256:8fc23199a66929a35c183c2592c022cd5a99f07fd512fc0e1b9cee4b7329fe2c
RUN apt-get update && apt-get install -y --no-install-recommends \
  chromium ffmpeg nodejs ca-certificates curl fontconfig fonts-noto-core fonts-noto-color-emoji \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --uid 1001 --no-create-home --shell /usr/sbin/nologin draws
WORKDIR /app
# three.js, for a room in 3D. MIT, pinned and checked by hash.
RUN mkdir -p three \
  && curl -fsSL --retry 5 --retry-all-errors --retry-delay 3 -o /tmp/t.tgz https://registry.npmjs.org/three/-/three-0.188.0.tgz \
  && echo "19a8af9aa8006a772177925cc37a95d8163a1f05a3909b180c8b86ecc1c534089516aac9263814b5947ec1f08d3487e859bee9146708e67cb0cdf7b2bc26a662  /tmp/t.tgz" | sha512sum -c - \
  && tar -xzf /tmp/t.tgz -C three --strip-components=2 package/build/three.module.js package/build/three.core.js \
  && rm /tmp/t.tgz
COPY browser.mjs page.js draw.mjs ./
EXPOSE 8080
ENV CHROME=/usr/bin/chromium DRAW_UID=1001
# The build fails if it can't draw: one frame, with a word, in 3D.
RUN node -e "import('/app/draw.mjs').then(async ({draw})=>{const r=await draw({film:{dur:1,words:[]},at:[0.5],code:'export function draw(t,f){ f.el(\"It draws\",\"font:200px sans-serif;color:#fff\"); new THREE.WebGLRenderer({canvas:f.canvas()}).render(new THREE.Scene(),new THREE.PerspectiveCamera()) }'});if(!r.sheet)throw new Error(JSON.stringify(r));console.log('it draws',r.says);process.exit(0)}).catch((e)=>{console.error(e);process.exit(1)})"
CMD ["node", "draw.mjs"]
