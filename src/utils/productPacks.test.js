import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { generateProductPacks, getStandardPackLabel, isPackLine, isPackOnly, lowestPackRate, packsInStock, savedPacks, unitCount, unitWordOf } from "./productPacks.js";

const server = createRequire(import.meta.url)("../../server/src/packs.js");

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

const sizes = (list) => list.map((p) => p.qty);
const prism = (extra) => cement({ price: 270, mrp: 300, customPacks: [{ qty: 5, price: 1300 }, { qty: 20, price: 51000 }], ...extra });

test("a pack above the MRP of its bags is kept from customers, and the shop still sees it", () => {
  assert.deepEqual(sizes(generateProductPacks(prism())), [1, 5]);
  assert.deepEqual(sizes(savedPacks(prism())), [5, 20]);
  assert.deepEqual(lowestPackRate(prism()), { price: 260, mrp: 300 });
  const rounded = { price: 350, mrp: 357.5, customPacks: [{ qty: 5, price: 1788 }] }; // 5 x 357.50 is 1787.50
  assert.deepEqual(sizes(generateProductPacks(prism(rounded))), [1, 5]);
});

test("without an MRP the server keeps the price in its place, and a small pack may cost more for each bag", () => {
  assert.deepEqual(sizes(generateProductPacks(prism({ mrp: 270, customPacks: [{ qty: 5, price: 1400 }] }))), [1, 5]);
});

test("cement whose packs all cost too much is not sold, not by the bag either", () => {
  const none = prism({ customPacks: [{ qty: 20, price: 51000 }] });
  assert.equal(isPackOnly(none), true);
  assert.equal(lowestPackRate(none), null);
  assert.deepEqual(packsInStock(none), []);
});

test("checkout sells the packs the app shows, by the same rule", () => {
  const list = [prism(), prism({ mrp: 270 }), prism({ mrp: 0 }), prism({ customPacks: [{ qty: 20, price: 51000 }] }), prism({ categoryName: "Tools" }), prism({ customPacks: [{ qty: 10, price: 0 }, { qty: 1, price: 9 }] })];
  for (const product of list) {
    const listing = { ...product, customPacks: { bulkEnabled: true, packs: product.customPacks } };
    const shown = generateProductPacks(listing).filter((p) => p.isBulk).map(({ qty, price }) => ({ qty, price }));
    assert.deepEqual(server.packsOf(listing), shown);
    assert.equal(server.soldInPacksOnly(listing), isPackOnly(listing));
  }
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
