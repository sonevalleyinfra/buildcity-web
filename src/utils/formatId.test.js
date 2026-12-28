import test from "node:test";
import assert from "node:assert/strict";
import { formatOrderNumber, matchesOrderNumber } from "./formatId.js";

const order = { id: "2ab0f187-d170-4432-8eef-e0ac31ed83f2", orderNumber: "261228-4827" };

test("an order shows its number, and an older one without a number its short code", () => {
  assert.equal(formatOrderNumber(order), "#261228-4827");
  assert.equal(formatOrderNumber({ ...order, orderNumber: "cmabc123" }), "#ORD-*83F2");
});

test("a search finds the number however it is typed, and the old code", () => {
  for (const q of ["#261228-4827", "261228 4827", "2612284827", "4827", "#ord-*83f2"]) assert.equal(matchesOrderNumber(order, q), true, q);
  for (const q of ["4828", "", "#", "सीमेंट", "Ramesh"]) assert.equal(matchesOrderNumber(order, q), false, q);
});
