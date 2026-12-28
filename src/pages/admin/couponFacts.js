import { isLiveCoupon } from "../../utils/couponCheck.js";
import { dayText, indiaDay } from "../../utils/indiaDay.js";
import { rupees } from "../../utils/priceDisplay.js";

/** A coupon in words: { worth: "₹100 off orders from ₹1,000", ends: "until 31 Mar 2027", state: "live" | "off" | "ended" } */
export function couponFacts(coupon, today = indiaDay()) {
  const minimum = Number(coupon.minOrder) || 0;
  const hasEnded = Boolean(coupon.expiryDate) && coupon.expiryDate < today;
  return {
    worth: `₹${rupees(coupon.discountAmount)} off ${minimum > 0 ? `orders from ₹${rupees(minimum)}` : "every order"}`,
    ends: !coupon.expiryDate ? "no end date" : hasEnded ? `ended on ${dayText(coupon.expiryDate)}` : `until ${dayText(coupon.expiryDate)}`,
    state: isLiveCoupon(coupon, today) ? "live" : hasEnded ? "ended" : "off",
  };
}

/** What is wrong with the form, by field. The server checks the same (server/src/coupons.js). */
export function couponProblems({ code, discountAmount, minOrder, expiryDate }, today = indiaDay()) {
  const off = Number(discountAmount);
  const minimum = Number(minOrder);
  return {
    code: !code.trim() ? "Enter the code customers type." : /^\S{3,20}$/.test(code.trim()) ? "" : "Use 3 to 20 letters and digits, without spaces.",
    discountAmount: off > 0 ? "" : "Enter a discount of more than ₹0.",
    minOrder: String(minOrder).trim() === "" || !(minimum >= 0) ? "Enter an amount. 0 for no minimum." : off > 0 && minimum > 0 && minimum < off ? "This is less than the discount: such an order would cost nothing." : "",
    expiryDate: expiryDate && expiryDate < today ? "This day is over. Choose today or a later day." : "",
  };
}
