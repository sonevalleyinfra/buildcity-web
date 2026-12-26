import test from "node:test";
import assert from "node:assert/strict";
import { canCustomerCancel, returnedItemText, statusConfirm, waitingOrders } from "./orderActions.js";
import { checkAddress } from "./addressCheck.js";

test("a customer can cancel until dispatch", () => {
  for (const s of ["PENDING", "CONFIRMED", "PROCESSING", "pending", undefined]) assert.equal(canCustomerCancel(s), true, s);
  for (const s of ["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "COMPLETED", "CANCELLED"]) assert.equal(canCustomerCancel(s), false, s);
});

test("statuses that can't be undone are asked about, the others are not", () => {
  for (const s of ["CANCELLED", "DELIVERED", "COMPLETED"]) assert.match(statusConfirm(s).message, /can't be undone/);
  for (const s of ["PENDING", "PROCESSING", "OUT_FOR_DELIVERY"]) assert.equal(statusConfirm(s), null);
});

test("only pending orders older than 30 minutes are waiting, oldest first", () => {
  const now = Date.parse("2027-01-01T10:00:00Z");
  const at = (minutes, status = "PENDING") => ({ id: `${status}${minutes}`, status, createdAt: new Date(now - minutes * 60000).toISOString() });
  assert.deepEqual(waitingOrders([at(5), at(30), at(31), at(90), at(90, "PROCESSING"), { id: "undated", status: "PENDING" }], now).map((o) => o.id), ["PENDING90", "PENDING31"]);
  assert.deepEqual(waitingOrders(undefined, now), []);
});

test("returned goods by weight and by piece", () => {
  assert.equal(returnedItemText({ productName: "TMT Bar", quantity: 200, sellUnit: "KG" }), "200 kg TMT Bar");
  assert.equal(returnedItemText({ productName: "Cement", quantity: 2 }), "2 × Cement");
});

test("address details a driver can use", () => {
  assert.equal(checkAddress({ phone: "+91 10000 00001", street: "Plot 5", pincode: "221001" }), "");
  assert.match(checkAddress({ phone: "123", street: "Plot 5", pincode: "221001" }), /10-digit/);
  assert.match(checkAddress({ phone: "1000000001", street: "  x  ", pincode: "221001" }), /full address/);
  assert.match(checkAddress({ phone: "1000000001", street: "Plot 5", pincode: "99" }), /6-digit/);
});
