import priceDoubts from "../../../utils/priceDoubts.js";
import { isLoose } from "../../../utils/steelPricing.js";
import { isDisabled, reviewStatus } from "./listingState.js";

/**
 * What the shop should put right on a listing: { kind, texts } with the words to show, or null when all is well. kind:
 * "rejected", "rates" (customers can't order without them), "stock" or "price". A disabled one waits until it is back.
 */
export default function toFix(listing, master) {
  if (isDisabled(listing)) return null;
  if (reviewStatus(listing) === "REJECTED") return { kind: "rejected", texts: ["Not approved. Change it and save, and it is checked again."] };
  if (listing.tmt && !listing.tmt.ready) return { kind: "rates", texts: ["Customers can't order this until you save your rates."] };
  const isSoldOut = !isLoose(listing.tmt) && !(Number(listing.stockQty) > 0);
  if (isSoldOut) return { kind: "stock", texts: ["Sold out. Add stock when it is back."] };
  const doubts = priceDoubts(listing, master);
  return doubts.length > 0 ? { kind: "price", texts: doubts } : null;
}
