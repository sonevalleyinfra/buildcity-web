import { test } from "node:test";
import assert from "node:assert/strict";
import { listingChanges, priceAboveMrp } from "./listingChanges.js";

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

test("a selling price above the MRP is refused, with both amounts", () => {
  assert.match(listingChanges(opened, { ...opened, price: "450.50" }).error, /450\.5.*MRP.*450/);
  assert.match(listingChanges(opened, { ...opened, mrp: "399" }).error, /MRP/);
  assert.deepEqual(listingChanges(opened, { ...opened, price: "450" }).changes, { price: 450 });
});

test("a price in paise is sent as typed", () => {
  assert.deepEqual(listingChanges(opened, { ...opened, price: "9.50" }).changes, { price: 9.5 });
});

test("an old listing with a price above its MRP, or no MRP, still saves its stock", () => {
  const old = { ...opened, price: 500 };
  assert.deepEqual(listingChanges(old, { ...old, stockQty: "7" }).changes, { stockQty: 7 });
  const noMrp = { ...opened, mrp: 0 };
  assert.deepEqual(listingChanges(noMrp, { ...noMrp, stockQty: "7", price: "600" }).changes, { price: 600, stockQty: 7 });
});

test("a pack or size price above its MRP is refused, unless it was already saved so", () => {
  const pack = (price) => ({ ...opened, bulkEnabled: true, customPacks: [{ qty: 5, price, stock: 3 }] });
  assert.match(listingChanges(pack(2000), pack(2300)).error, /Pack of 5/);
  const old = pack(2300);
  assert.ok(listingChanges(old, { ...old, customPacks: [{ qty: 5, price: 2300, stock: 9 }] }).changes.customPacks);
  assert.match(priceAboveMrp({ price: 1, mrp: 2, mmRates: { "8mm": { active: true, price: 70, mrp: 68 } } }), /8mm/);
});
