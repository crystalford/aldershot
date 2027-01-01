import { FONT_CSS } from "../fontfaces.ts";
import { C, FONT, SIZE } from "../tokens.ts";
import { noDevNotes } from "../shell.ts";

/**
 * THE FOUR PAGES A SHOP HAS TO HAVE (decision 181): terms, privacy, refunds and
 * how to reach somebody. Stripe looks for them before it lets anybody be
 * charged, and anybody about to pay should. Written to be read: each says what
 * is true of the code, and test/legal.test.ts holds the ones that can be held
 * (the address, the amounts, that every page is reached from every other).
 */
export const SUPPORT = "support@aldershot.io";
export const LEGAL_UPDATED = "30 December 2026";
const mail = `<a href="mailto:${SUPPORT}">${SUPPORT}</a>`;

type Page = { title: string; lead: string; parts: Array<[string, string[]]> };
export const LEGAL = {
  terms: {
    title: "Terms",
    lead: "What you agree to when you use Aldershot, and what we agree to.",
    parts: [
      ["Who we are", [`Aldershot is an online video editor at aldershot.io, run from Ontario, Canada. You can reach us at ${mail}.`]],
      ["Your account", ["You need to be old enough to make a contract where you live. Keep your sign-in to yourself, because what is done from your account is yours to answer for. Tell us if you think somebody else has got in."]],
      ["Your videos are yours", ["Everything you bring, write, record or make here stays yours. You let us store it, copy it and work on it only so that we can do what you ask, such as reading your footage, showing you your video and exporting it.", "Other people can’t see what you make unless you give them a link or publish them yourself. A file you export is yours to use as you like."]],
      ["Other people’s footage", ["Aldershot can find and point to footage made by other people. Finding something doesn’t give you the right to use it. Check each clip before you publish, and give credit where it is owed. What you publish is your responsibility.", "If something here uses your work without permission, write to us with the link and we will look into it and take it down where it should come down."]],
      ["What isn’t allowed", ["Don’t use Aldershot to break the law, to sexualise children, to harass somebody, to pass off a made-up picture or voice as a real person’s, to break into our service, or to resell it. We can close an account that does."]],
      ["Paying", [`You add money to a balance in US dollars, and using Aldershot takes from it. Settings shows what each thing took. When the balance reaches zero, anything that costs money stops until you add more. We never charge a card without you pressing the button.`, "The balance can only be spent in Aldershot. It can’t be taken out as cash or given to somebody else. It doesn’t run out with time. Payments are handled by Stripe, which adds sales tax where it applies.", `<a href="/refunds">Refunds have a page of their own.</a>`]],
      ["What we can’t promise", ["Aldershot uses AI, and AI gets things wrong. Check facts, quotes and names before you publish. The service is offered as it is, and it can be down or change. Keep your own copy of anything you can’t replace.", "As far as the law allows, the most we would owe you for something that goes wrong is what you paid us in the twelve months before it. Nothing here takes away rights the law gives you as a customer."]],
      ["Leaving", ["You can close your account in Settings at any time. That deletes your footage, videos and exports for good. Ask for a refund of what is left on your balance first."]],
      ["Changes and law", ["If we change these terms in a way that matters, we will tell you by email before it counts. The law of Ontario, Canada applies, along with any customer protection you have where you live."]],
    ],
  },
  privacy: {
    title: "Privacy",
    lead: "What Aldershot keeps about you, who else sees any of it, and how to have it deleted.",
    parts: [
      ["What we keep", ["Your email address, so you can sign in. If you sign in with Google, Google tells us your email address and that it is really yours, and nothing else.", "What you bring and make: footage, recordings, notes, scripts, videos, exports, and what you say to Aldershot in the app.", "What each thing you did cost, and records that help us find faults. If you save a key of your own, such as one for Claude, we keep it encrypted and never show it again.", "If you write to us, your letter, what you attached and our answer. They are kept in Aldershot's own mailbox so we can find what was said before, until you ask us to delete them."]],
      ["What we don’t do", ["We don’t sell anything about you, show you adverts, follow you on other sites, or train AI on your footage."]],
      ["Who else is involved", ["Cloudflare stores your files, runs the site, sends our email, and runs most of the AI that writes down speech and looks at footage.", "Anthropic, which makes Claude, is sent the words, and sometimes stills, that a piece of work needs when Claude does it. It may also be sent a letter you write to us, to draft an answer that a person reads before it goes. If you use a key of your own, for Claude or another service, that goes through your own account with them.", "Stripe takes payments and is the seller on your receipt. It has your card details and address. We never see your card number.", `Searching for footage sends the search words to the places searched. Searching YouTube uses YouTube API Services, under the <a href="https://www.youtube.com/t/terms">YouTube terms</a> and <a href="https://policies.google.com/privacy">Google’s privacy policy</a>.`, "If you connect your own Claude chat, it can see and change your videos until you disconnect it in Settings.", "These companies may keep and handle data outside Canada, including in the United States. We would also hand over what the law makes us hand over."]],
      ["How it is sent, and kept safe", ["Everything goes over an encrypted connection, between you and us and between us and the companies above, and each is sent only what its part of the work needs.", "There is no password to steal: you sign in with a link sent to your email, or with Google. Your files can only be opened from your account, or with a link you chose to share. The keys you save are encrypted, and only the person who runs Aldershot can reach the systems it is kept on. If something ever got out that put you at risk, we would tell you."]],
      ["Cookies", ["One cookie keeps you signed in. A few short ones carry you through signing in. There are none for advertising."]],
      ["How long, and deleting it", ["We keep your things for as long as you have an account. Things you delete can be brought back for 30 days, and are then gone. Closing your account in Settings deletes your footage, videos and exports straight away. Backups of our database can hold a copy for up to 30 days after that. Stripe keeps records of payments for as long as the law requires."]],
      ["Seeing or correcting it", [`Write to ${mail} to ask what we hold about you, to have it corrected or deleted, or to complain. We answer within 30 days. In Canada you can also go to the Office of the Privacy Commissioner, and elsewhere to your own data protection authority.`]],
    ],
  },
  refunds: {
    title: "Refunds",
    lead: "Money you haven’t used can be refunded for 60 days after you add it.",
    parts: [
      ["What you can get back", ["Anything still on your balance from a payment made in the last 60 days. If you added $40 and used $12, you can have $28 back, with the tax on it. It goes to the card you paid with."]],
      ["If something went wrong", ["If Aldershot charged you for something that failed, tell us at any time. We put the money back on your balance, or on your card if you would sooner have that."]],
      ["What we can’t refund", ["Money already spent on work that was done, because we pay for that work as it happens. Your legal rights as a customer still apply."]],
      ["How to ask", [`Write to ${mail} from the address you sign in with, and say roughly when you paid. We answer within two working days. The money usually takes five to ten days to show on your card.`]],
    ],
  },
  contact: {
    title: "Contact",
    lead: "Write to us about a problem, a payment, your privacy or your work.",
    parts: [
      ["Email", [`${mail}. A person reads it, and we answer within two working days.`]],
      ["If it is about a payment", ["Say the address you sign in with and roughly when you paid. Never send us a card number, a password or a key."]],
      ["If your work is in somebody’s video", ["Send the link to the video and to your original."]],
    ],
  },
} satisfies Record<string, Page>;
export type LegalPage = keyof typeof LEGAL;
/** The row of links at the foot of the public pages. */
export const legalLinks = (but?: LegalPage): string => (Object.keys(LEGAL) as LegalPage[]).map((k) => `<a href="/${k}"${k === but ? ' aria-current="page"' : ""}>${LEGAL[k].title}</a>`).join("");

