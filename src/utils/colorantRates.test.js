import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import * as web from "./colorantRates.js";
import { splitColour } from "./paintCart.js";
import { findShade, PAINT_SHADES, SHADE_FAMILIES, suitsPaint } from "../data/paintShades.js";

const { SHADES, chosenShade } = createRequire(import.meta.url)("../../server/src/paintShades.js");
const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
// From the first comment after the header, without the way each side exports
const body = (src) => src.slice(src.indexOf("// How dark")).replace(/^export /gm, "").replace(/\nmodule\.exports = [\s\S]*$/, "").trim();

const rates = { light: 15, medium: 50, dark: 150 };

test("web and server copies are identical", () => {
  assert.ok(body(read("./colorantRates.js")).length > 1000);
  assert.equal(body(read("./colorantRates.js")), body(read("../../server/src/colorantRates.js")));
});

test("website and server have the same colours, each once, with the same name and tier", () => {
  const onServer = web.SHADE_TIERS.flatMap((tier) => Object.entries(SHADES[tier]).map(([code, name]) => `${code} | ${name} | ${tier}`));
  assert.deepEqual(PAINT_SHADES.map((s) => `${s.code} | ${s.name} | ${s.tier}`).sort(), onServer.sort());
  assert.equal(new Set(PAINT_SHADES.map((s) => s.code)).size, PAINT_SHADES.length);
  for (const s of PAINT_SHADES) {
    assert.equal(web.cleanShadeCode(s.code), s.code, `${s.code} is written the way an order takes it`);
    assert.match(s.hex, /^#[0-9A-F]{6}$/i, s.code);
    assert.ok(SHADE_FAMILIES.includes(s.family), s.code);
    assert.deepEqual(chosenShade(s.code, "light"), { code: s.code, name: s.name, tier: s.tier }, "the tier of a listed colour is never the customer's");
  }
});

test("a colour adds its rate for each litre, in whole rupees", () => {
  assert.equal(web.tintedTinPrice(5000, 20000, "dark", rates), 8000);
  assert.equal(web.tintedTinPrice(329, 1000, "light", rates), 344);
  assert.equal(web.tintedTinPrice(130, 500, "light", rates), 138); // 137.50
  assert.equal(web.tintedTinPrice(329.5, 1000, "dark", { ...rates, dark: 0 }), 329.5, "without an extra the price stays as it is");
  assert.equal(web.tintedTinPrice(329, 1000, undefined, rates), 329);
  assert.equal(web.tintedTinPrice(329, 1000, "dark", null), 329);
});

test("the shop gives all three numbers or none", () => {
  assert.deepEqual(web.checkColorantRates({ light: " 15 ", medium: "50.555", dark: 150 }).value, { light: 15, medium: 50.56, dark: 150 });
  assert.deepEqual(web.checkColorantRates({ light: "0", medium: "0", dark: "0" }).value, { light: 0, medium: 0, dark: 0 });
  for (const none of [{ light: "", medium: " ", dark: "" }, {}, null, undefined]) assert.deepEqual(web.checkColorantRates(none), { value: null });
  const wrong = (typed) => web.checkColorantRates(typed).field;
  assert.equal(wrong({ light: 15, medium: 50, dark: "" }), "dark");
  assert.match(web.checkColorantRates({ light: 15, medium: 50, dark: "" }).error, /extra for dark colours too/);
  for (const bad of ["-5", "abc", "1001", "1e2", "12,5", "Infinity", "NaN"]) assert.equal(wrong({ light: 15, medium: bad, dark: 150 }), "medium", bad);
});

test("what is saved is used only when it is complete", () => {
  assert.deepEqual(web.readColorantRates(rates), rates);
  for (const saved of [null, undefined, {}, { light: 15 }, { ...rates, dark: -1 }, { ...rates, dark: "x" }, "15", 7, []]) assert.equal(web.readColorantRates(saved), null, JSON.stringify(saved));
});

test("a colour is mixed only into paint that takes one", () => {
  const paint = (name, more) => web.isTintablePaint({ name, categoryName: "Paints & Finishes", ...more });
  for (const name of ["Calista Ever Wash Interior Emulsion", "One True Look Exterior Emulsion", "Style Cover Max Gloss Enamel", "Apcolite Satin Enamel"]) assert.ok(paint(name), name);
  for (const name of ["Red Oxide Primer", "Wall Putty 40 kg", "Aero Aerosol Spray Enamel", "Explore 15 Exterior Texture", "Dunora Designer Finish", "Damp Proof", "Cement Paint", "NC Thinner", "PU Wood Polish"]) assert.ok(!paint(name), name);
  assert.ok(!paint("Sparkle", { subCategoryName: "Primers" }));
  assert.ok(!web.isTintablePaint({ name: "White Emulsion", categoryName: "Tiles" }));
  assert.ok(!web.isTintablePaint(null));
});

test("a code from a shade card is written one way, and nothing else passes for one", () => {
  assert.deepEqual([" yr  2052 ", "8765", "asian 8765", "K-201/3", "ral 9010.5"].map(web.cleanShadeCode), ["YR 2052", "8765", "ASIAN 8765", "K-201/3", "RAL 9010.5"]);
  for (const bad of ["", " ", "7", "<b>red</b>", "नीला", "a, colour WW 0001", "x".repeat(21), null, undefined, {}]) assert.equal(web.cleanShadeCode(bad), "", String(bad));
});

test("the order names the colour, and every screen can show it on its own line", () => {
  const listed = web.nameInColour("Style Emulsion (20L)", findShade("YR 2052"));
  assert.equal(listed, "Style Emulsion (20L), colour YR 2052 Deep Mustard");
  assert.deepEqual(splitColour(listed), { name: "Style Emulsion (20L)", colour: "YR 2052 Deep Mustard" });
  assert.deepEqual(splitColour(web.nameInColour("Opus", { code: "8765", name: "", tier: "dark" })), { name: "Opus", colour: "8765 (dark)" });
  assert.deepEqual(splitColour("Prism Cement, 20 bags"), { name: "Prism Cement, 20 bags" });
  assert.deepEqual(splitColour(undefined), { name: undefined });
});

test("colours for inside walls are left out for a paint for outside", () => {
  const inside = findShade("PP 4180");
  assert.ok(!suitsPaint(inside, { name: "One True Vision Exterior Emulsion" }));
  assert.ok(suitsPaint(inside, { name: "Calista Ever Wash Interior Emulsion" }));
  assert.ok(suitsPaint(findShade("YR 2052"), { name: "Apex Ultima", type: "Exterior" }));
  assert.equal(findShade("nothing"), null);
});
