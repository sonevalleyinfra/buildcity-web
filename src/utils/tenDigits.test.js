import test from "node:test";
import assert from "node:assert/strict";
import tenDigits from "./tenDigits.js";

// What the field holds after typing one key after the other
const typed = (keys) => [...keys].reduce((value, key) => tenDigits(value + key), "");

test("a pasted or filled in number is the same number with and without its country code", () => {
  for (const text of ["9876543210", "98765 43210", "+91 98765 43210", "+91-98765-43210", "919876543210", "0091 98765 43210", "09876543210", "098765 43210", "+91 098765 43210", "91098765 43210"]) {
    assert.equal(tenDigits(text), "9876543210", text);
  }
  assert.equal(tenDigits("+91 98765 43210, +91 91234 56789"), "9876543210");
  assert.equal(tenDigits("9198765432 / 9876543210"), "9198765432");
  assert.equal(tenDigits("Call 98765 43210"), "9876543210");
});

test("typed by hand, also with 0 or 91 in front", () => {
  assert.equal(typed("9876543210"), "9876543210");
  assert.equal(typed("09876543210"), "9876543210");
  assert.equal(typed("919876543210"), "9876543210");
  assert.equal(typed("+919876543210"), "9876543210");
  assert.equal(typed("98765432109"), "9876543210"); // one key too many
});

test("numbers that start with 91 stay as they are", () => {
  assert.equal(tenDigits("9198765432"), "9198765432");
  assert.equal(tenDigits("+91 91987 65432"), "9198765432");
  assert.equal(tenDigits("919198765432"), "9198765432");
});

test("nothing or half a number", () => {
  assert.equal(tenDigits(""), "");
  assert.equal(tenDigits(null), "");
  assert.equal(tenDigits(undefined), "");
  assert.equal(tenDigits("+91 98765 4321"), "987654321");
});
