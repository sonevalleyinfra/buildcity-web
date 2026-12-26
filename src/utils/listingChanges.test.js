import { test } from "node:test";
import assert from "node:assert/strict";
import { listingChanges } from "./listingChanges.js";

const opened = { price: 400, mrp: 450, stockQty: 80, unit: "Bag", customPacks: null, bulkEnabled: false, mmPricingEnabled: false, mmRates: {} };

test("a price edit does not send the stock", () => {
  assert.deepEqual(listingChanges(opened, { ...opened, price: "390" }).changes, { price: 390 });
});

test("a stock edit sends only the stock, and 0 stays 0", () => {
  assert.deepEqual(listingChanges(opened, { ...opened, stockQty: "0" }).changes, { stockQty: 0 });
});

test("nothing changed: nothing to send", () => {
  assert.deepEqual(listingChanges(opened, { ...opened, stockQty: "80" }).changes, {});
});

test("empty stock or price is refused instead of being saved as 0", () => {
  assert.match(listingChanges(opened, { ...opened, stockQty: "" }).error, /stock/);
  assert.match(listingChanges(opened, { ...opened, price: "" }).error, /price/);
});

test("switching bulk packs on sends the packs", () => {
  const { changes } = listingChanges(opened, { ...opened, bulkEnabled: true, customPacks: [{ qty: 5, price: 1900, stock: "" }] });
  assert.deepEqual(Object.keys(changes), ["customPacks"]);
  assert.deepEqual(changes.customPacks.packs, [{ label: "Bag, Pack of 5", qty: 5, price: 1900, mrp: 2250, stock: 0 }]);
  assert.equal(changes.customPacks.bulkEnabled, true);
});
