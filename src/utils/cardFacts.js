// What a product card and the top of a product page say about a listing. Display only.
import { gradeName } from "./martListings.js";
import { sellableGrades } from "./gradePricing.js";
import { parseTinMl, sellableTins, tinLabel } from "./paintPricing.js";
import { discountPercent, realMrp, rupees } from "./priceDisplay.js";
import { generateProductPacks, isPackOnly, lowestPackRate, unitCount, unitParts } from "./productPacks.js";
import { isLoose, lowestSize, NO_SIZE, unitWord } from "./steelPricing.js";

// Words the forms fill in when nothing was chosen; they tell a customer nothing
const EMPTY_WORDS = /^(standard|standard grade|generic|general|na|n\/a|none|-)?$/i;
const real = (text) => (EMPTY_WORDS.test(String(text || "").trim()) ? "" : String(text).trim());

/** The brand, or "" when the shop left a word that names none */
export const brandOf = (product) => real(product.brand);

// The unit after a price: "kg", "bag", "4 L", "piece". A quantity in the unit is kept ("100 CFT", "1kg Pouch"),
// or the price would look like the price of less. Everyone knows a cement bag holds 50 kg. What a box holds is said apart (unitHolds).
export function priceUnit(product) {
  if (product.tmt) return unitWord(product.tmt.sellBy);
  const ml = parseTinMl(product.unit);
  if (ml) return tinLabel(ml);
  const unit = unitParts(product.unit).name.replace(/^50\s*kgs?\s+(bags?)$/i, "$1").replace(/^1\s+(?=[a-z])/i, "");
  return /^[a-z. ]+$/i.test(unit) ? unit.toLowerCase().replace(/^cft$/, "CFT") : unit || "unit";
}

// What one box or bundle holds: "16 Sq. Ft. / 4 Pcs"
export const unitHolds = (product) => (product.tmt ? "" : unitParts(product.unit).holds);

// The one word that tells two products of a brand apart: "Fe 550D", "PPC", "Exterior", "Plaster grade"
export function specOf(product) {
  const { tmt } = product;
  if (tmt && !isLoose(tmt)) return gradeName(product.grade) || "";
  if (isLoose(tmt)) return real(product.grade);
  const name = String(product.name || "").toLowerCase();
  const sub = real(product.subCategoryName);
  if (sub) return sub;
  const brand = brandOf(product);
  return brand && !name.includes(brand.toLowerCase()) ? brand : "";
}

// The least one can order of it, when that is more than one unit
export function minimumOf(product, { tmtMinKg = 0 } = {}) {
  const { tmt } = product;
  if (isLoose(tmt)) return tmt.minQty > 1 ? `Min ${rupees(tmt.minQty)} CFT` : "";
  if (tmt) return tmtMinKg > 0 ? `Min ${rupees(tmtMinKg)} kg` : "";
  const smallest = isPackOnly(product) && generateProductPacks(product).find((p) => p.isBulk);
  if (smallest) return `Min ${unitCount(smallest.qty, product.unit)}`;
  const tins = product.paint ? sellableTins(product.paint) : [];
  if (tins.length > 1) return `${tinLabel(tins[0].ml)} to ${tinLabel(tins[tins.length - 1].ml)}`;
  const grades = product.gradeRates ? sellableGrades(product.gradeRates) : [];
  return grades.length > 1 ? `${grades[0].grade} to ${grades[grades.length - 1].grade}` : "";
}

/**
 * { price, mrp, off, from, unit, holds, spec, min, oneRate }
 * price is the lowest one a customer can pay per unit; from says that other sizes or packs cost more.
 */
export function cardFacts(product, options) {
  const { tmt } = product;
  const size = tmt ? lowestSize(tmt) : null;
  const pack = lowestPackRate(product);
  const lowest = size ? { price: size.rate, mrp: size.mrp } : pack;
  // Sand with one rate has no size to choose, only a quantity
  const oneRate = isLoose(tmt) && size?.mm === NO_SIZE;
  const price = lowest ? lowest.price : Number(product.price || product.suggestedPrice || 100);
  const mrp = lowest ? lowest.mrp : Number(product.mrp || product.masterProduct?.mrp || 0);
  return {
    price,
    mrp: realMrp(price, mrp),
    off: discountPercent(price, mrp),
    from: Boolean(lowest && !oneRate) || (product.paint ? sellableTins(product.paint).length > 1 : false) || (product.gradeRates ? sellableGrades(product.gradeRates).length > 1 : false),
    unit: priceUnit(product),
    holds: unitHolds(product),
    spec: specOf(product),
    min: minimumOf(product, options),
    oneRate,
  };
}
