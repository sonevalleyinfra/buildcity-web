// Which material a listing is, told from what the shop and the admin wrote. Used by the rate board and the calculator.
import { isLoose } from "./steelPricing.js";

// "50kg Bag" and "Bag" are a bag of cement; a "1kg Pouch" or a "40 kg Bag" can't stand next to them
export function isCementBag(unit) {
  const weight = /(\d+(?:\.\d+)?)\s*(kg|g)\b/i.exec(unit || "");
  return weight ? Number(weight[1]) === 50 && /kg/i.test(weight[2]) : /\bbag\b/i.test(unit || "");
}

/** A 50 kg bag of the cement a building is made of. White cement is for joints and finishing, whatever its bag holds. */
export const isBuildingCement = (product) => isCementBag(product.unit) && !/\bwhite\b/i.test(`${product.name} ${product.type || ""} ${product.subCategoryName || ""}`);

/** "sand", "gitti" or null. They share a category: the sub-category decides, else the product's name. */
export function looseKind(product) {
  if (!isLoose(product.tmt)) return null;
  for (const text of [product.subCategoryName, product.name]) {
    if (/dust/i.test(text || "")) return null;
    if (/sand|balu|baalu|morang|morrum/i.test(text || "")) return "sand";
    if (/gitti|aggregate|crushed|stone|grit/i.test(text || "")) return "gitti";
  }
  return null;
}

/** "fine" for plaster and joints, "coarse" for concrete, null when the listing doesn't say */
export function sandGrade(product) {
  const text = `${product.name} ${product.type || ""} ${product.grade || ""}`;
  if (/plaster|fine/i.test(text)) return "fine";
  return /coarse|morang|concrete|m-?sand|zone/i.test(text) ? "coarse" : null;
}

/** "inside" or "outside" for wall paint; null for enamel, primer, spray and texture, which cover differently */
export function wallPaintPlace(product) {
  const text = `${product.type || ""} ${product.grade || ""} ${product.subCategoryName || ""}`;
  if (/spray|aerosol|texture|enamel|primer|metal|wood|varnish|putty|distemper/i.test(`${text} ${product.name}`)) return null;
  if (/exterior/i.test(text)) return "outside";
  return /interior/i.test(text) ? "inside" : null;
}

/** The job of the home price calculator that tells how much of this product is needed: a key of WORKS, or null. mart: the slug of its mart. */
export function calculatorWork(mart, product) {
  switch (mart) {
    case "cement": return isBuildingCement(product) ? "slab" : null;
    case "steel": return product.tmt && !isLoose(product.tmt) ? "slab" : null;
    case "sand": return !looseKind(product) ? null : looseKind(product) === "sand" && sandGrade(product) === "fine" ? "plaster" : "slab";
    case "paints": return wallPaintPlace(product) ? "paint" : null;
    default: return null;
  }
}
