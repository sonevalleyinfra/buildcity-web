import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { districtFee, orderTotals } from "./orderTotals.js";

test("the web and server copies are the same", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const body = (text) => text.slice(text.indexOf("// ==== shared body start"), text.indexOf("// ==== shared body end"));
  assert.ok(body(read("./orderTotals.js")).length > 200);
  assert.equal(body(read("./orderTotals.js")), body(read("../../server/src/orderTotals.js")));
});

test("each shop's order carries its own delivery, and the total is what all shops collect", () => {
  const t = orderTotals([{ goods: 400, delivery: 49 }, { goods: 300, delivery: 49 }]);
  assert.deepEqual([t.orders.map((o) => o.total), t.delivery, t.total], [[449, 349], 98, 798]);
});

test("wallet money and coupon that the first shop can't take go to the next shop", () => {
  const t = orderTotals([{ goods: 50, delivery: 49 }, { goods: 3000, delivery: 0 }], { coupon: 100, wallet: 200 });
  assert.deepEqual(t.orders.map((o) => [o.discount, o.wallet, o.total]), [[50, 0, 49], [50, 200, 2750]]);
  assert.deepEqual([t.discount, t.wallet, t.total], [100, 200, 2799]);
});

test("a coupon or wallet larger than all the goods never pays for delivery", () => {
  const t = orderTotals([{ goods: 80, delivery: 49 }], { coupon: 100, wallet: 30 });
  assert.deepEqual([t.discount, t.wallet, t.total], [80, 0, 49]);
});

test("paise: each order is a whole-rupee amount and wallet money stays whole", () => {
  const t = orderTotals([{ goods: 100.4, delivery: 0 }, { goods: 200.4, delivery: 0 }], { wallet: 101 });
  assert.deepEqual([t.orders.map((o) => o.total), t.wallet, t.total], [[0, 199], 101, 199]);
});

test("a district fee of 0 means free; only a missing one falls back", () => {
  assert.deepEqual([0, "0", 78, null, undefined, "", "x", -5].map((baseDeliveryCharge) => districtFee({ baseDeliveryCharge })), [0, 0, 78, 49, 49, 49, 49, 49]);
  assert.equal(districtFee(null), 49);
});
