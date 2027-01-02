/**
 * THE PLAYER FIRST (decision 207).
 *
 * The film's page had the film as the smallest picture on it: the
 * conversation, the list and the player were three columns, and the list had
 * the room. Now the player has it. Under it are the whole film as a strip and
 * the box to talk to it; down the right side is whichever way of seeing the
 * film is open, scrolling by itself so the picture never leaves. The Timeline
 * keeps the width of the page, under the player.
 *
 * EVERY VIEW IS THE ONE IT WAS. This is only where things go: the storyboard,
 * the script, the rules and the rest are drawn by the same code, and the
 * three columns as they were are one press away ("Smaller player"), for a day of
 * writing. Which one somebody likes is kept in their browser.
 *
 * `.film-big` is on the room from the server, so nothing jumps as it loads.
 * No backticks inside: it goes into the shell's own sheet.
 */

/** The cookie that says somebody wants the list wide. */
export const ROOM_COOKIE = "film_room";
/** How wide a window has to be for the player and the list to be side by side. */
export const BIG_FROM = 1101;
export const PLAYER_SMALLER = "Smaller player", PLAYER_BIGGER = "Bigger player";
/** Read off a request's cookies: the player is big unless they said otherwise. */
export const playerBig = (cookies: string | null | undefined): boolean => !new RegExp(`(?:^|;\\s*)${ROOM_COOKIE}=list(?:;|$)`).test(cookies ?? "");

