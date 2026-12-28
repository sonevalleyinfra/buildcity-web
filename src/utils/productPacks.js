// ye helper product ki category, name aur unit ke hisaab se default rule-based packaging packs generate karta hai
export function getDefaultPacksForProduct(product) {
  if (!product) return [];

  const basePrice = Number(product.price) || 100;
  const baseMrp = Number(product.mrp) || basePrice;

  // Category aur name ko normalize karte hai taaki category ke hisaab se unit set ho sake
  const catRaw = (
    (typeof product.category === "string" ? product.category : product.category?.name) ||
    product.categoryName ||
    (typeof product.masterProduct?.category === "string" ? product.masterProduct?.category : product.masterProduct?.category?.name) ||
    product.masterProduct?.categoryName ||
    ""
  ).toLowerCase().trim();

  const nameLower = (product.name || "").toLowerCase().trim();
  const rawUnit = (product.unit || "").trim();
  const unitLower = rawUnit.toLowerCase();

  // Category detection logic
  const isPaint =
    catRaw.includes("paint") ||
    catRaw.includes("coating") ||
    catRaw.includes("primer") ||
    catRaw.includes("distemper") ||
    catRaw.includes("varnish") ||
    catRaw.includes("waterproof") ||
    nameLower.includes("paint") ||
    nameLower.includes("emulsion") ||
    nameLower.includes("apex") ||
    nameLower.includes("royale") ||
    nameLower.includes("distemper") ||
    nameLower.includes("primer") ||
    nameLower.includes("tractor") ||
    nameLower.includes("nerolac") ||
    nameLower.includes("berger") ||
    nameLower.includes("asian paints") ||
    nameLower.includes("dr fixit") ||
    nameLower.includes("thinner");

  const isCement =
    !isPaint &&
    (catRaw.includes("cement") ||
      catRaw.includes("putty") ||
      catRaw.includes("mortar") ||
      nameLower.includes("cement") ||
      nameLower.includes("ppc") ||
      nameLower.includes("opc") ||
      nameLower.includes("ultratech") ||
      nameLower.includes("ambuja") ||
      nameLower.includes("acc ") ||
      nameLower.includes("birla") ||
      nameLower.includes("jk super") ||
      unitLower.includes("bag") ||
      unitLower.includes("50 kg") ||
      unitLower.includes("50kg"));

  const isSteel =
    !isPaint &&
    !isCement &&
    (catRaw.includes("steel") ||
      catRaw.includes("rebar") ||
      catRaw.includes("tmt") ||
      catRaw.includes("iron") ||
      nameLower.includes("steel") ||
      nameLower.includes("tiscon") ||
      nameLower.includes("tmt") ||
      nameLower.includes("rebar") ||
      nameLower.includes("saria") ||
      nameLower.includes("kamdhenu") ||
      nameLower.includes("jindal"));

  const isTile =
    !isPaint &&
    !isCement &&
    !isSteel &&
    (catRaw.includes("tile") ||
      catRaw.includes("marble") ||
      catRaw.includes("granite") ||
      catRaw.includes("floor") ||
      nameLower.includes("tile") ||
      nameLower.includes("vitrified") ||
      nameLower.includes("ceramic"));

  const isAggregate =
    !isPaint &&
    !isCement &&
    !isSteel &&
    (catRaw.includes("stone") ||
      catRaw.includes("aggregate") ||
      catRaw.includes("sand") ||
      catRaw.includes("gitti") ||
      catRaw.includes("morang") ||
      nameLower.includes("sand") ||
      nameLower.includes("gitti") ||
      nameLower.includes("crushed stone") ||
      nameLower.includes("aggregate") ||
      nameLower.includes("balu") ||
      nameLower.includes("morang") ||
      nameLower.includes("bajri"));

  // Ab category ke hisaab se packaging units aur bulk multipliers (minimum 5 se shuru)
  let cleanUnit = "Unit";
  let packMultipliers = [5, 10, 20, 50];
  let customLabels = null;

  if (isPaint) {
    // Paint ke bulk packs: 5L, 10L, 20L, 50L
    cleanUnit = "1 Litre";
    packMultipliers = [5, 10, 20, 50];
    customLabels = {
      5: "5 Litre (Bucket)",
      10: "10 Litre (Bucket)",
      20: "20 Litre (Drum)",
      50: "50 Litre (Commercial)",
    };
  } else if (isCement) {
    // Cement aur Putty 50 kg Bag packaging: minimum 5 bags se bulk packs
    cleanUnit = "50 kg";
    packMultipliers = [5, 10, 20, 50, 100];
    customLabels = {
      5: "50 kg, Pack of 5",
      10: "50 kg, Pack of 10",
      20: "50 kg, Pack of 20",
      50: "50 kg, Pack of 50",
      100: "50 kg, Pack of 100",
    };
  } else if (isSteel) {
    if (unitLower.includes("piece") || unitLower.includes("pc") || unitLower.includes("rod") || unitLower.includes("bar")) {
      cleanUnit = "1 Piece";
      packMultipliers = [5, 10, 25, 50, 100];
      customLabels = {
        5: "1 Bundle (5 Pcs)",
        10: "2 Bundles (10 Pcs)",
        25: "5 Bundles (25 Pcs)",
        50: "10 Bundles (50 Pcs)",
        100: "1 Ton Bulk (~100 Pcs)",
      };
    } else {
      cleanUnit = "1 Ton";
      packMultipliers = [3, 5, 10, 20];
      customLabels = {
        3: "3 Ton (Mini Load)",
        5: "5 Ton (Truck Load)",
        10: "10 Ton (Project Bulk)",
        20: "20 Ton (Trailer Load)",
      };
    }
  } else if (isTile) {
    cleanUnit = "1 Box";
    packMultipliers = [5, 10, 25, 50];
    customLabels = {
      5: "5 Boxes",
      10: "10 Boxes",
      25: "25 Boxes",
      50: "50 Boxes",
    };
  } else if (isAggregate) {
    if (unitLower.includes("cft")) {
      cleanUnit = "100 CFT";
      packMultipliers = [5, 10, 20, 50];
    } else {
      cleanUnit = "1 Ton";
      packMultipliers = [5, 10, 20, 50];
      customLabels = {
        5: "5 Ton",
        10: "10 Ton",
        20: "20 Ton",
        50: "50 Ton",
      };
    }
  } else {
    // Baaki general categories (Plumbing, Electrical, Hardware)
    if (unitLower.includes("litre") || unitLower.includes("ltr") || unitLower.includes("liter")) {
      cleanUnit = "1 Litre";
      packMultipliers = [5, 10, 20, 50];
    } else if (unitLower.includes("ton")) {
      cleanUnit = "1 Ton";
      packMultipliers = [5, 10, 20, 50];
    } else if (unitLower.includes("50 kg") || unitLower.includes("bag")) {
      cleanUnit = "50 kg";
      packMultipliers = [5, 10, 20, 50, 100];
    } else if (unitLower.includes("kg")) {
      cleanUnit = "1 Kg";
      packMultipliers = [5, 10, 25, 50];
    } else if (unitLower.includes("bundle")) {
      cleanUnit = "1 Bundle";
      packMultipliers = [5, 10, 20, 50];
    } else {
      cleanUnit = rawUnit && rawUnit.toLowerCase() !== "unit" ? rawUnit : "1 Piece";
      packMultipliers = [5, 10, 20, 50];
    }
  }

  return packMultipliers.map((qty) => {
    // Bulk discount logic: quantity badhne par extra discount rate
    let bulkDiscountRate = 0.02;
    if (qty >= 100) bulkDiscountRate = 0.08;
    else if (qty >= 50) bulkDiscountRate = 0.06;
    else if (qty >= 20) bulkDiscountRate = 0.04;
    else if (qty >= 10) bulkDiscountRate = 0.03;

    const unitDiscountedPrice = basePrice * (1 - bulkDiscountRate);
    const finalPrice = Math.round(unitDiscountedPrice * qty);
    const finalMrp = Math.round(baseMrp * qty);
    const savings = Math.max(0, finalMrp - finalPrice);
    const discountPct = Math.round(((finalMrp - finalPrice) / finalMrp) * 100);

    const label =
      customLabels && customLabels[qty]
        ? customLabels[qty]
        : `${cleanUnit}, Pack of ${qty}`;

    return {
      qty,
      unitName: cleanUnit,
      label,
      price: finalPrice,
      mrp: finalMrp,
      savings,
      discountPct,
      perUnitPrice: Math.round(finalPrice / qty),
      isBulk: true,
    };
  });
}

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

// Steel TMT Rebar Diameter Specs & Weight Multipliers (Max 20mm)
export const STEEL_DIAMETERS = ["8mm", "10mm", "12mm", "16mm", "20mm"];

export const STEEL_DIAMETER_FACTORS = {
  "8mm": 0.72,
  "10mm": 1.0,
  "12mm": 1.44,
  "16mm": 2.56,
  "20mm": 4.0,
};

export function getDiameterPrice(basePrice, targetDia = "12mm", baseDia = "10mm") {
  const p = Number(basePrice) || 680;
  const targetFactor = STEEL_DIAMETER_FACTORS[targetDia] || 1.0;
  const baseFactor = STEEL_DIAMETER_FACTORS[baseDia] || 1.0;
  return Math.round((p * targetFactor) / baseFactor);
}

export function getDefaultMmRates(basePrice, baseMrp, baseDia = "10mm") {
  const p = Number(basePrice) || 680;
  const m = Number(baseMrp) || Math.round(p * 1.2);
  const rates = {};
  for (const dia of STEEL_DIAMETERS) {
    rates[dia] = {
      active: true,
      price: getDiameterPrice(p, dia, baseDia),
      mrp: getDiameterPrice(m, dia, baseDia),
    };
  }
  return rates;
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
