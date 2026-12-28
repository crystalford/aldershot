/** Where a post is (src/film-posts.ts): the one address it has, however it was copied, or null for anything that isn't one. */
const POST = /^https?:\/\/(?:www\.|mobile\.|m\.)?(?:x|twitter)\.com\/(?:#!\/)?(\w{1,20}|i\/web)\/status(?:es)?\/(\d{1,25})(?:[/?#].*)?$/i;
export const postAt = (url: string): string | null => { const m = POST.exec(url.trim()); return m ? `https://x.com/${m[1]}/status/${m[2]}` : null; };
/** Who made a drawing that is a post, as its row says. */
export const BY_LINK = "by link";
