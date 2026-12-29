import test from "node:test";
import assert from "node:assert/strict";
import { calculatorWork } from "./materialKinds.js";

const LOOSE = { sellBy: "CFT", sizes: [] };
const BARS = { sellBy: "KG", sizes: [] };

test("a product leads to the job of the calculator that uses it", () => {
  const work = (mart, product) => calculatorWork(mart, { name: "", ...product });
  assert.equal(work("cement", { name: "Prism OPC 43", unit: "50kg Bag" }), "slab");
  assert.equal(work("steel", { name: "Rungta Fe 550D", tmt: BARS }), "slab");
  assert.equal(work("sand", { name: "Sone River Sand (Coarse Morang)", subCategoryName: "Sand", tmt: LOOSE }), "slab");
  assert.equal(work("sand", { name: "Ganga Plaster Sand", subCategoryName: "Sand", tmt: LOOSE }), "plaster");
  assert.equal(work("sand", { name: "Dala Gitti", subCategoryName: "Gitti", tmt: LOOSE }), "slab");
  assert.equal(work("paints", { name: "Calista", subCategoryName: "Interior", type: "Interior Emulsion" }), "paint");
});

test("no hint where the calculator doesn't work the product out", () => {
  const nothing = (mart, product) => assert.equal(calculatorWork(mart, { name: "", ...product }), null, `${mart} ${product.name}`);
  nothing("cement", { name: "Birla White Cement", unit: "1kg Pouch" });
  nothing("steel", { name: "Binding wire", tmt: null });
  nothing("sand", { name: "Stone dust", tmt: LOOSE });
  for (const [name, type] of [["Sparkle Gloss Enamel", "Premium Enamel Paint"], ["Red Oxide Primer", "Metal Primer"], ["Explore 15 Exterior Texture", "Exterior Emulsion"]]) nothing("paints", { name, type });
  nothing("plumbing", { name: "CPVC pipe" });
  nothing(undefined, { name: "Something else" });
});
