import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as web from "./steelPricing.js";

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const body = (src) => src.split("==== shared body start")[1].split("==== shared body end")[0];

test("web and server copies are identical", () => {
  assert.equal(body(read("./steelPricing.js")), body(read("../../server/src/steelPricing.js")));
});

const masterKg = { sizeRates: { sellBy: "KG", barLengthM: 12, sizes: [{ mm: 8, kgPerBar: 4.74, rate: 68 }, { mm: 12, kgPerBar: 10.66, rate: 64 }, { mm: 16, kgPerBar: 18.96, rate: 64 }] } };
const listing = (over = {}) => ({
  sizeRates: {
    sizes: [{ mm: 8, rate: 66, mrp: 68, active: true }, { mm: 12, rate: 62.5, mrp: 64, active: true }, { mm: 16, rate: 62, mrp: 64, active: false }],
    slabs: [{ minKg: 1000, pct: 2 }, { minKg: 3000, pct: 4 }],
    delivery: { limitKg: 1000, below: 800, above: 0 },
    ...over,
  },
});
const kg = web.resolveTmt(masterKg, listing());
const line = (tmt, mm, qty, listingId = "L1", vendorId = "V1") => ({ tmt, mm, qty, listingId, vendorId });

test("standard bar weights follow IS 1786 for a 12 m bar", () => {
  assert.equal(web.standardBarKg(8), 4.74);
  assert.equal(web.standardBarKg(12), 10.66);
  assert.equal(web.standardBarKg(16), 18.96);
});

test("resolve: sizes come from the master, rates from the vendor", () => {
  assert.deepEqual(web.sellableSizes(kg).map((s) => s.mm), [8, 12]);
  assert.equal(web.lowestSize(kg).mm, 12);
  assert.equal(web.resolveTmt({ diameter: "12mm" }, listing()), null);
  assert.equal(web.resolveTmt(masterKg, null).ready, false);
  const without12 = { sizeRates: { ...masterKg.sizeRates, sizes: masterKg.sizeRates.sizes.filter((s) => s.mm !== 12) } };
  assert.equal(web.findSize(web.resolveTmt(without12, listing()), 12), null);
  assert.ok(web.resolveTmt(JSON.stringify(masterKg), JSON.stringify(listing())).ready);
});

test("per kg: just below, at and above 1 tonne", () => {
  const at = (q) => web.priceTmtLines([line(kg, 12, q)]);
  assert.equal(at(999).lines[0].pct, 0);
  assert.equal(at(999).vendors.V1.charge, 800);
  assert.equal(at(1000).lines[0].unitRate, 61.25);
  assert.equal(at(1000).lines[0].total, 61250);
  assert.equal(at(1000).vendors.V1.charge, 0);
  assert.equal(at(3000).lines[0].pct, 4);
});

test("mixed sizes of one brand add up for the discount", () => {
  const r = web.priceTmtLines([line(kg, 8, 400), line(kg, 12, 600)]);
  assert.deepEqual(r.lines.map((l) => l.pct), [2, 2]);
  assert.equal(r.listingKg.L1, 1000);
  assert.equal(r.lines[0].unitRate, 64.68);
});

const masterBar = { sizeRates: { ...masterKg.sizeRates, sellBy: "PIECE" } };
const bar = web.resolveTmt(masterBar, listing({ sizes: [{ mm: 12, rate: 661, mrp: 682 }], delivery: { limitKg: 1000, below: 500, above: 100 } }));

test("per bar: bars are converted to kg for discount and delivery", () => {
  const under = web.priceTmtLines([line(bar, 12, 93)]);
  assert.equal(under.lines[0].kg, 991.38);
  assert.equal(under.lines[0].pct, 0);
  assert.equal(under.vendors.V1.charge, 500);
  const over = web.priceTmtLines([line(bar, 12, 94)]);
  assert.equal(over.lines[0].kg, 1002.04);
  assert.equal(over.lines[0].unitRate, 647.78);
  assert.equal(over.vendors.V1.charge, 100);
});

test("two TMT brands from one vendor: delivery weight is shared, discount weight is not", () => {
  const r = web.priceTmtLines([line(kg, 12, 600, "L1"), line(bar, 12, 50, "L2")]);
  assert.equal(r.vendors.V1.kg, 1133);
  assert.equal(r.vendors.V1.charge, 100); // the higher of the two "above" charges
  assert.deepEqual(r.lines.map((l) => l.pct), [0, 0]);
  const two = web.priceTmtLines([line(kg, 12, 600, "L1", "V1"), line(kg, 12, 600, "L3", "V2")]);
  assert.equal(two.vendors.V1.charge + two.vendors.V2.charge, 1600);
});

test("a switched-off or unknown size has no price", () => {
  const r = web.priceTmtLines([line(kg, 16, 10), line(kg, 99, 10)]);
  assert.ok(r.lines.every((l) => l.size === null && l.total === 0));
});

test("admin setup validation", () => {
  const good = { sellBy: "KG", sizes: [{ mm: 12, kgPerBar: "10.66", rate: "64" }, { mm: 8, kgPerBar: 4.74, rate: 68 }] };
  assert.deepEqual(web.validateMasterSizeRates(good).value.sizes.map((s) => s.mm), [8, 12]);
  const bad = (over) => web.validateMasterSizeRates({ ...good, ...over }).error;
  assert.match(bad({ sizes: [] }), /at least one/);
  assert.match(bad({ sellBy: "TON" }), /per kg or per bar/);
  assert.match(bad({ sizes: [good.sizes[0], good.sizes[0]] }), /listed twice/);
  assert.match(bad({ sizes: [{ mm: 12, kgPerBar: 10, rate: "" }] }), /suggested rate for 12/);
  assert.match(bad({ sizes: [{ mm: 12, kgPerBar: -1, rate: 5 }] }), /bar weight for 12/);
});

test("vendor rate validation", () => {
  const good = listing().sizeRates;
  const check = (over) => web.validateListingSizeRates({ ...good, ...over }, masterKg.sizeRates);
  assert.ok(check({}).value);
  assert.match(check({ sizes: [{ mm: 12, rate: 70, mrp: 64 }] }).error, /higher than its MRP/);
  assert.match(check({ sizes: [{ mm: 12, rate: "", mrp: 64 }] }).error, /Enter your rate for 12/);
  assert.match(check({ sizes: [{ mm: 12, rate: 60, mrp: 64, active: false }] }).error, /Switch on at least one/);
  assert.match(check({ sizes: [{ mm: 25, rate: 60, mrp: 64 }] }).error, /Switch on at least one/);
  assert.match(check({ slabs: [{ minKg: 2000, pct: 2 }, { minKg: 1000, pct: 4 }] }).error, /higher weight/);
  assert.match(check({ slabs: [{ minKg: 1000, pct: 95 }] }).error, /1 to 90/);
  assert.match(check({ delivery: { limitKg: 1000, below: "", above: 0 } }).error, /delivery charges/);
  assert.match(check({ delivery: { limitKg: 0, below: 1, above: 0 } }).error, /weight limit/);
});
