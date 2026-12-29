// Why a cart line can't be ordered as it is, and how much of it the shop has.
import { isPaintItem, singleTinsInColour, tinsLeft } from "./paintCart.js";
import { generateProductPacks, isPackLine, isPackOnly } from "./productPacks.js";
import { formatQty, isLoose } from "./steelPricing.js";
import { isTmtItem, maxTmtQty } from "./tmtCart.js";

const same = (a, b) => Boolean(a && b) && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/** The listing a line was added from. Lines saved by early versions have no listing id and are found by name and shop. */
export const listingOf = (item, products) =>
  products.find((p) => p.id === item.id || p.id === item.productId) ||
  products.find((p) => same(p.name, item.name) && (p.vendorId === item.vendorId || p.vendorName === item.vendorName));

/** What to tell the customer when the line has to go, or "" when it can be ordered */
export function lineProblem(item, products, vendors) {
  const gone = "Not on sale any more. Remove it to go on.";
  if (item.isVendorSuspended === true || item.inStock === false) return gone;
  if (item.sizeUnavailable) return `This ${isPaintItem(item) ? "tin size" : isLoose(item.tmt) ? "size" : "thickness"} is not sold now. Remove this and choose another.`;
  if (item.colorUnavailable) return "The shop doesn't mix this colour now. Remove this and choose again.";
  if (vendors.find((v) => v.id === item.vendorId || same(v.shopName, item.vendorName))?.status === "SUSPENDED") return gone;

  const live = listingOf(item, products);
  if (!live) return ""; // the server checks what this page doesn't know
  if (live.isVendorSuspended === true || live.vendor?.status === "SUSPENDED" || live.vendorStatus === "SUSPENDED" || live.isActive === false) return gone;
  // Added before the shop changed how it sells this
  if (live.tmt && !isTmtItem(item)) return `Now sold by ${isLoose(live.tmt) ? "the CFT" : "thickness"}. Remove this and choose again.`;
  if (live.paint && !item.sizeMl) return "Now sold by tin size. Remove this and choose a size.";
  if (!isPackLine(item) && isPackOnly(live)) return "Sold only in packs now. Remove this and choose a pack.";
  if (isPackLine(item) && !generateProductPacks(live).some((pack) => item.id.endsWith(`-pack-${pack.qty}`))) return "This pack is not sold now. Remove this and choose another.";
  if (live.stockQty !== undefined && Number(live.stockQty) <= 0) return "Out of stock. Remove it to go on.";
  return "";
}

/**
 * How many of this line the shop can still supply, next to the other lines of the same product.
 * Undefined when this page doesn't know the stock: the server checks it.
 */
export function lineLimit(item, items, products) {
  const live = listingOf(item, products);
  if (!live) return undefined;
  if (isTmtItem(item)) {
    const others = items.reduce((sum, i) => sum + (i.productId === item.productId && i.id !== item.id ? Number(i.qty) || 0 : 0), 0);
    return maxTmtQty(item.tmt, live.stockQty) - others;
  }
  const stock = Number(live.stockQty);
  if (!Number.isFinite(stock)) return undefined;
  if (isPaintItem(item)) return tinsLeft(live, { ml: item.sizeMl, single: !item.sizeMl }, items, item.id);
  return Math.floor((stock - singleTinsInColour(items, live.id)) / (isPackLine(item) ? Number(item.packQty) || 1 : 1));
}

/** "Only 40 kg left in stock" when more is asked for than there is, else "" */
export function stockWarning(item, limit) {
  if (limit === undefined || item.qty <= limit) return "";
  if (limit < 1) return "The shop has no more of this. Take something else out, or remove it.";
  return `Only ${isTmtItem(item) ? formatQty(item.tmt.sellBy, limit) : limit} left in stock`;
}
