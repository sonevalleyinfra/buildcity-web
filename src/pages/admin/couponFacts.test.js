import test from "node:test";
import assert from "node:assert/strict";
import { couponFacts, couponProblems } from "./couponFacts.js";

const TODAY = "2026-12-29";
const coupon = { code: "SAVE100", discountAmount: "100", minOrder: "1000", expiryDate: "2027-03-31", isActive: true };

test("a coupon in words", () => {
  assert.deepEqual(couponFacts(coupon, TODAY), { worth: "₹100 off orders from ₹1,000", ends: "until 31 Mar 2027", state: "live" });
  assert.deepEqual(couponFacts({ ...coupon, minOrder: 0, expiryDate: null, isActive: false }, TODAY), { worth: "₹100 off every order", ends: "no end date", state: "off" });
  assert.deepEqual(couponFacts({ ...coupon, expiryDate: "2026-12-28", isActive: false }, TODAY).state, "ended");
  assert.equal(couponFacts({ ...coupon, expiryDate: TODAY }, TODAY).state, "live"); // it works on its last day
});

test("the form says what is wrong under the right field", () => {
  const wrong = (changes) => Object.entries(couponProblems({ ...coupon, ...changes }, TODAY)).filter(([, text]) => text).map(([name]) => name);
  assert.deepEqual(wrong({}), []);
  assert.deepEqual(wrong({ minOrder: "0", expiryDate: "" }), []);
  assert.deepEqual(wrong({ code: "" , discountAmount: "0", minOrder: "" }), ["code", "discountAmount", "minOrder"]);
  assert.deepEqual(wrong({ code: "SAVE 100" }), ["code"]);
  assert.deepEqual(wrong({ discountAmount: "500", minOrder: "400" }), ["minOrder"]);
  assert.deepEqual(wrong({ expiryDate: "2026-12-28" }), ["expiryDate"]);
});
