import test from "node:test";
import assert from "node:assert/strict";
import { boardRate, indiaDate, perKgRate, ratesByMaterial } from "./rates.js";

// A row of the board: the material with its lowest offer
const todaysRates = (...args) => ratesByMaterial(...args).map(({ offers, ...material }) => ({ ...material, ...offers[0] }));

const varanasi = { id: "r1", name: "Varanasi" };
const mart = { slug: "tmt", isActive: true, minQty: 500 };
const base = { regionId: "r1", regionName: "Varanasi", approvalStatus: "APPROVED", isActive: true, stockQty: 1000 };
const cement = (name, price, more = {}) => ({ ...base, name, categoryName: "Cement", unit: "50kg Bag", price, mrp: price, ...more });
const packs = (...list) => ({ bulkEnabled: true, customPacks: list.map(([qty, price]) => ({ qty, price, mrp: price })) });
const sizes = (rates) => Object.entries(rates).map(([mm, rate]) => ({ mm: Number(mm), kgPerBar: 1, rate, mrp: rate, active: true }));
const tmt = (name, rates, more = {}) => ({ ...base, name, categoryName: "Steel", unit: "kg", price: 60, tmt: { sellBy: "KG", ready: true, sizes: sizes(rates) }, ...more });
const loose = (name, sub, rates, more = {}) => ({ ...base, name, categoryName: "Sand & Aggregate", subCategoryName: sub, unit: "CFT", price: 50, tmt: { sellBy: "CFT", ready: true, minQty: 100, sizes: sizes(rates) }, ...more });
const paint = (name, price, more = {}) => ({ ...base, name, categoryName: "Paints", unit: "1 Litre Can", price, ...more });

test("each material shows the lowest rate a customer can order at, and how much that takes", () => {
  const board = todaysRates(
    [
      cement("Dear", 400),
      cement("Packs", 330, packs([10, 3250], [100, 31000])),
      tmt("Alpha", { 8: 62, 12: 60 }),
      tmt("Beta", { 12: 58 }),
      loose("Ganga Sand", "Sand", { 1: 52 }),
      loose("M-Sand from crushed stone", "Sand", { 1: 49 }),
      loose("Dala Gitti", "Gitti", { 10: 62, 40: 55 }),
      paint("Primer", 225),
      paint("Emulsion", 180),
    ],
    varanasi,
    mart
  );
  assert.deepEqual(
    board.map((r) => [r.key, r.rate, r.unit, r.min, r.count, r.product.name, r.to]),
    [
      ["cement", 310, "bag", "100 bags", 2, "Packs", "/mart/cement"],
      ["tmt", 58, "kg", "500 kg", 2, "Beta", "/mart/tmt"],
      ["sand", 49, "CFT", "100 CFT", 2, "M-Sand from crushed stone", "/mart/sand?sub=Sand"],
      ["gitti", 55, "CFT", "100 CFT", 1, "Dala Gitti", "/mart/sand?sub=Gitti"],
      ["paint", 180, "litre", "1 L tin", 2, "Emulsion", "/mart/paints"],
    ]
  );
});

test("every product that can be ordered is in its material's list, the lowest rate first", () => {
  const [bags] = ratesByMaterial([cement("Dear", 400), cement("Same, first", 380), cement("Packs", 390, packs([10, 3650])), cement("Same, second", 380), cement("Sold out", 300, { stockQty: 0 })], varanasi, mart);
  assert.deepEqual(bags.offers.map((o) => [o.product.name, o.rate, o.min]), [["Packs", 365, "10 bags"], ["Same, first", 380, null], ["Same, second", 380, null], ["Dear", 400, null]]);
});

test("a material nobody can order here is left off the board", () => {
  const gone = [
    cement("Sold out", 300, { stockQty: 0 }),
    cement("Another district", 300, { regionId: "r2", regionName: "Varanasi Rural" }),
    cement("In review", 300, { approvalStatus: "PENDING_REVIEW" }),
    cement("Suspended shop", 300, { isVendorSuspended: true }),
    tmt("No rate yet", {}),
    loose("No rate yet", "Sand", {}),
    paint("No volume", 100, { unit: "Piece" }),
  ];
  assert.deepEqual(todaysRates(gone, varanasi, mart), []);
  assert.deepEqual(todaysRates([], varanasi, null), []);
  assert.deepEqual(todaysRates(undefined, null, null), []);
});

