import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SUBCATEGORIES, inferSubCategoryName } from "./subcategoriesData.js";

test("sand has the same sub-categories whichever name the admin gave it", () => {
  for (const name of ["Sand & Gitti", "Sand & Aggregate", "Sand & Aggregates"]) {
    assert.deepEqual(DEFAULT_SUBCATEGORIES[name.toLowerCase()], ["Sand", "Gitti", "Stone Dust"]);
    assert.equal(inferSubCategoryName(name, { name: "Dala Black Stone Gitti (Crushed Aggregate)" }), "Gitti");
  }
});
