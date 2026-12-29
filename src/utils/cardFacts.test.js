import test from "node:test";
import assert from "node:assert/strict";
import { cardFacts, minimumOf, priceUnit, specOf, unitHolds } from "./cardFacts.js";

const cement = { name: "Prism Champion PPC", brand: "Prism Cement", categoryName: "Cement", subCategoryName: "PPC", grade: "PPC (IS 1489 Part 1)", unit: "50kg Bag", price: 290, mrp: 350 };
const inPacks = { ...cement, bulkEnabled: true, customPacks: [{ qty: 100, price: 28000, mrp: 35000 }, { qty: 20, price: 5700, mrp: 7000 }] };
const steel = {
  name: "Jindal TMT", brand: "Jindal", categoryName: "Steel", subCategoryName: "TMT Bars", grade: "Fe 550SD (Super Ductile)", unit: "kg", price: 65, mrp: 82,
  tmt: { sellBy: "KG", sizes: [{ mm: 8, rate: 67, mrp: 84, active: true }, { mm: 12, rate: 65, mrp: 82, active: true }] },
};
const sand = { name: "Sone Sand", brand: "Sone River", categoryName: "Sand & Aggregate", subCategoryName: "Sand", grade: "Zone II", unit: "CFT", price: 62, mrp: 62, tmt: { sellBy: "CFT", minQty: 100, sizes: [{ mm: 1, rate: 62, mrp: 62, active: true }] } };
const gitti = { ...sand, name: "Dala Gitti", grade: "Standard Grade", tmt: { ...sand.tmt, sizes: [{ mm: 10, rate: 62, mrp: 62, active: true }, { mm: 20, rate: 60, mrp: 60, active: true }] } };
const paint = { name: "Birla Opus Primer", brand: "Birla Opus", categoryName: "Paints", subCategoryName: "Primer", unit: "1 Litre Can", price: 225, mrp: 250, tins: [1000, 4000], bulkEnabled: false };
const tins = { ...paint, unit: "1 L", paint: { sizes: [{ ml: 1000, price: 225, mrp: 250, active: true }, { ml: 4000, price: 850, mrp: 960, active: true }, { ml: 20000, price: 4000, mrp: 4400, active: false }] } };
const wire = { name: "Binding Wire", brand: "Generic", categoryName: "Steel", subCategoryName: "", grade: "Standard Grade", unit: "kg", price: 80, mrp: 80 };

test("the price is the lowest one a customer can pay, with a real MRP only", () => {
  const shown = (p) => { const f = cardFacts(p, { tmtMinKg: 500 }); return [f.from, f.price, f.unit, f.mrp, f.off, f.spec, f.min]; };
  assert.deepEqual(shown(cement), [false, 290, "bag", 350, 17, "PPC", ""]);
  assert.deepEqual(shown(inPacks), [true, 280, "bag", 350, 20, "PPC", "Min 20 bags"]);
  assert.deepEqual(shown(steel), [true, 65, "kg", 82, 21, "Fe 550SD", "Min 500 kg"]);
  assert.deepEqual(shown(sand), [false, 62, "CFT", 0, 0, "Zone II", "Min 100 CFT"]);
  assert.deepEqual(shown(gitti), [true, 60, "CFT", 0, 0, "", "Min 100 CFT"]);
  assert.deepEqual(shown(paint), [false, 225, "1 L", 250, 10, "Primer", ""]);
  assert.deepEqual(shown(tins), [true, 225, "1 L", 250, 10, "Primer", "1 L to 4 L"]);
  assert.deepEqual(shown(wire), [false, 80, "kg", 0, 0, "", ""]);
});

test("cement with no pack on sale still has a price to show, and no smallest order", () => {
  const facts = cardFacts({ name: "Prism OPC 43", categoryName: "Cement", unit: "50kg Bag", price: 270, mrp: 300, bulkEnabled: true, customPacks: [{ qty: 20, price: 51000 }] });
  assert.deepEqual([facts.price, facts.from, facts.min], [270, false, ""]);
});

test("TMT has no minimum on the card while TMT Mart is off", () => {
  assert.equal(minimumOf(steel), "");
  assert.equal(minimumOf(steel, { tmtMinKg: 1000 }), "Min 1,000 kg");
});

test("units are short, but a quantity in the unit is never dropped", () => {
  assert.deepEqual(
    ["Bag", "50 kg Bag", "50kg Bag", "Piece", "1 Piece", "Box", "CFT", "100 CFT", "1kg Pouch", "40 kg Bag", "20 Litre Bucket", "1 Litre Can", "400ml", ""].map((unit) => priceUnit({ unit })),
    ["bag", "bag", "bag", "piece", "piece", "box", "CFT", "100 CFT", "1kg Pouch", "40 kg Bag", "20 L", "1 L", "400 ml", "unit"]
  );
});

test("long units are short on the card, and what a box holds is kept", () => {
  const units = ["Box (16 Sq. Ft. / 4 Pcs)", "Per Sq. Ft.", "Per Piece / Fitting", "Per Piece (12m)", "Per Quintal (100kg)", "Per Ton (MT)", "Bundle (5 Pcs)", "10 ft Pipe"];
  assert.deepEqual(units.map((unit) => priceUnit({ unit })), ["box", "sq. ft.", "piece", "piece", "quintal", "ton", "bundle", "10 ft Pipe"]);
  assert.deepEqual(units.map((unit) => unitHolds({ unit })), ["16 Sq. Ft. / 4 Pcs", "", "", "12m", "100kg", "", "5 Pcs", ""]);
  assert.equal(cardFacts({ ...wire, unit: units[0] }).holds, "16 Sq. Ft. / 4 Pcs");
});

test("a brand is shown only when the name doesn't already say it", () => {
  const plain = { ...wire, brand: "Tata Wiron" };
  assert.equal(specOf(plain), "Tata Wiron");
  assert.equal(specOf({ ...plain, name: "Tata Wiron Binding Wire" }), "");
});
