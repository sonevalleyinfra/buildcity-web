import test from "node:test";
import assert from "node:assert/strict";
import { availableFirst, brandsToShow, isAvailable } from "./availability.js";
import { BRANDS } from "../data/brands.js";
import { searchProducts } from "./productSearch.js";

const names = (list) => list.map((b) => b.name);
const brands = [
  { name: "UltraTech", category: "Cement", logo: "u", match: ["ultratech"] },
  { name: "Prism", category: "Cement", logo: "p", match: ["prism", "prism cement"] },
  { name: "Rungta Steel", category: "Steel", logo: "r", match: ["rungta"] },
];

test("only what a customer can order today is available", () => {
  const tmt = (active) => ({ sellBy: "KG", sizes: [{ mm: 12, rate: 60, active }] });
  assert.equal(isAvailable({ stockQty: 5 }), true);
  assert.equal(isAvailable({}), true); // stock not tracked
  assert.equal(isAvailable({ stockQty: 0 }), false);
  assert.equal(isAvailable({ stockQty: 5, isActive: false }), false);
  assert.equal(isAvailable({ stockQty: 5, vendor: { status: "SUSPENDED" } }), false);
  assert.equal(isAvailable({ stockQty: 5, tmt: tmt(true) }), true);
  assert.equal(isAvailable({ stockQty: 5, tmt: tmt(false) }), false); // no thickness on sale
});

test("what is left has to make up one pack or tin; sand and gitti are not counted", () => {
  const packed = (stockQty) => ({ categoryName: "Cement", unit: "50kg Bag", price: 380, stockQty, bulkEnabled: true, customPacks: [{ qty: 10, price: 3700 }, { qty: 50, price: 18000 }] });
  assert.deepEqual([9, 10, 60].map((n) => isAvailable(packed(n))), [false, true, true]);
  const tooDear = (stockQty) => ({ ...packed(stockQty), mrp: 400, customPacks: [{ qty: 10, price: 37000 }] }); // above their MRP: no pack is left
  assert.deepEqual([60, null].map((n) => isAvailable(tooDear(n))), [false, false]);
  const tins = (stockQty) => ({ stockQty, paint: { sizes: [{ ml: 4000, price: 900, mrp: 1000, active: true }, { ml: 1000, price: 250, mrp: 300, active: false }] } });
  assert.deepEqual([3, 4].map((n) => isAvailable(tins(n))), [false, true]);
  const loose = (active) => ({ stockQty: 0, tmt: { sellBy: "CFT", sizes: [{ mm: 20, rate: 55, active }] } });
  assert.deepEqual([true, false].map((on) => isAvailable(loose(on))), [true, false]);
});

test("available items come first and otherwise keep their order", () => {
  const list = [{ id: 1, stockQty: 0 }, { id: 2, stockQty: 9 }, { id: 3, stockQty: 0 }, { id: 4, stockQty: 1 }];
  assert.deepEqual(availableFirst(list).map((p) => p.id), [2, 4, 1, 3]);
  assert.deepEqual(availableFirst(["Paints", "Steel"], (c) => c === "Steel"), ["Steel", "Paints"]);
});

test("brands on sale come first, however the vendor wrote them", () => {
  const shown = brandsToShow(brands, [{ brand: " Prism  Cement", stockQty: 5 }, { brand: "Prism", stockQty: 5 }, { brand: "Rungta", stockQty: 0 }]);
  assert.deepEqual(names(shown), ["Prism", "UltraTech", "Rungta Steel"]); // Prism once; Rungta has no stock
  assert.deepEqual(shown.map((b) => b.available), [true, false, false]);
});

test("a brand we have no logo for still shows when it is on sale", () => {
  const shown = brandsToShow(brands, [{ brand: "Shyam Steel", categoryName: "Steel", stockQty: 5 }, { stockQty: 5 }]);
  assert.deepEqual(names(shown), ["Shyam Steel", "UltraTech", "Prism", "Rungta Steel"]);
  assert.equal(shown[0].logo, null);
});

test("a brand is searched for in a way that finds what is on sale", () => {
  const search = (...written) => {
    const products = written.map((brand, i) => ({ id: i, brand, name: `${brand} item ${i}`, stockQty: 5 }));
    const { search: text } = brandsToShow(BRANDS, products).find((b) => b.available);
    assert.equal(searchProducts(products, text).results.length, products.length, `${text} finds ${written}`);
    return text;
  };
  assert.equal(search("JK Cement"), "JK Cement");
  assert.equal(search("JK Super", "JK Cement"), "JK");
  assert.equal(search("Rungta Steel", "RUNGTA"), "RUNGTA");
  assert.equal(search("JSTL"), "JSTL");
  assert.equal(search("Bal  Mukund"), "Bal Mukund");
  assert.equal(search("Shyam Steel"), "Shyam Steel"); // not in our list
});

test("no spelling belongs to two brands", () => {
  const all = BRANDS.flatMap((b) => b.match);
  assert.equal(new Set(all).size, all.length);
});
