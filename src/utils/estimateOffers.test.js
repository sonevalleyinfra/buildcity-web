import test from "node:test";
import assert from "node:assert/strict";
import { cheapestCover, needName, needOffers, needQty } from "./estimateOffers.js";
import { estimateMaterials } from "./materialEstimate.js";
import { resolveTmt } from "./steelPricing.js";

const region = { id: "r1", name: "Varanasi" };
const listing = (fields) => ({ approvalStatus: "APPROVED", isActive: true, regionId: "r1", regionName: "Varanasi", vendorId: "v1", vendorName: "Shop", stockQty: 1000, ...fields });
const cement = (id, packs, more = {}) =>
  listing({ id, name: id, categoryName: "Cement", unit: "50kg Bag", price: 400, mrp: 460, bulkEnabled: packs.length > 0, customPacks: packs.map(([qty, price]) => ({ qty, price, mrp: qty * 460 })), ...more });
const loose = (id, more) => listing({ id, name: id, categoryName: "Sand & Aggregate", unit: "CFT", price: 50, tmt: resolveTmt({ sizeRates: { sellBy: "CFT", sizes: [{ mm: 1, kgPerBar: 1, rate: 50 }] } }, { sizeRates: { sizes: [{ mm: 1, rate: 50, active: true }], minQty: 100 } }), ...more });
const paint = (id, type, price, more = {}) => listing({ id, name: id, categoryName: "Paints", type, unit: "1 Litre Can", price, mrp: price, ...more });

const sizes = (cover) => cover.map((c) => [c.option.size, c.count]);

test("the cheapest mix of packs that covers the need", () => {
  const packs = [{ size: 5, price: 1900 }, { size: 10, price: 3700 }, { size: 20, price: 7200 }, { size: 50, price: 17000 }];
  assert.deepEqual(sizes(cheapestCover(29, packs)), [[20, 1], [10, 1]]);
  assert.deepEqual(sizes(cheapestCover(3, packs)), [[5, 1]]);
  assert.deepEqual(sizes(cheapestCover(47, packs)), [[50, 1]]); // 50 bags cost less than 2 x 20 + 10
  assert.deepEqual(sizes(cheapestCover(123, packs)), [[50, 2], [20, 1], [5, 1]]);
  // Tins in millilitres
  assert.deepEqual(sizes(cheapestCover(9000, [{ size: 1000, price: 300 }, { size: 4000, price: 1100 }, { size: 10000, price: 2600 }])), [[4000, 2], [1000, 1]]);
  assert.equal(cheapestCover(0, packs), null);
  assert.equal(cheapestCover(5, []), null);
  assert.equal(cheapestCover(5, [{ size: 5, price: 0 }]), null);
});

test("the cheapest mix is never beaten by trying every other mix", () => {
  const packs = [{ size: 5, price: 1861 }, { size: 10, price: 3699.5 }, { size: 20, price: 7310 }, { size: 50, price: 18250 }];
  for (let need = 1; need <= 130; need += 1) {
    const found = cheapestCover(need, packs);
    const bags = found.reduce((s, c) => s + c.option.size * c.count, 0);
    const cost = found.reduce((s, c) => s + c.option.price * c.count, 0);
    let lowest = Infinity;
    for (let a = 0; a <= 26; a += 1) for (let b = 0; b <= 13; b += 1) for (let c = 0; c <= 7; c += 1) for (let d = 0; d <= 3; d += 1)
      if (a * 5 + b * 10 + c * 20 + d * 50 >= need) lowest = Math.min(lowest, a * 1861 + b * 3699.5 + c * 7310 + d * 18250);
    assert.ok(bags >= need && Math.abs(cost - lowest) < 0.01, `${need}: ${cost} against ${lowest}`);
  }
});

