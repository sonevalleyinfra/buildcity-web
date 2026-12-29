import { test } from "node:test";
import assert from "node:assert/strict";
import { countOf, itemsByShop, nextStatuses, nextStep, ordersToShow, salesOf, SHOP_FILTERS, STAFF_FILTERS } from "./orderList.js";

const staff = (key) => STAFF_FILTERS.find((f) => f.key === key);
const shop = (key) => SHOP_FILTERS.find((f) => f.key === key);

const order = (id, status, more = {}) => ({ id, status, createdAt: `2026-12-2${id}T10:00:00Z`, orderNumber: `26122${id}-000${id}`, items: [{ productName: "OPC 53", quantity: 2, price: 380, vendorName: "Mahadev Enterprises" }], ...more });
const ORDERS = [
  order(1, "OUT_FOR_DELIVERY"),
  order(2, "PENDING", { customer: { name: "Ramesh Kumar", phone: "1000012345" } }),
  order(3, "PROCESSING", { address: { fullName: "Site office", phone: "1000067890", street: "12 Lanka Road", city: "Varanasi" } }),
  order(4, "DELIVERED"),
  order(5, "PENDING"),
];

test("open orders: not accepted yet first, the newest of them on top, closed ones left out", () => {
  assert.deepEqual(ordersToShow(ORDERS, staff("OPEN"), "").map((o) => o.id), [5, 2, 3, 1]);
  assert.deepEqual(ordersToShow(ORDERS, staff("DELIVERED"), "").map((o) => o.id), [4]);
});

test("an order is found by number, id, buyer, person at the site, street, product and shop", () => {
  const find = (text) => ordersToShow(ORDERS, staff("OPEN"), text).map((o) => o.id);
  assert.deepEqual(find("261222-0002"), [2]);
  assert.deepEqual(find("ramesh"), [2]);
  assert.deepEqual(find("1000067890"), [3]);
  assert.deepEqual(find("lanka"), [3]);
  assert.equal(find("mahadev").length, 4);
  assert.deepEqual(find("nothing like it"), []);
});

test("closed orders are counted by the server, open ones from the list", () => {
  const summary = { byStatus: { DELIVERED: 212, PENDING: 99 } };
  assert.equal(countOf(ORDERS, summary, staff("DELIVERED")), 212);
  assert.equal(countOf(ORDERS, summary, staff("PENDING")), 2);
  assert.equal(countOf(ORDERS, null, staff("DELIVERED")), 1);
  assert.equal(countOf(ORDERS, summary, staff("OPEN")), 4);
});

test("for the shop, an order the rep has closed is still a delivered one", () => {
  const closed = [order(1, "COMPLETED"), order(2, "DELIVERED"), order(3, "PENDING")];
  assert.deepEqual(ordersToShow(closed, shop("DELIVERED"), "").map((o) => o.id), [2, 1]);
  assert.equal(countOf(closed, { byStatus: { DELIVERED: 4, COMPLETED: 30 } }, shop("DELIVERED")), 34);
  assert.equal(shop("COMPLETED"), undefined);
});

test("the shop is led from accepting to delivered, one step at a time", () => {
  const steps = [];
  for (let status = "PENDING"; nextStep(status); status = nextStep(status).status) steps.push(nextStep(status).label);
  assert.deepEqual(steps, ["Accept order", "Send out for delivery", "Mark delivered"]);
  assert.equal(nextStep("CANCELLED"), undefined);
});

test("only the statuses the server takes can be chosen", () => {
  assert.deepEqual(nextStatuses("CANCELLED"), []);
  assert.deepEqual(nextStatuses("COMPLETED"), []);
  assert.deepEqual(nextStatuses("DELIVERED"), ["DELIVERED", "COMPLETED"]);
  assert.equal(nextStatuses("PENDING").includes("CANCELLED"), true);
  assert.equal(nextStatuses("CONFIRMED")[0], "CONFIRMED");
});

test("items are kept together by shop", () => {
  const two = { items: [{ vendorName: "A", vendor: { phone: "1000000001" } }, { vendorName: "B" }, { vendorName: "A" }] };
  assert.deepEqual(itemsByShop(two, ["x", "y", "z"]), [{ name: "A", phone: "1000000001", items: ["x", "z"] }, { name: "B", phone: "", items: ["y"] }]);
  assert.deepEqual(itemsByShop({}, []), []);
});

test("sales come from the server's summary; until it is there, from the delivered orders that are loaded", () => {
  const summary = { revenueBasis: "delivered_orders_total", totalOrders: 300, deliveredOrders: 212, totalRevenue: "912345.5", byStatus: { DELIVERED: 212 } };
  assert.deepEqual(salesOf(summary, ORDERS), { total: 300, delivered: 212, revenue: 912345.5, byStatus: { DELIVERED: 212 } });
  const loaded = [order(1, "DELIVERED", { totalAmount: 500 }), order(2, "COMPLETED", { total: 250 }), order(3, "PENDING", { totalAmount: 999 })];
  assert.deepEqual(salesOf(null, loaded), { total: 3, delivered: 2, revenue: 750, byStatus: { DELIVERED: 1, COMPLETED: 1, PENDING: 1 } });
  assert.equal(salesOf({ revenueBasis: "all_orders_total", totalRevenue: 9999 }, loaded).revenue, 750);
});
