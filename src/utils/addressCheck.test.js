import test from "node:test";
import assert from "node:assert/strict";
import { addressProblems, checkAddress } from "./addressCheck.js";

const good = { phone: "9000000001", street: "Plot 45, Sigra", pincode: "221001" };

test("a usable address passes, with or without the country code", () => {
  for (const phone of [good.phone, "+91 90000 00001", "919000000001"]) assert.equal(checkAddress({ ...good, phone }), "");
});

test("a short phone, street or pincode is explained", () => {
  assert.match(checkAddress({ ...good, phone: "123" }), /mobile number/);
  assert.match(checkAddress({ ...good, street: " x " }), /full address/);
  assert.match(checkAddress({ ...good, pincode: "99" }), /pincode/);
  assert.match(checkAddress({ ...good, phone: "" }), /mobile number/);
  assert.equal(checkAddress({ street: good.street }), ""); // only the fields being changed are checked
});

test("the form gets one message for each field that needs work", () => {
  const typed = { fullName: "Asha Devi", phone: "9000000001", line: "House 12, Lanka Road", pincode: "221005" };
  assert.deepEqual(addressProblems(typed), { fullName: "", phone: "", line: "", pincode: "" });
  const empty = addressProblems({});
  for (const field of ["fullName", "phone", "line", "pincode"]) assert.notEqual(empty[field], "", field);
  // A name the account was given before the customer told us theirs is not a name for the driver to ask for
  assert.notEqual(addressProblems({ ...typed, fullName: "Customer 0001" }).fullName, "");
});
