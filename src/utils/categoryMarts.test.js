import test from "node:test";
import assert from "node:assert/strict";
import { martOfCategory, martProducts, subCategoryCounts } from "./categoryMarts.js";

const varanasi = { id: "r1", name: "Varanasi" };
const p = (name, categoryName, more = {}) => ({ name, categoryName, regionId: "r1", regionName: "Varanasi", approvalStatus: "APPROVED", isActive: true, ...more });

test("every way the catalogue names a category leads to one mart", () => {
  const slugs = ["Cement", "Steel", "TMT Bars", "Paints", "Sand & Gitti", "Crushed Stone", "Aggregates", "Electrical", "Tiles", "Sanitary", "Plumbing", "Hardware", "Furniture", ""].map((c) => martOfCategory(c)?.slug);
  assert.deepEqual(slugs, ["cement", "steel", "steel", "paints", "sand", "sand", "sand", "electrical", "tiles", "tiles", "plumbing", "hardware", undefined, undefined]);
});

test("a mart lists only what this district can buy, by category and not by product name", () => {
  const list = [
    p("Binding Wire", "Steel"),
    p("Steel Primer", "Paints"),
    p("Disabled", "Steel", { isActive: false }),
    p("In review", "Steel", { approvalStatus: "PENDING_REVIEW" }),
    p("Suspended shop", "Steel", { isVendorSuspended: true }),
    p("Elsewhere", "Steel", { regionId: "r2", regionName: "Jaunpur" }),
  ];
  assert.deepEqual(martProducts(list, varanasi, "steel").map((x) => x.name), ["Binding Wire"]);
  assert.deepEqual(martProducts(list, varanasi, "paints").map((x) => x.name), ["Steel Primer"]);
});

test("sub-categories without products are left out, the largest first", () => {
  const list = [p("A", "Cement", { subCategoryName: "PPC" }), p("B", "Cement", { subCategoryName: "OPC 43" }), p("C", "Cement", { subCategoryName: "OPC 43" }), p("Plain", "Cement")];
  assert.deepEqual(subCategoryCounts(list), [{ name: "OPC 43", count: 2 }, { name: "PPC", count: 1 }]);
});
