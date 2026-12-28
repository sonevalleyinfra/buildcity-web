// The admin's master products: finding them, spotting entries whose details disagree, and preparing one to be saved.
import { searchProducts } from "./productSearch.js";
import { readSizeRates, unitWord, validateMasterSizeRates } from "./steelPricing.js";
import { detectCategoryType } from "./categoryAttributes.js";

export const tidy = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
const key = (text) => tidy(text).toLowerCase();

// Cement is described by one choice. The type and grade customers read follow from it, so the three can't disagree.
const CEMENT_DETAILS = {
  ppc: { type: "PPC Cement", grade: "PPC (IS 1489 Part 1)" },
  "opc 43": { type: "OPC 43 Cement", grade: "OPC 43 Grade" },
  "opc 53": { type: "OPC 53 Cement", grade: "OPC 53 Grade" },
  psc: { type: "PSC Cement", grade: "PSC (Slag Cement)" },
  "white cement": { type: "White Cement", grade: "White Cement" },
};
export const cementDetails = (subCategoryName) => CEMENT_DETAILS[key(subCategoryName)] || null;

// What a piece of text says the product is, in the names the sub-categories use
const KINDS = {
  cement: [
    ["PPC", /\bppc\b|pozzolana/],
    ["PSC", /\bpsc\b|\bslag\b/],
    ["OPC 53", /\bopc[\s-]*53\b/],
    ["OPC 43", /\bopc[\s-]*43\b/],
    ["OPC", /\bopc\b(?![\s-]*(43|53))/],
    ["White Cement", /\bwhite\b/],
  ],
  paints: [
    ["Wall Putty", /\bputty\b/],
    ["Primer", /\bprimer\b/],
    ["Waterproofing", /waterproofing|damp/],
    ["Enamel & Wood", /\benamel\b|\bvarnish\b|\bwood\b/],
    ["Interior", /\binterior\b/],
    ["Exterior", /\bexterior\b/],
  ],
  steel: [
    ["TMT Bars", /\btmt\b|\brebar\b/],
    ["Binding Wire", /binding wire/],
    ["Structural Steel", /\bangle\b|\bchannel\b|\bcoils?\b|\bstructural\b/],
    ["MS Pipes", /\bpipes?\b/],
  ],
};

const kindsIn = (text, rules) => rules.filter(([, pattern]) => pattern.test(key(text))).map(([name]) => name);
const agrees = (kind, sub) => key(kind) === key(sub) || (kind === "OPC" && key(sub).startsWith("opc"));

const NOT_A_VALUE = /^(verify|authentic|test|todo|na|n\/a|none|-+|\?+)$/i;
const priceOf = (p) => Number(p.suggestedPrice || p.price) || 0;
const unitKey = (unit) => key(unit).replace(/\b(can|bucket|tin)\b/g, "").replace(/\bltr\b/g, "litre").trim();

/** What looks wrong with one product, in words for the admin. An empty list means nothing stood out. */
export function productIssues(product, all = []) {
  const issues = [];
  const category = product.categoryName || product.category?.name || "";
  const sub = tidy(product.subCategoryName);
  const type = tidy(product.type);
  const grade = tidy(product.grade);
  const others = all.filter((p) => p.id !== product.id);
  const sameCategory = others.filter((p) => key(p.categoryName || p.category?.name) === key(category));

  if (category && !sub) issues.push("No sub-category, so customers can't find it with the filters.");

  const rules = KINDS[detectCategoryType(category)];
  // A sub-category the admin added themselves can't be judged
  if (rules && sub && rules.some(([name]) => key(name) === key(sub))) {
    if (detectCategoryType(category) === "cement") {
      // Every part has to agree: a cement is one kind only
      const wrong = [["Name", product.name], ["Type", type], ["Grade", grade]]
        .map(([label, text]) => [label, kindsIn(text, rules).find((k) => !agrees(k, sub))])
        .find(([, kind]) => kind);
      if (wrong) issues.push(`Filed under ${sub}, but the ${wrong[0].toLowerCase()} says ${wrong[1]}.`);
    } else {
      const said = kindsIn(`${product.name} ${type}`, rules);
      if (said.length > 0 && !said.some((k) => agrees(k, sub))) issues.push(`Filed under ${sub}, but it is described as ${said.join(" and ")}.`);
    }
  }

  if (NOT_A_VALUE.test(grade)) issues.push(`"${grade}" is not a grade.`);
  if (type && (NOT_A_VALUE.test(type) || key(type) === key(product.name))) issues.push(`"${type}" is not a type.`);

  const brand = key(product.brand);
  const uses = (name) => sameCategory.filter((p) => key(p.brand) === name).length;
  // Only the rarer spelling is pointed out, not every product of the brand
  const otherSpelling = sameCategory.find((p) => {
    const other = key(p.brand);
    if (!brand || !other || other === brand || !(other.startsWith(`${brand} `) || brand.startsWith(`${other} `))) return false;
    return uses(other) >= uses(brand) + 1;
  });
  if (otherSpelling) issues.push(`Brand is "${tidy(product.brand)}" here but "${tidy(otherSpelling.brand)}" on other products.`);

  if (key(product.name) && others.some((p) => key(p.name) === key(product.name) && key(p.brand) === brand)) issues.push("Another product has the same name and brand.");

  if (!readSizeRates(product.customPacks)) {
    const price = priceOf(product);
    const prices = sameCategory
      .filter((p) => !readSizeRates(p.customPacks) && unitKey(p.unit) === unitKey(product.unit) && priceOf(p) > 0)
      .map(priceOf)
      .sort((a, b) => a - b);
    const usual = prices[Math.floor(prices.length / 2)];
    if (price > 0 && prices.length >= 4 && (price >= usual * 5 || price <= usual / 5)) {
      issues.push(`₹${price.toLocaleString("en-IN")} is far from the usual ₹${usual.toLocaleString("en-IN")} for ${tidy(product.unit)}.`);
    }
  }
  return issues;
}

