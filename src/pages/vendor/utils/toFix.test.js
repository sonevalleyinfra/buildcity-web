import assert from "node:assert/strict";
import test from "node:test";
import toFix from "./toFix.js";

const cement = (more) => ({ id: "a", name: "OPC 43", categoryName: "Cement", unit: "50kg Bag", approvalStatus: "APPROVED", isActive: true, price: 380, mrp: 420, stockQty: 100, customPacks: [], ...more });
const kind = (more, master) => toFix(cement(more), master)?.kind;

test("a listing in order has nothing to fix", () => {
  assert.equal(toFix(cement(), { suggestedPrice: 390 }), null);
  assert.equal(toFix(cement({ approvalStatus: "PENDING_REVIEW", isActive: false }), undefined), null);
});

test("the worst comes first: rejected, no rates, sold out, a doubtful price", () => {
  assert.equal(kind({ approvalStatus: "REJECTED", isActive: false, stockQty: 0 }), "rejected");
  assert.equal(kind({ tmt: { ready: false, sellBy: "KG", sizes: [] }, stockQty: 0 }), "rates");
  assert.equal(kind({ stockQty: 0, price: 190 }, { suggestedPrice: 380 }), "stock");
  assert.equal(kind({ price: 190 }, { suggestedPrice: 380 }), "price");
});

test("sand and gitti are supplied to order, so they are never sold out", () => {
  const sand = { ready: true, sellBy: "CFT", sizes: [{ mm: 0, rate: 60, active: true }], slabs: [], delivery: { limitKg: 100, below: 0, above: 0 }, minQty: 100 };
  assert.equal(toFix({ ...cement({ stockQty: 0 }), tmt: sand }, undefined), null);
});

test("a disabled product waits until it is back on sale", () => {
  assert.equal(kind({ isActive: false, stockQty: 0 }), undefined);
});
