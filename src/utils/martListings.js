// What TMT Mart shows: the brands on sale in one district, side by side for the same need.
import { findSize, formatQty, lineKg, priceTmtLines, round2, sellableSizes } from "./steelPricing.js";
import { barsFor, isTmtItem, maxTmtQty } from "./tmtCart.js";

// "Fe 550D (High Ductility)", "FE550D" and "Fe-550 D" are one grade to a customer. Null when no Fe grade is given.
export function gradeName(grade) {
  const match = /fe\s*-?\s*(\d{3})\s*(d|s)?(?![a-z])/i.exec(grade || "");
  return match ? `Fe ${match[1]}${(match[2] || "").toUpperCase()}` : null;
}

const sameName = (a, b) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();

// Listings a customer in this district can order. An exact match: "Varanasi" must not bring in "E2E Varanasi".
export function tmtListings(products, region) {
  return (products || []).filter(
    (p) =>
      p.tmt?.ready &&
      p.approvalStatus === "APPROVED" &&
      p.isActive !== false &&
      !p.isVendorSuspended &&
      (p.regionId === region?.id || sameName(p.regionName, region?.name))
  );
}

export const gradesOf = (listings) => [...new Set(listings.map((p) => gradeName(p.grade)).filter(Boolean))].sort();

export const sizesOf = (listings) =>
  [...new Set(listings.flatMap((p) => sellableSizes(p.tmt).map((s) => s.mm)))].sort((a, b) => a - b);

// Two shops selling the same brand count once
export const brandCount = (listings) => new Set(listings.map((p) => p.masterProductId || p.name)).size;

// What one tap on "Add" puts in the load, in the unit the brand is sold by
export const addStep = (tmt) => (tmt.sellBy === "PIECE" ? 10 : 100);

// How many more kg or bars of this listing fit in the cart; its thicknesses share one stock
export function stockLeft(product, cartItems) {
  const inCart = cartItems.filter((i) => isTmtItem(i) && i.productId === product.id).reduce((sum, i) => sum + (Number(i.qty) || 0), 0);
  return Math.max(0, maxTmtQty(product.tmt, product.stockQty) - inCart);
}

// Why a line in the cart can't be ordered as it stands, or null. canLower: a smaller quantity would fix it.
export function lineProblem(line, cartItems, listings, districtName) {
  const product = listings.find((p) => p.id === line.productId);
  if (!product) return { text: `Not on sale in ${districtName} now`, canLower: false };
  if (line.sizeUnavailable) return { text: "This thickness is no longer sold", canLower: false };
  const max = maxTmtQty(product.tmt, product.stockQty);
  if (max < 1) return { text: "Out of stock", canLower: false };
  const inCart = cartItems.filter((i) => isTmtItem(i) && i.productId === product.id).reduce((sum, i) => sum + (Number(i.qty) || 0), 0);
  return inCart > max ? { text: `Only ${formatQty(product.tmt.sellBy, max)} in stock`, canLower: true } : null;
}

// Every brand that sells this thickness, cheapest first, for a load of `kg` with its bulk discount and before delivery.
// Brands sold by the bar are compared by weight. Sold-out ones come last and are never the lowest.
export function compareBrands(listings, mm, kg) {
  const offers = listings.flatMap((product) => {
    const size = findSize(product.tmt, mm);
    if (!size) return [];
    const perBar = product.tmt.sellBy === "PIECE";
    const qty = perBar ? barsFor(kg, size.kgPerBar) : kg;
    const [line] = priceTmtLines([{ listingId: product.id, vendorId: product.vendorId, mm, qty, tmt: product.tmt }]).lines;
    return {
      product,
      size,
      perKg: perBar ? round2(size.rate / size.kgPerBar) : size.rate,
      cost: Math.round((line.total / line.kg) * kg),
      soldOut: maxTmtQty(product.tmt, product.stockQty) < 1,
    };
  });
  offers.sort((a, b) => a.soldOut - b.soldOut || a.cost - b.cost || a.product.name.localeCompare(b.product.name));
  const lowest = offers.find((o) => !o.soldOut)?.cost;
  return offers.map((o) => ({ ...o, extra: lowest === undefined ? 0 : o.cost - lowest, isLowest: !o.soldOut && o.cost === lowest }));
}

// The most kg one shop could load today. Bars are weighed at their thickest size, so this never undersells a shop.
export function shopStockKg(listings, vendorId) {
  return listings
    .filter((p) => p.vendorId === vendorId)
    .reduce((sum, p) => sum + lineKg(p.tmt.sellBy, Math.max(...sellableSizes(p.tmt).map((s) => s.kgPerBar)), maxTmtQty(p.tmt, p.stockQty)), 0);
}

// What the whole load would cost in each other single brand, cheapest first, delivery included.
// Only brands that have every thickness and enough stock. `total` is what the load costs now.
export function loadInOtherBrands(lines, total, listings) {
  return listings
    .filter((product) => !lines.every((line) => line.productId === product.id))
    .flatMap((product) => {
      const perBar = product.tmt.sellBy === "PIECE";
      const swapped = [];
      for (const { sizeMm: mm, kg } of lines) {
        const size = findSize(product.tmt, mm);
        if (!size) return [];
        // Never less steel than the customer has now: up to the next whole kg or bar
        const qty = perBar ? barsFor(kg, size.kgPerBar) : Math.ceil(kg);
        const same = swapped.find((l) => l.mm === mm);
        if (same) same.qty += qty;
        else swapped.push({ mm, qty });
      }
      if (swapped.reduce((sum, l) => sum + l.qty, 0) > maxTmtQty(product.tmt, product.stockQty)) return [];
      const priced = priceTmtLines(swapped.map((l) => ({ ...l, listingId: product.id, vendorId: product.vendorId, tmt: product.tmt })));
      const { kg, charge } = priced.vendors[product.vendorId];
      const cost = Math.round(priced.lines.reduce((sum, l) => sum + l.total, 0) + charge);
      return { product, lines: swapped, kg, cost, saving: total - cost };
    })
    .sort((a, b) => a.cost - b.cost || a.product.name.localeCompare(b.product.name));
}
