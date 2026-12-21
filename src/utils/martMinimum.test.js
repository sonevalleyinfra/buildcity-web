import test from "node:test";
import assert from "node:assert/strict";
import { resolveTmt } from "./steelPricing.js";
import { makeTmtCartItem, priceCartItems } from "./tmtCart.js";
import { findMart, missingKg, tmtShortfalls } from "./martMinimum.js";

const mart = { slug: "tmt", isActive: true, minQty: 500 };
const brand = (id, sellBy = "KG", vendorId = "v1") => ({
  id, name: id, vendorId, vendorName: `Shop ${vendorId}`,
  tmt: resolveTmt(
    { sizeRates: { sellBy, sizes: [{ mm: 8, kgPerBar: 4.74, rate: 66 }, { mm: 12, kgPerBar: 10.66, rate: 64 }] } },
    { sizeRates: { sizes: [{ mm: 8, rate: 66, mrp: 66 }, { mm: 12, rate: 64, mrp: 64 }], slabs: [], delivery: { limitKg: 1000, below: 600, above: 0 } } }
  ),
});
const short = (lines, m = mart) => tmtShortfalls(priceCartItems(lines).tmtVendors, m).map((s) => [s.vendorId, s.addKg]);

test("499 kg is short by 1, 500 and 501 are enough", () => {
  assert.deepEqual([499, 500, 501].map((kg) => missingKg(kg, mart)), [1, 0, 0]);
});

test("brands and sizes of one shop add up", () => {
  assert.deepEqual(short([makeTmtCartItem(brand("a"), 8, 200), makeTmtCartItem(brand("b"), 12, 120)]), [["v1", 180]]);
  assert.deepEqual(short([makeTmtCartItem(brand("a"), 8, 200), makeTmtCartItem(brand("b"), 12, 300)]), []);
});

test("bars count by weight, and the missing kg rounds up", () => {
  assert.deepEqual(short([makeTmtCartItem(brand("a", "PIECE"), 12, 46)]), [["v1", 10]]);
  assert.deepEqual(short([makeTmtCartItem(brand("a", "PIECE"), 12, 47)]), []);
});

test("each shop is measured alone", () => {
  assert.deepEqual(short([makeTmtCartItem(brand("a"), 12, 500), makeTmtCartItem(brand("b", "KG", "v2"), 12, 100)]), [["v2", 400]]);
});

test("no minimum when the mart is off, unknown or not loaded yet, or without TMT", () => {
  const line = [makeTmtCartItem(brand("a"), 12, 10)];
  assert.deepEqual(short(line, { ...mart, isActive: false }), []);
  assert.deepEqual(short(line, findMart([mart], "cement")), []);
  assert.deepEqual(short(line, findMart(undefined, "tmt")), []);
  assert.deepEqual(short([]), []);
});
