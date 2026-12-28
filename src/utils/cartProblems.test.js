import { test } from "node:test";
import assert from "node:assert/strict";
import { lineLimit, lineProblem, listingOf, stockWarning } from "./cartProblems.js";
import { makePackCartItem } from "./packCart.js";
import { makePaintCartItem } from "./paintCart.js";
import { readPaintRates } from "./paintPricing.js";
import { generateProductPacks } from "./productPacks.js";
import { resolveTmt } from "./steelPricing.js";
import { makeTmtCartItem } from "./tmtCart.js";

const wire = { id: "wire", name: "Binding Wire", vendorId: "v1", vendorName: "Maya", price: 80, stockQty: 40, categoryName: "Steel", unit: "kg" };
const wireLine = { ...makePackCartItem(wire, { qty: 1, price: 80, mrp: 80, unitName: "kg" }), qty: 3 };
const cement = { id: "cem", name: "Prism Cement", vendorId: "v1", vendorName: "Maya", price: 380, mrp: 400, stockQty: 90, categoryName: "Cement", unit: "Bag", bulkEnabled: true, customPacks: [{ qty: 20, price: 7000, mrp: 8000 }, { qty: 50, price: 17000, mrp: 20000 }] };
const tmt = resolveTmt(
  { sizeRates: { sellBy: "KG", barLengthM: 12, sizes: [{ mm: 8, kgPerBar: 4.74, rate: 62 }, { mm: 12, kgPerBar: 10.66, rate: 60 }] } },
  { sizeRates: { sizes: [{ mm: 8, rate: 62, active: true }, { mm: 12, rate: 60, active: true }], slabs: [], delivery: { limitKg: 1000, below: 600, above: 0 } } }
);
const steel = { id: "bar", name: "Rungta", vendorId: "v2", vendorName: "Shagun", tmt, stockQty: 1000 };
const paint = { id: "pnt", name: "Opus", vendorId: "v3", vendorName: "Lanka", unit: "1 L", stockQty: 50, paint: readPaintRates({ paintRates: { sizes: [{ ml: 1000, price: 360, mrp: 400, active: true }, { ml: 20000, price: 6000, mrp: 7000, active: true }] } }) };
const products = [wire, cement, steel, paint];
const packs = generateProductPacks(cement);
const packLine = (qty, n = 1) => ({ ...makePackCartItem(cement, packs.find((p) => p.qty === qty)), qty: n });
const problem = (item, list = products, vendors = []) => lineProblem(item, list, vendors);

test("lines the shop still sells have no problem", () => {
  for (const line of [wireLine, packLine(20), { ...makeTmtCartItem(steel, 12, 500) }, { ...makePaintCartItem(paint, paint.paint.sizes[0]), qty: 2 }]) {
    assert.equal(problem(line), "", line.name);
  }
  assert.equal(problem({ ...wireLine, id: "unknown", productId: "unknown", name: "Unknown" }), ""); // left to the server
});

test("a shop or product taken off sale is said on the line", () => {
  assert.match(problem(wireLine, [{ ...wire, isActive: false }]), /Not on sale any more/);
  assert.match(problem(wireLine, [{ ...wire, isVendorSuspended: true }]), /Not on sale any more/);
  assert.match(problem(wireLine, products, [{ id: "v1", status: "SUSPENDED" }]), /Not on sale any more/);
  assert.match(problem(wireLine, [{ ...wire, stockQty: 0 }]), /Out of stock/);
});

test("a line from before the shop changed how it sells says what to do", () => {
  const old = (p) => ({ id: p.id, productId: p.id, name: p.name, vendorId: p.vendorId, vendorName: p.vendorName, price: 1, qty: 1 });
  assert.match(problem(old(steel)), /Now sold by thickness/);
  assert.match(problem(old(paint)), /Now sold by tin size/);
  assert.match(problem(old(cement)), /Sold only in packs now/);
  assert.match(problem({ ...packLine(20), id: "cem-pack-10" }), /This pack is not sold now/);
  assert.match(problem({ ...makeTmtCartItem(steel, 12, 5), sizeUnavailable: true }), /This thickness is not sold now/);
  assert.match(problem({ ...makePaintCartItem(paint, paint.paint.sizes[0]), sizeUnavailable: true }), /This tin size is not sold now/);
});

test("the limit counts what the other lines of the same product take", () => {
  assert.equal(lineLimit(wireLine, [wireLine], products), 40);
  assert.equal(lineLimit(packLine(20), [packLine(20)], products), 4); // 90 bags are four packs of 20
  const [thin, thick] = [makeTmtCartItem(steel, 8, 400), makeTmtCartItem(steel, 12, 700)];
  assert.equal(lineLimit(thick, [thin, thick], products), 600);
  const [small, big] = [{ ...makePaintCartItem(paint, paint.paint.sizes[0]), qty: 12 }, { ...makePaintCartItem(paint, paint.paint.sizes[1]), qty: 1 }];
  assert.equal(lineLimit(big, [small, big], products), 1); // 38 L left
  assert.equal(lineLimit({ ...wireLine, id: "x", productId: "x", name: "x" }, [], products), undefined);
});

test("asking for more than there is, is said with the shop's number", () => {
  assert.equal(stockWarning({ ...wireLine, qty: 40 }, 40), "");
  assert.equal(stockWarning({ ...wireLine, qty: 41 }, 40), "Only 40 left in stock");
  assert.equal(stockWarning(makeTmtCartItem(steel, 12, 700), 600), "Only 600 kg left in stock");
  assert.match(stockWarning(wireLine, 0), /no more of this/);
  assert.equal(stockWarning(wireLine, undefined), "");
});

test("an old line without a listing id is found by its name and shop, never another shop's", () => {
  const old = { id: "gone", name: " binding WIRE ", vendorId: "v1", vendorName: "Maya" };
  assert.equal(listingOf(old, products)?.id, "wire");
  assert.equal(listingOf({ ...old, vendorId: "v9", vendorName: "Other" }, products), undefined);
});
