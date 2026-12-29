// What WhatsApp, Facebook, Telegram, X, LinkedIn and Slack show of a product's link: its photo and name. They read the
// head of a page without running it, so vercel.json sends them here, and only them: people and search engines get the site.
// No price in it: the shared message has one, and a preview keeps what it said on the day it was made.
const SITE = "https://www.buildcity.in";

// The same words and picture as in index.html, for a product that is no longer on sale
const GENERAL = {
  title: "BuildCity - Construction Materials Direct to Site",
  text: "Cement, TMT bars, sand, gitti and paint from local shops in Varanasi, delivered to your site the same day.",
  photo: `${SITE}/share.jpg`,
};

// The whole photo in the wide shape of a preview, light enough for WhatsApp. A listing can have several, "one, two".
const CLOUDINARY = /^(https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/)([^\s,]+)$/;
function widePhoto(listing) {
  const [first] = String(listing.imageUrl || listing.masterProduct?.imageUrl || "").split(",");
  const parts = first.trim().match(CLOUDINARY);
  return parts ? `${parts[1]}c_pad,b_auto:border,w_1200,h_630,f_jpg,q_auto/${parts[2]}` : GENERAL.photo;
}

function productPreview(listing) {
  if (!listing) return GENERAL;
  const district = listing.vendor?.region?.name || listing.regionName;
  return { title: listing.name, text: `See today's price on BuildCity. Same-day delivery${district ? ` in ${district}` : ""}.`, photo: widePhoto(listing) };
}

// Names are typed by shops: nothing in them may become part of the page
const safe = (text) => String(text).replace(/[&<>"'`=]/g, (c) => `&#${c.charCodeAt(0)};`);

const page = ({ title, text, photo }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${safe(title)}</title>
<meta name="description" content="${safe(text)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="BuildCity">
<meta property="og:title" content="${safe(title)}">
<meta property="og:description" content="${safe(text)}">
<meta property="og:image" content="${safe(photo)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
</head>
<body><a href="${SITE}/">${safe(title)}</a></body>
</html>
`;

/** GET /api/v1/share/product/:id. catalogue: the public one, so nothing shows that customers can't see. */
const sharePreview = (catalogue) => async (req, res) => {
  const listing = await catalogue.get().then(({ body }) => JSON.parse(body).listings.find((l) => l.id === req.params.id), () => null);
  res.set({ "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'", Vary: "User-Agent" });
  res.type("html").send(page(productPreview(listing)));
};

module.exports = { productPreview, sharePreview };
