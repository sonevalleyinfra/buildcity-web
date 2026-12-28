// What the category pages list: the materials on sale in a district, in groups, and the order a customer asks for.
import { availableFirst } from "./availability.js";
import { cardFacts } from "./cardFacts.js";
import { CATEGORY_MARTS, districtProducts, martOfCategory } from "./categoryMarts.js";

const lower = (s) => String(s || "").trim().toLowerCase();

// A category belongs to a mart ("Sand & Gitti", "Crushed Stone") or, when the admin adds a new kind, is a group of its own
const keyOf = (categoryName) => martOfCategory(categoryName)?.slug || lower(categoryName);

/** Every group with something on sale here: [{ key, name, img, to, products }], in the shop's usual order, new kinds last */
export function categoryGroups(products, region) {
  const groups = new Map(CATEGORY_MARTS.map((m) => [m.slug, { key: m.slug, name: m.name, img: m.img, to: `/mart/${m.slug}`, products: [] }]));
  districtProducts(products, region).forEach((p) => {
    const name = String(p.categoryName || "").trim() || "Other";
    const key = keyOf(name);
    if (!groups.has(key)) groups.set(key, { key, name, img: null, to: `/categories?cat=${encodeURIComponent(name)}`, products: [] });
    groups.get(key).products.push(p);
  });
  return [...groups.values()].filter((g) => g.products.length > 0).map((g) => ({ ...g, products: availableFirst(g.products) }));
}

/** The group ?cat= names, whatever an old link calls it; its products are empty when nothing is on sale. Null for "All". */
export function chosenGroup(cat, groups) {
  if (!cat || cat === "All") return null;
  const key = keyOf(cat);
  return groups.find((g) => g.key === key) || { key, name: martOfCategory(cat)?.name || cat, img: null, products: [] };
}

// The first is how the shop shows them and stays out of the address
export const SORTS = [
  { value: "", label: "Recommended" },
  { value: "low", label: "Price: low to high" },
  { value: "high", label: "Price: high to low" },
  { value: "off", label: "Biggest discount" },
];

const SORT_BY = { low: (facts) => facts.price, high: (facts) => -facts.price, off: (facts) => -facts.off };

/** In the order asked for, by the price on the card; what can't be ordered now stays at the end */
export function sortProducts(products, sort) {
  const by = SORT_BY[sort];
  if (!by) return products;
  const ranked = products.map((product) => ({ product, rank: by(cardFacts(product)) })).sort((a, b) => a.rank - b.rank);
  return availableFirst(ranked.map((r) => r.product));
}
