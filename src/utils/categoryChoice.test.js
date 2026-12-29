import test from "node:test";
import assert from "node:assert/strict";
import { chosenCategory, withChoice } from "./categoryChoice.js";

const params = (s) => new URLSearchParams(s);

test("the address says what is chosen, and nothing chosen means All", () => {
  assert.deepEqual(chosenCategory(params("")), { cat: "All", sub: "All" });
  assert.deepEqual(chosenCategory(params("cat=Cement")), { cat: "Cement", sub: "All" });
  assert.deepEqual(chosenCategory(params("cat=Steel&sub=TMT+Bars")), { cat: "Steel", sub: "TMT Bars" });
});

test("choosing a category puts it in the address and clears the sub-category", () => {
  assert.equal(withChoice(params("cat=Steel&sub=TMT+Bars"), { cat: "Cement" }).toString(), "cat=Cement");
  assert.equal(withChoice(params(""), { cat: "Crushed Stone" }).get("cat"), "Crushed Stone");
});

test("choosing All takes the choice out of the address", () => {
  assert.equal(withChoice(params("cat=Steel&sub=TMT+Bars"), { cat: "All" }).toString(), "");
  assert.equal(withChoice(params("cat=Steel&sub=TMT+Bars"), { sub: "All" }).toString(), "cat=Steel");
});

test("choosing a sub-category keeps the category and anything else in the address", () => {
  assert.equal(withChoice(params("cat=Cement&ref=banner"), { sub: "PPC" }).toString(), "cat=Cement&ref=banner&sub=PPC");
});

test("a sort stays when another category is chosen, and the usual order leaves the address", () => {
  assert.equal(withChoice(params("cat=Cement&sub=PPC&sort=low"), { cat: "Steel" }).toString(), "cat=Steel&sort=low");
  assert.equal(withChoice(params("cat=Cement&sort=low"), { sort: "" }).toString(), "cat=Cement");
});
