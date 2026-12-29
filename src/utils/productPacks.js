/**
 * A unit as the admin typed it, in two parts: "Box (16 Sq. Ft. / 4 Pcs)" -> { name: "Box", holds: "16 Sq. Ft. / 4 Pcs" },
 * "Per Quintal (100kg)" -> { name: "Quintal", holds: "100kg" }, "Per Piece / Fitting" -> { name: "Piece", holds: "" }.
 */
export function unitParts(unit) {
  const text = String(unit || "").trim().replace(/^per\s+/i, "").replace(/^(piece)\s*\/.*$/i, "$1");
  const [, name, holds] = /^(.+?)\s*\((.*)\)$/.exec(text) || [null, text, ""];
  return { name, holds: /^\d/.test(holds) ? holds : "" };
}

// One unit by name: "50kg Bag" -> "1 bag (50kg)", "Box (16 Sq. Ft. / 4 Pcs)" -> "1 box (16 Sq. Ft. / 4 Pcs)", "20 Litre" -> "20 Litre"
export function getStandardPackLabel(unit) {
  const { name, holds } = unitParts(unit);
  const [, size, word] = /^([\d.,]+\s*(?:kgs?|gm?|ml|litres?|ltr|l))\s+([a-z]+)$/i.exec(name) || [];
  if (word) return `1 ${word.toLowerCase()} (${size})`;
  const one = /^\d/.test(name) ? name : `1 ${name.toLowerCase() || "unit"}`;
  return holds ? `${one} (${holds})` : one;
}

// "50kg Bag" -> "bag", "1kg Pouch" -> "pouch". A unit that is only a measure ("20 Litre") has no such word: "pack".
export function unitWordOf(unit) {
  const word = unitParts(unit || "Unit").name.replace(/^[\d.,]+\s*(kgs?|gm?|ml|litres?|ltr|l)?\b\s*/i, "").trim().toLowerCase();
  return /^[a-z]+$/.test(word) ? word : "pack";
}

// "1 bag", "20 bags", "5 pouches"
export function unitCount(n, unit) {
  const word = unitWordOf(unit);
  return `${Number(n).toLocaleString("en-IN")} ${Number(n) === 1 ? word : /(s|x|ch|sh)$/.test(word) ? `${word}es` : `${word}s`}`;
}

// Price and MRP of one unit in a pack, with paise
export function packRateOf(pack) {
  const perUnit = (amount) => Math.round((amount / pack.qty) * 100) / 100;
  return { price: perUnit(pack.price), mrp: perUnit(pack.mrp) };
}

const asPack = (qty, label, price, mrp) => ({
  qty,
  unitName: label,
  label,
  price,
  mrp,
  discountPct: mrp > price && price > 0 ? Math.round(((mrp - price) / mrp) * 100) : 0,
  isBulk: qty > 1,
});

const priceOf = (product) => Number(product.price) || 100;
const mrpOf = (product) => Number(product.mrp) || priceOf(product);

/** Every pack the shop has switched on, smallest first, also those customers don't see (isAboveMrp). For the staff's screens. */
export function savedPacks(product) {
  let saved = product?.customPacks || product?.custom_packs;
  if (typeof saved === "string") {
    try {
      saved = JSON.parse(saved);
    } catch {}
  }
  // Packs are off until the shop switches them on
  if (!saved || !(product.bulkEnabled === true || product.bulk_enabled === true || saved.bulkEnabled === true)) return [];
  const list = Array.isArray(saved) ? saved : saved.packs;
  return (Array.isArray(list) ? list : [])
    .filter((pk) => Number(pk.qty) > 1)
    .map((pk) => {
      const qty = Number(pk.qty);
      const price = Number(pk.price) > 0 ? Number(pk.price) : Math.round(priceOf(product) * qty);
      const mrp = Number(pk.mrp) > 0 ? Number(pk.mrp) : Math.round(mrpOf(product) * qty);
      // Named from the product's own unit: a saved label can be wrong ("50 kg" on a 1 kg pouch)
      return asPack(qty, unitCount(qty, product.unit || "Unit"), price, mrp);
    })
    .sort((a, b) => a.qty - b.qty);
}

/**
 * More than the MRP of all its units: a zero too many, or a price from before the forms checked it. The rupee is for
 * rounding. An MRP that is no more than the price was never filled in. Same rule in server/src/packs.js.
 */
export const isAboveMrp = ({ price, mrp }, pack) => Number(mrp) > Number(price) && pack.price > Number(mrp) * pack.qty + 1;

// Packs the customer can choose: the single unit plus the packs this vendor saved.
// Never suggested packs: checkout only sells packs the vendor has priced (server/src/packs.js).
export function generateProductPacks(product) {
  if (!product) return [];
  const unit = product.unit || "Unit";
  const single = { ...asPack(1, getStandardPackLabel(unit), priceOf(product), mrpOf(product)), unitName: unit };
  return [single, ...savedPacks(product).filter((pack) => !isAboveMrp(product, pack))];
}

export const isCement = (product) => {
  const category = product?.categoryName || (typeof product?.category === "string" ? product.category : product?.category?.name) || "";
  return /cement/i.test(category);
};

// Cement with bulk rates on is sold only in the vendor's packs, never as a single bag.
// Checkout applies the same rule (server/src/packs.js).
export function isPackOnly(product) {
  return !product?.tmt && isCement(product) && savedPacks(product).length > 0;
}

// A cart line for a pack: "<listing id>-pack-<units>"
export const isPackLine = (item) => /-pack-\d+$/.test(String(item?.id || ""));

// The packs the shop has enough bags for. Stock that isn't counted is enough for any.
export const packsInStock = (product) =>
  generateProductPacks(product).filter((pack) => (pack.isBulk || !isPackOnly(product)) && pack.qty <= Number(product.stockQty ?? Infinity));

// For cement sold only in packs: the pack with the lowest price per bag that can be ordered today
// (of all its packs when there is too little for any). Null for everything else, and when none is on sale.
export function cheapestPack(product) {
  if (!isPackOnly(product)) return null;
  const inStock = packsInStock(product);
  const [best] = (inStock.length > 0 ? inStock : generateProductPacks(product).filter((pack) => pack.isBulk))
    .sort((a, b) => a.price / a.qty - b.price / b.qty || a.qty - b.qty);
  return best || null;
}

export function lowestPackRate(product) {
  const pack = cheapestPack(product);
  return pack && packRateOf(pack);
}