export function renderLegal(which: LegalPage): string {
  const d: Page = LEGAL[which];
  return noDevNotes(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${d.title} · Aldershot</title>
<meta name="description" content="${d.lead}"/>
<style>${FONT_CSS}</style>
<style>
  *,*::before,*::after{box-sizing:border-box}
  html,body{margin:0;background:${C.canvas};color:${C.ink};font-family:${FONT.ui};-webkit-font-smoothing:antialiased}
  a{color:${C.ink};text-decoration:underline;text-underline-offset:3px;text-decoration-color:${C.ink45}}
  a:hover{text-decoration-color:${C.ink}}
  a:focus-visible{outline:2px solid ${C.ink};outline-offset:3px;border-radius:2px}
  .bar{display:flex;align-items:center;justify-content:space-between;height:56px;padding:0 max(clamp(16px,4vw,28px),calc((100vw - 1440px) / 2))}
  .bar a{text-decoration:none;font-weight:600}
  .mk{display:inline-flex;align-items:flex-end;gap:2.5px;margin-left:4px}
  .mk i{width:5.5px;height:11px;border-radius:2px;background:${C.ink}}
  .mk i:nth-child(2){opacity:.5}
  .mk i:nth-child(3){opacity:.22}
  main{max-width:704px;margin:0 auto;padding:clamp(40px,8vw,88px) clamp(16px,4vw,28px) 72px}
  h1{margin:0;font-size:clamp(38px,7vw,58px);line-height:1;letter-spacing:-0.04em;font-weight:700}
  .lead{margin:20px 0 0;font-size:clamp(18px,2.4vw,21px);line-height:1.5;text-wrap:pretty}
  h2{margin:48px 0 0;font-size:20px;line-height:1.3;letter-spacing:-0.015em;font-weight:600}
  main p{margin:12px 0 0;font-size:16px;line-height:1.65;color:${C.ink70};text-wrap:pretty}
  main .when{margin-top:56px;font-size:${SIZE.secondary};color:${C.ink45}}
  .foot{max-width:704px;margin:0 auto;padding:24px clamp(16px,4vw,28px) 56px;display:flex;gap:10px 22px;flex-wrap:wrap;font-size:14px}
  .foot a{text-decoration:none;color:${C.ink70};padding:6px 0}
  .foot a[aria-current],.foot a:hover{color:${C.ink}}
</style></head>
<body>
  <div class="bar"><a href="/">aldershot<span class="mk" aria-hidden="true"><i></i><i></i><i></i></span></a><a href="/signin">Sign in</a></div>
  <main><h1>${d.title}</h1><p class="lead" style="color:${C.ink}">${d.lead}</p>
  ${d.parts.map(([h, ps]) => `<section><h2>${h}</h2>${ps.map((p) => `<p>${p}</p>`).join("")}</section>`).join("\n  ")}
  <p class="when">Last changed ${LEGAL_UPDATED}.</p></main>
  <nav class="foot" aria-label="About Aldershot">${legalLinks(which)}</nav>
</body></html>`);
}
