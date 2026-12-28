import test from "node:test";
import assert from "node:assert/strict";
import { checkoutAddresses, deliversTo } from "./checkoutAddresses.js";

const user = { name: "Ravi Kumar", phone: "1000000001" };
const at = (line, more = {}) => ({ id: line, line, fullName: "Ravi Kumar", phone: "1000000001", city: "Varanasi", state: "Uttar Pradesh", pincode: "221005", ...more });

test("no saved address is dropped because of what it says (issue #224)", () => {
  const saved = [at("Plot No 45, BHU Lanka Road"), at("House No. 12, Lanka Road"), at("House No. 121, Sigra"), at("Near Lanka Crossing")];
  assert.deepEqual(checkoutAddresses(saved, user, "Varanasi").map((a) => a.street), saved.map((a) => a.line));
  assert.deepEqual(checkoutAddresses([], { ...user, address: "12 Lanka Road" }, "Varanasi").map((a) => a.street), ["12 Lanka Road"]);
});

test("an address without a street is left out, and one saved twice shows once", () => {
  assert.deepEqual(checkoutAddresses([at("  "), at("A", { id: "1" }), at("B", { id: "1" })], user, "Varanasi").map((a) => a.street), ["B"]);
  assert.deepEqual(checkoutAddresses(null, null, "Varanasi"), []);
});

test("what an old address lacks is filled in", () => {
  const [mirzapur, other] = checkoutAddresses([{ id: "1", line: "Civil Lines, Mirzapur" }, { id: "2", street: "Sigra" }], user, "Varanasi");
  assert.deepEqual([mirzapur.city, mirzapur.fullName, mirzapur.phone, mirzapur.pincode], ["Mirzapur", "Ravi Kumar", "1000000001", "221001"]);
  assert.equal(other.city, "Varanasi");
});

test("an address belongs to a district by its whole name", () => {
  assert.equal(deliversTo({ city: " varanasi " }, "Varanasi"), true);
  assert.equal(deliversTo({ city: "Varanasi, Uttar Pradesh" }, "Varanasi"), true);
  assert.equal(deliversTo({ city: "", districtName: "Varanasi" }, "Varanasi"), true);
  assert.equal(deliversTo({ city: "Varanasi" }, "Varanasi Rural"), false);
  assert.equal(deliversTo({ city: "Varanasi Rural" }, "Varanasi"), false);
  assert.equal(deliversTo({ city: "" }, "Varanasi"), false);
  assert.equal(deliversTo(null, "Varanasi"), false);
});
