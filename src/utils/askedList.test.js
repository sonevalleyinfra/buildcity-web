import test from "node:test";
import assert from "node:assert/strict";
import { readAsked } from "./askedList.js";
import { needName, needQty } from "./estimateOffers.js";
import { estimateMaterials } from "./materialEstimate.js";
import { resolveTmt } from "./steelPricing.js";

const line = (said, material, quantity, unit, more = {}) => ({ said, material, product: "", quantity, mm: 0, unit, ...more });
const read = (list, products) => readAsked({ jobs: [], list }, products);
const short = ({ needs }) => needs.map((n) => `${needName(n, needs)}: ${needQty(n)}`);

const PRODUCTS = [
  { id: "ppc", name: "ACC Gold PPC", categoryName: "Cement", unit: "50kg Bag", price: 380 },
  { id: "white", name: "Birla White Cement", categoryName: "Cement", type: "White Cement", unit: "1kg Pouch", price: 45 },
  { id: "bars", name: "Rungta Steel", categoryName: "Steel", unit: "kg", price: 60, tmt: resolveTmt({ sizeRates: { sellBy: "KG", sizes: [{ mm: 12, kgPerBar: 10.66 }] } }, null) },
  { id: "morang", name: "Morang Sand", categoryName: "Sand & Aggregate", unit: "CFT", price: 45, tmt: resolveTmt({ sizeRates: { sellBy: "CFT", sizes: [{ mm: 1, kgPerBar: 1 }] } }, null) },
  { id: "dust", name: "Stone Dust", categoryName: "Sand & Aggregate", unit: "CFT", price: 30, tmt: resolveTmt({ sizeRates: { sellBy: "CFT", sizes: [{ mm: 1, kgPerBar: 1 }] } }, null) },
  { id: "royale", name: "Royale", categoryName: "Paints", type: "Interior Emulsion", unit: "20 Litre Bucket", price: 6300 },
  { id: "enamel", name: "Gloss Enamel", categoryName: "Paints", type: "Enamel", unit: "1 Litre Can", price: 250 },
  { id: "wire", name: "Binding Wire", categoryName: "Hardware", unit: "Bundle", price: 80 },
];

test("quantities the way they are said on site", () => {
  assert.deepEqual(short(read([line("50 bori", "cement", 50, "bag")])), ["Cement: 50 bags"]);
  assert.deepEqual(short(read([line("1 ton cement", "cement", 1, "ton")])), ["Cement: 20 bags"]);
  assert.deepEqual(short(read([line("120 kg", "cement", 120, "kg")])), ["Cement: 3 bags"]); // whole bags
  assert.deepEqual(short(read([line("2 quintal", "tmt", 2, "quintal")])), ["TMT bars: 200 kg"]);
  assert.deepEqual(short(read([line("ek trolley", "sand_coarse", 1, "trolley"), line("2 dumper", "gitti", 2, "dumper")])), ["Sand: 100 CFT", "Gitti: 800 CFT"]);
  assert.deepEqual(short(read([line("5000 int", "bricks", 5000, "brick"), line("20 litre", "paint_outside", 20, "litre")])), ["Bricks: 5,000 bricks", "Outside wall paint: 20 litres"]);
});

test("bars and bundles are weighed by their thickness", () => {
  const { needs } = read([line("12mm 10 chhad", "tmt", 10, "bar", { mm: 12 }), line("8 mm 2 bundle", "tmt", 2, "bundle", { mm: 8 }), line("3 soot 1 quintal", "tmt", 1, "quintal", { mm: 10 })]);
  assert.equal(needs.length, 1); // one brand for the whole load
  assert.deepEqual(needs[0].sizes, [{ mm: 8, kg: 94.8, bars: 20 }, { mm: 10, kg: 100 }, { mm: 12, kg: 106.6, bars: 10 }]);
  assert.deepEqual([needs[0].qty, needs[0].said], [302, "12mm 10 chhad, 8 mm 2 bundle, 3 soot 1 quintal"]);
  // The same thickness in bars and in kilos: only the weight still says it all
  const [mixed] = read([line("a", "tmt", 10, "bar", { mm: 12 }), line("b", "tmt", 50, "kg", { mm: 12 })]).needs;
  assert.deepEqual(mixed.sizes, [{ mm: 12, kg: 156.6 }]);
});

test("the same thing twice is one row; named products and kinds stay apart", () => {
  const asked = read([line("20 bori", "cement", 20, "bag"), line("ACC 10 bori", "cement", 10, "bag", { product: "ppc" }), line("aur 5 bori", "cement", 5, "bag"), line("balu", "sand_fine", 50, "CFT"), line("morang", "sand", 1, "trolley", { product: "morang" })], PRODUCTS);
  assert.deepEqual(asked.needs.map((n) => [n.material, n.kind, n.productId, n.qty, n.said]), [
    ["cement", undefined, undefined, 25, "20 bori, aur 5 bori"],
    ["cement", undefined, "ppc", 10, "ACC 10 bori"],
    ["sand", "fine", undefined, 50, "balu"],
    ["sand", "coarse", "morang", 100, "morang"],
  ]);
});

