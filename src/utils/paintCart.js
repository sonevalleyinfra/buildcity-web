// Paint lines in the customer's cart: one line per tin size and colour, quantity in tins (docs/rules.md section 8)
import { isTintablePaint, nameInColour, readColorantRates, tintedTinPrice } from "./colorantRates.js";
import { findTin, maxTins, parseTinMl, sellableTins, tinLitres, tinName } from "./paintPricing.js";

// A tin size, a colour or both were chosen. The line then has an id of its own, and productId is the listing's.
export const isPaintItem = (item) => Boolean(item?.sizeMl || item?.colorCode);

export const paintLineId = (listingId, ml, shade) =>
  [listingId, ml && `${ml}ml`, shade && `${shade.code} ${shade.tier}`].filter(Boolean).join("::");

// The colour of a line, null for paint as it comes
export const shadeOf = (item) => (item?.colorCode ? { code: item.colorCode, name: item.colorName || "", tier: item.colorTier, hex: item.colorHex || "" } : null);

// "Style Emulsion (20L), colour YR 2052 Deep Mustard" as the product and its colour, for a line each
export function splitColour(name) {
  const at = String(name || "").lastIndexOf(", colour ");
  return at < 0 ? { name } : { name: name.slice(0, at), colour: name.slice(at + 9) };
}

// Paint cards and pages open the tin picker. A paint whose shop hasn't set tin prices yet offers its one tin.
export const usesTinPicker = (product) =>
  Boolean(product && (product.paint || ((product.tins || []).length > 0 && !product.bulkEnabled)));

export function tinChoices(product) {
  if (product.paint) return sellableTins(product.paint);
  const price = Number(product.price) || 0;
  return price > 0 ? [{ ml: parseTinMl(product.unit), price, mrp: Number(product.mrp) || 0, single: true }] : [];
}

// Customers choose a colour together with the tin. Paint in packs of several tins has no tin picker and is sold as it comes.
export const canHaveColour = (product) => isTintablePaint(product) && usesTinPicker(product) && tinChoices(product).some((tin) => tin.ml);

// What the shop asks more for this paint in a colour, or null when customers get it only as it comes
export const colourRates = (product) => (canHaveColour(product) ? readColorantRates(product.colorantRates) : null);

// A tin as the shop sells it, in a colour. The mixing is no part of the MRP, so a dark colour can cost more than that.
export function inColour(tin, shade, rates) {
  const price = shade ? tintedTinPrice(tin.price, tin.ml, shade.tier, rates) : tin.price;
  return { ...tin, price, mrp: Math.max(price, tin.mrp) };
}

export function makePaintCartItem(product, tin, shade = null) {
  const { price, mrp } = inColour(tin, shade, colourRates(product));
  const line = {
    id: product.id,
    productId: product.id,
    masterProductId: product.masterProductId || null,
    name: product.name,
    brand: product.brand,
    img: product.images?.[0] || product.img || product.imageUrl || "",
    category: product.category || product.categoryName || "",
    unit: product.unit,
    vendorId: product.vendorId,
    vendorName: product.vendorName || "District Vendor",
    price,
    basePrice: price,
    mrp,
  };
  if (tin.single && !shade) return line;
  const name = tin.single ? product.name : tinName(product.name, tin.ml);
  return {
    ...line,
    id: paintLineId(product.id, tin.single ? 0 : tin.ml, shade),
    baseName: product.name,
    name: shade ? nameInColour(name, shade) : name,
    ...(tin.single ? {} : { sizeMl: tin.ml }),
    sizeUnavailable: false,
    ...(shade ? { colorCode: shade.code, colorName: shade.name, colorTier: shade.tier, colorHex: shade.hex || "", colorUnavailable: false } : {}),
  };
}

const sumOf = (items, amount) => items.reduce((sum, i) => sum + amount(i), 0);
const qtyOf = (item) => Number(item.qty) || 0;

// Litres of this listing in the cart, leaving out one line
export const litresInCart = (items, listingId, exceptId) =>
  sumOf(items, (i) => (i.sizeMl && i.productId === listingId && i.id !== exceptId ? tinLitres(i.sizeMl, qtyOf(i)) : 0));

// Tins in a colour of a paint with one price. They come out of the same stock as the tins without a colour.
export const singleTinsInColour = (items, listingId, exceptId) =>
  sumOf(items, (i) => (i.colorCode && !i.sizeMl && i.productId === listingId && i.id !== exceptId ? qtyOf(i) : 0));

// How many of a tin the shop can still supply next to what is in the cart, leaving out one line
export function tinsLeft(product, tin, items, exceptId) {
  const stock = Number(product.stockQty ?? 10000);
  if (!tin.single) return maxTins(tin.ml, stock - litresInCart(items, product.id, exceptId));
  const asItComes = exceptId === product.id ? 0 : qtyOf(items.find((i) => i.id === product.id) || {});
  return Math.max(0, Math.min(10000, Math.floor(stock)) - asItComes - singleTinsInColour(items, product.id, exceptId));
}

export const tinsInCart = (items, listingId) =>
  sumOf(items, (i) => (i.id === listingId || (isPaintItem(i) && i.productId === listingId) ? qtyOf(i) : 0));

// The tin of a cart line as the shop sells it now
const tinOf = (item, product) => (item.sizeMl ? findTin(product.paint, item.sizeMl) : product.paint ? null : tinChoices(product)[0]) || null;

// What changed in a paint line since it was added
export function livePaintFields(item, live) {
  const tin = tinOf(item, live);
  if (!tin) return { sizeUnavailable: true };
  const shade = shadeOf(item);
  const rates = shade && colourRates(live);
  if (shade && !rates) return { colorUnavailable: true };
  const { price, mrp } = inColour(tin, shade, rates);
  return { price, basePrice: price, mrp, sizeUnavailable: false, ...(shade ? { colorUnavailable: false } : {}), vendorId: live.vendorId || item.vendorId };
}

// The same tin in the same colour from another shop's listing, null when that shop doesn't sell it
export function samePaintFrom(product, item) {
  const tin = tinOf(item, product);
  const shade = shadeOf(item);
  return tin && (!shade || colourRates(product)) ? makePaintCartItem(product, tin, shade) : null;
}
