import test from "node:test";
import assert from "node:assert/strict";
import { finishCartLoad, keepUnsaved, mergeCarts } from "./cartMerge.js";

const cement = { id: "cement", name: "Cement", price: 380, qty: 2 };
const sand = { id: "sand", name: "Sand", price: 60, qty: 5 };

test("saved carts are combined once per product, with the highest quantity", () => {
  assert.deepEqual(mergeCarts([cement], [{ ...cement, price: 1, qty: 4 }, sand], null), [{ ...cement, qty: 4 }, sand]);
});

test("nothing changed while loading: server and device carts are combined", () => {
  const shown = [sand];
  assert.deepEqual(finishCartLoad({ server: [cement], shown, current: shown }), [cement, sand]);
});

test("a product added while loading stays in the cart", () => {
  assert.deepEqual(finishCartLoad({ server: [], shown: [], current: [cement] }), [cement]);
  assert.deepEqual(finishCartLoad({ server: [sand], shown: [], current: [cement] }), [sand, cement]);
});

test("a product added while loading adds to the quantity another device saved", () => {
  assert.deepEqual(finishCartLoad({ server: [cement], shown: [], current: [{ ...cement, qty: 1 }] }), [{ ...cement, qty: 3 }]);
});

test("a product removed while loading does not come back", () => {
  assert.deepEqual(finishCartLoad({ server: [cement, sand], shown: [cement, sand], current: [sand] }), [sand]);
});

test("a quantity chosen while loading wins, up or down", () => {
  for (const qty of [1, 7]) {
    assert.deepEqual(finishCartLoad({ server: [cement], shown: [cement], current: [{ ...cement, qty }] }), [{ ...cement, qty }]);
  }
});

test("a rate refreshed while loading is kept without losing the server's quantity", () => {
  const current = [{ ...cement, price: 400 }];
  assert.deepEqual(finishCartLoad({ server: [{ ...cement, qty: 6 }], shown: [cement], current }), [{ ...cement, price: 400, qty: 6 }]);
});

test("the server could not be reached: the cart on screen is kept", () => {
  assert.deepEqual(finishCartLoad({ server: null, shown: [cement], current: [cement, sand] }), [cement, sand]);
});

test("a removal the server never confirmed is applied to its cart", () => {
  assert.deepEqual(keepUnsaved({ server: [cement, sand], mayHave: [cement, sand], mine: [sand] }), [sand]);
});

test("an unconfirmed quantity wins, up or down", () => {
  for (const qty of [1, 7]) {
    assert.deepEqual(keepUnsaved({ server: [cement], mayHave: [cement], mine: [{ ...cement, qty }] }), [{ ...cement, qty }]);
  }
});

test("what another device added or changed is kept", () => {
  assert.deepEqual(keepUnsaved({ server: [{ ...cement, qty: 6 }, sand], mayHave: [cement], mine: [cement] }), [{ ...cement, qty: 6 }, sand]);
});

test("nothing unconfirmed, or no answer from the server", () => {
  assert.deepEqual(keepUnsaved({ server: [cement], mayHave: [], mine: [] }), [cement]);
  assert.deepEqual(keepUnsaved({ server: null, mayHave: [cement], mine: [] }), []);
});
