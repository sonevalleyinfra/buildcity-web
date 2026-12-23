// Form state for the TMT forms: the admin's size list and the vendor's rates.
import {
  DEFAULT_BAR_LENGTH_M,
  DEFAULT_DELIVERY_LIMIT_KG,
  DEFAULT_LOOSE_MIN_QTY,
  MAX_LOOSE_QTY,
  NO_SIZE,
  isLoose,
  readSizeRates,
  resolveTmt,
  standardBarKg,
  validateListingSizeRates,
} from "../../utils/steelPricing.js";

export const newSize = (mm, barLengthM) => ({ mm, kgPerBar: standardBarKg(mm, barLengthM), rate: "" });

// Starting point for a new TMT brand. The admin removes what the brand doesn't make.
export const emptySizeRates = () => ({
  sellBy: "KG",
  barLengthM: DEFAULT_BAR_LENGTH_M,
  sizes: [8, 10, 12, 16].map((mm) => newSize(mm, DEFAULT_BAR_LENGTH_M)),
});

// Starting point for a loose material (sand, gitti): one rate and no sizes; the admin switches to sizes for gitti
export const emptyLooseRates = () => ({ sellBy: "CFT", minQty: 50, sizes: [{ mm: NO_SIZE, rate: "" }] });

// What a new product in this category starts with (spec from getCategorySpec)
export const emptyRatesFor = (spec) => (spec?.loosePricing ? emptyLooseRates() : emptySizeRates());

// Starts from the vendor's own rates when they exist, otherwise from the admin's suggested rates.
// Returns null for products that aren't priced by thickness.
export function makeTmtDraft(tmt, stockQty) {
  if (!tmt) return null;
  const loose = isLoose(tmt);
  return {
    sellBy: tmt.sellBy,
    // Loose material: the vendor's minimum order, starting from a trolley load and never below the admin's lowest
    ...(loose ? { lowestMinQty: tmt.lowestMinQty, minQty: tmt.ready ? tmt.minQty : Math.max(DEFAULT_LOOSE_MIN_QTY, tmt.lowestMinQty) } : {}),
    sizes: tmt.sizes.map((s) => ({
      mm: s.mm,
      kgPerBar: s.kgPerBar,
      suggested: s.suggested,
      rate: s.rate > 0 ? s.rate : s.suggested,
      mrp: s.mrp > 0 ? s.mrp : s.suggested,
      // A size the admin added later stays off until the vendor switches it on
      active: tmt.ready ? s.active : true,
    })),
    slabs: tmt.slabs.map((s) => ({ ...s })),
    // First time: the vendor has to type the delivery charge, so nobody ships tonnes free by accident
    delivery: tmt.ready ? { ...tmt.delivery } : { limitKg: loose ? DEFAULT_LOOSE_MIN_QTY : DEFAULT_DELIVERY_LIMIT_KG, below: "", above: 0 },
    stockQty: tmt.ready && stockQty !== undefined ? stockQty : "",
  };
}

export const draftForMaster = (masterProduct) =>
  readSizeRates(masterProduct?.customPacks) ? makeTmtDraft(resolveTmt(masterProduct.customPacks, null)) : null;

// { value: { sizeRates, stockQty, price, mrp } } ready to save, or { error } to show
export function checkTmtDraft(draft) {
  // The draft carries the master's sizes and unit; for loose material also the admin's lowest minimum
  const checked = validateListingSizeRates(draft, isLoose(draft) ? { ...draft, minQty: draft.lowestMinQty } : draft);
  if (checked.error) return checked;
  const lowestRate = () => checked.value.sizes.filter((s) => s.active).reduce((a, b) => (b.rate < a.rate ? b : a));
  // Loose material is not counted in stock (docs/rules.md 7.6)
  if (isLoose(draft)) return { value: { sizeRates: checked.value, stockQty: MAX_LOOSE_QTY, price: lowestRate().rate, mrp: lowestRate().rate } };
  const stockQty = draft.stockQty === "" ? NaN : Number(draft.stockQty);
  if (!Number.isInteger(stockQty) || stockQty < 0) {
    return { error: draft.sellBy === "PIECE" ? "Enter your stock as a whole number of bars." : "Enter your stock in whole kg." };
  }
  const lowest = lowestRate();
  return { value: { sizeRates: checked.value, stockQty, price: lowest.rate, mrp: lowest.mrp } };
}
