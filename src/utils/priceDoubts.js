// Prices that look like a slip of the finger: a digit too many, a pack priced like a single bag. Shown to the people who
// check listings and to the shop itself. Nothing is blocked, because a shop may have its reasons.
import { sellableTins, tinLabel } from "./paintPricing.js";
import { rupees } from "./priceDisplay.js";
import { generateProductPacks, isCement, unitCount } from "./productPacks.js";
import { readSizeRates, sellableSizes, sizeText } from "./steelPricing.js";

const FAR = 0.25;

/** "₹189 is 50% below the suggested ₹380." or "" when it is about what one would expect */
function farFrom(price, expected, what, of = "") {
  if (!(price > 0) || !(expected > 0) || Math.abs(price / expected - 1) <= FAR) return "";
  const ratio = price / expected;
  const gap = ratio >= 2 ? `${Math.round(ratio)} times` : `${Math.round(Math.abs(ratio - 1) * 100)}% ${ratio < 1 ? "below" : "above"}`;
  return `${of}₹${rupees(price)} is ${gap} the ${what} of ₹${rupees(expected)}.`;
}

function rateDoubts(tmt, master) {
  const suggested = new Map((readSizeRates(master?.customPacks)?.sizes || []).map((s) => [Number(s.mm), Number(s.rate)]));
  return sellableSizes(tmt).map((s) => farFrom(s.rate, suggested.get(s.mm), "suggested rate", sizeText(tmt.sellBy, s.mm) ? `${sizeText(tmt.sellBy, s.mm)}: ` : ""));
}

function tinDoubts(paint) {
  const tins = sellableTins(paint).sort((a, b) => a.ml - b.ml);
  return tins.slice(1).map((tin, i) => (tin.price / tin.ml > (tins[i].price / tins[i].ml) * 1.02 ? `The ${tinLabel(tin.ml)} tin costs more per litre than the ${tinLabel(tins[i].ml)} tin.` : ""));
}

function packDoubts(listing) {
  return generateProductPacks(listing).filter((pack) => pack.isBulk).map((pack) => {
    const name = unitCount(pack.qty, listing.unit);
    const mrp = Number(listing.mrp) * pack.qty;
    if (mrp > 0 && pack.price > mrp) return `${name} for ₹${rupees(pack.price)} is more than their MRP of ₹${rupees(mrp)}.`;
    const each = pack.price / pack.qty;
    if (!isCement(listing) && each > Number(listing.price)) return `${name} cost more each than a single one.`;
    return farFrom(each, Number(listing.price), "price", `In a pack of ${pack.qty}, `);
  });
}

/** listing as the screens have it; master: its product in the catalogue. Returns the texts to show, [] when all is well. */
export default function priceDoubts(listing, master) {
  if (listing.tmt) return rateDoubts(listing.tmt, master).filter(Boolean);
  if (listing.paint) return tinDoubts(listing.paint).filter(Boolean);
  const [price, mrp] = [Number(listing.price), Number(listing.mrp)];
  const main = mrp > 0 && price > mrp ? `₹${rupees(price)} is more than the MRP of ₹${rupees(mrp)}.` : farFrom(price, Number(master?.suggestedPrice), "suggested price");
  return [main, ...packDoubts(listing)].filter(Boolean);
}
