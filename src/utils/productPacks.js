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

// Packs the customer can choose: the single unit plus the packs this vendor saved.
// Never suggested packs: checkout only sells packs the vendor has priced (server/src/packs.js).
export function generateProductPacks(product) {
  if (!product) return [];

  let rawCustom = product.customPacks || product.custom_packs;
  if (typeof rawCustom === "string") {
    try {
      rawCustom = JSON.parse(rawCustom);
    } catch {}
  }

  const basePrice = Number(product.price) || 100;
  const baseMrp = Number(product.mrp) || basePrice;
  const cleanUnit = product.unit || "Unit";

  // Base 1 unit option for customer selector
  const basePack = {
    qty: 1,
    unitName: cleanUnit,
    label: getStandardPackLabel(cleanUnit),
    price: basePrice,
    mrp: baseMrp,
    savings: Math.max(0, baseMrp - basePrice),
    discountPct: (baseMrp > basePrice && basePrice > 0) ? Math.round(((baseMrp - basePrice) / baseMrp) * 100) : 0,
    perUnitPrice: basePrice,
    isBulk: false,
    stock: product.stockQty !== undefined ? Number(product.stockQty) : 100,
  };

  // STRICT RULE: By default, Bulk Rates MUST BE OFF for all products!
  // ONLY show bulk packs if the vendor has explicitly turned it ON in their listing!
  let isBulkOnByVendor = Boolean(product.bulkEnabled === true || product.bulk_enabled === true);

  if (!isBulkOnByVendor && rawCustom && typeof rawCustom === "object" && !Array.isArray(rawCustom)) {
    if (rawCustom.bulkEnabled === true) {
      isBulkOnByVendor = true;
    }
  }

  // If vendor did NOT turn it on -> ONLY single unit (NO bulk rates)
  if (!isBulkOnByVendor) {
    return [basePack];
  }

  let packsList = [];
  if (rawCustom && typeof rawCustom === "object" && !Array.isArray(rawCustom)) {
    packsList = Array.isArray(rawCustom.packs) ? rawCustom.packs : [];
  } else if (Array.isArray(rawCustom)) {
    packsList = rawCustom;
  }

  // Check if vendor has specifically configured and saved custom packs
  const hasVendorCustomPacks = Array.isArray(packsList) && packsList.length > 0 && packsList.some((pk) => Number(pk.qty) > 1);

  // If vendor enabled custom bulk packs:
  if (hasVendorCustomPacks) {
    const bulkOptions = packsList
      .filter((pk) => Number(pk.qty) > 1)
      .map((pk) => {
        const qty = Number(pk.qty) || 5;
        const price = Number(pk.price) > 0 ? Number(pk.price) : Math.round(basePrice * qty);
        const mrp = Number(pk.mrp) > 0 ? Number(pk.mrp) : Math.round(baseMrp * qty);
        const savings = Math.max(0, mrp - price);
        const discountPct = (mrp > price && price > 0) ? Math.round(((mrp - price) / mrp) * 100) : 0;

        // Named from the product's own unit: a saved label can be wrong ("50 kg" on a 1 kg pouch)
        const label = unitCount(qty, cleanUnit);
        return {
          qty,
          unitName: label,
          label,
          price,
          mrp,
          savings,
          discountPct,
          perUnitPrice: Math.round(price / qty),
          isBulk: true,
          stock: pk.stock !== undefined && pk.stock !== "" ? Number(pk.stock) : Number(product.stockQty ?? 100),
        };
      })
      .sort((a, b) => a.qty - b.qty);

    if (bulkOptions.length > 0) {
      return [basePack, ...bulkOptions];
    }
  }

  return [basePack];
}

export const isCement = (product) => {
  const category = product?.categoryName || (typeof product?.category === "string" ? product.category : product?.category?.name) || "";
  return /cement/i.test(category);
};

// Cement with bulk rates on is sold only in the vendor's packs, never as a single bag.
// Checkout applies the same rule (server/src/packs.js).
export function isPackOnly(product) {
  return !product?.tmt && isCement(product) && generateProductPacks(product).length > 1;
}

// A cart line for a pack: "<listing id>-pack-<units>"
export const isPackLine = (item) => /-pack-\d+$/.test(String(item?.id || ""));

// The packs the shop has enough bags for. Stock that isn't counted is enough for any.
export const packsInStock = (product) =>
  generateProductPacks(product).filter((pack) => (pack.isBulk || !isPackOnly(product)) && pack.qty <= Number(product.stockQty ?? Infinity));

// For cement sold only in packs: the pack with the lowest price per bag that can be ordered today
// (of all its packs when there is too little for any). Null for everything else.
export function cheapestPack(product) {
  if (!isPackOnly(product)) return null;
  const inStock = packsInStock(product);
  const [best] = (inStock.length > 0 ? inStock : generateProductPacks(product).filter((pack) => pack.isBulk))
    .sort((a, b) => a.price / a.qty - b.price / b.qty || a.qty - b.qty);
  return best;
}

export function lowestPackRate(product) {
  const pack = cheapestPack(product);
  return pack && packRateOf(pack);
}
