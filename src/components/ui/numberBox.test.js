import test from "node:test";
import assert from "node:assert/strict";
import { cleanNumber } from "./numberBox.js";

test("a size keeps its decimal point: 10.5 is never 105", () => {
  assert.equal(cleanNumber("10.5"), "10.5");
  assert.equal(cleanNumber("1,200.5 sq ft"), "1200.5");
  assert.equal([..."10.5"].reduce((text, key) => cleanNumber(text + key), ""), "10.5");
  assert.equal(cleanNumber("1.2.5"), "1.25");
  assert.equal(cleanNumber("-12 ft"), "12");
});
