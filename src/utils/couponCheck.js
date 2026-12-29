import { indiaDay } from "./indiaDay.js";
import { rupees } from "./priceDisplay.js";

const minOrderOf = (coupon) => Number(coupon.minOrder) || 0;

/** Switched on and not past its last day. The server has the same rule at checkout. */
export const isLiveCoupon = (coupon, today = indiaDay()) => coupon.isActive !== false && !(coupon.expiryDate && coupon.expiryDate < today);

/** Rupees of material still missing for this coupon, 0 when it can be used */
export const couponShort = (coupon, goods) => Math.max(0, Math.ceil(minOrderOf(coupon) - goods));

/** What typing a code leads to: { coupon } to apply, or { problem } to show */
export function findCoupon(typed, coupons, goods, today = indiaDay()) {
  const code = String(typed || "").trim().toUpperCase();
  if (!code) return { problem: "Enter a coupon code." };
  const coupon = (coupons || []).find((c) => c.code === code);
  if (!coupon) return { problem: `There is no coupon “${code}”. Check the spelling.` };
  if (!isLiveCoupon(coupon, today)) return { problem: `Coupon ${code} has ended.` };
  const short = couponShort(coupon, goods);
  if (short > 0) return { problem: `${code} works from ₹${rupees(minOrderOf(coupon))} of material. Add ₹${rupees(short)} more to use it.` };
  return { coupon: { ...coupon, discountAmount: Number(coupon.discountAmount) || 0, minOrder: minOrderOf(coupon) } };
}
