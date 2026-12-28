// TMT lines in the customer's cart: one line per thickness, always priced together because
// the bulk discount and the delivery charge depend on the total weight (docs/rules.md section 6).
// Sand and gitti (loose material, by the CFT) are lines of the same kind, priced apart from TMT (section 7).
import {
  deliveryCharge, formatQty, isLoose, looseShortfalls, MAX_LOOSE_QTY, MAX_TMT_KG_QTY, nextSlab, priceTmtLines, round2, sizedName, splitLines, unitWord,
} from "./steelPricing.js";
import { generateProductPacks } from "./productPacks.js";
import { isPaintItem, livePaintFields } from "./paintCart.js";

export const isTmtItem = (item) => Boolean(item && item.sizeMm && item.tmt);

// The line id is unique per thickness; productId is the real listing id that checkout needs
export const tmtLineId = (listingId, mm) => `${listingId}::${mm}`;

// Loose material is not counted in stock, so only the size of one order limits it
export const maxTmtQty = (tmt, stockQty) =>
  isLoose(tmt) ? MAX_LOOSE_QTY : Math.min(tmt.sellBy === "PIECE" ? 10000 : MAX_TMT_KG_QTY, Math.max(0, Math.floor(Number(stockQty) || 0)));

export function makeTmtCartItem(product, mm, qty) {
  return {
    id: tmtLineId(product.id, mm),
    productId: product.id,
    masterProductId: product.masterProductId || null,
    name: sizedName(product.name, product.tmt.sellBy, mm),
    baseName: product.name,
    brand: product.brand,
    img: product.images?.[0] || product.img || product.imageUrl || "",
    category: product.category || product.categoryName || "",
    unit: unitWord(product.tmt.sellBy),
    vendorId: product.vendorId,
    vendorName: product.vendorName,
    sizeMm: Number(mm),
    tmt: product.tmt,
    qty,
  };
}

// Fills in the discounted price, weight and MRP of every TMT and loose line. Other items come back untouched.
// tmtVendors: delivery per shop, one entry for its TMT and one for its loose material (loose: true).
// looseShort: loose products still below their shop's minimum order.
export function priceCartItems(items) {
  const tmtItems = items.filter(isTmtItem);
  if (tmtItems.length === 0) return { items, tmtVendors: [], looseShort: [] };
  const parts = splitLines(
    tmtItems.map((i) => ({ id: i.id, listingId: i.productId, vendorId: i.vendorId, mm: i.sizeMm, qty: Number(i.qty) || 0, tmt: i.tmt }))
  );
  const pricedTmt = priceTmtLines(parts.tmt);
  const pricedLoose = priceTmtLines(parts.loose);
  const byId = new Map([pricedTmt, pricedLoose].flatMap((priced) => priced.lines.map((line) => [line.id, { line, priced }])));
  const pricedItems = items.map((item) => {
    const found = byId.get(item.id);
    if (!found || !isTmtItem(item)) return item;
    const { line, priced } = found;
    const kg = priced.listingKg[item.productId] || 0;
    return {
      ...item,
      price: line.unitRate,
      basePrice: line.size?.rate || 0,
      mrp: line.size?.mrp || 0,
      kg: line.kg,
      pct: line.pct,
      listingKg: kg,
      nextStep: line.size ? nextSlab(item.tmt.slabs, kg) : null,
      // The vendor switched this thickness off, or the admin removed it
      sizeUnavailable: !line.size,
    };
  });
  const vendorName = (vendorId) => tmtItems.find((i) => i.vendorId === vendorId)?.vendorName || "";
  const tmtVendors = [[pricedTmt, false], [pricedLoose, true]].flatMap(([priced, loose]) =>
    Object.entries(priced.vendors).map(([vendorId, v]) => ({
      vendorId,
      vendorName: vendorName(vendorId),
      loose,
      kg: v.kg,
      charge: v.charge,
      next: cheaperDelivery(v),
    }))
  );
  const looseShort = looseShortfalls(pricedLoose).map((short) => {
    const first = tmtItems.find((i) => i.productId === short.listingId);
    return { ...short, lineId: first.id, name: first.baseName, vendorName: first.vendorName || "" };
  });
  return { items: pricedItems, tmtVendors, looseShort };
}

