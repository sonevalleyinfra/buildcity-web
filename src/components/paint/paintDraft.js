// Form state for a paint's price per tin size, shared by the vendor's add and edit sheets and the DR's form.
import { offeredTins, parseTinMl, validatePaintRates, cheapestTin } from "../../utils/paintPricing.js";
import { withDiscount, withMrp, discountFor } from "../../pages/vendor/utils/pricing.js";

const DEFAULT_DISCOUNT = 10;

const row = (ml, saved) => ({
  ml,
  mrp: saved?.mrp || "",
  price: saved?.price || "",
  discountPct: saved?.price ? discountFor(saved.mrp, saved.price) : DEFAULT_DISCOUNT,
  active: Boolean(saved && saved.active !== false),
});

// A paint being added: the tin in its unit starts from the admin's suggested price, the others wait for an MRP.
// null for products that don't come in several tins.
export function paintDraftForMaster(master) {
  const tins = offeredTins(master);
  if (tins.length < 2) return null;
  const base = parseTinMl(master.unit);
  const suggested = Number(master.suggestedPrice) || 0;
  return {
    tins,
    stockQty: "",
    shadeRates: { light: "", medium: "", dark: "" },
    sizes: tins.map((ml) => (ml === base && suggested > 0 ? { ...withMrp(row(ml), suggested), active: true } : row(ml))),
  };
}

// A listing being edited: its saved tins, or its single price on the tin in its unit
export function paintDraftForListing(listing) {
  const saved = listing.paint;
  if (!saved && (listing.tins || []).length < 2) return null;
  const tins = [...new Set([...(listing.tins || []), ...(saved?.sizes || []).map((s) => s.ml)])].sort((a, b) => a - b);
  const base = saved ? null : parseTinMl(listing.unit);
  const price = Number(listing.price) || 0;
  const single = { price, mrp: Math.max(price, Number(listing.mrp) || 0) };
  const stock = Math.max(0, Number(listing.stockQty) || 0);
  const sr = saved?.shadeRates || {};
  return {
    tins,
    isFirstTime: !saved,
    // Stock was counted in the listing's own tins; from now on it is in litres
    stockQty: saved || !base ? stock : Math.floor((stock * base) / 1000),
    shadeRates: { light: sr.light || "", medium: sr.medium || "", dark: sr.dark || "" },
    sizes: tins.map((ml) => row(ml, saved ? saved.sizes.find((s) => s.ml === ml) : ml === base ? single : null)),
  };
}

const mapSize = (draft, ml, change) => ({ ...draft, sizes: draft.sizes.map((s) => (s.ml === ml ? change(s) : s)) });

// Typing a price is enough to put a tin on sale
export const setTinMrp = (draft, ml, mrp) => mapSize(draft, ml, (s) => ({ ...withMrp(s, mrp), active: Number(mrp) > 0 }));
export const setTinPrice = (draft, ml, price) =>
  mapSize(draft, ml, (s) => ({ ...s, price, discountPct: Number(s.mrp) > 0 && Number(price) > 0 ? discountFor(s.mrp, price) : s.discountPct, active: Number(price) > 0 || s.active }));
export const setTinActive = (draft, ml, active) => mapSize(draft, ml, (s) => ({ ...s, active }));
export const setAllDiscounts = (draft, pct) => ({ ...draft, sizes: draft.sizes.map((s) => withDiscount(s, pct)) });

// The discount shared by the tins on sale, or "" when they differ
export function sharedDiscount(draft) {
  const onSale = draft.sizes.filter((s) => s.active);
  const of = onSale.length > 0 ? onSale : draft.sizes;
  return of.every((s) => String(s.discountPct) === String(of[0].discountPct)) ? of[0].discountPct : "";
}

// { value: { paintRates, stockQty, price, mrp } } ready to save, or { error } to show
export function checkPaintDraft(draft) {
  const checked = validatePaintRates({ sizes: draft.sizes, shadeRates: draft.shadeRates }, draft.tins);
  if (checked.error) return checked;
  const stockQty = String(draft.stockQty).trim() === "" ? NaN : Number(draft.stockQty);
  if (!Number.isInteger(stockQty) || stockQty < 0) return { error: "Enter your total stock in whole litres. Use 0 if you have none." };
  const { price, mrp } = cheapestTin(checked.value);
  return { value: { paintRates: checked.value, stockQty, price, mrp } };
}
