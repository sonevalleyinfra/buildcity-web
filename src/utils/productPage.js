// What the product page shows: which shop's listing, its facts, and what goes with it. Display only.
import { isAvailable } from "./availability.js";
import { districtProducts, inDistrict, martOfCategory, subCategoryOf } from "./categoryMarts.js";
import { sellableGrades } from "./gradePricing.js";
import { sellableTins, tinLabel } from "./paintPricing.js";
import { countLabel } from "./priceDisplay.js";
import { formatQty, isLoose, sellableSizes, sizeText } from "./steelPricing.js";

const lower = (s) => String(s || "").trim().toLowerCase();

const decoded = (text) => {
  try {
    return decodeURIComponent(text || "").trim();
  } catch {
    return String(text || "").trim();
  }
};

/**
 * The listing an address points to, in the customer's district: { listing, inDistrict }, or null when there is none.
 * A link to a shop in another district opens the same product from a local one. Old links carry the name in place of the id.
 */
export function listingFor(products, key, region) {
  const wanted = decoded(key);
  const local = districtProducts(products, region);
  const sameName = (p) => lower(p.name) === lower(wanted);
  const found = products.find((p) => p.id === wanted) || local.find(sameName) || products.find(sameName);
  if (!found) return null;
  if (inDistrict(found, region)) return { listing: found, inDistrict: true };
  const sameProduct = (p) => (found.masterProductId && p.masterProductId === found.masterProductId) || lower(p.name) === lower(found.name);
  const here = local.find((p) => sameProduct(p) && isAvailable(p)) || local.find(sameProduct);
  return here ? { listing: here, inDistrict: true } : { listing: found, inDistrict: false };
}

const PLACEHOLDER = "photo-1589939705384-5185137a7f0f"; // the stock picture early listings were saved with

/** Every photo of a listing, the main one first */
export function productPhotos(product) {
  const all = Array.isArray(product?.images) && product.images.length > 0 ? product.images : String(product?.imageUrl || "").split(",");
  return [...new Set(all.map((url) => String(url || "").trim()))].filter((url) => url && !url.includes(PLACEHOLDER));
}

// Words the forms fill in when nothing was chosen
const EMPTY_WORDS = /^(standard|standard grade|generic|general|na|n\/a|none|-)?$/i;
const real = (text) => (EMPTY_WORDS.test(String(text || "").trim()) ? "" : String(text).trim());

/** "50kg Bag" -> "50 kg bag", "1 Litre Can" -> "1 litre can". A unit that isn't a size stays as it is written. */
export const unitText = (unit) => {
  const text = String(unit || "").trim();
  return /^\d/.test(text) ? text.replace(/(\d)(?=[a-z])/gi, "$1 ").toLowerCase().replace(/\bcft\b/g, "CFT") : text;
};

const sizesOf = (tmt) => {
  const list = sellableSizes(tmt).map((s) => s.mm);
  return list.length > 0 ? `${list.join(", ")} mm` : "";
};

/** [{ label, value }] for "Details": only what tells a customer something */
export function productFacts(product) {
  const { tmt, paint } = product;
  const mart = martOfCategory(product.categoryName || product.category)?.slug;
  const loose = isLoose(tmt);
  const looseSizes = loose ? sellableSizes(tmt).map((s) => sizeText("CFT", s.mm)).filter(Boolean).join(", ") : "";
  const facts = [
    [loose ? "From" : "Brand", real(product.brand)],
    ["Type", real(product.type)],
    [mart === "paints" ? "Finish" : "Grade", real(product.grade)],
    ...(loose
      ? [["Sizes", looseSizes], ["Measured in", "CFT (cubic feet), loose"], ["Minimum order", formatQty("CFT", tmt.minQty)]]
      : tmt
      ? [["Thicknesses", sizesOf(tmt)], ["Bar length", tmt.barLengthM ? `${tmt.barLengthM} m` : ""]]
      : paint
      ? [["Tin sizes", sellableTins(paint).map((t) => tinLabel(t.ml)).join(", ")]]
      : product.gradeRates
      ? [["Options", sellableGrades(product.gradeRates).map((g) => g.grade).join(", ")], ["Pack", unitText(product.unit)]]
      : [["Pack", unitText(product.unit)]]),
    ["Shop", product.vendorName || ""],
  ];
  return facts.filter(([, value]) => value).map(([label, value]) => ({ label, value }));
}

// What the same job needs next, by the mart the product is in; for paint that is mostly other things from the paint shelf
const mart = (slug) => (p) => martOfCategory(p.categoryName)?.slug === slug;
const says = (...words) => (p) => words.some((w) => lower(`${p.name} ${subCategoryOf(p)}`).includes(w));
const GOES_WITH = {
  cement: [mart("sand"), mart("steel"), mart("paints")],
  steel: [mart("cement"), mart("sand"), mart("hardware")],
  sand: [mart("cement"), mart("steel")],
  paints: [says("primer"), says("putty"), says("waterproof"), says("brush", "roller"), mart("tiles"), mart("cement")],
  tiles: [mart("cement"), mart("plumbing"), mart("paints")],
  plumbing: [mart("tiles"), mart("hardware"), mart("electrical")],
  electrical: [mart("hardware"), mart("paints"), mart("plumbing")],
  hardware: [mart("paints"), mart("plumbing"), mart("electrical")],
};

const others = (product, products, region) =>
  districtProducts(products, region).filter((p) => p.id !== product.id && lower(p.name) !== lower(product.name) && isAvailable(p));

/** What else the job needs, one kind after another, so that sand doesn't push out steel */
export function goesWith(product, products, region, limit = 5) {
  const rows = (GOES_WITH[martOfCategory(product.categoryName)?.slug] || []).map((wants) => others(product, products, region).filter(wants));
  const picked = new Set();
  for (let i = 0; picked.size < limit && rows.some((row) => i < row.length); i++) {
    for (const row of rows) if (row[i] && picked.size < limit) picked.add(row[i]);
  }
  return [...picked];
}

/** Other brands of the same thing: the same sub-category first, then the rest of the mart */
export function similarTo(product, products, region, limit = 5) {
  const slug = martOfCategory(product.categoryName)?.slug;
  const sameMart = others(product, products, region).filter((p) => (slug ? martOfCategory(p.categoryName)?.slug === slug : p.categoryName === product.categoryName));
  const sub = subCategoryOf(product);
  return [...sameMart.filter((p) => subCategoryOf(p) === sub), ...sameMart.filter((p) => subCategoryOf(p) !== sub)].slice(0, limit);
}

/** { average: "4.5", count: "2 reviews" }, or null before the first review */
export function ratingOf(reviews) {
  if (!reviews?.length) return null;
  const sum = reviews.reduce((total, r) => total + (Number(r.rating) || 5), 0);
  return { average: (sum / reviews.length).toFixed(1), count: countLabel(reviews.length, "review") };
}

const DELIVERED = ["DELIVERED", "COMPLETED"];

/** True when one of these orders has brought this product to the customer, who may then review it */
export const hasReceived = (orders, product) =>
  (orders || []).some(
    (order) =>
      DELIVERED.includes(String(order.status || "").toUpperCase()) &&
      (order.items || []).some(
        (i) =>
          [i.vendorProductId, i.productId, i.id].some((id) => id && String(id).startsWith(product.id)) ||
          (product.masterProductId && i.masterProductId === product.masterProductId) ||
          lower(i.name || i.productName).startsWith(lower(product.name))
      )
  );
