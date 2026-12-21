// Cloudinary sends a smaller, compressed copy of a picture when the link asks for one.
// Links from anywhere else, and links that already ask for a size, are returned unchanged.
const UPLOAD = /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;
const HAS_TRANSFORM = /^[a-z]{1,3}_[^/]+\//;

export function cldImage(url, width) {
  const m = typeof url === "string" ? url.match(UPLOAD) : null;
  if (!m || HAS_TRANSFORM.test(m[2])) return url;
  return `${m[1]}f_auto,q_auto,c_limit,w_${width}/${m[2]}`;
}

// A srcset so the browser picks the width that fits the screen; undefined for other links.
export function cldSrcSet(url, widths) {
  if (cldImage(url, 1) === url) return undefined;
  return widths.map((w) => `${cldImage(url, w)} ${w}w`).join(", ");
}
