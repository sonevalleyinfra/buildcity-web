// How a colour and its price are written for customers and shops
import { rupees } from "../../utils/priceDisplay.js";

export const tierName = (tier) => tier[0].toUpperCase() + tier.slice(1);

export const HEADINGS = { light: "Light colours", medium: "Medium colours", dark: "Dark and strong colours" };

/** What a colour adds to a litre: "₹150 more a litre", short: "+₹150 a litre" */
export function extraText(rates, tier, short = false) {
  const extra = Number(rates?.[tier]) || 0;
  if (!extra) return "No extra";
  return short ? `+₹${rupees(extra)} a litre` : `₹${rupees(extra)} more a litre`;
}
