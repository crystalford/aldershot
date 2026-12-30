// LEAVING WHEN ASKED.
//
// Cloudflare stops a machine by sending it SIGTERM, then waits up to fifteen
// minutes before it kills it. This program is the first process in the
// machine, and the first process is not stopped by a signal it doesn't answer.
// Nothing answered: so every job, a two-second one included, was followed by
// up to fifteen more minutes of a four-core machine doing nothing, paid for
// and holding one of the sixteen places (found 30 Dec 2026, in the log of
// forty-three recordings that had each taken one).
//
// Asked to go, it goes: at once with nothing on, and otherwise when what it is
// doing is done. A film being made, or made and waiting to be taken, is work,
// for as long as somebody still asks after it.

/** With a film on, nobody asking after it for this long means nobody is coming. */
export const FORGOTTEN_MS = 5 * 60 * 1000;

/**
 * Whether there is anything to stay for: a request being answered, or a film
 * somebody has asked after lately.
 */
export const busy = ({ open, films, askedAt, now }) => open > 0 || (films > 0 && now - askedAt < FORGOTTEN_MS);

/** Watch a server's requests, and leave when asked to. `films` says how many are being made or waiting to be taken. */
export function leaveWhenAsked(server, films, exit = () => process.exit(0), every = 1000) {
  let open = 0, askedAt = Date.now(), going = null;
  const look = () => { if (!busy({ open, films: films(), askedAt, now: Date.now() })) exit(); };
  server.on("request", (_req, res) => {
    open += 1; askedAt = Date.now();
    /* "close" comes once however it ended: answered, or the other end gone. */
    res.on("close", () => { open -= 1; askedAt = Date.now(); if (going) look(); });
  });
  for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => {
    if (going) return;
    console.log(`container: asked to stop, ${open} being answered, ${films()} films on`);
    going = setInterval(look, every);
    look();
  });
}
