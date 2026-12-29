import test from "node:test";
import assert from "node:assert/strict";
import { browseMaster, checkMasterDraft, masterDraft, productIssues } from "./masterCatalog.js";

const cement = (over = {}) => ({ id: "c", name: "Prism Champion", categoryName: "Cement", subCategoryName: "PPC", brand: "Prism Cement", type: "PPC Cement", grade: "PPC (IS 1489 Part 1)", unit: "50kg Bag", suggestedPrice: 390, ...over });
const paint = (over = {}) => ({ id: "p", name: "Tractor", categoryName: "Paints", subCategoryName: "Interior", brand: "Asian Paints", type: "Interior Emulsion", grade: "Matte", unit: "1 Litre Can", suggestedPrice: 420, ...over });
const CEMENT = { id: "cat1", name: "Cement" };
const SUBS = [{ id: "s1", name: "PPC" }, { id: "sub-cat1-opc-43", name: "OPC 43" }];

test("a consistent entry has nothing to check", () => {
  assert.deepEqual(productIssues(cement()), []);
  assert.deepEqual(productIssues(cement({ name: "Prism OPC 43", subCategoryName: "OPC 43", type: "OPC", grade: "OPC 43 Grade" })), []);
});

test("a cement filed under another type is pointed out", () => {
  assert.match(productIssues(cement({ name: "Prism Champion PPC", subCategoryName: "OPC 43" }))[0], /Filed under OPC 43, but the name says PPC/);
  assert.match(productIssues(cement({ type: "OPC", grade: "" }))[0], /the type says OPC/);
  assert.match(productIssues(cement({ subCategoryName: "OPC 43", type: "OPC 53 Cement", grade: "" }))[0], /says OPC 53/);
});

test("a paint is judged by its name and type together", () => {
  assert.deepEqual(productIssues(paint({ name: "Exterior Primer", type: "Wall Primer", subCategoryName: "Primer" })), []);
  assert.match(productIssues(paint({ subCategoryName: "Wall Putty" }))[0], /described as Interior/);
});

test("a sub-category the admin added is not judged, a missing one is", () => {
  assert.deepEqual(productIssues(cement({ subCategoryName: "Composite" })), []);
  assert.match(productIssues(cement({ subCategoryName: "" }))[0], /No sub-category/);
});

test("only the rarer brand spelling, repeated names and far-off prices are pointed out", () => {
  const all = [cement({ id: "1", name: "A" }), cement({ id: "2", name: "B" }), cement({ id: "3", name: "C", brand: "Prism" })];
  assert.match(productIssues(all[2], all)[0], /"Prism" here but "Prism Cement"/);
  assert.deepEqual(productIssues(all[0], all), []);
  assert.match(productIssues(cement({ id: "4", name: " a " }), all)[0], /same name and brand/);
  const paints = [1, 2, 3, 4].map((n) => paint({ id: `p${n}`, name: `Paint ${n}` }));
  assert.match(productIssues(paint({ name: "Sparc", suggestedPrice: 4200 }), paints)[0], /far from the usual ₹420/);
  assert.deepEqual(productIssues(paint({ name: "Royale", suggestedPrice: 800 }), paints), []);
});

test("search, category and sub-category narrow the list and keep the counts right", () => {
  const all = [cement({ id: "1" }), cement({ id: "2", name: "Prism OPC 43", subCategoryName: "OPC 43" }), paint(), { id: "t", name: "Tata Tiscon", categoryName: "Steel", subCategoryName: "TMT Bars", customPacks: { sizeRates: { sellBy: "KG", barLengthM: 12, sizes: [{ mm: 12, kgPerBar: 10.66, rate: 60 }] } } }];
  assert.deepEqual(browseMaster(all).groups.map((g) => [g.name, g.count]), [["Cement", 2], ["Paints", 1], ["Steel", 1]]);
  assert.deepEqual(browseMaster(all, { category: "Cement", sub: "PPC" }).groups.map((g) => g.items.map((p) => p.id)), [["1"]]);
  assert.equal(browseMaster(all, { query: "prism", category: "Paints" }).shown, 0);
  assert.equal(browseMaster(all, { query: "prism", category: "Paints" }).total, 2);
  const bySize = browseMaster(all, { query: "12mm" });
  assert.equal(bySize.groups[0].items[0], all[3]);
  const flagged = new Map([["2", []]]);
  assert.equal(browseMaster(all, { flagged, onlyFlagged: true }).total, 1);
  assert.equal(browseMaster(all, { flagged }).total, 4);
  assert.equal(browseMaster(all, { flagged, query: "tata" }).toCheck, 0);
});

test("the cement type decides type and grade, and text is tidied", () => {
  const draft = { ...masterDraft(cement({ imageUrl: "https://a.in/x.png" })), categoryId: "cat1", name: "  Prism  Champion ", subCategoryName: "OPC 43", type: "PPC", grade: "old" };
  const { value } = checkMasterDraft(draft, { category: CEMENT, subCategories: SUBS });
  assert.equal(value.name, "Prism Champion");
  assert.equal(value.type, "OPC 43 Cement");
  assert.equal(value.grade, "OPC 43 Grade");
  assert.equal(value.subCategoryId, null);
  assert.equal(value.subCategoryName, "OPC 43");
});

test("the form says what is missing", () => {
  const ask = (over, options) => checkMasterDraft({ ...masterDraft(cement({ imageUrl: "/categories/cement.webp" })), ...over }, { category: CEMENT, subCategories: SUBS, ...options }).error;
  assert.equal(ask({}), undefined);
  assert.equal(ask({}, { category: null }), "Choose a category.");
  assert.equal(ask({ subCategoryName: "" }), "Choose the cement type.");
  assert.equal(ask({ name: " " }), "Enter the product name.");
  assert.equal(ask({ brand: "" }), "Enter the brand.");
  assert.match(ask({ suggestedPrice: "-5" }), /Leave it empty/);
  assert.equal(ask({ suggestedPrice: "" }), undefined, "the suggested price is optional");
  assert.match(ask({ images: ["photo.png"] }), /https/);
  assert.equal(ask({ images: [] }), "Add at least one picture.");
  // An old product that never had a picture can still be corrected
  assert.equal(ask({ images: [] }, { hadImage: false }), undefined);
});
