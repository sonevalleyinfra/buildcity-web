// What a shop fills in for a product with one price: the MRP, its price, the stock, and lower rates for packs ("20 bags
// at ₹331 a bag"). Steel, sand and paint have their own: tmt/tmtDraft.js and paint/paintDraft.js.
// The values are flat, one key for each box on the page: { mrp, price, stockQty, packsOn, packs: [20, 50], rate20, rate50 }.
import { unitCount } from "../../utils/productPacks.js";

export const PACK_SIZES = [5, 10, 20, 50, 100];
export const MAX_PACK = 10000;
export const EMPTY_PRICE = { mrp: "", price: "", stockQty: "", packsOn: false, packs: [] };

/** What may be typed into a box for money: rupees and paise. A pasted "₹1,250.50" works too. */
export const cleanMoney = (text) => text.replace(/[^\d.]/g, "").replace(/^0+(?=\d)/, "").match(/^\d{0,7}(\.\d{0,2})?/)[0];
/** The point stays, so that "7.5" gets an answer instead of turning into 75 */
export const cleanCount = (text) => text.replace(/[^\d.]/g, "").replace(/^0+(?=\d)/, "").slice(0, 8);

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const rateKey = (qty) => `rate${qty}`;

function savedPacks({ customPacks, price }) {
  return (Array.isArray(customPacks) ? customPacks : [])
    .map((p) => ({ qty: Number(p.qty), price: Number(p.price) > 0 ? Number(p.price) : round2(p.qty * price) }))
    .filter((p) => p.qty > 1)
    .sort((a, b) => a.qty - b.qty);
}

/** The saved listing as the form shows it. The server always keeps an MRP: one that is no more than the price says nothing. */
export function priceDraftOf(listing) {
  const packs = savedPacks(listing);
  return {
    mrp: Number(listing.mrp) > Number(listing.price) ? Number(listing.mrp) : "",
    price: Number(listing.price) || "",
    stockQty: Number(listing.stockQty) || 0,
    packsOn: Boolean(listing.bulkEnabled) && packs.length > 0,
    packs: packs.map((p) => p.qty),
    ...Object.fromEntries(packs.map((p) => [rateKey(p.qty), round2(p.price / p.qty)])),
  };
}

/** What a pack costs. An untouched rate keeps the price that was saved, to the rupee. */
export function packPrice(draft, qty, listing) {
  const saved = listing && savedPacks(listing).find((p) => p.qty === qty);
  const rate = Number(draft[rateKey(qty)]);
  return saved && round2(saved.price / qty) === rate ? saved.price : round2(qty * rate);
}

/** Switches packs on or off, or changes which ones are sold. A new pack starts at the price of one unit. */
export function withPacks(draft, packs) {
  const next = { ...draft, packs: [...new Set(packs)].sort((a, b) => a - b) };
  for (const qty of next.packs) next[rateKey(qty)] ??= Number(draft.price) > 0 ? draft.price : "";
  return next;
}

/** { field: text }, "" where it is fine, in the order of the page */
export function priceProblems(draft, unit) {
  const mrp = Number(draft.mrp) || 0;
  const overMrp = (price) => mrp > 0 && Number(price) > mrp;
  const problems = {
    mrp: "",
    price: !(Number(draft.price) > 0) ? "Enter your price." : overMrp(draft.price) ? `Can't be more than the MRP of ₹${mrp}.` : "",
    stockQty: /^\d+$/.test(String(draft.stockQty ?? "").trim()) ? "" : "Enter a whole number. 0 if you have none.",
  };
  if (!draft.packsOn) return problems;
  problems.packs = draft.packs.length === 0 ? "Choose the packs you sell, or switch this off." : "";
  for (const qty of draft.packs) {
    const rate = draft[rateKey(qty)];
    problems[rateKey(qty)] = !(Number(rate) > 0) ? `Enter your rate for ${unitCount(qty, unit)}.` : overMrp(rate) ? `Can't be more than the MRP of ₹${mrp}.` : "";
  }
  return problems;
}

// Bulk packs in the shape the server stores
function packSettings(draft, unit, listing) {
  const packs = draft.packsOn ? draft.packs : [];
  return {
    bulkEnabled: packs.length > 0,
    packs: packs.map((qty) => ({
      label: unitCount(qty, unit),
      qty,
      price: packPrice(draft, qty, listing),
      ...(Number(draft.mrp) > 0 ? { mrp: round2(draft.mrp * qty) } : {}),
    })),
  };
}

// Without an MRP customers see no discount
const mrpToSave = (draft) => Number(draft.mrp) || Number(draft.price);

/** Everything the server needs for a new listing */
export const newOffer = (draft, unit) => ({
  price: Number(draft.price),
  mrp: mrpToSave(draft),
  stockQty: Number(draft.stockQty),
  ...(draft.packsOn ? { customPacks: packSettings(draft, unit) } : {}),
});

/**
 * Only what the shop changed. The form can be hours old: sending its stock along with a new price would undo the sales
 * made since it was opened.
 */
export function changedOffer(draft, listing) {
  const opened = priceDraftOf(listing);
  const changes = {};
  if (Number(draft.price) !== Number(opened.price)) changes.price = Number(draft.price);
  if (Number(draft.stockQty) !== opened.stockQty) changes.stockQty = Number(draft.stockQty);
  if (Number(draft.mrp) !== Number(opened.mrp) || (!Number(draft.mrp) && changes.price)) changes.mrp = mrpToSave(draft);
  const packs = packSettings(draft, listing.unit, listing);
  if (JSON.stringify(packs) !== JSON.stringify(packSettings(opened, listing.unit, listing))) changes.customPacks = packs;
  return changes;
}

/** The product as customers would see it with these values */
export function previewOf(draft, product) {
  const priced = { ...draft, packs: draft.packs.filter((qty) => Number(draft[rateKey(qty)]) > 0) };
  const { bulkEnabled, packs } = packSettings(priced, product.unit);
  return { ...product, price: Number(draft.price) || 0, mrp: mrpToSave(draft), stockQty: Number(draft.stockQty) || 0, bulkEnabled, customPacks: packs };
}
