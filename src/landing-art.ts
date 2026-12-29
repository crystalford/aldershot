/** The drawings on the signed-out page: scenes of a film before there is footage for them, as the app draws them. */
export const ART = {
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
} as const;
