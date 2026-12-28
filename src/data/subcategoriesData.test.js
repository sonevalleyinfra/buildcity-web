import test from "node:test";
import assert from "node:assert/strict";
import { getSubCategoriesForCategory, inferSubCategoryName } from "./subcategoriesData.js";

test("sand has the same sub-categories whichever name the admin gave it", () => {
  for (const name of ["Sand & Gitti", "Sand & Aggregate", "Sand & Aggregates"]) {
    assert.deepEqual(getSubCategoriesForCategory(name), ["Sand", "Gitti", "Stone Dust"]);
    assert.equal(inferSubCategoryName(name, { name: "Dala Black Stone Gitti (Crushed Aggregate)" }), "Gitti");
  }
});
