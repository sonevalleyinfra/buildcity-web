// Which form a product needs, what it starts with, and what goes to the server. Three kinds: "price" (one price),
// "rates" (TMT by thickness, sand and gitti by the CFT) and "tins" (paint, a price for each tin).
import { checkPaintDraft, paintDraftForListing, paintDraftForMaster } from "../paint/paintDraft.js";
import { checkTmtDraft, draftForMaster, makeTmtDraft } from "../tmt/tmtDraft.js";
import { EMPTY_PRICE, changedOffer, newOffer, priceDraftOf } from "./priceDraft.js";

const pick = (rates, tins, price) => (rates ? { kind: "rates", start: rates } : tins ? { kind: "tins", start: tins } : { kind: "price", start: price });

/** A product of the catalogue a shop is about to sell */
export const formForMaster = (master) => pick(draftForMaster(master), paintDraftForMaster(master), EMPTY_PRICE);

/** Something a shop already sells */
export const formForListing = (listing) => pick(makeTmtDraft(listing.tmt, listing.stockQty), listing.tmt ? null : paintDraftForListing(listing), listing.tmt ? null : priceDraftOf(listing));

/** Rates and tins are checked as a whole: { value } or { error } to show */
export const checkRates = (kind, draft) => (kind === "tins" ? checkPaintDraft(draft) : checkTmtDraft(draft));

/** A new listing: { price, mrp, stockQty, customPacks }. value: what the form handed over. */
export function offerFrom(kind, value, master) {
  if (kind === "price") return newOffer(value, master.unit);
  const { sizeRates, paintRates, price, mrp, stockQty } = value;
  return { price, mrp, stockQty, customPacks: kind === "tins" ? { paintRates } : { sizeRates } };
}

/** What changed in a saved listing. Stock goes along only when it was changed, so sales made meanwhile still count. */
export function changesFrom(kind, value, listing) {
  if (kind === "price") return changedOffer(value, listing);
  const { start } = formForListing(listing);
  const { sizeRates, paintRates, stockQty } = value;
  // Paint counted in litres for the first time: the number means something else now
  const sameStock = !start.isFirstTime && String(start.stockQty) !== "" && Number(start.stockQty) === stockQty;
  return { customPacks: kind === "tins" ? { paintRates } : { sizeRates }, ...(sameStock ? {} : { stockQty }) };
}
