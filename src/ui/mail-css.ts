/** How the Mail page is laid out (src/ui/pages/mail.ts): the piles and letters, the conversation, and who wrote, side by side; one at a time on a phone. */
import { ACCENT, C, SIZE } from "./tokens.ts";

export const MAIL_CSS = `
.ml-head{display:flex;gap:10px;align-items:center;margin-bottom:18px}
.ml-head h1,.ml-one h1{margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em}
.ml-head form{flex:1 1 200px;max-width:420px;margin:0 auto 0 14px}
.ml-cols{display:grid;grid-template-columns:360px minmax(0,1fr) 250px;gap:28px;align-items:start}
.ml-list{position:sticky;top:calc(72px + var(--way-back,0px));max-height:calc(100vh - 88px - var(--way-back,0px));overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(236,236,241,0.14) transparent}
.ml-piles{position:sticky;top:0;z-index:2;display:flex;gap:2px;padding:3px;margin-bottom:10px;border-radius:9px;background:${C.surface}}
.ml-piles a{flex:1 1 auto;text-align:center;padding:7px 8px;border-radius:7px;font-size:${SIZE.secondary};font-weight:500;color:${C.ink70};text-decoration:none;white-space:nowrap}
.ml-piles a:hover{color:${C.ink}}
.ml-piles a[aria-current]{background:${C.active};color:${C.ink};font-weight:600}
.ml-piles span{color:${C.ink45}}
.ml-row{display:grid;grid-template-columns:34px minmax(0,1fr);gap:12px;padding:12px 10px;border-radius:10px;color:${C.ink70};text-decoration:none}
.ml-row:hover{background:rgba(236,236,241,0.04)}
.ml-row[aria-current]{background:rgba(236,236,241,0.08)}
.ml-face{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:${C.pill};font-size:13px;font-weight:600;color:${C.ink70}}
.ml-row[data-unread] .ml-face{background:${C.ink};color:${C.canvas}}
.ml-says{display:block;min-width:0;font-size:${SIZE.secondary};line-height:1.45}
.ml-top{display:flex;gap:10px;align-items:baseline}
.ml-name{font-size:${SIZE.body};font-weight:500;color:${C.ink};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.ml-row[data-unread] .ml-name,.ml-row[data-unread] .ml-subject{font-weight:700;color:${C.ink}}
.ml time{margin-left:auto;flex:none;font-size:${SIZE.meta};color:${C.ink45};white-space:nowrap}
.ml-subject,.ml-snip{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ml-snip{color:${C.ink45}}
.ml-tag{display:inline-block;margin-top:6px;padding:2px 8px;border-radius:5px;font-size:${SIZE.meta};font-weight:600;color:${ACCENT.red};background:rgba(224,106,106,0.13)}
.ml-none,.ml-pick{padding:18px 10px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink45}}
.ml-pick{grid-column:2/4;padding-top:60px;text-align:center}
.ml-talk{min-width:0}
.ml-talk>h2{margin:4px 0 18px;font-size:20px;line-height:1.3;font-weight:600;letter-spacing:-0.015em;overflow-wrap:anywhere}
.ml-back{display:none;margin-bottom:8px;font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none}
.ml-letter{padding:16px 18px;margin-bottom:12px;border-radius:12px;background:${C.surface}}
.ml-letter[data-out]{margin-left:40px;background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.11)}
.ml-letter header{display:flex;gap:9px;align-items:baseline;margin-bottom:10px}
.ml-addr{font-size:${SIZE.secondary};color:${C.ink45};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.ml-body{white-space:pre-wrap;overflow-wrap:anywhere;font-size:14.5px;line-height:1.6;color:${C.ink}}
.ml-quote{margin-top:12px;font-size:${SIZE.secondary};color:${C.ink45}}
.ml-quote summary{cursor:pointer}
.ml-quote .ml-body{margin-top:8px;font-size:${SIZE.secondary};color:${C.ink45}}
.ml-files{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.ml-files a{padding:7px 11px;border-radius:7px;background:${C.pill};font-size:${SIZE.secondary};color:${C.ink};text-decoration:none;overflow-wrap:anywhere}
.ml-files span{color:${C.ink45}}
.ml-note{margin:0 0 12px;padding:10px 13px;border-radius:9px;background:rgba(236,236,241,0.07);font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}}
.ml-letter .ml-note{margin:12px 0 0}
.ml-note[data-how=warn]{background:rgba(224,106,106,0.12);color:${C.ink}}
.ml-note[data-how=good]{background:rgba(94,201,143,0.12);color:${C.ink}}
.ml-reply{margin-top:22px}
.ml-reply textarea,.ml-one textarea{display:block;resize:vertical;font-size:14.5px}
.ml-to{margin-bottom:8px;font-size:${SIZE.secondary};color:${C.ink45};overflow-wrap:anywhere}
.ml-to span{color:${C.ink70}}
.ml-acts{display:flex;gap:8px;align-items:center;margin-top:10px}
.ml-steer{display:flex;gap:8px;margin-top:18px}
.ml-steer input{flex:1 1 auto;min-width:0}
.ml-side{position:sticky;top:calc(72px + var(--way-back,0px));font-size:${SIZE.body}}
.ml-side-head{margin-bottom:6px;font-size:${SIZE.secondary};color:${C.ink45}}
.ml-fact{display:flex;justify-content:space-between;gap:12px;padding:5px 0;font-size:${SIZE.secondary};color:${C.ink45}}
.ml-fact span:last-child{color:${C.ink}}
.ml-fault{padding:5px 0;font-size:${SIZE.secondary};line-height:1.45;color:${C.ink70};overflow-wrap:anywhere}
.ml-fault span{color:${C.ink45}}
.ml-side-acts{display:flex;flex-direction:column;align-items:flex-start;gap:8px;margin-top:24px}
.ml-one{max-width:640px}
.ml-one h1{margin:8px 0 14px}
.ml-one p{margin:0 0 14px;font-size:${SIZE.body};line-height:1.55;color:${C.ink70}}
.ml-one label:not(.ml-pickone){display:block;margin-bottom:14px;font-size:${SIZE.secondary};color:${C.ink70}}
.ml-one label:not(.ml-pickone)>*{margin-top:6px}
.ml-one fieldset{margin:0 0 26px;padding:0;border:none}
.ml-one legend{padding:0;margin-bottom:6px;font-size:16px;font-weight:600;color:${C.ink}}
.ml-pickone{display:flex;gap:11px;align-items:flex-start;padding:10px 0;cursor:pointer;font-size:${SIZE.body};line-height:1.5}
.ml-pickone input{margin:4px 0 0;accent-color:${C.ink}}
.ml-pickone b{display:block;font-weight:600;color:${C.ink}}
.ml-pickone b+span{display:block;font-size:${SIZE.secondary};color:${C.ink45}}
.ml-steps{max-width:640px;margin-top:26px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}}
.ml-steps h2{margin:0 0 6px;font-size:18px;font-weight:600;color:${C.ink}}
.ml-steps ol{margin:16px 0 0;padding-left:22px}
.ml-steps li{margin-bottom:10px}
@media (max-width:1100px){.ml-cols{grid-template-columns:300px minmax(0,1fr)}.ml-side{position:static;grid-column:2}.ml-pick{grid-column:2}}
@media (max-width:820px){
  .ml-head{flex-wrap:wrap}.ml-head form{order:3;flex:1 0 100%;max-width:none;margin:0}.ml-head h1{margin-right:auto}
  .ml-cols{display:block}.ml-list{position:static;max-height:none}.ml-cols[data-open]>.ml-list,.ml-pick{display:none}
  .ml-back{display:inline-block}.ml-letter[data-out]{margin-left:16px}.ml-side{margin-top:28px;padding-top:20px;border-top:1px solid rgba(255,255,255,0.09)}
}
`;

