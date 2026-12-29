import { test } from "node:test";
import assert from "node:assert/strict";
import { orderTotals } from "./orderTotals.js";
import { loadsText, shopLoads } from "./shopLoads.js";
import { resolveTmt } from "./steelPricing.js";
import { cartDelivery, makeTmtCartItem, priceCartItems } from "./tmtCart.js";

const steel = resolveTmt(
  { sizeRates: { sellBy: "KG", barLengthM: 12, sizes: [{ mm: 12, kgPerBar: 10.66, rate: 60 }] } },
  { sizeRates: { sizes: [{ mm: 12, rate: 60, active: true }], slabs: [], delivery: { limitKg: 1000, below: 500, above: 0 } } }
);
const sand = resolveTmt(
  { sizeRates: { sellBy: "CFT", minQty: 100, sizes: [{ mm: 1, kgPerBar: 1, rate: 45 }] } },
  { sizeRates: { minQty: 100, sizes: [{ mm: 1, rate: 45, active: true }], slabs: [], delivery: { limitKg: 400, below: 1000, above: 0 } } }
);
const bar = (qty, vendorId, vendorName) => makeTmtCartItem({ id: `bar-${vendorId}`, name: "Bar", vendorId, vendorName, tmt: steel }, 12, qty);
const heap = (qty, vendorId, vendorName) => makeTmtCartItem({ id: `heap-${vendorId}`, name: "Sand", vendorId, vendorName, tmt: sand }, 1, qty);
const bags = (price, vendorId, vendorName) => ({ id: `bags-${vendorId}`, name: "Cement", vendorId, vendorName, price, qty: 1 });

const loadsOf = (cart, { baseFee = 49, coupon = 0 } = {}) => {
  const { items, tmtVendors } = priceCartItems(cart);
  const delivery = cartDelivery({ items, tmtVendors, baseFee, freeEnabled: true, threshold: 2000 });
  return shopLoads({ items, tmtVendors, delivery, orders: orderTotals(delivery.shops, { coupon }).orders });
};

test("each shop's goods, delivery and cash stand together, in the order of the cart", () => {
  const loads = loadsOf([bags(900, "a", "Maruti Traders"), bar(500, "b", "Shagun Steel"), bags(300, "c", "Lanka Paints")]);
  assert.deepEqual(loads.map((l) => [l.shop, l.items.length, l.goods, l.delivery, l.total]), [
    ["Maruti Traders", 1, 900, 49, 949],
    ["Shagun Steel", 1, 30000, 500, 30500],
    ["Lanka Paints", 1, 300, 49, 349],
  ]);
  assert.deepEqual(loads[1].notes, [{ key: "tmt", free: false, text: "TMT delivery ₹500 for 500 kg", next: "Add 500 kg more for free delivery" }]);
  assert.deepEqual(loads[0].notes, []);
});

test("a shop that sends TMT and sand charges both, and says which is which", () => {
  const [load] = loadsOf([bar(1000, "a", "Maya"), heap(100, "a", "Maya"), bags(300, "a", "Maya")]);
  assert.deepEqual([load.items.length, load.delivery], [3, 1000]);
  assert.deepEqual(load.notes.map((n) => [n.text, n.next]), [
    ["Free TMT delivery for 1,000 kg", ""],
    ["Sand and gitti delivery ₹1,000 for 100 CFT", "Add 300 CFT more for free delivery"],
  ]);
});

test("a coupon comes off the first shop's cash, and the loads add up to the order's total", () => {
  const cart = [bags(900, "a", "A"), bags(300, "b", "B")];
  const loads = loadsOf(cart, { coupon: 100 });
  assert.deepEqual(loads.map((l) => [l.off, l.total]), [[100, 849], [0, 349]]);
});

test("a line without its shop's name doesn't invent one", () => {
  assert.equal(loadsOf([bags(300, "a", "District Vendor")])[0].shop, "");
  assert.equal(loadsOf([bags(300, undefined, undefined)])[0].shop, "");
});

test("several shops are mentioned once; one shop needs no words", () => {
  assert.equal(loadsText(1), "");
  assert.match(loadsText(3), /^3 shops deliver this/);
});
