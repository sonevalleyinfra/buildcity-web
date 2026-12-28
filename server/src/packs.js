// Bulk packs ("Pack of 5"). The vendor sets a price per pack; orders, stock and returns count single units.

// Cart ids from the app: "<listing id>", then "-12mm" for a diameter and "-pack-5" for a pack of 5 units
function parseCartId(id) {
  const [, listingId, diameter, units] = /^(.*?)(?:-(\d+mm))?(?:-pack-(\d+))?$/s.exec(String(id || ""));
  return { listingId, diameter: diameter || null, packUnits: units ? Number(units) : null };
}

// The packs the vendor has switched on: [{ qty, price }]
function packsOf(listing) {
  const cp = listing.customPacks;
  const packs = Array.isArray(cp) ? cp : cp?.bulkEnabled === true && Array.isArray(cp.packs) ? cp.packs : [];
  return packs
    .filter((p) => Number(p?.qty) > 1)
    .map((p) => ({ qty: Number(p.qty), price: Number(p.price) > 0 ? Number(p.price) : Math.round(Number(listing.price) * Number(p.qty)) }));
}

// What the vendor charges for a pack of this many units, or null if they don't sell it.
// Two packs of the same size: the one at the price the customer saw.
function packPrice(listing, units, shownPrice) {
  const prices = packsOf(listing).filter((p) => p.qty === units).map((p) => p.price);
  return prices.find((p) => samePrice(p, shownPrice)) ?? prices[0] ?? null;
}

// Cement with bulk rates on is sold only in the vendor's packs, never as a single bag.
// The app hides the single bag by the same rule (src/utils/productPacks.js, isPackOnly).
function soldInPacksOnly(listing) {
  return /cement/i.test(listing.categoryName || "") && packsOf(listing).length > 0;
}

// The app rounds pack prices to whole rupees
const samePrice = (real, shown) => Math.abs(real - Number(shown)) < 1;

module.exports = { packsOf, parseCartId, packPrice, samePrice, soldInPacksOnly };
