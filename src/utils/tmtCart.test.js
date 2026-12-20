import test from "node:test";
import assert from "node:assert/strict";
import { resolveTmt } from "./steelPricing.js";
import { cartDelivery, makeTmtCartItem, priceCartItems, replaceTmtLines } from "./tmtCart.js";

const master = { sizeRates: { sellBy: "KG", barLengthM: 12, sizes: [{ mm: 8, kgPerBar: 4.74, rate: 68 }, { mm: 12, kgPerBar: 10.66, rate: 64 }] } };
const listing = (delivery = { limitKg: 1000, below: 600, above: 0 }) => ({
  sizeRates: {
    sizes: [{ mm: 8, rate: 67, mrp: 70, active: true }, { mm: 12, rate: 62.5, mrp: 66, active: true }],
    slabs: [{ minKg: 1000, pct: 2 }], delivery,
  },
});
const product = (id = "l1", vendorId = "v1", delivery) => ({ id, name: "Tiscon", vendorId, vendorName: "Shop", tmt: resolveTmt(master, listing(delivery)) });
const cement = (price, vendorId = "v1") => ({ id: "c1", name: "Cement", price, qty: 1, vendorId });
const deliver = (items) => {
  const priced = priceCartItems(items);
  return cartDelivery({ ...priced, baseFee: 49, freeEnabled: true, threshold: 2000 });
};

test("two sizes add up to the bulk discount and free delivery", () => {
  const { items, tmtVendors } = priceCartItems([makeTmtCartItem(product(), 8, 300), makeTmtCartItem(product(), 12, 700)]);
  assert.deepEqual(items.map((i) => [i.price, i.pct, i.listingKg]), [[65.66, 2, 1000], [61.25, 2, 1000]]);
  assert.equal(tmtVendors[0].charge, 0);
  assert.equal(tmtVendors[0].next, null);
});

test("below the limit the charge shows, with how much more makes it free", () => {
  const { items, tmtVendors } = priceCartItems([makeTmtCartItem(product(), 12, 700)]);
  assert.equal(items[0].price, 62.5);
  assert.deepEqual(items[0].nextStep, { minKg: 1000, pct: 2 });
  assert.deepEqual([tmtVendors[0].charge, tmtVendors[0].next], [600, { addKg: 300, charge: 0 }]);
});

test("the nudge waits for the weight where every listing of the vendor gets cheaper", () => {
  const { tmtVendors } = priceCartItems([
    makeTmtCartItem(product("l1"), 12, 700),
    makeTmtCartItem(product("l2", "v1", { limitKg: 5000, below: 600, above: 0 }), 12, 100),
  ]);
  assert.deepEqual(tmtVendors[0].next, { addKg: 4200, charge: 0 });
});

test("TMT value doesn't unlock the free-delivery offer for other goods", () => {
  assert.equal(deliver([makeTmtCartItem(product(), 12, 1000), cement(400, "v2")]).charge, 49);
  assert.equal(deliver([makeTmtCartItem(product(), 12, 700), cement(2500, "v2")]).charge, 600);
});

test("one vendor with TMT and cement pays only the TMT charge", () => {
  assert.equal(deliver([makeTmtCartItem(product(), 12, 700), cement(400, "v1")]).charge, 600);
});

test("orders without TMT keep the old delivery rule", () => {
  assert.equal(deliver([cement(400)]).charge, 49);
  assert.equal(deliver([cement(2000)]).charge, 0);
});

test("a size switched off after it was added is flagged, not charged", () => {
  const item = makeTmtCartItem(product(), 12, 700);
  const tmt = { ...item.tmt, sizes: item.tmt.sizes.map((s) => (s.mm === 12 ? { ...s, active: false } : s)) };
  const { items } = priceCartItems([{ ...item, tmt }]);
  assert.equal(items[0].sizeUnavailable, true);
  assert.equal(items[0].price, 0);
});

test("switching the load to another brand and back keeps the rest of the cart", () => {
  const varanasi = { addedRegionId: "r1", addedRegionName: "Varanasi" };
  const jaunpur = { addedRegionId: "r2", addedRegionName: "Jaunpur" };
  const tmt = resolveTmt(master, { sizeRates: { sizes: [{ mm: 8, rate: 66 }, { mm: 12, rate: 60 }] } });
  const brand = (id, vendorId) => ({ id, name: id, vendorId, tmt });
  const cement = { id: "cement", qty: 10, price: 380, ...varanasi };
  const load = [makeTmtCartItem(brand("tata", "v1"), 8, 200), makeTmtCartItem(brand("jindal", "v2"), 12, 300)].map((l) => ({ ...l, ...varanasi }));
  const switched = replaceTmtLines([load[0], cement, load[1]], [makeTmtCartItem(brand("kamdhenu", "v1"), 8, 200), makeTmtCartItem(brand("kamdhenu", "v1"), 12, 300)], varanasi);
  assert.deepEqual(switched.map((i) => [i.id, i.qty, i.addedRegionId]), [["cement", 10, "r1"], ["kamdhenu::8", 200, "r1"], ["kamdhenu::12", 300, "r1"]]);
  // The customer may have changed district in between: the old lines still belong to the first one
  assert.deepEqual(replaceTmtLines(switched, load, jaunpur), [cement, ...load]);
});
