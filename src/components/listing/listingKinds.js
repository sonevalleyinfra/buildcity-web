// Which form a product needs, what it starts with, and what goes to the server. Three kinds: "price" (one price),
// "rates" (TMT by thickness, sand and gitti by the CFT) and "tins" (paint, a price for each tin).
import { checkGradeDraft, gradeDraftForListing, gradeDraftForMaster } from "../grade/gradeDraft.js";
import { checkPaintDraft, paintDraftForListing, paintDraftForMaster } from "../paint/paintDraft.js";
import { checkTmtDraft, draftForMaster, makeTmtDraft } from "../tmt/tmtDraft.js";
import { EMPTY_PRICE, changedOffer, newOffer, priceDraftOf } from "./priceDraft.js";

const pick = (rates, tins, grades, price) =>
  rates ? { kind: "rates", start: rates } : tins ? { kind: "tins", start: tins } : grades ? { kind: "grades", start: grades } : { kind: "price", start: price };

/** A product of the catalogue a shop is about to sell */
export const formForMaster = (master) =>
  pick(draftForMaster(master), paintDraftForMaster(master), gradeDraftForMaster(master), EMPTY_PRICE);

/** Something a shop already sells */
export const formForListing = (listing) =>
  pick(
    makeTmtDraft(listing.tmt, listing.stockQty),
    listing.tmt ? null : paintDraftForListing(listing),
    listing.tmt || listing.paint ? null : gradeDraftForListing(listing),
    listing.tmt ? null : priceDraftOf(listing)
  );

/** Rates, tins and grades are checked as a whole: { value } or { error } to show */
export const checkRates = (kind, draft) =>
  kind === "tins" ? checkPaintDraft(draft) : kind === "grades" ? checkGradeDraft(draft) : checkTmtDraft(draft);

/** A new listing: { price, mrp, stockQty, customPacks }. value: what the form handed over. */
export function offerFrom(kind, value, master) {
  if (kind === "price") return newOffer(value, master.unit);
  const { sizeRates, paintRates, gradeRates, price, mrp, stockQty } = value;
  const customPacks = kind === "tins" ? { paintRates } : kind === "grades" ? { gradeRates } : { sizeRates };
  return { price, mrp, stockQty, customPacks };
}

/** What changed in a saved listing. Stock goes along only when it was changed, so sales made meanwhile still count. */
export function changesFrom(kind, value, listing) {
  if (kind === "price") return changedOffer(value, listing);
  const { start } = formForListing(listing);
  const { sizeRates, paintRates, gradeRates, stockQty } = value;
  const sameStock = !start.isFirstTime && String(start.stockQty) !== "" && Number(start.stockQty) === stockQty;
  const customPacks = kind === "tins" ? { paintRates } : kind === "grades" ? { gradeRates } : { sizeRates };
  return { customPacks, ...(sameStock ? {} : { stockQty }) };
}
