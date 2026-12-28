import { test } from "node:test";
import assert from "node:assert/strict";
import { couponShort, findCoupon, isLiveCoupon } from "./couponCheck.js";

const TODAY = "2026-12-31";
const coupons = [
  { code: "SAVE100", discountAmount: "100", minOrder: "1000", isActive: true, expiryDate: "2026-12-31" },
  { code: "OLD50", discountAmount: 50, minOrder: 0, isActive: true, expiryDate: "2026-12-30" },
  { code: "OFF10", discountAmount: 10, minOrder: 0, isActive: false },
  { code: "ALWAYS", discountAmount: 20, minOrder: null },
];

test("a good code gives the coupon with its amounts as numbers, however it was typed", () => {
  const { coupon, problem } = findCoupon("  save100 ", coupons, 1000, TODAY);
  assert.equal(problem, undefined);
  assert.deepEqual([coupon.code, coupon.discountAmount, coupon.minOrder], ["SAVE100", 100, 1000]);
  assert.equal(findCoupon("always", coupons, 1, TODAY).coupon.discountAmount, 20);
});

test("a code that can't be used says why", () => {
  assert.match(findCoupon("", coupons, 5000, TODAY).problem, /Enter a coupon/);
  assert.match(findCoupon("nope", coupons, 5000, TODAY).problem, /no coupon “NOPE”/);
  assert.match(findCoupon("OLD50", coupons, 5000, TODAY).problem, /has ended/);
  assert.match(findCoupon("OFF10", coupons, 5000, TODAY).problem, /has ended/);
  assert.match(findCoupon("SAVE100", coupons, 749.5, TODAY).problem, /from ₹1,000 of material. Add ₹251 more/);
  assert.match(findCoupon("X", undefined, 1, TODAY).problem, /no coupon/);
});

test("a coupon works through its last day", () => {
  assert.equal(isLiveCoupon(coupons[0], "2026-12-31"), true);
  assert.equal(isLiveCoupon(coupons[0], "2027-01-01"), false);
  assert.equal(couponShort(coupons[0], 1000), 0);
});
