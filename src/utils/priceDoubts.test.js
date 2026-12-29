import test from "node:test";
import assert from "node:assert/strict";
import priceDoubts from "./priceDoubts.js";
import { resolveTmt } from "./steelPricing.js";

const cement = (extra) => ({ categoryName: "Cement", unit: "50kg Bag", price: 342, mrp: 380, ...extra });
const packs = (...list) => ({ bulkEnabled: true, customPacks: list.map(([qty, price]) => ({ qty, price })) });

test("an ordinary price raises no doubt", () => {
  assert.deepEqual(priceDoubts(cement(), { suggestedPrice: 380 }), []);
  assert.deepEqual(priceDoubts(cement(packs([20, 6400], [100, 31500])), { suggestedPrice: 380 }), []);
  assert.deepEqual(priceDoubts(cement(), undefined), []);
  assert.deepEqual(priceDoubts(cement(), { suggestedPrice: 0 }), []);
});

test("a price far from the suggested one is pointed out", () => {
  assert.deepEqual(priceDoubts(cement({ price: 189, mrp: 210 }), { suggestedPrice: 380 }), ["₹189 is 50% below the suggested price of ₹380."]);
  assert.deepEqual(priceDoubts({ unit: "1 Litre", price: 2205, mrp: 2450 }, { suggestedPrice: 244 }), ["₹2,205 is 9 times the suggested price of ₹244."]);
});

test("a price above the MRP", () => {
  assert.deepEqual(priceDoubts(cement({ price: 400 }), { suggestedPrice: 380 }), ["₹400 is more than the MRP of ₹380."]);
});

test("a pack with a digit too many, or too few", () => {
  const prism = { price: 270, mrp: 300 };
  assert.deepEqual(priceDoubts(cement({ ...prism, ...packs([5, 1300], [20, 51000]) }), { suggestedPrice: 360 }), ["20 bags for ₹51,000 is more than their MRP of ₹6,000. Customers don't see this pack."]);
  // Without an MRP the price is kept in its place
  assert.deepEqual(priceDoubts(cement({ price: 270, mrp: 270, ...packs([5, 1400], [20, 51000]) }), { suggestedPrice: 300 }), ["In a pack of 20, ₹2,550 is 9 times the price of ₹270."]);
  assert.deepEqual(priceDoubts(cement({ ...prism, ...packs([20, 510]) }), { suggestedPrice: 360 }), ["In a pack of 20, ₹25.50 is 91% below the price of ₹270."]);
});

test("a pack that costs more each than one, except for cement, which has no single bag then", () => {
  const bolts = { categoryName: "Hardware", unit: "Piece", price: 100, mrp: 120, ...packs([10, 1100]) };
  assert.deepEqual(priceDoubts(bolts, { suggestedPrice: 100 }), ["10 pieces cost more each than a single one."]);
  assert.deepEqual(priceDoubts(cement(packs([10, 3500])), { suggestedPrice: 380 }), []);
});

test("rates by thickness, and sand without a size", () => {
  const steel = { sizeRates: { sellBy: "KG", barLengthM: 12, sizes: [{ mm: 8, kgPerBar: 4.74, rate: 65 }, { mm: 10, kgPerBar: 7.4, rate: 63 }] } };
  const tmt = resolveTmt(steel, { sizeRates: { sizes: [{ mm: 8, rate: 6.5, mrp: 84, active: true }, { mm: 10, rate: 62, mrp: 82, active: true }] } });
  assert.deepEqual(priceDoubts({ tmt }, { customPacks: steel }), ["8 mm: ₹6.50 is 90% below the suggested rate of ₹65."]);
  const sand = { sizeRates: { sellBy: "CFT", minQty: 50, sizes: [{ mm: 1, rate: 52 }] } };
  assert.deepEqual(priceDoubts({ tmt: resolveTmt(sand, { sizeRates: { sizes: [{ mm: 1, rate: 520, active: true }] } }) }, { customPacks: sand }), ["₹520 is 10 times the suggested rate of ₹52."]);
});

test("a big tin should not cost more per litre than a small one", () => {
  const paint = (...sizes) => ({ paint: { sizes: sizes.map(([ml, price]) => ({ ml, price, mrp: price, active: true })) } });
  assert.deepEqual(priceDoubts(paint([1000, 225], [4000, 810], [20000, 3500])), []);
  assert.deepEqual(priceDoubts(paint([4000, 1810], [1000, 225])), ["The 4 L tin costs more per litre than the 1 L tin."]);
});
