/**
 * EVERY PIECE OF A VIDEO ON ONE CLOCK (decision 254).
 *
 * Pieces are joined as they are, without being made again, and that only works
 * when every one of them counts time the same way: thirty pictures a second,
 * 15360 ticks to the second. Left to itself ffmpeg works out a piece's rate
 * from the first of its pictures, and one section of a fourteen-minute video
 * came out at 29.83 on a clock of its own. It played perfectly by itself. In
 * the joined file all 2,658 of its pictures were stamped with one moment, and
 * the picture stood still for 88 seconds while the sound went on (1 Jan 2027).
 * ffmpeg said nothing, and a count of the pictures came out right.
 *
 * So the rate is said and never guessed (ON_CLOCK); a piece is asked what it
 * counts in before it is joined (ticks); and the file that comes out is asked
 * how long any picture in it stays (stays), which is where it would show.
 */
import { open, stat } from "node:fs/promises";

export const RATE = 30, TICKS = 15360;
/** Said on every pass a piece of a video goes through. */
export const ON_CLOCK = ["-r", String(RATE), "-video_track_timescale", String(TICKS)];
/** A picture that stays longer than this is one that stopped. Even a title that doesn't move is thirty pictures a second. */
export const STAYS_MOST_S = 0.5;

const INSIDE = new Set(["moov", "trak", "mdia", "minf", "stbl"]);

/** What an mp4 or mov says about its pictures, from its own index: nothing of the pictures themselves is read, so it is quick on a long file and works on one whose middle has been taken away already. Null where it has none. */
export async function ticks(file) {
  const f = await open(file, "r");
  try {
    const size = (await stat(file)).size, head = Buffer.alloc(16);
    let at = 0, index = null;
    while (at + 8 <= size) {
      await f.read(head, 0, 16, at);
      let long = head.readUInt32BE(0);
      const kind = head.toString("latin1", 4, 8);
      if (long === 1) long = Number(head.readBigUInt64BE(8)); else if (long === 0) long = size - at;
      if (long < 8) break;
      if (kind === "moov") { index = Buffer.alloc(long); await f.read(index, 0, long, at); break; }
      at += long;
    }
    if (!index) return null;
    const tracks = [];
    const walk = (a, b) => {
      while (a + 8 <= b) {
        const long = index.readUInt32BE(a), kind = index.toString("latin1", a + 4, a + 8);
        if (long < 8 || a + long > b) return;
        if (kind === "trak") tracks.push({});
        if (tracks.length) tracks[tracks.length - 1][kind] = a;
        if (INSIDE.has(kind)) walk(a + 8, a + long);
        a += long;
      }
    };
    walk(0, index.length);
    const seen = tracks.find((t) => t.hdlr !== undefined && index.toString("latin1", t.hdlr + 16, t.hdlr + 20) === "vide");
    if (!seen || seen.mdhd === undefined || seen.stts === undefined) return null;
    const per = index.readUInt32BE(seen.mdhd + (index[seen.mdhd + 8] ? 28 : 20)), rows = index.readUInt32BE(seen.stts + 12);
    let t = 0, pictures = 0, longest = 0, from = 0;
    for (let i = 0; i < rows; i++) {
      const n = index.readUInt32BE(seen.stts + 16 + i * 8), each = index.readUInt32BE(seen.stts + 20 + i * 8);
      if (each > longest) { longest = each; from = t; }
      t += n * each; pictures += n;
    }
    return { per, pictures, secs: t / per, longest: longest / per, from: from / per };
  } finally { await f.close(); }
}

/** Whether a piece can be joined to the others as it is. */
export const onClock = (c) => Boolean(c) && c.per === TICKS && c.pictures > 0 && Math.abs(c.pictures - c.secs * RATE) <= 2;

const clockSays = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
/** What is wrong with a finished file's pictures, or nothing. */
export function stands(c) {
  if (!c) return "the finished file couldn't be read back";
  const n = Math.max(1, Math.round(c.longest));
  return c.longest > STAYS_MOST_S ? `the picture would stand still for ${n} second${n === 1 ? "" : "s"} from ${clockSays(c.from)}` : null;
}
