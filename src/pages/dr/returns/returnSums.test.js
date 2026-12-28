import { test } from "node:test";
import assert from "node:assert/strict";
import { returnLines, returnSums } from "./returnSums.js";

const item = (id, quantity, priceAtPurchase, extra) => ({ id, productName: `Product ${id}`, quantity, priceAtPurchase, ...extra });
const sums = (order, typed, taken) => returnSums(order, returnLines(order, typed), taken);

test("the example of docs/rules.md: 488 of material, 24 paid from the wallet, 23 cashback", () => {
  const order = { items: [item("a", 1, 488)], deliveryFee: 56, walletDiscount: 24, cashbackEarned: 23 };
  const s = sums(order, { a: "1" }, { cashback: "23", charge: "0" });
  assert.deepEqual([s.paidInCash, s.returned, s.walletBack, s.cashbackKept, s.cash, s.inWallet], [520, 488, 24, 23, 441, 47]);
  assert.equal(s.cash + s.inWallet, s.returned);
});

test("a part of the order takes its part of the wallet money, the coupon and the cashback", () => {
  const order = { items: [item("a", 10, 300), item("b", 1, 1000)], deliveryFee: 49, walletDiscount: 200, discountAmount: 100, remainingCashbackToDeduct: 80 };
  const s = sums(order, { a: "4" }); // 1,200 of 4,000
  assert.deepEqual([s.material, s.paidInCash, s.returned], [4000, 3749, 1200]);
  assert.deepEqual([s.walletBack, s.couponPart, s.cashbackKept, s.cash].map((n) => Math.round(n * 100) / 100), [60, 30, 24, 1086]);
});

test("a typed cashback counts up to what is left of it, and the charge comes off the cash", () => {
  const order = { items: [item("a", 5, 400)], remainingCashbackToDeduct: 40, cashbackEarned: 60 };
  assert.equal(sums(order, { a: "5" }, { cashback: "500" }).cashbackKept, 40);
  const s = sums(order, { a: "1" }, { cashback: "0", charge: "150" });
  assert.deepEqual([s.cash, s.beforeCharge, s.inWallet], [250, 400, 0]);
  assert.equal(sums(order, { a: "1" }, { cashback: "0", charge: "900" }).cash, 0);
});

test("only whole units come back, and not more than are still out", () => {
  const order = { items: [item("a", 10, 300), item("s", 100, 48, { sellUnit: "CFT" }), item("t", 200, 60, { sellUnit: "KG" })], returnedQtyMap: { a: 7 } };
  const lines = returnLines(order, { a: "4", s: "1", t: "0.5" });
  assert.deepEqual(lines.map((l) => [l.most, l.back]), [[3, 0], [0, 0], [200, 0]]);
  assert.equal(lines[0].problem, "Only 3 can come back.");
  assert.match(lines[2].problem, /^Enter a whole number of kg/);
  assert.ok(lines[1].isUnloaded);
  assert.equal(returnLines(order, { a: "3" })[0].value, 900);
  assert.equal(returnSums(order, returnLines(order, {})).cash, 0);
});
