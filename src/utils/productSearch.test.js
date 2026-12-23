import test from "node:test";
import assert from "node:assert/strict";
import { searchProducts, searchSuggestions } from "./productSearch.js";

const tmt = (name, brand, extra = {}) => ({
  id: name, name, brand, categoryName: "Steel", subCategoryName: "TMT Bars", type: "TMT Rebar / Sariya", grade: "Fe 550D (High Ductility)", unit: "kg",
  description: `IS 1786 certified ${brand} rebars.`, vendorName: "Shagun Enterprises",
  tmt: { sizes: [{ mm: 8, active: true }, { mm: 12, active: true }, { mm: 32, active: false }] },
  ...extra,
});
const cement = (name, extra = {}) => ({
  id: name, name, brand: "Prism Cement", categoryName: "Cement", subCategoryName: "PPC", type: "PPC Cement", grade: "PPC", unit: "50kg Bag",
  description: "High-quality certified product for slabs.", vendorName: "District Vendor", ...extra,
});

const LISTINGS = [
  tmt("Rungta Steel", "Rungta"),
  tmt("Balmukund TMT", "Balmukund"),
  tmt("Jindal Steels TMT", "Jindal Steel Tubes Limited", { grade: "Fe 550SD (Super Ductile)" }),
  cement("Prism Champion Plus"),
  cement("Prism Champion PPC"),
];
const names = (query) => searchProducts(LISTINGS, query).results.map((p) => p.name);
const count = (query) => names(query).length;

test("plain words find what they did before", () => {
  assert.equal(count("cement"), 2);
  assert.equal(count("  PRISM  "), 2);
  assert.equal(count("tmt"), 3);
  assert.equal(count("steel"), 3);
  assert.deepEqual(names("rungta"), ["Rungta Steel"]);
  assert.equal(count(""), 0);
  assert.equal(count("xyzabc"), 0);
});

test("a thickness finds the TMT sold in it, however it is typed", () => {
  assert.equal(count("12mm TMT"), 3);
  assert.equal(count("12 mm"), 3);
  assert.equal(count("12MM"), 3);
  assert.equal(count("32mm"), 0); // not on sale in that thickness
});

test("each word is matched by itself, not the whole phrase", () => {
  assert.equal(count("TMT bar"), 3);
  assert.deepEqual(names("prism ppc champion"), ["Prism Champion Plus", "Prism Champion PPC"]);
  assert.equal(count("cement steel"), 0); // no one product is both
});

test("grades, packs and half-typed words", () => {
  assert.equal(count("fe550d"), 2);
  assert.equal(count("Fe 550"), 3);
  assert.equal(count("550D"), 2);
  assert.equal(count("50kg"), 2);
  assert.equal(count("bag"), 2);
  assert.equal(count("cem"), 2);
});

test("local words for the same thing", () => {
  for (const word of ["sariya", "saria", "rod", "सरिया"]) assert.equal(count(word), 3, word);
  assert.equal(count("सीमेंट"), 2);
  assert.equal(count("bori"), 2);
});

test("a word inside another word does not match", () => {
  assert.equal(count("rod"), 3); // TMT only: not the cement whose description says "product"
  assert.equal(count("district"), 0); // "District Vendor" is filler, not a shop name
});

test("a small spelling mistake is corrected only when nothing matched as typed", () => {
  assert.deepEqual(searchProducts(LISTINGS, "cemnt"), { results: LISTINGS.slice(3), corrected: "cement" });
  assert.equal(searchProducts(LISTINGS, "ciment").corrected, "cement");
  assert.equal(searchProducts(LISTINGS, "rungat").corrected, "rungta");
  assert.equal(searchProducts(LISTINGS, "cement").corrected, null);
  assert.deepEqual(searchProducts(LISTINGS, "paint"), { results: [], corrected: null });
  assert.deepEqual(searchProducts(LISTINGS, "tnt"), { results: [], corrected: null }); // too short to guess
});

test("products that are the thing come before those that only mention it", () => {
  const mention = cement("Wall Putty", { brand: "Birla", description: "Use over cement plaster. Not a TMT product." });
  assert.deepEqual(searchProducts([mention, ...LISTINGS], "tmt").results.map((p) => p.name).slice(-1), ["Wall Putty"]);
});

test("suggestions are the categories on sale, then the brands, without filler", () => {
  assert.deepEqual(searchSuggestions(LISTINGS), ["Steel", "Cement", "Prism Cement", "Rungta", "Balmukund", "Jindal Steel Tubes Limited"]);
  assert.deepEqual(searchSuggestions([cement("X", { brand: "BuildCity Certified" })]), ["Cement"]);
  assert.deepEqual(searchSuggestions([]), []);
});

test("sand and gitti are found by the words builders use", () => {
  const loose = (name, sizes) => ({ id: name, name, brand: "Sone River", categoryName: "Sand & Gitti", unit: "CFT", tmt: { sellBy: "CFT", sizes } });
  const list = [
    ...LISTINGS,
    loose("River Sand (Balu)", [{ mm: 1, active: true }]),
    loose("Gitti", [{ mm: 10, active: true }, { mm: 20, active: true }]),
  ];
  const names = (q) => searchProducts(list, q).results.map((p) => p.name);
  // Both sit in "Sand & Gitti", so both are found; the one named for the word comes first
  assert.deepEqual(names("balu"), ["River Sand (Balu)", "Gitti"]);
  assert.deepEqual(names("ret")[0], "River Sand (Balu)");
  assert.deepEqual(names("बालू")[0], "River Sand (Balu)");
  assert.deepEqual(names("gitti"), ["Gitti", "River Sand (Balu)"]);
  assert.deepEqual(names("aggregate")[0], "Gitti");
  assert.deepEqual(names("गिट्टी 20mm"), ["Gitti"]);
  assert.deepEqual(names("1mm"), []); // one-rate sand has no size
});
