// What can be bought right now, and putting it ahead of what can't.
import { maxTins, sellableTins } from "./paintPricing.js";
import { isPackOnly, packsInStock } from "./productPacks.js";
import { isLoose, lowestSize } from "./steelPricing.js";

/** True when a customer can add this listing to the cart today. */
export function isAvailable(p) {
  if (!p) return false;
  if (p.isActive === false || p.inStock === false) return false;
  if (p.isVendorSuspended === true || p.vendor?.status === "SUSPENDED" || p.vendorStatus === "SUSPENDED") return false;
  if (p.tmt && !lowestSize(p.tmt)) return false;
  // A few bags that don't make up one pack can't be ordered, nor a pack that costs more than its MRP
  if (isPackOnly(p)) return packsInStock(p).length > 0;
  // Sand and gitti are not counted (docs/rules.md 7.6)
  if (isLoose(p.tmt) || p.stockQty === undefined || p.stockQty === null) return true;
  // Nor a few litres that don't make up one tin
  if (p.paint) return sellableTins(p.paint).some((tin) => maxTins(tin.ml, p.stockQty) > 0);
  return Number(p.stockQty) > 0;
}

/** Available items first. Otherwise the order stays as it was. */
export const availableFirst = (list, test = isAvailable) => [...list.filter((x) => test(x)), ...list.filter((x) => !test(x))];

const key = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");

// What to search for so that every product of a brand is found: the words its spellings share ("JK" for "JK Super" and
// "JK Cement"). Search looks at the brand as the shop wrote it, so a spelling on sale always finds something.
function searchFor(spellings) {
  const shared = spellings[0].split(/\s+/).filter((word) => spellings.every((s) => key(s).split(" ").includes(key(word))));
  return shared.join(" ") || spellings[0];
}

/**
 * The brands to show, those with something on sale first. `products` are the district's listings; `search` finds the brand's.
 * A brand on sale that isn't in the list is added without a logo, so no vendor's brand is left out.
 */
export function brandsToShow(brands, products) {
  const onSale = new Map(products.filter(isAvailable).map((p) => [key(p.brand), p]).filter(([name]) => name));
  const known = brands.map((b) => {
    const spellings = b.match.filter((m) => onSale.has(m)).map((m) => onSale.get(m).brand.trim());
    return { ...b, available: spellings.length > 0, search: spellings.length > 0 ? searchFor(spellings) : b.name };
  });
  const listed = new Set(brands.flatMap((b) => b.match));
  const others = [...onSale]
    .filter(([name]) => !listed.has(name))
    .map(([, p]) => ({ name: p.brand.trim(), category: p.categoryName || "", logo: null, match: [key(p.brand)], available: true, search: p.brand.trim() }));
  return [...known.filter((b) => b.available), ...others, ...known.filter((b) => !b.available)];
}