test("cement comes in the shop's packs, the cheapest product first", () => {
  const need = { material: "cement", unit: "bag", qty: 29 };
  const products = [
    cement("Dear", [[5, 2000], [20, 7600]]),
    cement("Cheap", [[5, 1900], [10, 3700], [20, 7200]]),
    cement("Short of stock", [[5, 500]], { stockQty: 20 }),
    cement("White", [], { unit: "1kg Pouch", price: 5 }),
    cement("Elsewhere", [[5, 500]], { regionId: "r2", regionName: "Mirzapur" }),
    cement("Single bags", []),
  ];
  const offers = needOffers(need, products, region);
  assert.deepEqual(offers.map((o) => [o.product.id, o.cost, o.buy]), [
    ["Cheap", 10900, "30 bags: 20 + 10"],
    ["Dear", 11600, "30 bags: 20 + 2 × 5"],
    ["Single bags", 11600, "29 bags"],
    ["Short of stock", 3000, "30 bags: 6 × 5"],
  ]);
  // A shop with less than that comes last, however cheap: its price counts, but it can't go into the cart
  assert.deepEqual([offers[3].short, offers[3].note, offers[3].lines], [true, "Only 20 bags in stock.", undefined]);
  assert.ok(offers.slice(0, 3).every((o) => !o.short));
  assert.equal(needOffers({ ...need, qty: 18 }, [products[1]], region)[0].buy, "20 bags"); // one pack
  assert.deepEqual(offers[0].lines.map((l) => [l.item.id, l.item.price, l.item.name, l.qty]), [
    ["Cheap-pack-20", 7200, "Cheap (20 bags)", 1],
    ["Cheap-pack-10", 3700, "Cheap (10 bags)", 1],
  ]);
  assert.deepEqual(offers[2].lines.map((l) => [l.item.id, l.item.name, l.qty]), [["Single bags", "Single bags", 29]]);
});

test("the right sand for the job, never less than the shop's smallest order", () => {
  const products = [loose("Sone Morang Sand", { grade: "Zone II" }), loose("Ganga Plaster Sand", { grade: "Plaster grade" }), loose("Dala Gitti", {}), loose("Stone Dust", {})];
  const ids = (need) => needOffers(need, products, region).map((o) => o.product.id);
  assert.deepEqual(ids({ material: "sand", kind: "coarse", unit: "CFT", qty: 53 }), ["Sone Morang Sand"]);
  assert.deepEqual(ids({ material: "sand", kind: "fine", unit: "CFT", qty: 53 }), ["Ganga Plaster Sand"]);
  const [gitti] = needOffers({ material: "gitti", unit: "CFT", qty: 53 }, products, region);
  assert.deepEqual([gitti.product.id, gitti.buy, gitti.cost, gitti.note, gitti.tmt.qty], ["Dala Gitti", "100 CFT", 5000, "The smallest order is 100 CFT.", 100]);
  assert.deepEqual(needOffers({ material: "gitti", unit: "CFT", qty: 234 }, products, region).map((o) => [o.buy, o.cost, o.note]), [["240 CFT", 12000, ""]]);
});

test("a job bigger than one order or than the shop's stock still has a price", () => {
  const [gitti] = needOffers({ material: "gitti", unit: "CFT", qty: 10260 }, [loose("Dala Gitti", {})], region);
  assert.deepEqual([gitti.buy, gitti.cost, gitti.short, gitti.note, gitti.tmt], ["10,260 CFT", 513000, true, "One order can have up to 10,000 CFT.", undefined]);
  const need = { material: "paint", kind: "inside", unit: "litre", qty: 50 };
  const [tins] = needOffers(need, [paint("In", "Interior Emulsion", 300, { stockQty: 40 })], region);
  assert.deepEqual([tins.cost, tins.short, tins.note, tins.lines], [15000, true, "Only 40 tins in stock.", undefined]);
  const bySize = { ...paint("In", "Interior Emulsion", 300, { stockQty: 1040 }), paint: { sizes: [{ ml: 20000, price: 5000, mrp: 6000, active: true }, { ml: 1000, price: 300, mrp: 350, active: true }] } };
  assert.deepEqual(needOffers({ ...need, qty: 1100 }, [bySize], region).map((o) => [o.cost, o.note]), [[275000, "Only 1,040 litres in stock."]]);
});

