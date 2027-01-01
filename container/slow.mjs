/**
 * SLOWED, AND STILL SMOOTH (decision 236). A clip slowed to half its speed has
 * half as many pictures a second. One filmed at sixty has enough of them; one
 * filmed at thirty or twenty-four showed each picture twice, which stutters.
 * The ones between are made from the two either side, by where things in them
 * are going.
 *
 * Tried on six stretches of The Plow That Broke the Plains with every second
 * picture taken out, against the ones taken out: showing one twice was the
 * furthest from them every time, laying one over the other was nearer, and
 * this was nearest in four of the six and a hair behind in two. It costs about
 * ten seconds for a four-second shot at full size.
 */
export const ENOUGH = 28;
const num = (n) => typeof n === "number" && Number.isFinite(n);
/** What to put after a slowed clip has been brought to its size: nothing where it has pictures enough, or where nobody knows how many it has. */
export const smoothed = (rate, fps) => (num(rate) && num(fps) && rate > 0 && rate < 1 && fps >= 5 && fps * rate < ENOUGH ? "minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=fdiff" : "");
/** How many pictures a second ffprobe says a file has: "24000/1001". */
export const fpsOf = (s) => { const m = /^(\d+)\/(\d+)$/.exec(String(s ?? "").trim()), n = m && Number(m[2]) ? Number(m[1]) / Number(m[2]) : 0; return n >= 5 && n <= 240 ? n : undefined; };
