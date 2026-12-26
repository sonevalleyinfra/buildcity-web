import test from "node:test";
import assert from "node:assert/strict";
import { checkAddress } from "./addressCheck.js";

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
