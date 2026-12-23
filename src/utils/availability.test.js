import test from "node:test";
import assert from "node:assert/strict";
import { availableFirst, brandsToShow, isAvailable } from "./availability.js";
import { BRANDS } from "../data/brands.js";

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

test("no spelling belongs to two brands", () => {
  const all = BRANDS.flatMap((b) => b.match);
  assert.equal(new Set(all).size, all.length);
});
