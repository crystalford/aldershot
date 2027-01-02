/**
 * HOW THE FILM'S PAGE IS LAID OUT (src/ui/pages/film-page.ts, decision 209).
 *
 * The picture is the brightest thing on it. Nothing somebody has to read is
 * under 13px. Colour is only ever a dot, a line or an underline, and says one
 * thing: blue is a voice of theirs, green any other sound, red recording,
 * lemon words on the screen. What moves is what somebody just did.
 *
 * The strip, the player's size and the shot that opens where the list is come
 * from src/ui/film-room.ts, which this goes over. No backticks inside.
 */
import { BIG_FROM } from "./film-room.ts";
import { C, HUE } from "./tokens.ts";

const P = ".film-room.film-big.fp", L = `${P}:not(.film-time)`;
export const FILM_PAGE_CSS = `
${P}{margin-top:-22px}
.fp-top{grid-area:top;display:flex;align-items:center;gap:14px;min-width:0;min-height:44px}
.fp-top h1{margin:0;min-width:0;font-size:20px;line-height:1.25;font-weight:600;letter-spacing:-0.012em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fp-long{flex:none;font-size:15px;color:${C.ink45};font-variant-numeric:tabular-nums}
.fp-top nav{flex:none;margin-left:auto;display:flex;align-items:center;gap:4px}
.fp-top nav a,.fp-top nav button{font-family:inherit;font-size:15px;font-weight:500;line-height:1.2;padding:11px 13px;border:none;border-radius:8px;background:transparent;color:${C.ink};text-decoration:none;white-space:nowrap;cursor:pointer}
.fp-top nav a:hover,.fp-top nav button:hover{background:rgba(236,236,241,0.07)}
.fp-top nav a[aria-current]{background:rgba(236,236,241,0.12);font-weight:600}
.fp-top nav .fp-export{margin-left:8px;padding:11px 19px;background:${C.ink};color:${C.canvas};font-weight:600}
.fp-top nav .fp-export:hover{background:#fff}
.fp-top nav .fp-turn{margin-left:8px;background:rgba(236,236,241,0.1);font-weight:600}
.fp-top nav .fp-turn b{display:inline-block;min-width:20px;margin-left:6px;padding:1px 6px;box-sizing:border-box;border-radius:10px;background:${C.ink};color:${C.canvas};font-size:13px;font-weight:600;text-align:center}
.fp-top nav .fp-record{display:inline-flex;align-items:center;gap:9px;margin-left:8px;padding:11px 17px;background:${C.ink};color:${C.canvas};font-weight:600}
.fp-top nav .fp-record:hover{background:#fff}
.fp-top nav [data-again]{margin-left:8px;padding:11px 15px;background:${C.raised};color:${C.ink};font-weight:600}
.fp-top nav [data-again]:hover{background:${C.active}}
.fp-top nav .fp-second{background:rgba(236,236,241,0.1);color:${C.ink}}
.fp-top nav .fp-second:hover{background:rgba(236,236,241,0.16)}
.fp-set{margin:0 0 18px;padding:16px 14px;border-radius:12px;background:${C.raised};font-size:15px;line-height:1.5}
.fp-set h2{margin:0;font-size:17px;font-weight:600;letter-spacing:-0.01em}
.fp-set p{margin:0 0 8px;color:${C.ink70}}
.fp-set ul{margin:8px 0 0;padding:0;list-style:none;color:${C.ink70}}
.fp-set li{margin-top:4px;overflow-wrap:anywhere}
.fp-set form{margin:14px 0 0;display:flex;flex-wrap:wrap;gap:8px}
.fp-set button{min-height:40px;padding:0 14px;border:0;border-radius:10px;background:${C.active};color:${C.ink};font:inherit;font-weight:600;cursor:pointer}
.fp-set [data-see-set]{background:${C.ink};color:${C.canvas}}
.fp-say{margin:0 14px 14px;font-size:15px;line-height:1.5;color:${C.ink70}}
/* How the clips are coming, in a line or two: the bar at the top has the rest. */
.fp [data-arriving]{margin:0 0 18px!important}
.fp:not(.fp-whole) .way-segs{display:none}
.fp .way-segs{overflow:hidden}
.fp-back{display:inline-block;margin:0 0 14px;padding:6px 0;font-size:15px;font-weight:500;color:${C.ink70};text-decoration:none}
.fp-back:hover{color:${C.ink}}
.fp button:focus-visible,.fp a:focus-visible{outline:2px solid ${C.ink};outline-offset:2px}


/* The blocks. */
.fb-head{display:flex;align-items:baseline;gap:12px;padding:0 14px 10px}
.fb-part+.fb-part .fb-head{padding-top:34px}
.fb-head h2{margin:0;min-width:0;font-size:24px;line-height:1.22;font-weight:600;letter-spacing:-0.02em}
.fb-head>span{flex:none;font-size:15px;color:${C.ink45}}
.fb-head>a{flex:none;margin-left:auto;padding:6px 0;font-size:15px;font-weight:500;color:${C.ink70};text-decoration:none}
.fb-head>a:hover{color:${C.ink}}
.fb{padding:13px 14px;border-radius:14px;content-visibility:auto;contain-intrinsic-size:auto 125px;transition:background-color .12s}
.fb-top{display:grid;grid-template-columns:176px minmax(0,1fr);gap:18px;align-items:start}
.fb{position:relative}
/* Its handle: there when a block is under the pointer or open, and always for a finger. */
.fb-grip{position:absolute;right:6px;top:8px;width:30px;height:36px;padding:0;border:none;border-radius:8px;background:none;display:grid;place-items:center;cursor:grab;touch-action:none;opacity:0;transition:opacity .12s}
.fb-grip i{width:10px;height:16px;background:radial-gradient(circle,${C.ink70} 1.3px,transparent 1.6px) 0 0/5px 5.34px}
.fb:hover .fb-grip,.is-open .fb-grip,.fb-grip:focus-visible{opacity:1}
.fb-grip:hover{background:rgba(236,236,241,0.1)}
.fb .fb-says{padding-right:22px}
.fb.is-held{z-index:5;background:${C.raised};box-shadow:0 18px 44px rgba(0,0,0,.5);opacity:.94;transition:none;content-visibility:visible;pointer-events:none}
.fb-dragging,.fb-dragging *{cursor:grabbing!important;user-select:none!important;-webkit-user-select:none!important}
.fb-drop{position:fixed;z-index:70;height:3px;margin-top:-1px;border-radius:2px;background:${C.ink};pointer-events:none}
.fl-held{position:fixed;left:0;top:0;z-index:71;opacity:.92;pointer-events:none;box-shadow:0 18px 44px rgba(0,0,0,.5)}
.fl-ring{position:fixed;z-index:70;box-sizing:border-box;border:3px solid ${C.ink};border-radius:8px;pointer-events:none}
.fl-ring[hidden]{display:none}
@media (hover:none){.fb-grip{opacity:1}}
.fb-play{display:block;width:100%;padding:0;border:none;border-radius:8px;background:none;cursor:pointer}
.fb-pic{position:relative;display:block;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:7px;background:#1C1C21;color:${C.ink}}
.fb-pic>svg,.fb-pic>img,.fb-pic>video,.fb-pic>canvas{display:block;position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.fb-pic>canvas[hidden]{display:none}
.fb-none{display:grid;place-items:center;padding:0 10px;box-sizing:border-box;background:none;box-shadow:inset 0 0 0 1.5px rgba(236,236,241,0.18);font-size:14px;line-height:1.35;text-align:center;color:${C.ink70}}
.fb-says{min-width:0;padding-top:1px}
.fb-words{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;width:100%;padding:0;border:none;border-radius:4px;background:none;font-family:inherit;font-size:18px;line-height:1.4;letter-spacing:-0.004em;text-align:left;color:${C.ink};overflow-wrap:anywhere;cursor:pointer}
.is-open .fb-words{display:block}
.fb-hush{color:${C.ink45}}
.fb-under{display:flex;align-items:center;gap:8px;margin-top:9px;font-size:14px;line-height:1.35;color:${C.ink45}}
.fb-dot{flex:none;display:inline-block;width:7px;height:7px;border-radius:50%;background:${C.ink32}}
.fb-dot[data-dot=voice]{background:${HUE.voice}}
.fb-dot[data-dot=sound]{background:${HUE.sound}}
.fb-dot[data-dot=rec]{background:${HUE.red}}
.fb-dot[data-dot=words]{background:${HUE.words}}
.fb.now .fb-play .fb-pic{outline:2px solid ${C.ink};outline-offset:2px}
.fb.is-open{margin:6px 0;padding:16px 14px;background:${C.raised}}
.fb-more{display:none}
.is-open .fb-more{display:block;margin-top:14px;animation:fb-in .18s cubic-bezier(.2,0,0,1)}
@keyframes fb-in{from{opacity:0;transform:translateY(-5px)}}
.fb-row{display:grid;grid-template-columns:78px minmax(0,1fr) auto;gap:14px;align-items:baseline;padding:8px 0;font-size:15px;line-height:1.45}
.fb-row>span{color:${C.ink45}}
.fb-row>b{font-weight:400;color:${C.ink};overflow-wrap:anywhere}
.fb-volume{align-items:center}
.fb-volume>span:last-child{display:flex;flex-wrap:wrap;gap:8px}
.fb-volume .fb-press{margin:0;padding:7px 13px}
.fb-press:disabled{opacity:.45;cursor:default}
.fb-row>a{font-weight:600;color:${C.ink};text-decoration:none}
.fb-row>a:hover{text-decoration:underline;text-underline-offset:3px}
.fb-presses{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.fb-presses form{margin:0}
.fb-press{display:inline-flex;align-items:center;gap:9px;padding:12px 16px;border:none;border-radius:9px;background:${C.active};font-family:inherit;font-size:15px;font-weight:600;line-height:1.2;color:${C.ink};text-decoration:none;cursor:pointer}
.fb-press:hover{background:#3A3A44}
.fb-press .fb-dot{width:10px;height:10px}
.fb-quiet{background:none;color:${C.ink70}}
.fb-quiet:first-child{margin-left:-16px}
.fb-solid,.fb-solid:hover{background:${C.ink};color:${C.canvas}}
.fp-foot{padding:0 14px;font-size:15px}
.fp .film-here{display:none}

/* What there is to fix. */
.fx{padding:20px 14px;border-top:1px solid ${C.hairline}}
.fx h3{margin:0;font-size:18px;line-height:1.3;font-weight:600}
.fx p{margin:5px 0 0;font-size:15px;line-height:1.5;color:${C.ink70}}
.fx-news{margin:8px 0 0;padding-left:18px;font-size:15px;line-height:1.5;color:${C.ink70}}
.fx-some{margin-top:8px}
.fx-some a{display:flex;justify-content:space-between;gap:16px;align-items:baseline;padding:8px 0;font-size:15px;line-height:1.4;color:${C.ink};text-decoration:none}
.fx-some a:hover b{text-decoration:underline;text-underline-offset:3px}
.fx-some b{font-weight:500;min-width:0;overflow-wrap:anywhere}
.fx-some a>span{flex:none;max-width:45%;color:${C.ink45};text-align:right}
.fx-rest{display:block;padding:8px 0;font-size:15px;color:${C.ink45}}
.fx-item{display:grid;grid-template-columns:150px minmax(0,1fr);gap:16px;align-items:start;margin-top:16px}
.fx-item[data-two]{grid-template-columns:minmax(0,1fr)}
.fx-pics{display:grid;gap:12px}
.fx-item[data-two] .fx-pics{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.fx figure{margin:0;min-width:0}
.fx figure button{display:block;width:100%;padding:0;border:none;border-radius:8px;background:none;cursor:pointer}
.fx figcaption{margin-top:7px;font-size:14px;line-height:1.35;color:${C.ink45}}
.fx-what{display:flex;flex-direction:column;align-items:flex-start;gap:5px;font-size:15px;line-height:1.45}
.fx-item[data-two] .fx-what{flex-direction:row;align-items:center;justify-content:space-between;gap:14px}
.fx-what b{font-weight:500;overflow-wrap:anywhere}
.fx-what span{color:${C.ink45}}
.fx-what .fb-press{flex:none;margin-top:5px;padding:10px 14px}
.fx-end{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:18px 14px;border-top:1px solid ${C.hairline}}
.fx-end a{padding:7px 0;font-size:15px;color:${C.ink70};text-decoration:none}
.fx-end a:hover{color:${C.ink}}

/* The library. */
.fl-pick{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px}
.fl-pick button{padding:10px 14px;border:none;border-radius:8px;background:none;font-family:inherit;font-size:15px;font-weight:600;color:${C.ink70};text-decoration:none;cursor:pointer}
.fl-pick button[aria-pressed=true]{background:${C.active};color:${C.ink}}
.fl-row{display:flex;gap:8px;margin:12px 14px 18px}
.fl-find{flex:1 1 auto;min-width:0;box-sizing:border-box;padding:13px 15px;border:none;border-radius:10px;background:${C.raised};font-family:inherit;font-size:16px;color:${C.ink}}
.fl-all{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 16px;padding:0 14px}
.fl{display:block;min-width:0;color:${C.ink};text-decoration:none;content-visibility:auto;contain-intrinsic-size:auto 190px}
.fl[hidden]{display:none}
.fl>button{display:block;width:100%;padding:0;border:none;border-radius:8px;background:none;cursor:pointer}
.fl>b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:10px;font-size:15px;line-height:1.35;font-weight:600;overflow-wrap:anywhere}
.fl>span:last-child{display:block;margin-top:3px;font-size:14px;line-height:1.35;color:${C.ink45}}
.fl-words{display:flex;align-items:center;padding:0 14px;box-sizing:border-box;background:${C.raised};font-size:15px;line-height:1.4}
.fl-none{padding:0 14px;font-size:15px;line-height:1.55;color:${C.ink70}}

/* The whole film. */
.fwh{display:flex;gap:24px;overflow-x:auto;padding:2px 2px 20px;scrollbar-width:thin;scrollbar-color:rgba(236,236,241,0.18) transparent}
.fwh>section{flex:1 0 210px;max-width:300px;min-width:0}
.fwh h2{margin:0;font-size:19px;line-height:1.25;font-weight:600;letter-spacing:-0.01em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;height:48px}
.fwh-long{margin:4px 0 12px;font-size:14px;color:${C.ink45}}
.fwh-block{display:block;margin-bottom:16px;border-radius:8px;color:${C.ink};text-decoration:none;content-visibility:auto;contain-intrinsic-size:auto 165px}
.fwh-block:hover .fb-pic{filter:brightness(1.15)}
.fwh-says{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:8px;font-size:15px;line-height:1.35;overflow-wrap:anywhere}
.fp-whole .film-now{display:none!important}

/* What came from the page before is read at this page's sizes: nothing somebody has to read is as small as it was drawn. */
.shot-room[data-panel] [style*="font-size:11px"],.shot-room[data-panel] [style*="font-size:11.5px"],.fp .film-main [style*="font-size:10.5px"],.fp .film-main [style*="font-size:11px"],.fp .film-main [style*="font-size:11.5px"],.fp .tl-side [style*="font-size:11px"]{font-size:14px!important;line-height:1.45!important}
.shot-room[data-panel] [style*="font-size:12px"],.shot-room[data-panel] [style*="font-size:12.5px"],.shot-room[data-panel] [style*="font-size:13px"],.shot-room[data-panel] [style*="font-size:13.5px"],.fp .shot-drawer-bar>*,.fp .film-main [style*="font-size:12px"],.fp .film-main [style*="font-size:12.5px"],.fp .film-main [style*="font-size:13px"],.fp .film-main [style*="font-size:13.5px"],.fp .tl-side [style*="font-size:12.5px"]{font-size:15px!important;line-height:1.5!important}

/* The box to talk to it, on this page. */
.fp .film-say{background:${C.raised}!important;border-radius:14px!important;box-shadow:none!important}
.fp .film-say>textarea{font-size:17px!important;height:52px!important;padding:14px 16px 6px 18px!important}
.fp .film-mic-at{padding:0 18px 13px!important}
.fp .film-say>div:last-child{padding:0 12px 0 0!important}
.fp .film-say .film-mic,.fp .film-say label{height:44px!important;padding:0 14px!important;border-radius:9px!important;background:${C.active}!important;color:${C.ink}!important}
.fp .film-mic-at{font-size:14px!important}
.fp .film-say button,.fp .film-say label>span{font-size:15px!important}
.fp .film-say button[type=submit]{height:44px;padding:0 18px!important;border-radius:9px!important;font-weight:600!important}
.fp .film-talk-scroll{font-size:15px}
.fp .tl-in .tl-head{width:2px}

@media (min-width:${BIG_FROM}px){
  ${L}{grid-template-columns:minmax(0,1fr) clamp(440px,36%,540px);grid-template-areas:"top top" "now main" "talk main";grid-template-rows:auto auto 1fr;gap:14px 32px}
  ${L}{margin-bottom:-84px}
  ${P}.fp-whole:not(.film-time){grid-template-columns:minmax(0,1fr);grid-template-areas:"top" "main" "talk";grid-template-rows:auto auto auto}
  ${L} .now-theatre:not(.now-wide){width:min(100%,max(480px,calc((100vh - 372px) * 1.7778)));margin:0 auto}
  ${L} .now-saying,${L} .now-pos,${L} .now-edit,${L} .now-rec{display:none!important}
  ${L} .film-now>.now-keys{margin-top:12px!important;gap:10px!important}
  ${L} .film-now>.now-place{margin-top:12px!important}
  ${L} .now-play{width:44px!important;height:44px!important;border-radius:50%!important;font-size:14px!important}
  ${L} .now-prev,${L} .now-next{width:38px!important;height:44px!important;background:none!important;font-size:18px!important}
  ${L} .now-full{background:none!important;height:44px!important;font-size:15px!important;font-weight:500!important;color:${C.ink70}!important}
  ${L} .now-phone{height:44px!important;font-size:15px!important;font-weight:500!important}
  ${L} .now-clock{margin-left:2px!important;font-size:15px!important}
  ${L} .now-place>a[data-lane]{font-size:15px;font-weight:500}
  ${L} .film-strip{margin-top:12px}
  ${L} .film-strip .tl-in{height:74px}
  ${L} .film-main{height:calc(100vh - 137px);top:125px;padding:0 6px 60px 0;margin-right:-6px}
  ${P}.fp-whole:not(.film-time) .film-main{position:static;height:calc(100vh - 262px);min-height:300px;overflow:auto;padding:0;margin:0}
  /* The last thing said stays in sight over the box; the rest is there when somebody goes to it. */
  ${P} .film-talk-scroll{max-height:88px;scrollbar-width:thin;scrollbar-color:rgba(236,236,241,0.14) transparent}
  ${P} .film-talk:focus-within .film-talk-scroll{max-height:260px}
  ${P} .film-talk-above{max-height:0;overflow:hidden}
  ${P} .film-talk:focus-within .film-talk-above{max-height:none;overflow:visible}
  ${P}.shot-big .shot-drawer{top:125px;height:calc(100vh - 141px)}
  ${P}.film-time{grid-template-areas:"top" "main" "now" "tracks" "talk"}
}
@media (max-width:${BIG_FROM - 1}px){
  ${P}{display:grid;grid-template-columns:minmax(0,1fr);grid-template-areas:"top" "now" "talk" "main";gap:16px}
  ${P}.film-time{grid-template-areas:"top" "main" "now" "tracks" "talk"}
  ${P} .film-now{max-width:none}
  .fp-top{flex-wrap:wrap}
  .fp-top nav [data-again]{order:-4;margin:0 0 0 10px}
  .fp-top nav .fp-record{order:-3;margin:0 0 0 10px}
  .fp-top nav .fp-turn{order:-2}
  .fp-top nav .fp-export{order:-1;margin:0 6px 0 10px}
  .fp-top nav{flex:1 0 100%;margin:0 -10px;overflow-x:auto;scrollbar-width:none}
  .fp .now-saying,.fp .now-pos,.fp .now-rec,.fp .now-edit,.fp .now-top,.fp .film-talk-hello{display:none!important}
  .fp .now-place>a[data-lane]{font-size:15px;font-weight:500}
  .fp .film-talk-above{display:none}
  .fp .film-talk:focus-within .film-talk-above{display:block}
  .fp .film-talk-scroll{max-height:120px;overflow-y:auto}
  .fp .film-say{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center}
  .fp .film-say>.film-mic-at{grid-column:1/-1}
  .fp .film-say>div:last-child{grid-column:2;grid-row:1}
}
@media (max-width:640px){
  .fp .film-mic-label,.fp .film-say label>span{display:none}
  .fp .film-say>textarea{font-size:16px!important;white-space:nowrap;padding-right:4px!important}
  .fb-top{grid-template-columns:124px minmax(0,1fr);gap:14px}
  .fb,.fb.is-open{margin-left:-10px;margin-right:-10px;padding:11px 10px}
  .fb-words{font-size:17px;line-height:1.34}
  .fb-head{flex-wrap:wrap;gap:2px 12px}
  .fb-head h2{flex:1 0 100%;font-size:22px}
  .fb-head,.fx,.fl-all,.fl-pick,.fp-foot,.fp-say,.fx-end,.fl-none{padding-left:0;padding-right:0}
  .fl-row{margin-left:0;margin-right:0}
  .fb-row{grid-template-columns:64px minmax(0,1fr) auto;gap:10px}
  .fx-item{grid-template-columns:112px minmax(0,1fr)}
}
@media (max-width:350px){.fp .film-main a[href*="#claim"]{padding-left:6px!important;padding-right:6px!important}.fp .film-main a[style*="font-size:"],.fp .film-main button[style*="font-size:"]{font-size:13px!important}}
@media (prefers-reduced-motion:reduce){.is-open .fb-more{animation:none}.fb{transition:none}}
`;
