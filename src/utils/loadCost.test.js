import { test } from "node:test";
import assert from "node:assert/strict";
import { costWithCart } from "./loadCost.js";
import { makeTmtCartItem } from "./tmtCart.js";
import { resolveTmt } from "./steelPricing.js";

const master = { sizeRates: { sellBy: "KG", barLengthM: 12, sizes: [{ mm: 8, kgPerBar: 4.74, rate: 62 }, { mm: 12, kgPerBar: 10.66, rate: 60 }] } };
const rates = {
  sizeRates: {
    sizes: [{ mm: 8, rate: 62, active: true }, { mm: 12, rate: 60, active: true }],
    slabs: [{ minKg: 1000, pct: 2 }],
    delivery: { limitKg: 1000, below: 600, above: 0 },
  },
};
const product = (id, vendorId = "shop1") => ({ id, name: id, vendorId, vendorName: vendorId, tmt: resolveTmt(master, rates) });
const line = (id, mm, qty, vendorId) => makeTmtCartItem(product(id, vendorId), mm, qty);

test("an empty cart: the line alone", () => {
  const cost = costWithCart(line("a", 12, 500), []);
  assert.deepEqual([cost.rate, cost.goods, cost.delivery.charge, cost.cartKg], [60, 30000, 600, 0]);
  assert.deepEqual(cost.delivery.next, { addKg: 500, charge: 0 });
});

test("with 500 kg from the same shop in the cart, delivery and the discount go by 1,000 kg", () => {
  const cost = costWithCart(line("a", 12, 500), [line("a", 8, 500)]);
  assert.deepEqual([cost.pct, cost.rate, cost.goods, cost.delivery.charge, cost.cartKg], [2, 58.8, 29400, 0, 500]);
});

test("more of the same thickness counts with what is there", () => {
  const cost = costWithCart(line("a", 12, 300), [line("a", 12, 700)]);
  assert.deepEqual([cost.pct, cost.goods, cost.listingKg, cost.cartKg], [2, 17640, 1000, 700]);
});

test("another brand shares the delivery but not the discount; another shop shares nothing", () => {
  const cost = costWithCart(line("a", 12, 500), [line("b", 12, 500), line("c", 12, 900, "shop2")]);
  assert.deepEqual([cost.pct, cost.delivery.charge, cost.cartKg], [0, 0, 500]);
});

test("sand in the cart does not count for TMT", () => {
  const looseMaster = { sizeRates: { sellBy: "CFT", minQty: 100, sizes: [{ mm: 1, kgPerBar: 1, rate: 45 }] } };
  const looseRates = { sizeRates: { minQty: 100, sizes: [{ mm: 1, rate: 45, active: true }], slabs: [], delivery: { limitKg: 400, below: 500, above: 0 } } };
  const sand = makeTmtCartItem({ id: "sand", name: "Sand", vendorId: "shop1", vendorName: "shop1", tmt: resolveTmt(looseMaster, looseRates) }, 1, 300);
  assert.equal(costWithCart(line("a", 12, 500), [sand]).cartKg, 0);
  const more = costWithCart({ ...sand, qty: 100 }, [sand, line("a", 12, 500)]);
  assert.deepEqual([more.cartKg, more.delivery.charge, more.goods], [300, 0, 4500]);
});
