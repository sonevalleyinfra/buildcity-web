import test from "node:test";
import assert from "node:assert/strict";
import { resolveTmt } from "./steelPricing.js";
import { cartDelivery, makeTmtCartItem, priceCartItems } from "./tmtCart.js";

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

// Sand and gitti, sold loose by the CFT (docs/rules.md section 7)
const gittiMaster = { sizeRates: { sellBy: "CFT", minQty: 50, sizes: [{ mm: 10, rate: 60 }, { mm: 20, rate: 55 }] } };
const gittiListing = {
  sizeRates: {
    sizes: [{ mm: 10, rate: 60, active: true }, { mm: 20, rate: 52, active: true }],
    slabs: [{ minKg: 400, pct: 2 }], delivery: { limitKg: 200, below: 500, above: 0 }, minQty: 100,
  },
};
const gitti = (vendorId = "v1") => ({ id: "g1", name: "Gitti", vendorId, vendorName: "Shop", tmt: resolveTmt(gittiMaster, gittiListing) });
const sand = () => ({
  id: "s1", name: "River Sand", vendorId: "v1", vendorName: "Shop",
  tmt: resolveTmt({ sizeRates: { sellBy: "CFT", sizes: [{ mm: 1, rate: 48 }] } }, { sizeRates: { sizes: [{ mm: 1, rate: 45, active: true }], slabs: [], delivery: { limitKg: 100, below: 300, above: 0 }, minQty: 100 } }),
});

test("gitti sizes reach the vendor's minimum together; one size alone is short", () => {
  const short = priceCartItems([makeTmtCartItem(gitti(), 20, 60)]);
  assert.deepEqual(short.looseShort.map((s) => [s.name, s.qty, s.minQty, s.add, s.lineId]), [["Gitti", 60, 100, 40, "g1::20"]]);
  const enough = priceCartItems([makeTmtCartItem(gitti(), 20, 60), makeTmtCartItem(gitti(), 10, 40)]);
  assert.deepEqual(enough.looseShort, []);
  assert.deepEqual(enough.items.map((i) => [i.name, i.price, i.unit]), [["Gitti (20 mm)", 52, "CFT"], ["Gitti (10 mm)", 60, "CFT"]]);
  assert.deepEqual(enough.tmtVendors.map((v) => [v.loose, v.kg, v.charge, v.next]), [[true, 100, 500, { addKg: 100, charge: 0 }]]);
});

test("sand with one rate has no size in its name and gets the bulk discount", () => {
  const { items } = priceCartItems([makeTmtCartItem(sand(), 1, 100)]);
  assert.deepEqual([items[0].name, items[0].price, items[0].mrp], ["River Sand", 45, 45]);
  const bulk = priceCartItems([makeTmtCartItem(gitti(), 20, 400)]);
  assert.deepEqual([bulk.items[0].price, bulk.items[0].pct, bulk.tmtVendors[0].charge], [50.96, 2, 0]);
});

test("one shop sending TMT and gitti charges each delivery, and neither counts for the other", () => {
  const priced = priceCartItems([makeTmtCartItem(product(), 12, 700), makeTmtCartItem(gitti(), 20, 100)]);
  assert.deepEqual(priced.tmtVendors.map((v) => [v.loose, v.kg, v.charge]), [[false, 700, 600], [true, 100, 500]]);
  assert.equal(priced.items[0].pct, 0); // 700 kg of TMT, not 800
  const delivery = cartDelivery({ ...priced, baseFee: 49, freeEnabled: true, threshold: 2000 });
  assert.deepEqual([delivery.tmtCharge, delivery.otherCharge, delivery.charge], [1100, 0, 1100]);
});
