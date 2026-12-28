// The products on the home page.
import { isAvailable } from "./availability.js";
import { cardFacts } from "./cardFacts.js";
import { martOfCategory } from "./categoryMarts.js";

/**
 * The biggest savings on MRP a customer can get today, one category after another, so that no material crowds out the rest.
 * `products` are the district's listings; `limit` is how many the page shows.
 */
export function bestOffers(products, limit) {
  const byCategory = new Map();
  for (const product of products.filter(isAvailable)) {
    const key = martOfCategory(product.categoryName)?.slug || String(product.categoryName || "").toLowerCase();
    if (!byCategory.has(key)) byCategory.set(key, []);
    byCategory.get(key).push({ product, off: cardFacts(product).off });
  }
  const rows = [...byCategory.values()].map((list) => list.sort((a, b) => b.off - a.off));
  rows.sort((a, b) => b[0].off - a[0].off);
  const picked = [];
  for (let i = 0; picked.length < limit && rows.some((row) => i < row.length); i++) {
    for (const row of rows) if (row[i]) picked.push(row[i].product);
  }
  return picked.slice(0, limit);
}