test("wall paint for inside or outside, not enamel, primer or spray", () => {
  const products = [paint("In", "Interior Emulsion", 300), paint("Out", "Exterior Emulsion", 200), paint("Primer", "Metal Surfaces", 10, { grade: "Primer / Matt" }), paint("Spray", "Spray Painting", 10, { subCategoryName: "Interior" })];
  const inside = needOffers({ material: "paint", kind: "inside", unit: "litre", qty: 8 }, products, region);
  assert.deepEqual(inside.map((o) => [o.product.id, o.cost, o.buy]), [["In", 2400, "8 L: 8 × 1 L"]]);
  assert.deepEqual(needOffers({ material: "paint", kind: "outside", unit: "litre", qty: 8 }, products, region).map((o) => o.product.id), ["Out"]);
});

test("TMT: the cost at 12 mm, with the smallest order while TMT Mart is on", () => {
  const bars = listing({ id: "t", name: "TMT", categoryName: "Steel", unit: "kg", price: 60, tmt: resolveTmt({ sizeRates: { sellBy: "KG", sizes: [{ mm: 8, kgPerBar: 4.74 }, { mm: 12, kgPerBar: 10.66 }] } }, { sizeRates: { sizes: [{ mm: 8, rate: 62, active: true }, { mm: 12, rate: 60, active: true }] } }) });
  const need = { material: "tmt", unit: "kg", qty: 285 };
  const [open] = needOffers(need, [bars], region, { isActive: true, minQty: 500 });
  assert.deepEqual([open.cost, open.buy, open.note, open.lines, open.tmt], [30000, "500 kg", "TMT orders start at 500 kg.", undefined, undefined]);
  assert.deepEqual(needOffers(need, [bars], region).map((o) => [o.cost, o.buy, o.note]), [[17100, "285 kg", ""]]);
  assert.deepEqual(needOffers({ ...need, qty: 1200 }, [bars], region).map((o) => [o.cost, o.short, o.note]), [[72000, true, "Only 1,000 kg in stock."]]);
});

test("TMT: the shop's discount for a big order counts, also in which shop is the cheapest", () => {
  const master = { sizeRates: { sellBy: "KG", sizes: [{ mm: 12, kgPerBar: 10.66 }] } };
  const bars = (id, rate, slabs) => listing({ id, name: id, categoryName: "Steel", unit: "kg", price: rate, stockQty: 50000, tmt: resolveTmt(master, { sizeRates: { sizes: [{ mm: 12, rate, active: true }], slabs } }) });
  const shops = [bars("A", 62, [{ minKg: 3000, pct: 5 }]), bars("B", 60, [])];
  const costs = (qty) => needOffers({ material: "tmt", unit: "kg", qty }, shops, region).map((o) => [o.product.id, o.cost]);
  assert.deepEqual(costs(4000), [["A", 235600], ["B", 240000]]);
  assert.deepEqual(costs(2000), [["B", 120000], ["A", 124000]]);
});

test("nothing on sale, and what isn't sold here", () => {
  assert.deepEqual(needOffers({ material: "cement", unit: "bag", qty: 5 }, [], region), []);
  assert.deepEqual(needOffers({ material: "bricks", unit: "brick", qty: 500 }, [cement("C", [])], region), []);
});

test("names and quantities", () => {
  const { needs } = estimateMaterials("house", { area: 1000, floors: 1 });
  assert.deepEqual(needs.map((n) => `${needName(n, needs)}: ${needQty(n)}`), [
    "Cement: 400 bags", "TMT bars: 4,000 kg", "Sand for concrete: 700 CFT", "Sand for mortar and plaster: 600 CFT",
    "Gitti: 1,350 CFT", "Bricks: 8,000 bricks", "Inside wall paint: 50 litres", "Outside wall paint: 20 litres",
  ]);
  const slab = estimateMaterials("slab", { length: 20, width: 15, thickness: 5 }).needs;
  assert.equal(needName(slab[2], slab), "Sand");
  assert.equal(needQty({ unit: "bag", qty: 1 }), "1 bag");
});
