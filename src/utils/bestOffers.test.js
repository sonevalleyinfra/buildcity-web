import test from "node:test";
import assert from "node:assert/strict";
import { bestOffers } from "./bestOffers.js";

const p = (name, categoryName, price, mrp, more = {}) => ({ name, categoryName, price, mrp, unit: "Piece", isActive: true, stockQty: 5, ...more });
const names = (list) => list.map((x) => x.name);

test("the biggest savings first, taking turns between categories", () => {
  const list = [p("Paint 10", "Paints", 90, 100), p("Paint 40", "Paints", 60, 100), p("Paint 20", "Paints", 80, 100), p("Steel 30", "Steel", 70, 100), p("Sand", "Sand & Gitti", 50, 50)];
  assert.deepEqual(names(bestOffers(list, 10)), ["Paint 40", "Steel 30", "Sand", "Paint 20", "Paint 10"]);
  assert.deepEqual(names(bestOffers(list, 2)), ["Paint 40", "Steel 30"]);
});

test("nothing that can't be bought, and no category twice under two names", () => {
  const list = [p("Sold out", "Cement", 1, 100, { stockQty: 0 }), p("Off", "Cement", 1, 100, { isActive: false }), p("Rod", "TMT Bars", 90, 100), p("Wire", "Steel", 80, 100), p("Cement", "Cement", 95, 100)];
  assert.deepEqual(names(bestOffers(list, 3)), ["Wire", "Cement", "Rod"]);
  assert.deepEqual(bestOffers([], 8), []);
});
