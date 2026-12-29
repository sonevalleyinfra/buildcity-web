// Paint lines in the customer's cart: one line per tin size, quantity in tins (docs/rules.md section 8)
import { resolveColorantRates } from "./colorantRates.js";
import { findTin, maxTins, parseTinMl, sellableTins, tinLitres, tinName, tintedTinPrice } from "./paintPricing.js";

export const isPaintItem = (item) => Boolean(item?.sizeMl);

// The line id is unique per tin (and shade when tinted); productId is the real listing id that checkout needs
export const paintLineId = (listingId, ml, colorCode) => {
  const cleanCode = colorCode && colorCode !== "0001" ? String(colorCode).trim() : "";
  return cleanCode ? `${listingId}::${ml}ml::${cleanCode}` : `${listingId}::${ml}ml`;
};

// Paint cards and pages open the tin picker. A paint whose shop hasn't set tin prices yet offers its one tin.
export const usesTinPicker = (product) =>
  Boolean(product && (product.paint || ((product.tins || []).length > 0 && !product.bulkEnabled)));

export function tinChoices(product) {
  if (product.paint) return sellableTins(product.paint);
  const price = Number(product.price) || 0;
  return price > 0 ? [{ ml: parseTinMl(product.unit), price, mrp: Number(product.mrp) || 0, single: true }] : [];
}

export function makePaintCartItem(product, tin, shade = null) {
  const hasShade = Boolean(shade && shade.code && shade.code !== "0001" && shade.tier !== "white");
  const shadeRates = resolveColorantRates(product);
  const finalPrice = hasShade ? tintedTinPrice(tin.price, tin.ml, shade.tier, shadeRates) : tin.price;
  const finalMrp = hasShade && finalPrice > tin.mrp ? finalPrice : Math.max(finalPrice, tin.mrp);
  const shadeSuffix = hasShade ? ` · ${shade.code} - ${shade.name}` : "";
  const line = {
    id: product.id,
    productId: product.id,
    masterProductId: product.masterProductId || null,
    name: `${product.name}${shadeSuffix}`,
    brand: product.brand,
    img: product.images?.[0] || product.img || product.imageUrl || "",
    category: product.category || product.categoryName || "",
    unit: product.unit,
    vendorId: product.vendorId,
    vendorName: product.vendorName || "District Vendor",
    price: finalPrice,
    basePrice: finalPrice,
    mrp: finalMrp,
    ...(hasShade ? { colorCode: shade.code, colorName: shade.name, colorTier: shade.tier, colorHex: shade.hex || "" } : {}),
  };
  if (tin.single) return line;
  return {
    ...line,
    id: paintLineId(product.id, tin.ml, hasShade ? shade.code : null),
    baseName: product.name,
    name: `${tinName(product.name, tin.ml)}${shadeSuffix}`,
    sizeMl: tin.ml,
    sizeUnavailable: false,
  };
}

// Litres of this listing in the cart, leaving out one line
export const litresInCart = (items, listingId, exceptId) =>
  items.reduce((sum, i) => sum + (isPaintItem(i) && i.productId === listingId && i.id !== exceptId ? tinLitres(i.sizeMl, Number(i.qty) || 0) : 0), 0);

// How many more of a tin the shop can still supply next to what is already in the cart
export function tinsLeft(product, tin, items) {
  const stock = Number(product.stockQty ?? 10000);
  if (!tin.single) return maxTins(tin.ml, stock - litresInCart(items, product.id));
  return Math.max(0, Math.min(10000, Math.floor(stock)) - (Number(items.find((i) => i.id === product.id)?.qty) || 0));
}

export const tinsInCart = (items, listingId) =>
  items.reduce((sum, i) => sum + (i.id === listingId || (isPaintItem(i) && i.productId === listingId) ? Number(i.qty) || 0 : 0), 0);

// What changed in a paint line since it was added
export function livePaintFields(item, live) {
  const tin = findTin(live.paint, item.sizeMl);
  if (!tin) return { sizeUnavailable: true };
  const livePrice = item.colorTier && item.colorTier !== "white"
    ? tintedTinPrice(tin.price, tin.ml, item.colorTier, resolveColorantRates(live))
    : tin.price;
  return {
    price: livePrice,
    basePrice: livePrice,
    mrp: livePrice > tin.mrp ? livePrice : Math.max(livePrice, tin.mrp),
    sizeUnavailable: false,
    vendorId: live.vendorId || item.vendorId,
  };
}
