import test from "node:test";
import assert from "node:assert/strict";
import { passbookText } from "./passbookText.js";

test("passbook rows read as plain English", () => {
  assert.equal(passbookText({ type: "ORDER_CASHBACK", description: "Order #ORD-*C16E par 2% Cashback (Net Materials: ₹5,500)" }).title, "Cashback on order #ORD-*C16E");
  assert.deepEqual(passbookText({ type: "ADMIN_ADJUST", description: "Return Wallet Refund for Order #ORD-*C16E (+₹24 Wallet Used Added Back)" }), { title: "Returned goods, order #ORD-*C16E", label: "Returned to wallet" });
  assert.deepEqual(passbookText({ type: "ADMIN_ADJUST", description: "Late delivery" }), { title: "Late delivery", label: "BuildCity" });
  assert.equal(passbookText({ type: "NEW_KIND", description: null }).title, "Wallet");
});
