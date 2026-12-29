import test from "node:test";
import assert from "node:assert/strict";
import { broadcastTitle, readNotice } from "./noticeType.js";

test("a message to every customer arrives in the category the admin picked, whatever its words", () => {
  for (const type of ["offer", "price", "info"]) {
    for (const title of ["Special cement rates live today", "Order now and save", "Shop closed on Holi"]) {
      assert.deepEqual(readNotice({ title: broadcastTitle(title, type), isBroadcast: true }), { type, title });
    }
  }
});

test("an old broadcast without a category is never shown as an order update", () => {
  assert.equal(readNotice({ title: "Order before noon", isBroadcast: true }).type, "info");
});

test("a notice about the customer's own order is an order update", () => {
  assert.deepEqual(readNotice({ title: "📦 Order delivered" }), { type: "order", title: "Order delivered" });
  assert.deepEqual(readNotice({ title: "📦 Out for Delivery! 🚚" }), { type: "order", title: "Out for Delivery!" });
  assert.deepEqual(readNotice({ title: "📦 Order Cancelled ⚠️" }), { type: "order", title: "Order Cancelled" });
});
