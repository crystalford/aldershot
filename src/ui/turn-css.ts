/** How Your turn is laid out (src/ui/pages/turn.ts): one thing in the middle of the screen, with what to press where a thumb is on a phone. */
import { C, HUE } from "./tokens.ts";

export const TURN_CSS = `
.yt{max-width:560px;margin:0 auto;font-size:16px;line-height:1.5;color:${C.ink}}
.yt-top{display:flex;align-items:center;gap:12px;min-height:44px}
.yt-top a{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:${C.ink70};text-decoration:none;font-size:15px}
.yt-top a:hover{color:${C.ink}}
.yt-kinds{display:flex;gap:6px;margin:10px 0 26px}
.yt-kinds a{flex:1 1 0;padding:11px 8px;border-radius:10px;background:${C.surface};color:${C.ink70};text-align:center;text-decoration:none;font-weight:500;white-space:nowrap}
.yt-kinds a[aria-current]{background:${C.active};color:${C.ink};font-weight:600}
.yt-n{margin:0 0 4px;font-size:14px;color:${C.ink45}}
.yt h1{margin:0;font-size:25px;line-height:1.28;font-weight:600;letter-spacing:-0.018em;text-wrap:balance;overflow-wrap:anywhere}
.yt-why{margin:10px 0 0;color:${C.ink70};overflow-wrap:anywhere}
.yt-pics{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:10px;margin:18px 0 0}
.yt-pics figure{margin:0;min-width:0}
.yt-pic{position:relative;display:block;width:100%;aspect-ratio:16/9;padding:0;border:none;border-radius:12px;overflow:hidden;background:${C.raised};color:${C.ink}}
.yt-pic video,.yt-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
button.yt-pic{cursor:pointer}
button.yt-pic::after{content:"";position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(236,236,241,0.9) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 46 46'%3E%3Cpath d='M18 14l15 9-15 9z' fill='%23101013'/%3E%3C/svg%3E") center/100%}
button.yt-pic[data-on]::after{opacity:0}
.yt-pics figcaption{margin-top:6px;font-size:14px;color:${C.ink45};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.yt-redos{display:grid;gap:12px;margin:22px 0 0}
.yt-redo{padding:16px;border-radius:14px;background:${C.surface};min-width:0}
.yt-redo-line{display:flex;gap:13px;align-items:flex-start}
.yt-redo-line>div{min-width:0;flex:1}
.yt-redo p{margin:0;overflow-wrap:anywhere}
.yt-redo-says{font-size:17px;line-height:1.42;font-weight:500}
.yt-redo .yt-redo-where{margin-top:3px;font-size:14px;color:${C.ink45}}
[data-hear]{flex:none;width:44px;height:44px;padding:0;border:none;border-radius:50%;cursor:pointer;background:${C.ink} url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 44 44'%3E%3Cpath d='M17 13l15 9-15 9z' fill='%23101013'/%3E%3C/svg%3E") center/100%}
[data-hear][data-on]{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 44 44'%3E%3Cpath d='M15 14h5v16h-5zM24 14h5v16h-5z' fill='%23101013'/%3E%3C/svg%3E")}
.yt-redo ul{margin:13px 0 0;padding:0;list-style:none;font-size:15px;line-height:1.5;color:${C.ink70}}
.yt-redo li{margin-top:5px;overflow-wrap:anywhere}
.yt-redo li b{margin-right:3px;font-weight:600;color:${C.ink}}
.yt-redo-do,.yt-redo-words>div{display:flex;flex-wrap:wrap;gap:8px;margin:15px 0 0}
.yt-redo-do form{margin:0}
.yt-redo-do a,.yt-redo-do button,.yt-redo-words button{display:inline-block;box-sizing:border-box;min-height:42px;padding:9px 15px;border:none;border-radius:10px;font:inherit;font-size:15px;line-height:24px;font-weight:600;text-decoration:none;cursor:pointer;background:${C.active};color:${C.ink}}
.yt-redo-do button:hover,.yt-redo-words button:hover{filter:brightness(1.15)}
.yt-redo-do button:disabled{color:${C.ink45};cursor:default}
.yt-redo [data-first]{background:${C.ink};color:${C.canvas}}
.yt-redo [data-first]:hover{background:#fff}
.yt-redo-words{margin:16px 0 0}
.yt-redo-words [hidden],.yt-redo-words[hidden]{display:none}
.yt-redo-words p{font-size:15px;color:${C.ink70}}
.yt-redo-words textarea{display:block;box-sizing:border-box;width:100%;min-height:92px;margin:8px 0 0;padding:12px 13px;border:none;border-radius:10px;background:${C.raised};color:${C.ink};font:inherit;resize:vertical}
.yt[data-wide]{max-width:none}
.yt-ways{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:30px 20px;margin:22px 0 0}
.yt-way{display:grid;grid-row:span 4;grid-template-rows:subgrid;grid-template-columns:minmax(0,1fr);row-gap:0;align-content:start;min-width:0}
.yt-foot-of{display:flex;flex-direction:column;justify-content:flex-end}
.yt-way h2{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline;margin:0;font-size:17px;line-height:1.35;font-weight:600;overflow-wrap:anywhere}
.yt-way h2 small{font-size:14px;font-weight:500;color:${C.ink45}}
.yt-way p{margin:3px 0 10px;font-size:15px;color:${C.ink70};overflow-wrap:anywhere}
.yt-way .film-now{grid-area:auto;position:static;max-width:none;margin:0 0 12px}
.yt-way .now-top,.yt-way .now-place,.yt-way .now-phone,.yt-way .now-how{display:none!important}
.yt-way .yt-coming{margin:0 0 12px}
.yt-way>p:empty{margin:0 0 7px}
[data-use]{min-height:50px;padding:12px 16px;border:none;border-radius:12px;font:inherit;font-weight:600;cursor:pointer;background:${C.raised};color:${C.ink}}
[data-use]:hover{background:${C.active}}
.yt-way[data-best] [data-use]{background:${C.ink};color:${C.canvas}}
.yt[data-wide] .yt-do{width:100%;max-width:560px;margin-inline:auto}
.yt-do{display:flex;flex-direction:column;gap:9px;margin:22px 0 0}
.yt-do form{display:contents}
.yt-opt,.yt-main,.yt-quiet{display:block;box-sizing:border-box;width:100%;min-height:52px;padding:14px 16px;border:none;border-radius:12px;font:inherit;font-weight:500;text-align:left;text-decoration:none;cursor:pointer;background:${C.raised};color:${C.ink};overflow-wrap:anywhere}
.yt-opt:hover{background:${C.active}}
.yt-opt small{display:block;margin-top:2px;font-size:14px;font-weight:400;color:${C.ink45}}
.yt-opt[data-best]{box-shadow:inset 0 0 0 1.5px rgba(236,236,241,0.55)}
.yt-main{background:${C.ink};color:${C.canvas};text-align:center;font-weight:600}
.yt-main:hover{background:#fff}
.yt-quiet{text-align:center;color:${C.ink70}}
.yt-say{margin-top:4px}
.yt-say summary{padding:12px;text-align:center;color:${C.ink70};cursor:pointer;list-style:none}
.yt-say summary::-webkit-details-marker{display:none}
.yt-say textarea{display:block;box-sizing:border-box;width:100%;min-height:92px;margin:4px 0 9px;padding:13px 14px;border:none;border-radius:12px;background:${C.raised};color:${C.ink};font:inherit;resize:vertical}
.yt-said{display:flex;gap:12px;align-items:center;margin:0 0 22px;padding:12px 14px;border-radius:12px;background:${C.surface};font-size:15px;color:${C.ink70}}
.yt-said span{flex:1;min-width:0;overflow-wrap:anywhere}
.yt-said button{flex:none;min-height:36px;padding:0 13px;border:none;border-radius:8px;background:${C.active};color:${C.ink};font:inherit;font-weight:600;cursor:pointer}
.yt-list{margin:16px 0 0;padding:0;list-style:none;color:${C.ink70}}
.yt-list li{margin-top:7px;overflow-wrap:anywhere}
.yt-line{margin:44px 0 0;font-size:25px;line-height:1.35;font-weight:500;letter-spacing:-0.012em;text-align:center;text-wrap:balance;overflow-wrap:anywhere}
.yt-next{margin:14px 0 0;text-align:center;color:${C.ink45};overflow-wrap:anywhere}
.yt-rec{display:block;width:max-content;margin:44px auto 0;text-align:center;color:${C.ink70};text-decoration:none}
.yt-rec i{display:block;width:84px;height:84px;margin:0 auto 16px;border-radius:50%;background:${HUE.red};box-shadow:0 0 0 5px ${C.canvas},0 0 0 7px ${C.ink}}
.yt-rec:hover{color:${C.ink}}
.yt-foot{margin:44px 0 24px;padding-top:18px;border-top:1px solid ${C.hairline};font-size:14.5px;color:${C.ink45}}
.yt-foot p{margin:0 0 8px}
.yt-foot a{color:${C.ink70}}
.yt :focus-visible{outline:2px solid ${C.ink};outline-offset:3px}
@media (max-width:640px){.yt{display:flex;flex-direction:column;min-height:calc(100dvh - 90px)}.yt-kinds{margin-bottom:20px}.yt-do{margin-top:auto;padding-top:22px}.yt-rec{margin-top:auto;padding-top:40px}.yt-foot{margin:28px 0 8px}}
`;
