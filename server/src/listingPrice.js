// A selling price can't be above its MRP. The forms check the same rule in src/components/listing/priceDraft.js.
const above = (price, mrp) => Number(mrp) > 0 && Number(price) > Number(mrp);
const same = (a, b) => Number(a?.price) === Number(b?.price) && Number(a?.mrp) === Number(b?.mrp);

// next and saved: { price, mrp, customPacks }. Returns the text to show, or null.
// Only prices that differ from `saved` are checked, so an old listing whose MRP is already too low can still
// save its stock. An empty MRP is allowed.
function priceAboveMrp(next, saved) {
  if (above(next.price, next.mrp) && !same(next, saved)) {
    return `The selling price (₹${Number(next.price)}) can't be more than the MRP (₹${Number(next.mrp)}).`;
  }
  const packs = Array.isArray(next.customPacks?.packs) ? next.customPacks.packs : [];
  const savedPacks = Array.isArray(saved?.customPacks?.packs) ? saved.customPacks.packs : [];
  for (const pack of packs) {
    if (above(pack?.price, pack?.mrp) && !same(pack, savedPacks.find((p) => Number(p?.qty) === Number(pack.qty)))) {
      return `The price of a pack of ${Number(pack.qty)} (₹${Number(pack.price)}) can't be more than its MRP (₹${Number(pack.mrp)}).`;
    }
  }
  for (const [size, rate] of Object.entries(next.customPacks?.mmRates || {})) {
    if (rate?.active !== false && above(rate?.price, rate?.mrp) && !same(rate, saved?.customPacks?.mmRates?.[size])) {
      return `The ${size} price (₹${Number(rate.price)}) can't be more than its MRP (₹${Number(rate.mrp)}).`;
    }
  }
  return null;
}

module.exports = { priceAboveMrp };
