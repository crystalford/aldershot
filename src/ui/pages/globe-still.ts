/**
 * A GLOBE, STILL, ON A PAGE — the shot's page and the walk-through show a
 * generated shot's picture; when the picture is the surface of a globe they
 * show the globe, half way through its turn, drawn by the same engine the
 * player and the render draw it with (src/globe.ts). The picture is read
 * from the media route like any generated picture's.
 */
import { esc } from "../shell.ts";
import { GLOBE_PAGE, globeEngine } from "../../globe.ts";

/** The canvas a globe is drawn into, filling its frame. `src` is the picture that is its surface. */
export const globeCanvas = (src: string, cls: string): string =>
  `<canvas class="${esc(cls)}" data-globe="${esc(src)}" width="${GLOBE_PAGE.w}" height="${GLOBE_PAGE.h}" style="position:absolute;inset:0;width:100%;height:100%"></canvas>`;

/** The script that draws every such canvas on the page, once its picture has loaded. One per page. Nothing interpolated but the engine's own source. */
export const globeStillScript = (): string => `<script>
(function () {
  var __name = function (f) { return f; };
  var G = (${globeEngine.toString()})();
  document.querySelectorAll("canvas[data-globe]").forEach(function (c) {
    var img = new Image();
    img.onload = function () {
      try {
        var t = document.createElement("canvas");
        t.width = img.naturalWidth; t.height = img.naturalHeight;
        var x = t.getContext("2d");
        x.drawImage(img, 0, 0);
        var tex = { w: t.width, h: t.height, data: x.getImageData(0, 0, t.width, t.height).data };
        var o = c.getContext("2d"), im = o.createImageData(c.width, c.height);
        /* Half way through its turn: the middle of the picture facing the camera. */
        G.frame(tex, c.width, c.height, 0.5, 1, im.data);
        o.putImageData(im, 0, 0);
      } catch (e) { console.error("the globe couldn't be drawn", e); }
    };
    img.src = c.getAttribute("data-globe");
  });
})();
</script>`;