test("a pack or tin the shop hasn't enough for sets no rate", () => {
  const row = (product) => todaysRates([product], varanasi, mart).map((r) => [r.rate, r.min]);
  const bags = (stockQty) => cement("Packs", 380, { stockQty, ...packs([10, 3650], [100, 34000]) });
  assert.deepEqual(row(bags(400)), [[340, "100 bags"]]);
  assert.deepEqual(row(bags(30)), [[365, "10 bags"]]);
  assert.deepEqual(row(bags(5)), []); // not enough for any pack
  const tins = (stockQty) => paint("Tins", 400, { stockQty, paint: { sizes: [{ ml: 1000, price: 400, mrp: 450, active: true }, { ml: 20000, price: 6800, mrp: 7000, active: true }] } });
  assert.deepEqual(row(tins(40)), [[340, "20 L tin"]]);
  assert.deepEqual(row(tins(10)), [[400, "1 L tin"]]);
  // An older paint has one price and counts its stock in tins
  assert.deepEqual(row(paint("One tin", 4200, { unit: "20 Litre Bucket", stockQty: 3 })), [[210, "20 L tin"]]);
  // Sand is not counted at all
  assert.deepEqual(row(loose("Ganga Sand", "Sand", { 1: 52 }, { stockQty: 0 })), [[52, "100 CFT"]]);
});

test("only like is compared with like", () => {
  // A pouch of white cement is cheap because it holds 1 kg, not 50
  const [row] = todaysRates([cement("White", 225, { unit: "1kg Pouch" }), cement("Forty", 200, { unit: "40 kg Bag" }), cement("Plain bag", 380, { unit: "Bag" }), cement("Grey", 390)], varanasi, mart);
  assert.deepEqual([row.rate, row.count, row.product.name], [380, 4, "Plain bag"]); // a tap opens all four
  // Bars are weighed before they are compared with kilograms
  const bars = tmt("By the bar", {}, { tmt: { sellBy: "PIECE", ready: true, sizes: [{ mm: 12, kgPerBar: 10.66, rate: 650, mrp: 650, active: true }] } });
  assert.equal(todaysRates([tmt("By the kg", { 12: 62 }), bars], varanasi, mart)[0].rate, 60.98);
  // Paint by the litre, whatever the tin
  const tins = paint("Tins", 200, { paint: { sizes: [{ ml: 1000, price: 200, mrp: 220, active: true }, { ml: 20000, price: 3400, mrp: 4000, active: true }, { ml: 10000, price: 1, mrp: 1, active: false }] } });
  const [byLitre] = todaysRates([tins, paint("Spray", 306, { unit: "400ml" })], varanasi, mart);
  assert.deepEqual([byLitre.rate, byLitre.min], [170, "20 L tin"]);
});

test("without TMT Mart there is no minimum and the steel page opens", () => {
  const [row] = todaysRates([tmt("Alpha", { 12: 60 })], varanasi, { ...mart, isActive: false });
  assert.deepEqual([row.min, row.to], [null, "/mart/steel"]);
});

test("sand and gitti without a sub-category are told apart by name; stone dust is neither", () => {
  const board = todaysRates([loose("Sone Balu", "", { 1: 60 }), loose("20 mm Gitti", "", { 20: 58 }), loose("Stone Dust", "", { 1: 20 })], varanasi, mart);
  assert.deepEqual(board.map((r) => [r.key, r.rate, r.to]), [["sand", 60, "/mart/sand"], ["gitti", 58, "/mart/sand"]]);
});

test("the board never shows less than the price", () => {
  assert.equal(boardRate(173.88), "₹174");
  assert.equal(boardRate(1080), "₹1,080");
  assert.equal(boardRate(58.5), "₹58.50");
  assert.equal(boardRate(58), "₹58");
});

test("a rate per kg for a thickness", () => {
  const byBar = { sellBy: "PIECE", sizes: [{ mm: 12, kgPerBar: 10.66, rate: 650, active: true }] };
  assert.equal(perKgRate(byBar, 12), 60.98);
  assert.equal(perKgRate(byBar, 8), null);
  assert.equal(perKgRate({ sellBy: "KG", sizes: [{ mm: 12, kgPerBar: 10.66, rate: 60, active: true }] }, 12), 60);
});

test("the date is the one in India", () => {
  assert.equal(indiaDate(new Date("2026-12-28T20:00:00Z")), "Tue, 29 December");
});
