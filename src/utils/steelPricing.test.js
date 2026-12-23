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

// ---- Loose materials: sand and gitti by the CFT (docs/rules.md section 7) ----
const gittiMaster = { sizeRates: { sellBy: "CFT", minQty: 50, sizes: [{ mm: 10, kgPerBar: 1, rate: 62 }, { mm: 20, kgPerBar: 1, rate: 60 }, { mm: 40, kgPerBar: 1, rate: 55 }] } };
const sandMaster = { sizeRates: { sellBy: "CFT", minQty: 50, sizes: [{ mm: web.NO_SIZE, kgPerBar: 1, rate: 48 }] } };
const gittiListing = (over = {}) => ({
  sizeRates: {
    sizes: [{ mm: 10, rate: 60, active: true }, { mm: 20, rate: 58, active: true }, { mm: 40, rate: 54, active: false }],
    slabs: [{ minKg: 400, pct: 5 }],
    delivery: { limitKg: 100, below: 500, above: 0 },
    minQty: 100,
    ...over,
  },
});
const sandListing = { sizeRates: { sizes: [{ mm: web.NO_SIZE, rate: 45, active: true }], slabs: [], delivery: { limitKg: 200, below: 800, above: 300 }, minQty: 100 } };
const gitti = web.resolveTmt(gittiMaster, gittiListing());
const sand = web.resolveTmt(sandMaster, sandListing);

test("loose: resolved by the CFT, with the vendor's minimum never below the admin's", () => {
  assert.equal(gitti.sellBy, "CFT");
  assert.ok(web.isLoose(gitti) && web.isLoose("CFT") && web.isLoose(gittiMaster.sizeRates));
  assert.ok(!web.isLoose(kg) && !web.isLoose(null) && !web.isLoose("KG"));
  assert.deepEqual(web.sellableSizes(gitti).map((s) => s.mm), [10, 20]);
  assert.equal(gitti.minQty, 100);
  assert.equal(web.resolveTmt(gittiMaster, gittiListing({ minQty: 10 })).minQty, 50);
  assert.equal(web.resolveTmt(gittiMaster, null).minQty, 50);
  assert.equal(kg.minQty, undefined); // TMT's minimum is the mart's, not the listing's
  assert.deepEqual(web.resolveTmt(gittiMaster, null).delivery, { limitKg: 100, below: 0, above: 0 });
});

test("loose: wording for quantities and sizes", () => {
  assert.equal(web.unitWord("CFT"), "CFT");
  assert.equal(web.formatQty("CFT", 1200), "1,200 CFT");
  assert.equal(web.sizedName("Dala Gitti", "CFT", 20), "Dala Gitti (20 mm)");
  assert.equal(web.sizedName("Sone Sand", "CFT", web.NO_SIZE), "Sone Sand");
  assert.equal(web.sizedName("Rungta", "KG", 12), "Rungta (12 mm)");
});

test("loose: quantity x rate, delivery by the vendor's limit (example in rule 7.5)", () => {
  const at60 = web.priceTmtLines([line(gitti, 20, 60)]);
  assert.equal(at60.lines[0].total, 3480);
  assert.equal(at60.vendors.V1.charge, 500);
  const at100 = web.priceTmtLines([line(gitti, 20, 100)]);
  assert.equal(at100.lines[0].total, 5800);
  assert.equal(at100.vendors.V1.charge, 0);
});

test("loose: sizes of one product add up for the discount and the minimum (rule 7.3 example)", () => {
  const mixed = web.priceTmtLines([line(gitti, 10, 60), line(gitti, 20, 40)]);
  assert.equal(mixed.listingKg.L1, 100);
  assert.deepEqual(web.looseShortfalls(mixed), []);
  const short = web.priceTmtLines([line(gitti, 10, 59), line(gitti, 20, 40)]);
  assert.deepEqual(web.looseShortfalls(short), [{ listingId: "L1", vendorId: "V1", qty: 99, minQty: 100, add: 1 }]);
  const bulk = web.priceTmtLines([line(gitti, 10, 200), line(gitti, 20, 200)]);
  assert.equal(bulk.lines[0].pct, 5);
  assert.equal(bulk.lines[0].unitRate, 57);
  assert.equal(bulk.lines[1].total, 11020);
});

test("loose: sand and gitti from one shop share the delivery quantity, each keeps its own minimum", () => {
  const both = web.priceTmtLines([line(gitti, 20, 100, "G1"), line(sand, web.NO_SIZE, 50, "S1")]);
  assert.equal(both.vendors.V1.kg, 150);
  // gitti rule at 150 CFT is free, sand rule at 150 CFT is 800: the higher charge applies
  assert.equal(both.vendors.V1.charge, 800);
  assert.deepEqual(web.looseShortfalls(both).map((s) => [s.listingId, s.add]), [["S1", 50]]);
});