/**
 * The products to show for a search, a category and a sub-category, with the counts for the filter buttons.
 * flagged: the ids that need checking. toCheck counts them within the search.
 * categories: [{ name, count }], subs: [{ name, count }] of the chosen category, groups: [{ name, items }].
 */
export function browseMaster(products, { query = "", category = "", sub = "", flagged = null, onlyFlagged = false } = {}) {
  const typed = tidy(query);
  let found = products || [];
  let corrected = null;
  if (typed) {
    // The admin's sizes are searchable too, so "12mm" finds the TMT brands that make it
    const listings = found.map((p) => {
      const rates = readSizeRates(p.customPacks);
      return rates ? { ...p, tmt: { ...rates, sizes: rates.sizes.map((s) => ({ ...s, active: true })) }, original: p } : { ...p, original: p };
    });
    const hit = searchProducts(listings, typed);
    found = hit.results.map((p) => p.original);
    corrected = hit.corrected;
  }
  const toCheck = flagged ? found.filter((p) => flagged.has(p.id)) : [];
  if (onlyFlagged) found = toCheck;

  const groupBy = (list, pick, empty) => {
    const groups = new Map();
    for (const p of list) {
      const name = tidy(pick(p)) || empty;
      groups.set(name, [...(groups.get(name) || []), p]);
    }
    return [...groups].map(([name, items]) => ({ name, items, count: items.length })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  };
  const categoryOf = (p) => p.categoryName || p.category?.name;
  const byCategory = groupBy(found, categoryOf, "No category");
  const inCategory = category ? byCategory.find((g) => g.name === category)?.items || [] : found;
  const bySub = category ? groupBy(inCategory, (p) => p.subCategoryName, "No sub-category") : [];
  const groups = !category ? byCategory : sub ? bySub.filter((g) => g.name === sub) : bySub;
  return { total: found.length, toCheck: toCheck.length, shown: groups.reduce((n, g) => n + g.count, 0), corrected, categories: byCategory, subs: bySub, groups };
}

export const imagesOf = (product) => {
  const list = Array.isArray(product?.images) && product.images.length > 0 ? product.images : String(product?.imageUrl || "").split(",");
  return list.map((s) => String(s || "").trim()).filter(Boolean);
};

/** The form's starting values: an existing product, or an empty one */
export const masterDraft = (product) => ({
  name: product?.name || "",
  categoryId: product?.categoryId || "",
  subCategoryName: product?.subCategoryName || "",
  brand: product?.brand || "",
  type: product?.type || "",
  grade: product?.grade || "",
  unit: product?.unit || "",
  suggestedPrice: product ? String(priceOf(product) || "") : "",
  description: product?.description || "",
  images: imagesOf(product),
  customPacks: product?.customPacks || null,
});

/** Checks the form. Returns { value } ready for the server, or { error, field }: what to show and at which field. */
export function checkMasterDraft(draft, { category, subCategories = [], hadImage = true } = {}) {
  const name = tidy(draft.name);
  if (!category) return { error: "Choose a category.", field: "category" };
  const isCement = detectCategoryType(category.name) === "cement";
  const subName = tidy(draft.subCategoryName);
  if (!subName && subCategories.length > 0) return { error: isCement ? "Choose the cement type." : "Choose a sub-category.", field: "sub" };
  if (!name) return { error: "Enter the product name.", field: "name" };
  if (!tidy(draft.brand)) return { error: "Enter the brand.", field: "brand" };

  let customPacks = draft.customPacks;
  let unit = tidy(draft.unit);
  // Optional: null when the admin leaves it empty
  let suggestedPrice = Number(draft.suggestedPrice) || null;
  const sizes = readSizeRates(customPacks);
  if (sizes) {
    const checked = validateMasterSizeRates(sizes);
    if (checked.error) return { error: checked.error };
    customPacks = { ...customPacks, sizeRates: checked.value };
    unit = unitWord(checked.value.sellBy);
    suggestedPrice = Math.min(...checked.value.sizes.map((s) => s.rate));
  }
  if (!unit) return { error: "Enter the unit, for example 50kg Bag.", field: "unit" };
  if (suggestedPrice !== null && !(suggestedPrice > 0)) return { error: "The suggested price can't be below 0. Leave it empty if there is none.", field: "price" };

  const typedImages = (draft.images || []).map((s) => String(s || "").trim());
  const wrongImage = typedImages.findIndex((url) => url && !/^(https?:\/\/|\/)\S+$/i.test(url));
  if (wrongImage >= 0) return { error: "A picture address must start with https://", field: `picture${wrongImage}` };
  const images = typedImages.filter(Boolean);
  if (images.length === 0 && hadImage) return { error: "Add at least one picture.", field: "picture0" };

  const matched = subCategories.find((s) => key(s.name) === key(subName));
  const cement = isCement ? cementDetails(subName) : null;
  return {
    value: {
      name,
      categoryId: category.id,
      categoryName: category.name,
      // "sub-…" ids are made up by this app for default sub-categories the database doesn't have yet
      subCategoryId: matched && !String(matched.id).startsWith("sub-") ? matched.id : null,
      subCategoryName: matched?.name || subName,
      brand: tidy(draft.brand),
      type: cement?.type || tidy(draft.type) || subName || "Standard",
      grade: cement?.grade || tidy(draft.grade) || "Standard Grade",
      unit,
      suggestedPrice,
      imageUrl: images.join(", "),
      images,
      description: String(draft.description || "").trim() || null,
      customPacks: customPacks || null,
    },
  };
}
