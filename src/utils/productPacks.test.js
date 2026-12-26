import assert from "node:assert/strict";
import test from "node:test";
import { isPackLine, isPackOnly, lowestPackRate } from "./productPacks.js";

const packs = [{ qty: 10, price: 3500, mrp: 3900 }, { qty: 50, price: 15500, mrp: 19500 }, { qty: 100, price: 30900, mrp: 39000 }];
const cement = (extra) => ({ id: "c1", categoryName: "Cement", unit: "50kg Bag", price: 350, mrp: 390, bulkEnabled: true, customPacks: packs, ...extra });

test("cement with bulk rates on is sold in packs only, at the lowest price per bag", () => {
  assert.equal(isPackOnly(cement()), true);
  assert.deepEqual(lowestPackRate(cement()), { price: 309, mrp: 390 });
});

test("the cheapest bag may be in a smaller pack, and paise are kept", () => {
  assert.deepEqual(lowestPackRate(cement({ customPacks: [{ qty: 5, price: 1862, mrp: 2000 }, { qty: 10, price: 3900, mrp: 4000 }] })), { price: 372.4, mrp: 400 });
});

test("a listing as the API sends it works too", () => {
  assert.equal(isPackOnly(cement({ bulkEnabled: undefined, customPacks: { bulkEnabled: true, packs } })), true);
  assert.equal(isPackOnly(cement({ bulkEnabled: undefined, customPacks: { bulkEnabled: false, packs } })), false);
});

test("bulk off, no saved packs, or another category: single units as before", () => {
  for (const p of [cement({ bulkEnabled: false }), cement({ customPacks: [] }), cement({ categoryName: "Paints" }), null]) {
    assert.equal(isPackOnly(p), false);
    assert.equal(lowestPackRate(p), null);
  }
});

test("tells a pack from a single bag in the cart", () => {
  assert.equal(isPackLine({ id: "c1-pack-10" }), true);
  assert.equal(isPackLine({ id: "c1" }), false);
});