// The nearest weight at which this vendor's TMT delivery gets cheaper, or null
export function cheaperDelivery({ kg, charge, rules }) {
  const limits = [...new Set(rules.map((r) => Number(r.limitKg)))].filter((l) => l > kg).sort((a, b) => a - b);
  for (const limit of limits) {
    const next = Math.max(...rules.map((r) => deliveryCharge(r, limit)));
    if (next < charge) return { addKg: round2(limit - kg), charge: next };
  }
  return null;
}

// What the customer pays for delivery, and the goods and delivery of each shop's order. TMT is charged per vendor by weight and stays out of the free-delivery offer,
// in both directions: its value doesn't count, and the offer doesn't make it free.
export function cartDelivery({ items, tmtVendors, baseFee, freeEnabled, threshold }) {
  const tmtVendorIds = new Set(tmtVendors.map((v) => v.vendorId));
  const otherSubtotal = round2(items.filter((i) => !isTmtItem(i)).reduce((sum, i) => sum + (Number(i.price) || 0) * (Number(i.qty) || 1), 0));
  const hasOtherVendors = items.some((i) => !isTmtItem(i) && !tmtVendorIds.has(i.vendorId));
  const isFree = freeEnabled && otherSubtotal >= threshold;
  const tmtCharge = tmtVendors.reduce((sum, v) => sum + v.charge, 0);
  // Each shop sends its own vehicle, so the district fee is per shop. Checkout charges the same (server/src/orderTotals.js).
  const byShop = new Map();
  for (const item of items) {
    const shop = byShop.get(item.vendorId) || { vendorId: item.vendorId, goods: 0, delivery: tmtVendorIds.has(item.vendorId) || isFree ? 0 : baseFee };
    shop.goods += (Number(item.price) || 0) * (Number(item.qty) || 1);
    byShop.set(item.vendorId, shop);
  }
  for (const v of tmtVendors) byShop.get(v.vendorId).delivery += v.charge;
  const shops = [...byShop.values()].map((shop) => ({ ...shop, goods: round2(shop.goods) }));
  const otherShops = shops.filter((shop) => !tmtVendorIds.has(shop.vendorId)).length;
  const otherCharge = isFree ? 0 : baseFee * otherShops;
  return { tmtCharge, otherCharge, charge: tmtCharge + otherCharge, hasOtherVendors, isFree, otherSubtotal, shops, otherShops };
}

// The line at the shop's price today. A cart can be days old, and checkout charges today's price.
// The same object comes back when nothing changed, or when the listing isn't in the catalogue.
export function withLivePrice(item, products) {
  const pack = /^(.*)-pack-(\d+)$/.exec(String(item.id || ""));
  const listingId = isTmtItem(item) || isPaintItem(item) ? item.productId : pack ? pack[1] : item.id;
  const live = products.find((p) => p.id === listingId);
  if (!live) return item;
  let fresh;
  if (isTmtItem(item)) {
    if (!live.tmt || JSON.stringify(live.tmt) === JSON.stringify(item.tmt)) return item;
    fresh = { tmt: live.tmt };
  } else if (isPaintItem(item)) {
    fresh = livePaintFields(item, live);
  } else {
    if (live.tmt || live.paint) return item; // from before it was priced by size: the cart asks to remove it
    const source = pack ? generateProductPacks(live).find((p) => p.qty === Number(pack[2])) : live;
    if (!source || !(Number(source.price) > 0)) return item;
    const price = Number(source.price);
    fresh = { price, basePrice: price, mrp: Math.max(price, Number(source.mrp) || 0), vendorId: live.vendorId || item.vendorId };
  }
  return Object.keys(fresh).every((key) => fresh[key] === item[key]) ? item : { ...item, ...fresh };
}

export const itemQtyText = (item) => (isTmtItem(item) ? formatQty(item.tmt.sellBy, item.qty) : `${item.qty || item.quantity || 1}`);

// Quantity on a placed order or return: "700 kg" or "45 bars" for TMT, otherwise whatever that screen normally shows
export const orderQtyText = (item, fallback) => (item.sellUnit ? formatQty(item.sellUnit, item.quantity ?? item.qty) : fallback);

// Whole bars needed to reach a weight
export const barsFor = (kg, kgPerBar) => Math.ceil(round2(kg / kgPerBar));
