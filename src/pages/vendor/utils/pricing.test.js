import test from "node:test";
import assert from "node:assert/strict";
import { withDiscount, withMrp } from "./pricing.js";

test("no discount on an MRP with paise gives that MRP, never a price above it", () => {
  assert.equal(withMrp({ discountPct: 0 }, "9.50").price, 9.5);
  assert.equal(withDiscount({ mrp: 9.5 }, 10).price, 8.55);
});

test("a whole MRP still gives a whole price", () => {
  assert.equal(withDiscount({ mrp: 450 }, 7).price, 419);
});