test("a named product is counted the way it is sold", () => {
  const one = (material, quantity, unit, product) => {
    const { needs, unclear } = read([line("x", material, quantity, unit, { product })], PRODUCTS);
    return needs[0] ? `${needName(needs[0], needs)}: ${needQty(needs[0])}` : unclear[0].ask;
  };
  // White cement in pouches is not a bag of cement
  assert.equal(one("cement", 5, "kg", "white"), "Birla White Cement: 5 pouches");
  assert.equal(one("other", 3, "other", "white"), "Birla White Cement: 3 pouches");
  assert.equal(one("other", 20, "bag", "ppc"), "Cement: 20 bags");
  assert.equal(one("cement", 1, "ton", "ppc"), "Cement: 20 bags");
  assert.equal(one("other", 2, "quintal", "bars"), "TMT bars: 200 kg");
  assert.equal(one("sand", 1, "trolley", "dust"), "Stone Dust: 100 CFT");
  assert.equal(one("paint", 40, "litre", "royale"), "Inside wall paint: 40 litres");
  assert.equal(one("paint", 2, "litre", "enamel"), "Gloss Enamel: 2 litres");
  assert.equal(one("other", 4, "bundle", "wire"), "Binding Wire: 4 bundles");
  assert.equal(one("other", 4, "kg", "wire"), "How many?");
});

test("what can't be worked out is asked, never guessed", () => {
  const { needs, unclear } = read([
    line("cement", "cement", 0, "other"),
    line("sariya 10 chhad", "tmt", 10, "bar"),
    line("6 mm 2 bundle", "tmt", 2, "bundle", { mm: 6 }),
    line("balu 2 ton", "sand", 2, "ton"),
    line("1 trolley int", "bricks", 1, "trolley"),
    line("2 dibba paint", "paint", 2, "other"),
    line("cement 5000000 bori", "cement", 5000000, "bag"),
  ]);
  assert.deepEqual(needs, []);
  assert.deepEqual(unclear, [
    { said: "cement", ask: "How many bags?" },
    { said: "sariya 10 chhad", ask: "Which thickness?" },
    { said: "6 mm 2 bundle", ask: "How many kilos?" },
    { said: "balu 2 ton", ask: "How many CFT? A tractor trolley holds about 100." },
    { said: "1 trolley int", ask: "How many bricks?" },
    { said: "2 dibba paint", ask: "How many litres?" },
    { said: "cement 5000000 bori", ask: "Please check this quantity." },
  ]);
});

test("what BuildCity doesn't sell is kept in the customer's words", () => {
  const asked = read([line("PVC pipe 4 inch 10", "other", 10, "other"), line("10 bori", "cement", 10, "bag"), line("Royale 10 L", "other", 10, "litre", { product: "gone" })], PRODUCTS);
  assert.deepEqual(asked.elsewhere, ["PVC pipe 4 inch 10", "Royale 10 L"]);
  assert.equal(asked.needs.length, 1);
});

test("jobs use the calculator's sums, for as many as there are", () => {
  const slab = { work: "slab", length: 20, width: 15, thickness: 5, count: 1 };
  const once = estimateMaterials("slab", slab).needs;
  assert.deepEqual(readAsked({ jobs: [slab], list: [] }).needs, once);
  const rooms = readAsked({ jobs: [{ ...slab, count: 3 }, { work: "plaster", place: "inside", length: 20, height: 10, openings: 0, count: 1 }], list: [line("10 bori aur", "cement", 10, "bag")] });
  const plaster = estimateMaterials("plaster", { place: "inside", length: 20, height: 10 }).needs;
  assert.equal(rooms.needs[0].qty, once[0].qty * 3 + plaster[0].qty + 10);
  assert.deepEqual(rooms.needs.map((n) => `${n.material}-${n.kind || ""}`), ["cement-", "tmt-", "sand-coarse", "gitti-", "sand-fine"]);
  // A size that can't be right gives nothing
  assert.deepEqual(readAsked({ jobs: [{ ...slab, length: 5000 }], list: [] }).needs, []);
});

test("gitti keeps its size, sand has none", () => {
  const { needs } = read([line("20mm 1 trolley", "gitti", 1, "trolley", { mm: 20 }), line("10mm 1 trolley", "gitti", 1, "trolley", { mm: 10 }), line("balu", "sand", 1, "trolley", { mm: 2 })]);
  assert.deepEqual(needs.map((n) => [n.material, n.mm, n.qty]), [["gitti", 20, 100], ["gitti", 10, 100], ["sand", undefined, 100]]);
});

test("an answer without jobs or list has no rows", () => {
  assert.deepEqual(readAsked({}), { needs: [], unclear: [], elsewhere: [] });
});
