import assert from "node:assert/strict";
import test from "node:test";
import { generateProductPacks, getStandardPackLabel, isPackLine, isPackOnly, lowestPackRate, packsInStock, unitCount, unitWordOf } from "./productPacks.js";

const packs = [{ qty: 10, price: 3500, mrp: 3900 }, { qty: 50, price: 15500, mrp: 19500 }, { qty: 100, price: 30900, mrp: 39000 }];
const cement = (extra) => ({ id: "c1", categoryName: "Cement", unit: "50kg Bag", price: 350, mrp: 390, bulkEnabled: true, customPacks: packs, ...extra });

test("cement with bulk rates on is sold in packs only, at the lowest price per bag", () => {
  assert.equal(isPackOnly(cement()), true);
  assert.deepEqual(lowestPackRate(cement()), { price: 309, mrp: 390 });
});

test("the lowest price per bag is of a pack the shop has enough for", () => {
  assert.deepEqual([400, 60, 12].map((stockQty) => lowestPackRate(cement({ stockQty })).price), [309, 310, 350]);
  assert.deepEqual([400, 60, 12, 3].map((stockQty) => packsInStock(cement({ stockQty })).length), [3, 2, 1, 0]);
  assert.equal(lowestPackRate(cement({ stockQty: 3 })).price, 309); // nothing to order: still a price to show
  assert.deepEqual(packsInStock(cement({ categoryName: "Tools", stockQty: 12 })).map((p) => p.qty), [1, 10]); // single ones too
});

test("one unit is named from the product's own unit", () => {
  assert.deepEqual(
    ["50kg Bag", "40 kg Bag", "500ml Can", "Box (16 Sq. Ft. / 4 Pcs)", "Per Piece / Fitting", "Bag", "100 CFT", ""].map(getStandardPackLabel),
    ["1 bag (50kg)", "1 bag (40 kg)", "1 can (500ml)", "1 box (16 Sq. Ft. / 4 Pcs)", "1 piece", "1 bag", "100 CFT", "1 unit"]
  );
  assert.deepEqual([unitCount(5, "Box (16 Sq. Ft. / 4 Pcs)"), unitWordOf("Per Piece / Fitting")], ["5 boxes", "piece"]);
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

test("packs are named from the product's unit, smallest first, whatever label was saved", () => {
  const pouch = cement({ unit: "1kg Pouch", customPacks: [{ qty: 10, price: 2183, label: "50 kg, Pack of 10" }, { qty: 5, price: 1103, label: "50 kg, Pack of 5" }] });
  assert.deepEqual(generateProductPacks(pouch).filter((p) => p.isBulk).map((p) => p.label), ["5 pouches", "10 pouches"]);
});

test("the word for one unit", () => {
  assert.deepEqual(["50kg Bag", "1 Bag", "Box", "20 Litre", "1L", "", undefined].map(unitWordOf), ["bag", "bag", "box", "pack", "pack", "unit", "unit"]);
  assert.equal(unitCount(1, "50kg Bag"), "1 bag");
  assert.equal(unitCount(1000, "50kg Bag"), "1,000 bags");
});