const R = ".film-room.film-big:not(.film-time)", T = ".film-room.film-big.film-time";
export const FILM_ROOM_CSS = `
.film-size{flex:none;font-family:inherit;font-size:12.5px;font-weight:600;padding:7px 12px;border-radius:5px;border:none;background:rgba(236,236,241,0.08);color:rgba(236,236,241,0.8);cursor:pointer;white-space:nowrap}
.film-size:hover{color:#ECECF1;background:rgba(236,236,241,0.13)}
.film-size>span+span,.film-big .film-size>span:first-child{display:none}
.film-big .film-size>span+span{display:inline}
.film-strip,.now-rec,.now-place>a[data-lane]{display:none}
.film-big .film-strip{display:block}
.film-big .now-rec:not([hidden]){display:inline-flex}
.film-big:not(.film-time) .now-place>a[data-lane]{display:inline;font-size:12px;font-weight:600;color:rgba(236,236,241,0.7);text-decoration:none;white-space:nowrap}
.now-rec{align-items:center;gap:8px;height:30px;padding:0 12px;border-radius:6px;background:#17171B;color:#ECECF1;font-size:12px;font-weight:600;text-decoration:none;white-space:nowrap}
.now-rec::before{content:"";width:8px;height:8px;border-radius:50%;background:#F54651}
/* The whole film, under the player: its pictures, and a line under them that is red where a line of yours isn't recorded. */
.film-strip .tl-in{height:66px;border-radius:7px;overflow:visible}
.fs-pics{position:absolute;inset:0 0 8px;display:flex;gap:2px;border-radius:7px;overflow:hidden}
.fs-pic{position:relative;flex:1 1 0;min-width:0;overflow:hidden;background:#1C1C21}
.fs-pic>svg,.fs-pic>img,.fs-pic>video{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none}
.fs-pic>svg{transform:scale(1.2)}
.fs-marks{position:absolute;left:0;right:0;bottom:0;height:4px}
.fs-marks i{position:absolute;top:0;bottom:0;border-radius:2px;border-right:2px solid #101013;box-sizing:border-box;background:rgba(236,236,241,0.2)}
.fs-marks i[data-kind=line]{background:rgba(245,70,81,0.75)}
.fs-marks i.is-now{background:#ECECF1}
.film-strip .tl-head{top:-5px;bottom:-3px}
/* What the page says over the picture stays the size of the page's words, however big the picture is. */
.film-big .now-theatre:not(.now-wide) .now-label{left:min(4%,14px)!important;top:min(5%,14px)!important;font-size:min(2.6cqw,12.5px)!important}
.film-big .now-theatre:not(.now-wide) .now-big{right:min(4%,20px)!important;bottom:min(6%,20px)!important;width:min(10cqw,64px)!important;height:min(10cqw,64px)!important;font-size:min(3.6cqw,23px)!important}
.film-big .film-strip{margin-top:16px}
.film-big .now-place{align-items:center!important}
.film-big .now-edit{white-space:nowrap}
@media (max-width:640px){
  .film-big .now-place{flex-wrap:wrap}
  .film-big .now-pos{flex:1 0 100%}
  .film-big .now-place>span{display:none}
  .film-big .now-edit{margin-left:auto}
  .fs-pic:nth-child(even){display:none}
}
@media (max-width:1240px){.film-big .film-now{max-width:none}}
@media (min-width:901px) and (max-width:${BIG_FROM - 1}px){
  ${R}{grid-template-areas:"now now" "talk main"}
}
@media (min-width:${BIG_FROM}px){
  /* The page starts higher here: the picture is what the height is for. */
  ${R},${T}{margin-top:-16px}
  ${R}{grid-template-columns:minmax(0,1fr) clamp(360px,30vw,440px);grid-template-areas:"now main" "talk main";grid-template-rows:auto 1fr;gap:18px 30px}
  /* It goes up with the page: held in place, the conversation under it slid over the strip. The list beside it scrolls by itself, so the picture is only out of sight when somebody goes past it. */
  ${R} .film-now{position:static;display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:18px;align-items:center;min-width:0}
  .film-big .film-now>.now-top{display:none!important}

  ${R} .film-now>*{grid-column:1/-1;min-width:0}
  /* As wide as the column, and no taller than leaves the controls and the strip in the window. */
  .film-big .now-theatre:not(.now-wide){width:min(100%,max(520px,calc((100vh - 305px) * 1.7778)));margin:0 auto}
  .film-big .now-frame{margin-top:0!important}
  ${R} .now-saying{margin-top:10px!important;min-height:46px!important}
  ${R} .film-now>.now-keys{grid-column:1;margin-top:6px!important}
  ${R} .film-now>.now-place{grid-column:2;margin-top:6px!important;align-items:center!important}
  /* Where it stands, in a line. */
  ${R} .sb-stands{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(0,1.3fr);gap:8px 16px;align-items:center;margin-top:12px;padding:5px 5px 5px 16px;border-radius:12px}
  ${R} .sb-stands>.sb-ladder{display:block;margin:0}
  ${R} .sb-stands>.sb-ladder::before,${R} .sb-ladder span:not(.on),${R} .sb-ladder span::before{display:none}
  ${R} .sb-ladder span.on{padding:0;font-size:13px}
  ${R} .sb-stands>div:has(>a[data-move]){grid-column:3}
  ${R} .sb-stands>div>a[data-move]{padding:6px 12px!important}
  ${R} .sb-stands>*{margin-top:0!important}
  ${R} .sb-stands>#picture-checks{grid-column:1/-1;margin-top:12px!important}
  /* The conversation, the width of the player: what it is and what can be pressed in one row, and the box. */
  .film-big .film-talk{position:static;height:auto;min-height:0}
  .film-big .film-talk-scroll{max-height:320px}
  .film-big .film-talk-hello{display:none}
  .film-big .film-say{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center}
  .film-big .film-say>textarea{grid-column:1;height:46px;padding:12px 15px!important}
  .film-big .film-say>.film-mic-at{grid-column:1;grid-row:2}
  .film-big .film-say>div:last-child{grid-column:2;grid-row:1;padding:0 8px!important}
  /* The list: a window of its own beside the player, with the ways of seeing the film always at the top of it. */
  ${R} .film-main{position:sticky;top:calc(69px + var(--way-back,0px));height:calc(100vh - 77px - var(--way-back,0px));overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:rgba(236,236,241,0.14) transparent;padding:0 14px 60px 2px;margin-right:-14px;box-sizing:border-box}
  ${R} .film-views{position:sticky;top:0;z-index:6;margin:0 -2px;padding:10px 2px;background:#101013}
  ${R} .film-views>span{display:none}
  ${R} .film-lenses{width:100%;justify-content:space-between}
  ${R} .film-lenses>a{padding:0 9px!important;font-size:12.5px!important}
  ${R} .film-lenses>a>span[aria-hidden]{display:none!important}
  /* A shot open takes the list's place, and the film stays as it is. */
  ${R}.shot-big{grid-template-columns:minmax(0,1fr) minmax(440px,520px)}
  ${R}.shot-big .film-main{display:none}
  ${R}.shot-big>.shot-drawer{grid-area:main;position:sticky;top:calc(69px + var(--way-back,0px));height:calc(100vh - 85px - var(--way-back,0px));min-height:420px}
  /* The storyboard's cards at that width: a small picture, and the line beside it. */
  ${R} .sb::before,${R} .sb-at::before,${R} .sb-line>.sb-mark,${R} .sb-line>a[data-record][aria-label],${R} .sb-kind,${R} .sb-cap,${R} .sb-says .sb-strip{display:none!important}
  ${R} .sb-card{grid-template-columns:138px minmax(0,1fr);grid-template-rows:auto 1fr;grid-template-areas:"pic at" "pic says";column-gap:14px;padding:9px;margin:0;border-radius:11px}
  ${R} .sb-at{grid-area:at;padding:0;text-align:left}
  ${R} .sb-pic{grid-area:pic;padding:0;align-self:start;position:static}
  ${R} .sb-says{grid-area:says;align-self:start}
  ${R} .sb-line{grid-template-columns:minmax(0,1fr);padding:4px 6px;margin:0 -6px}
  ${R} .sb-words,${R} .sb-line[data-kind] .sb-words{padding-top:0;font-size:14.5px;line-height:1.42}
  ${R} .sb-under{grid-column:1;margin-top:3px;flex-wrap:wrap;gap:2px 12px}
  ${R} .sb-slot{padding:8px;gap:7px}
  ${R} .sb-slot>span:first-child{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:11.5px!important}
  ${R} .sb-len{right:5px;bottom:5px;font-size:11px;padding:1px 5px}
  /* The script: words first, as it is, with the picture smaller. */
  ${R} .sb-script .sb-card{grid-template-columns:minmax(0,1fr) 92px;grid-template-areas:"says at" "says pic";column-gap:16px}
  ${R} .sb-script .sb-card::after{display:none}
  ${R} .sb-script .sb-words,${R} .sb-script .sb-line[data-kind] .sb-words{font-size:16px;line-height:1.5}
  /* The Timeline: the player as large as leaves the strip in the window, the line that is on beside it, the strip, then the conversation. */
  ${T}{grid-template-columns:minmax(0,1fr);grid-template-areas:"main" "now" "tracks" "talk";gap:16px}
  ${T} .film-now{grid-template-columns:auto minmax(280px,1fr)}
  ${T} .now-theatre:not(.now-wide){width:max(480px,min(1010px,calc((100vh - 555px) * 1.7778)))}
  /* The notes beside the player go as far down as it does and no further: longer than it, they pushed the timeline off the bottom of the screen. */
  ${T} .film-now>.tl-side{height:0;min-height:100%;overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(236,236,241,0.14) transparent}
  ${T} .now-saying,${T} .now-pos{display:none}
  ${T} .now-keys{margin-top:10px!important}
  ${T} .now-clock{margin-left:4px!important}
  /* On the same row as the buttons, and only as wide as what is in it: any wider and it is over them. */
  ${T} .now-place{justify-self:end;margin-top:-32px!important}
  ${T} .now-place>span{display:none}
  ${T} .now-rec{display:none!important}
}
`;
