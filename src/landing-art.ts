/**
 * THE FRONT PAGE'S DRAWINGS (src/ui/pages/landing.ts; decision 62), as the
 * design has them: the sketches and charts in "How a film comes together",
 * and the small marks beside its lists. Drawn in code, like the app's.
 */
export const ART = {
  sound: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"></path><path d="M16 9.5l5 5M21 9.5l-5 5" class="i-off"></path><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" class="i-on"></path></svg>`,
  play: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 5.5v13M15.5 5.5v13" class="i-on"></path><path d="M8 5.5v13l11-6.5z" class="i-off"></path></svg>`,
  wheat: `<svg viewBox="0 0 960 540" style="position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(0 0 5px rgba(143,123,255,0.5))" aria-hidden="true">
                  <path class="sk" style="stroke-width:7;opacity:.45" d="M150 96V420H830"></path>
                  <path class="sk" style="stroke-width:10" d="M150 346C220 338 262 304 312 246S384 132 424 128C468 124 476 240 534 272S652 318 712 352S800 388 830 392"></path>
                  <circle cx="424" cy="128" r="20" fill="#ECECF1"></circle>
                  <text x="470" y="118" style="font-family:'Instrument Sans',sans-serif;font-size:62px;font-weight:600;fill:#ECECF1">1919</text>
                </svg>`,
  states: `<svg viewBox="0 0 960 540" style="position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(0 0 5px rgba(143,123,255,0.5))" aria-hidden="true">
                  <defs><clipPath id="bBowl"><ellipse cx="486" cy="262" rx="118" ry="88"></ellipse></clipPath></defs>
                  <g transform="translate(-228 -150) scale(1.5)">
                    <path class="sk" style="stroke-width:6;opacity:.8" d="M250 94H470V239H250ZM470 130H704V239H470M250 239V464M439 239V464M439 257H533V324C560 320 582 342 612 336S664 350 704 342V239M704 342V464"></path>
                    <g clip-path="url(#bBowl)"><path class="sk" style="stroke-width:4.5;opacity:.55" d="M380 164L180 364M432 164L232 364M484 164L284 364M536 164L336 364M588 164L388 364M640 164L440 364M692 164L492 364M744 164L544 364M796 164L596 364"></path></g>
                    <ellipse class="sk" cx="486" cy="262" rx="118" ry="88" stroke-dasharray="12 13" style="stroke:#ECECF1;stroke-width:6"></ellipse>
                  </g>
                </svg>`,
  fence: `<svg viewBox="0 0 960 540" style="position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(0 0 5px rgba(143,123,255,0.5))" aria-hidden="true">
                  <path class="sk" style="stroke-width:9" d="M0 432C190 424 360 344 548 306S850 300 960 252"></path>
                  <path class="sk" style="stroke-width:9" d="M170 250V420M330 214V368M480 190V326M620 170V304M750 155V298"></path>
                  <path class="sk" style="stroke-width:6;opacity:.75" d="M170 272L330 234L480 208L620 187L750 171M170 326L330 280L480 246L620 221L750 202"></path>
                  <path class="sk" pathLength="1" stroke-dasharray="0.12 0.2" style="stroke-width:7;opacity:.45;animation:lnDash 2.4s linear infinite" d="M900 96H640M840 44H560"></path>
                </svg>`,
  sketchBig: `<svg viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" style="position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(0 0 6px rgba(143,123,255,0.5))" aria-hidden="true">
              <path class="sk" style="stroke-width:3.5;opacity:.55" d="M0 178H292"></path>
              <path class="sk" style="stroke-width:4.5" d="M296 186C352 170 400 152 452 148C520 138 588 150 640 152C712 150 780 162 860 168L960 172"></path>
              <path class="sk" style="stroke-width:3.5;opacity:.55" d="M316 194C420 216 520 246 610 282C720 326 830 366 960 404"></path>
              <path class="sk" style="stroke-width:4.5" d="M482 90V160M351 84V170M417 118V148M395 128V160M366 142V162M318 150V186M306 160V184M298 168V182"></path>
              <path class="sk" style="stroke-width:2.5;opacity:.7" d="M482 100C440 108 392 104 351 94M351 100C338 128 326 150 318 158"></path>
              <path class="sk" style="stroke-width:3.5;opacity:.7" d="M298 196C300 300 292 420 284 540M312 196C342 300 392 430 438 540"></path>
              <path class="sk" style="stroke-width:2.5;opacity:.7" d="M420 214l10-14l6 12l10-16l6 14M500 222l8-12l6 10l9-14l7 12M690 190l10-16l8 12l10-18l8 16"></path>
              <path class="sk" pathLength="1" stroke-dasharray="0.1 0.18" style="stroke-width:3.5;opacity:.4;animation:lnDash 2.6s linear infinite" d="M940 96H720M900 300H700M960 440H780"></path>
            </svg>`,
  tick: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#5EC98F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;transform:translateY(2px)"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>`,
  kinds: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="8" height="7" rx="1.5"></rect><rect x="13" y="4" width="8" height="7" rx="1.5"></rect><rect x="3" y="13" width="8" height="7" rx="1.5"></rect><rect x="13" y="13" width="8" height="7" rx="1.5"></rect></svg>`,
  readOnce: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="M7 10h6M7 14h10"></path></svg>`,
  voice: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11v2M8 8v8M12 5v14M16 9v6M20 11v2"></path></svg>`,
  charts: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5v14h16M7 15l4-5l3 3l5-7"></path></svg>`,
  shorts: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2"></rect><path d="M11 10l3 2l-3 2z"></path></svg>`,
  today: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6h10M10 12h10M10 18h10M4 6l1 1l2-2M4 12l1 1l2-2M4 18l1 1l2-2"></path></svg>`,
  rules: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="18" height="8" rx="4"></rect><circle cx="16" cy="12" r="2.2"></circle></svg>`,
  kept: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4 4.5v4h4M12 8v4.2l3 1.8"></path></svg>`,
  music: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v12"></path><circle cx="7" cy="18" r="2"></circle><circle cx="17" cy="16" r="2"></circle></svg>`,
  timeline: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h9M14 7h7M3 12h5M10 12h11M3 17h12M17 17h4"></path></svg>`,
  limit: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 17a8 8 0 1 1 13 0M12 13l4-4"></path></svg>`,
  chat: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H11l-4.5 4v-4H4z"></path><path d="M8 9h8M8 12.5h5"></path></svg>`,
  look: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"></circle><path d="M12 4v16M12 8l6-1.5M12 12.5h8M12 16.5l6 .5"></path></svg>`,
  watch: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18v9H3zM3 19h4M10 19h4M17 19h4"></path><path d="M10.5 8.6v4l3.4-2z"></path></svg>`,
  moves: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"></path><circle cx="12" cy="10.5" r="2.4"></circle><path d="M8 16.5c.8-2 2.2-3 4-3s3.2 1 4 3"></path></svg>`,
  facts: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8-7 10c-4-2-7-5.5-7-10V6z"></path><path d="M9 12l2 2l4-4"></path></svg>`,
  chevron: `<svg class="ln-chev" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="rgba(236,236,241,0.5)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;transition:transform .2s"><path d="M9 5l7 7-7 7"></path></svg>`,
} as const;
