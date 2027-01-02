import { cheapestGrade, offeredGrades, validateGradeRates } from "../../utils/gradePricing.js";
import { discountFor, withDiscount, withMrp } from "../../pages/vendor/utils/pricing.js";

const DEFAULT_DISCOUNT = 10;

const row = (grade, saved) => ({
  grade,
  mrp: saved?.mrp || "",
  price: saved?.price || "",
  discountPct: saved?.price ? discountFor(saved.mrp, saved.price) : DEFAULT_DISCOUNT,
  active: Boolean(saved && saved.active !== false),
});

export function gradeDraftForMaster(master) {
  const grades = offeredGrades(master);
  if (grades.length < 2) return null;
  const suggested = Number(master.suggestedPrice) || 0;
  return {
    grades,
    unit: master.unit || "20kg Bag",
    stockQty: "",
    rows: grades.map((g, i) => (i === 0 && suggested > 0 ? { ...withMrp(row(g), suggested), active: true } : row(g))),
  };
}

export function gradeDraftForListing(listing) {
  const saved = listing.gradeRates;
  if (!saved && (listing.grades || []).length < 2) return null;
  const grades = [...new Set([...(listing.grades || []), ...(saved?.grades || []).map((g) => g.grade)])];
  const price = Number(listing.price) || 0;
  const single = { price, mrp: Math.max(price, Number(listing.mrp) || 0) };
  return {
    grades,
    unit: listing.unit || "20kg Bag",
    stockQty: Math.max(0, Number(listing.stockQty) || 0),
    rows: grades.map((g, i) => row(g, saved ? saved.grades.find((r) => r.grade === g) : i === 0 ? single : null)),
  };
}

const mapRow = (draft, grade, change) => ({
  ...draft,
  rows: draft.rows.map((r) => (r.grade === grade ? change(r) : r)),
});

export const setGradeMrp = (draft, grade, mrp) =>
  mapRow(draft, grade, (r) => ({ ...withMrp(r, mrp), active: Number(mrp) > 0 }));

export const setGradePrice = (draft, grade, price) =>
  mapRow(draft, grade, (r) => ({
    ...r,
    price,
    discountPct: Number(r.mrp) > 0 && Number(price) > 0 ? discountFor(r.mrp, price) : r.discountPct,
    active: Number(price) > 0 || r.active,
  }));

export const setGradeActive = (draft, grade, active) => mapRow(draft, grade, (r) => ({ ...r, active }));

export const setAllGradeDiscounts = (draft, pct) => ({
  ...draft,
  rows: draft.rows.map((r) => withDiscount(r, pct)),
});

export function sharedGradeDiscount(draft) {
  const onSale = draft.rows.filter((r) => r.active);
  const of = onSale.length > 0 ? onSale : draft.rows;
  return of.every((r) => String(r.discountPct) === String(of[0].discountPct)) ? of[0].discountPct : "";
}

export function checkGradeDraft(draft) {
  const checked = validateGradeRates({ grades: draft.rows }, draft.grades);
  if (checked.error) return checked;
  const stockQty = String(draft.stockQty).trim() === "" ? NaN : Number(draft.stockQty);
  if (!Number.isInteger(stockQty) || stockQty < 0) {
    return { error: "Enter your stock in whole units. Use 0 if you have none." };
  }
  const { price, mrp } = cheapestGrade(checked.value);
  return { value: { gradeRates: checked.value, stockQty, price, mrp } };
}
