import { test } from "node:test";
import assert from "node:assert/strict";
import { ORDER_STEPS, orderFilters, ordersByDay, orderStage } from "./orderProgress.js";

const of = (status) => orderStage({ status });

test("every status the server knows has its words and its step", () => {
  assert.deepEqual(["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "COMPLETED"].map((s) => of(s).step), [0, 1, 1, 2, 2, 3, 3]);
  assert.equal(ORDER_STEPS[of("OUT_FOR_DELIVERY").step], "Out for delivery");
  assert.equal(of("CANCELLED").key, "cancelled");
  assert.equal(of("pending").key, "waiting");
  assert.equal(of("SOMETHING_NEW").key, "waiting");
  assert.equal(orderStage(undefined).key, "waiting");
});

test("only filters with orders behind them are offered", () => {
  const orders = [{ id: 1, status: "PENDING" }, { id: 2, status: "OUT_FOR_DELIVERY" }, { id: 3, status: "COMPLETED" }];
  assert.deepEqual(orderFilters(orders).map((f) => [f.label, f.orders.map((o) => o.id)]), [["All", [1, 2, 3]], ["In progress", [1, 2]], ["Delivered", [3]]]);
  assert.deepEqual(orderFilters([]).map((f) => f.label), ["All"]);
});

test("orders are put together by their day in India", () => {
  const now = Date.parse("2027-01-02T10:00:00+05:30");
  const orders = [
    { id: 1, createdAt: "2027-01-01T19:00:00Z" }, // 00:30 on 2 January in India
    { id: 2, createdAt: "2027-01-01T18:00:00Z" }, // 23:30 on 1 January
    { id: 3, createdAt: "2027-01-01T04:00:00Z" },
    { id: 4, createdAt: "2026-12-24T04:00:00Z" },
    { id: 5 },
  ];
  assert.deepEqual(ordersByDay(orders, now).map((g) => [g.day, g.orders.map((o) => o.id)]), [["Today", [1]], ["Yesterday", [2, 3]], ["24 Dec 2026", [4]], ["Earlier", [5]]]);
});
