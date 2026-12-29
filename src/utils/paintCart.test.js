import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { canHaveColour, colourRates, inColour, isPaintItem, livePaintFields, makePaintCartItem, samePaintFrom, shadeOf, tinChoices, tinsInCart, tinsLeft } from "./paintCart.js";
import { lineLimit, lineProblem } from "./cartProblems.js";
import { readPaintRates } from "./paintPricing.js";
import { findShade } from "../data/paintShades.js";

const { paintLine } = createRequire(import.meta.url)("../../server/src/paintOrder.js");

const rates = { light: 15, medium: 50, dark: 150 };
const sizes = [{ ml: 1000, price: 360, mrp: 400, active: true }, { ml: 20000, price: 5000, mrp: 6000, active: true }];
// The same two paints as the website and as the server has them
const listing = (more) => ({ id: "a", vendorId: "v1", name: "Style Emulsion", categoryName: "Paints & Finishes", unit: "1 Litre Can", price: 360, mrp: 400, stockQty: 50, ...more });
const inTins = { ...listing(), paint: readPaintRates({ paintRates: { sizes } }), tins: [1000, 20000], colorantRates: rates };
const single = { ...listing({ id: "b", name: "True Vision Exterior Emulsion", price: 329, mrp: 365 }), tins: [1000], colorantRates: rates };
const serverOf = (product, customPacks = null) => ({ ...product, customPacks, vendor: { colorantRates: product.colorantRates } });

const mustard = findShade("YR 2052"); // dark
const alabaster = findShade("WW 0012"); // light
const own = { code: "ASIAN 8765", name: "", tier: "medium", hex: "" };
const tin = (product, ml) => tinChoices(product).find((t) => t.ml === ml);
const line = (product, ml, shade, qty = 1) => ({ ...makePaintCartItem(product, tin(product, ml), shade), qty });

test("every tin and colour is a line of its own, also when the paint has one price", () => {
  const lines = [line(inTins, 1000), line(inTins, 20000), line(inTins, 20000, mustard), line(inTins, 20000, alabaster), line(inTins, 20000, own), line(inTins, 20000, { ...own, tier: "dark" }), line(single, 1000), line(single, 1000, mustard), line(single, 1000, alabaster)];
  assert.equal(new Set(lines.map((l) => l.id)).size, lines.length);
  assert.equal(line(single, 1000).id, "b", "paint as it comes stays an ordinary line");
  assert.ok(!isPaintItem(line(single, 1000)));
  assert.ok(isPaintItem(line(single, 1000, mustard)));
  assert.equal(line(single, 1000, mustard).sizeMl, undefined);
  assert.equal(line(inTins, 20000, mustard).name, "Style Emulsion (20L), colour YR 2052 Deep Mustard");
  assert.equal(line(single, 1000, own).name, "True Vision Exterior Emulsion, colour ASIAN 8765 (medium)");
  assert.deepEqual(shadeOf(line(inTins, 1000, mustard)), { code: "YR 2052", name: "Deep Mustard", tier: "dark", hex: mustard.hex });
  assert.equal(shadeOf(line(inTins, 1000)), null);
});

test("the price on the website is the price the server works out", () => {
  const cases = [[inTins, 1000, null], [inTins, 20000, null], [inTins, 1000, alabaster], [inTins, 20000, mustard], [inTins, 20000, own], [single, 1000, mustard], [single, 1000, alabaster], [single, 1000, own]];
  for (const [product, ml, shade] of cases) {
    const l = line(product, ml, shade, 2);
    const sent = { quantity: l.qty, price: l.price, sizeMl: l.sizeMl, colorCode: l.colorCode, colorTier: l.colorTier };
    const made = paintLine(serverOf(product, product.paint ? { paintRates: { sizes } } : null), sent);
    if (!product.paint && !shade) assert.equal(made, null);
    else assert.deepEqual([made.error, made.price, made.name], [undefined, l.price, l.name]);
  }
  assert.equal(line(inTins, 20000, mustard).price, 8000);
});

test("a colour above the MRP shows no discount, never a negative one", () => {
  assert.deepEqual(inColour(tin(inTins, 20000), mustard, rates), { ...tin(inTins, 20000), price: 8000, mrp: 8000 });
  assert.equal(line(inTins, 20000, alabaster).mrp, 6000);
});

test("colours only from a shop that says what they cost, and only for paint that takes one", () => {
  assert.deepEqual(colourRates(inTins), rates);
  assert.equal(colourRates({ ...inTins, colorantRates: null }), null);
  assert.equal(colourRates({ ...single, name: "Red Oxide Primer" }), null);
  assert.equal(colourRates({ ...single, unit: "Can" }), null, "without the litres of the tin there is no price");
  assert.equal(colourRates({ ...single, bulkEnabled: true }), null, "packs of several tins have no colour to choose");
  assert.ok(canHaveColour({ ...single, colorantRates: null }), "a shop without rates is asked for them");
});

test("all colours of a paint come out of one stock", () => {
  const items = [line(inTins, 20000, mustard), line(inTins, 20000, alabaster)]; // 40 of 50 litres
  assert.equal(tinsLeft(inTins, tin(inTins, 20000), items), 0);
  assert.equal(tinsLeft(inTins, tin(inTins, 1000), items), 10);
  assert.equal(lineLimit(items[0], items, [inTins]), 1);
  const cans = [line(single, 1000, null, 30), line(single, 1000, mustard, 15), line(single, 1000, alabaster, 5)]; // all 50 cans
  assert.equal(tinsLeft(single, tin(single, 1000), cans), 0);
  assert.deepEqual(cans.map((c) => lineLimit(c, cans, [single])), [30, 15, 5]);
  assert.equal(tinsInCart(cans, "b"), 50);
  assert.equal(tinsInCart(items, "b"), 0);
});

test("a line follows the shop's price and its rates for colours", () => {
  const l = line(inTins, 20000, mustard);
  assert.equal(livePaintFields(l, { ...inTins, colorantRates: { ...rates, dark: 100 } }).price, 7000);
  assert.equal(livePaintFields(line(single, 1000, alabaster), { ...single, price: 300 }).price, 315);
  assert.deepEqual(livePaintFields(l, { ...inTins, colorantRates: null }), { colorUnavailable: true });
  assert.deepEqual(livePaintFields(line(single, 1000, alabaster), inTins), { sizeUnavailable: true }, "the paint got tin prices since");
  assert.match(lineProblem({ ...l, colorUnavailable: true }, [inTins], []), /doesn't mix this colour now/);
  assert.match(lineProblem(line(single, 1000, alabaster), [{ ...inTins, id: "b" }], []), /Now sold by tin size/);
  assert.equal(lineProblem(l, [inTins], []), "");
});

test("another shop's listing gives the same tin in the same colour at its own price", () => {
  const other = { ...inTins, id: "c", vendorId: "v2", colorantRates: { light: 10, medium: 40, dark: 200 } };
  const same = samePaintFrom(other, line(inTins, 20000, mustard));
  assert.deepEqual([same.productId, same.vendorId, same.price, same.colorCode], ["c", "v2", 9000, "YR 2052"]);
  assert.equal(samePaintFrom({ ...other, colorantRates: null }, line(inTins, 20000, mustard)), null);
  assert.equal(samePaintFrom(single, line(inTins, 20000, mustard)), null, "it has no 20 litre tin");
});