test("loose and TMT are split before pricing", () => {
  const parts = web.splitLines([line(kg, 12, 700), line(gitti, 20, 100), line(sand, web.NO_SIZE, 100)]);
  assert.equal(parts.tmt.length, 1);
  assert.equal(parts.loose.length, 2);
});

test("loose: admin setup validation", () => {
  const ok = web.validateMasterSizeRates({ sellBy: "CFT", minQty: 50, sizes: [{ mm: 20, rate: 60 }, { mm: 10, rate: "62" }] });
  assert.deepEqual(ok.value, { sellBy: "CFT", minQty: 50, sizes: [{ mm: 10, kgPerBar: 1, rate: 62 }, { mm: 20, kgPerBar: 1, rate: 60 }] });
  assert.deepEqual(web.validateMasterSizeRates({ sellBy: "CFT", sizes: [{ mm: web.NO_SIZE, rate: 48 }] }).value, { sellBy: "CFT", minQty: 1, sizes: [{ mm: 1, kgPerBar: 1, rate: 48 }] });
  assert.match(web.validateMasterSizeRates({ sellBy: "CFT", sizes: [] }).error, /suggested rate/);
  assert.match(web.validateMasterSizeRates({ sellBy: "CFT", sizes: [{ mm: 1, rate: 48 }, { mm: 20, rate: 60 }] }).error, /not both/);
  assert.match(web.validateMasterSizeRates({ sellBy: "CFT", sizes: [{ mm: 200, rate: 48 }] }).error, /between 2 and 150/);
  assert.match(web.validateMasterSizeRates({ sellBy: "CFT", sizes: [{ mm: 20, rate: 0 }] }).error, /rate for 20 mm/);
  assert.match(web.validateMasterSizeRates({ sellBy: "CFT", sizes: [{ mm: 1, rate: 0 }] }).error, /^Enter the suggested rate\.$/);
  assert.match(web.validateMasterSizeRates({ sellBy: "CFT", minQty: 0, sizes: [{ mm: 20, rate: 60 }] }).error, /lowest minimum/);
  assert.match(web.validateMasterSizeRates({ sellBy: "CFT", minQty: 2.5, sizes: [{ mm: 20, rate: 60 }] }).error, /lowest minimum/);
});

test("loose: vendor rate validation", () => {
  const m = gittiMaster.sizeRates;
  const ok = web.validateListingSizeRates({ ...gittiListing().sizeRates, sizes: [{ mm: 20, rate: 58, mrp: 90 }, { mm: 10, rate: 60 }, { mm: 99, rate: 1 }] }, m);
  // No MRP on loose material: whatever is sent, the MRP is the rate
  assert.deepEqual(ok.value.sizes, [{ mm: 10, rate: 60, mrp: 60, active: true }, { mm: 20, rate: 58, mrp: 58, active: true }]);
  assert.equal(ok.value.minQty, 100);
  assert.match(web.validateListingSizeRates(gittiListing({ minQty: 49 }).sizeRates, m).error, /from 50 to 10,000 CFT/);
  assert.match(web.validateListingSizeRates(gittiListing({ minQty: undefined }).sizeRates, m).error, /minimum order/);
  assert.match(web.validateListingSizeRates(gittiListing({ minQty: 20000 }).sizeRates, m).error, /minimum order/);
  assert.match(web.validateListingSizeRates(gittiListing({ delivery: { limitKg: 0, below: 0, above: 0 } }).sizeRates, m).error, /limit in CFT/);
  assert.match(web.validateListingSizeRates(gittiListing({ slabs: [{ minKg: 0, pct: 5 }] }).sizeRates, m).error, /quantity/);
  assert.match(web.validateListingSizeRates(gittiListing({ sizes: [{ mm: 20, rate: "", active: true }] }).sizeRates, m).error, /rate for 20 mm or switch it off/);
  assert.match(web.validateListingSizeRates(gittiListing({ sizes: [{ mm: 20, rate: 58, active: false }] }).sizeRates, m).error, /at least one size/);
  assert.match(web.validateListingSizeRates({ ...sandListing.sizeRates, sizes: [{ mm: 1, rate: "" }] }, sandMaster.sizeRates).error, /^Enter your rate\.$/);
  // TMT listings are untouched: no minimum of their own, MRP kept
  const tmtOk = web.validateListingSizeRates(listing().sizeRates, masterKg.sizeRates);
  assert.equal(tmtOk.value.minQty, undefined);
  assert.equal(tmtOk.value.sizes[0].mrp, 68);
});
