import test from "node:test";
import assert from "node:assert/strict";
import { feetText, joinFeet, splitFeet } from "./feet.js";

test("feet and inches go in and come out the same", () => {
  for (const [feet, inches] of [[12, 6], [0, 9], [20, 0], [7, 11], [100, 1]]) {
    const length = joinFeet(String(feet), String(inches));
    assert.deepEqual(splitFeet(length), { feet, inches });
  }
  assert.equal(joinFeet("12", "6"), 12.5);
  assert.equal(joinFeet("", ""), "");
  assert.equal(joinFeet("12", ""), 12);
  assert.equal(joinFeet("", "9"), 0.75);
});

test("a length in words", () => {
  assert.deepEqual([12, 12.5, 0.75, 9.9999].map(feetText), ["12 ft", "12 ft 6 in", "9 in", "10 ft"]);
  assert.deepEqual(splitFeet("abc"), { feet: 0, inches: 0 });
});
