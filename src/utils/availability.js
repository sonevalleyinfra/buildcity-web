// What can be bought right now, and putting it ahead of what can't.
import { lowestSize } from "./steelPricing.js";

/** True when a customer can add this listing to the cart today. */
export function isAvailable(p) {
  if (!p) return false;
  if (p.isActive === false || p.inStock === false) return false;
  if (p.isVendorSuspended === true || p.vendor?.status === "SUSPENDED" || p.vendorStatus === "SUSPENDED") return false;
  if (p.tmt && !lowestSize(p.tmt)) return false;
  return p.stockQty === undefined || p.stockQty === null || Number(p.stockQty) > 0;
}

/** Available items first. Otherwise the order stays as it was. */
export const availableFirst = (list, test = isAvailable) => [...list.filter((x) => test(x)), ...list.filter((x) => !test(x))];

const key = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");

/**
 * The brands to show, those with something on sale first. `products` are the district's listings.
 * A brand on sale that isn't in the list is added without a logo, so no vendor's brand is left out.
 */
export function brandsToShow(brands, products) {
  const onSale = new Map(products.filter(isAvailable).map((p) => [key(p.brand), p]).filter(([name]) => name));
  const known = brands.map((b) => ({ ...b, available: b.match.some((m) => onSale.has(m)) }));
  const listed = new Set(brands.flatMap((b) => b.match));
  const others = [...onSale]
    .filter(([name]) => !listed.has(name))
    .map(([, p]) => ({ name: p.brand.trim(), category: p.categoryName || "", logo: null, match: [key(p.brand)], available: true }));
  return [...known.filter((b) => b.available), ...others, ...known.filter((b) => !b.available)];
}
