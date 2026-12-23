import test from "node:test";
import assert from "node:assert/strict";
import { brandInitials, brandLogo } from "./brandLogo.js";

test("a listing gets its brand's logo however the vendor wrote the brand", () => {
  assert.equal(brandLogo("Rungta", "Rungta Steel"), "/brands/rungta.webp");
  assert.equal(brandLogo(" jindal steel  tubes limited ", "Jindal Steels TMT"), "/brands/jstl.webp");
  assert.equal(brandLogo("RADHE TMX", "Radhe TMX TMT"), "/brands/radhe.webp");
});

test("with no usable brand, the start of the product name decides", () => {
  assert.equal(brandLogo("", "Balmukund TMT"), "/brands/balmukund.webp");
  assert.equal(brandLogo(undefined, "Saluja Gold TMT"), "/brands/saluja-gold.webp");
  assert.equal(brandLogo("Local Mill", "Super Prism Bars"), null); // "prism" is not how the name starts
});

test("an unknown brand has no logo and falls back to two letters", () => {
  assert.equal(brandLogo("Kamdhenu", "Kamdhenu NXT"), null);
  assert.equal(brandInitials("Kamdhenu"), "KA");
  assert.equal(brandInitials("Rungta Steel"), "RS");
  assert.equal(brandInitials(""), "");
});
