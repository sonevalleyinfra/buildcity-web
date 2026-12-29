// "Shop by category" on the home page: each category opens a mart that lists everything on sale in it.
import { inferSubCategoryName } from "../data/subcategoriesData.js";

// words: what the category is called in the catalogue; the admin may name it "Sand & Gitti" or "Crushed Stone"
export const CATEGORY_MARTS = [
  { slug: "cement", name: "Cement", img: "/categories/marts/cement.webp", words: ["cement"] },
  { slug: "steel", name: "Steel & TMT", img: "/categories/marts/steel.webp", words: ["steel", "tmt", "rebar"] },
  { slug: "paints", name: "Paints", img: "/categories/marts/paints.webp", words: ["paint"] },
  { slug: "sand", name: "Sand & Aggregates", img: "/categories/marts/sand.webp", words: ["sand", "gitti", "aggregate", "crushed"] },
  { slug: "electrical", name: "Electrical", img: "/categories/marts/electrical.webp", words: ["electric", "wire"] },
  { slug: "tiles", name: "Tiles & Sanitary", img: "/categories/marts/tiles.webp", words: ["tile", "marble", "granite", "sanitary", "bath"] },
  { slug: "plumbing", name: "Plumbing", img: "/categories/marts/plumbing.webp", words: ["plumb", "pipe"] },
  { slug: "hardware", name: "Hardware", img: "/categories/marts/hardware.webp", words: ["hardware", "tool"] },
];

export const findCategoryMart = (slug) => CATEGORY_MARTS.find((m) => m.slug === slug) || null;

/** The mart a category belongs to; each category is in one mart only */
export const martOfCategory = (categoryName) => {
  const name = String(categoryName || "").toLowerCase();
  return CATEGORY_MARTS.find((m) => m.words.some((w) => name.includes(w))) || null;
};

const lower = (s) => String(s || "").trim().toLowerCase();

/** From a shop in this district. An exact match, as in TMT Mart: "Varanasi" must not match "Varanasi Rural". */
export const inDistrict = (p, region) =>
  Boolean((region?.id && p.regionId === region.id) || (region?.name && lower(p.regionName || p.vendor?.region?.name) === lower(region.name)));

/** Everything a customer in this district can see: approved, switched on, and from a shop in it */
export const districtProducts = (products, region) =>
  (products || []).filter((p) => p.approvalStatus === "APPROVED" && p.isActive !== false && !p.isVendorSuspended && inDistrict(p, region));

/** What a customer in this district finds in a mart */
export const martProducts = (products, region, slug) => districtProducts(products, region).filter((p) => martOfCategory(p.categoryName)?.slug === slug);

export const subCategoryOf = (p) => p.subCategoryName || p.masterProduct?.subCategoryName || inferSubCategoryName(p.categoryName, p) || "";

/** The sub-categories that have products, the largest first: [{ name, count }] */
export function subCategoryCounts(products) {
  const counts = new Map();
  products.forEach((p) => {
    const name = subCategoryOf(p);
    if (name) counts.set(name, (counts.get(name) || 0) + 1);
  });
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}
