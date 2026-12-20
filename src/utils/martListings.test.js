import test from "node:test";
import assert from "node:assert/strict";
import { resolveTmt } from "./steelPricing.js";
import { makeTmtCartItem, priceCartItems } from "./tmtCart.js";
import { brandCount, compareBrands, gradeName, gradesOf, lineProblem, loadInOtherBrands, shopStockKg, sizesOf, stockLeft, tmtListings } from "./martListings.js";

const BAR_KG = { 8: 4.74, 12: 10.66, 16: 18.96 };
// rates: { mm: rate }
const listing = (name, rates, { sellBy = "KG", slabs = [], ...more } = {}) => ({
  id: name, name, vendorId: "v1", vendorName: "Shop 1", regionId: "r1", regionName: "Varanasi", approvalStatus: "APPROVED", isActive: true,
  stockQty: 9000, grade: "Fe 550D (High Ductility)",
  tmt: resolveTmt(
    { sizeRates: { sellBy, sizes: Object.keys(rates).map((mm) => ({ mm, kgPerBar: BAR_KG[mm], rate: 60 })) } },
    { sizeRates: { sizes: Object.entries(rates).map(([mm, rate]) => ({ mm, rate, mrp: rate })), slabs, delivery: { limitKg: 1000, below: 600, above: 0 } } }
  ),
  ...more,
});
const names = (list) => list.map((x) => (x.product || x).name);
const varanasi = { id: "r1", name: "Varanasi" };

test("grades written differently become one", () => {
  assert.deepEqual(
    ["Fe 550D (High Ductility)", "FE550D", "Fe-550 D", "Fe 500", "Fe 500 Standard", "Fe 500S", "IS 1786", "", null].map(gradeName),
    ["Fe 550D", "Fe 550D", "Fe 550D", "Fe 500", "Fe 500", "Fe 500S", null, null, null]
  );
  assert.deepEqual(gradesOf([listing("A", { 12: 60 }), listing("B", { 12: 60 }, { grade: "FE550D" }), listing("C", { 12: 60 }, { grade: "Fe 500" })]), ["Fe 500", "Fe 550D"]);
});

test("only what this district can order", () => {
  const list = [
    listing("Here", { 12: 60 }),
    listing("Same name, other id", { 12: 60 }, { regionId: "old-id", regionName: " varanasi " }),
    listing("Other district", { 12: 60 }, { regionId: "r2", regionName: "Jaunpur" }),
    listing("Lookalike name", { 12: 60 }, { regionId: "r3", regionName: "E2E Varanasi" }),
    listing("Waiting", { 12: 60 }, { approvalStatus: "PENDING_REVIEW" }),
    listing("Hidden", { 12: 60 }, { isActive: false }),
    listing("Suspended", { 12: 60 }, { isVendorSuspended: true }),
    listing("No rates", { 12: 0 }),
    { ...listing("Cement", { 12: 60 }), tmt: undefined },
  ];
  assert.deepEqual(names(tmtListings(list, varanasi)), ["Here", "Same name, other id"]);
  assert.deepEqual(tmtListings(undefined, varanasi), []);
});

test("thicknesses from all brands, thinnest first", () => {
  assert.deepEqual(sizesOf([listing("A", { 16: 60, 8: 62 }), listing("B", { 12: 60, 8: 61 })]), [8, 12, 16]);
});

test("cheapest first, with what the others cost more", () => {
  const rows = compareBrands([listing("Dear", { 12: 65 }), listing("Cheap", { 12: 60 }), listing("No 12 mm", { 8: 50 })], 12, 500);
  assert.deepEqual(rows.map((r) => [r.product.name, r.cost, r.extra, r.isLowest]), [["Cheap", 30000, 0, true], ["Dear", 32500, 2500, false]]);
});

test("a bulk discount reached at this weight can change the order", () => {
  const brands = [listing("Flat", { 12: 60 }), listing("Bulk", { 12: 62 }, { slabs: [{ minKg: 1000, pct: 5 }] })];
  assert.deepEqual(names(compareBrands(brands, 12, 500)), ["Flat", "Bulk"]);
  assert.deepEqual(names(compareBrands(brands, 12, 1000)), ["Bulk", "Flat"]);
});

test("brands sold by the bar are compared by weight", () => {
  const [bar, kg] = compareBrands([listing("Kg", { 12: 62 }), listing("Bar", { 12: 650 }, { sellBy: "PIECE" })], 12, 500);
  assert.equal(bar.product.name, "Bar");
  assert.equal(bar.perKg, 60.98); // 650 / 10.66
  assert.equal(bar.cost, 30488); // 47 bars weigh 501.02 kg; shown for 500
  assert.equal(kg.extra, 512);
});

test("a sold-out brand comes last and is never the lowest", () => {
  const rows = compareBrands([listing("Gone", { 12: 50 }, { stockQty: 0 }), listing("In stock", { 12: 60 })], 12, 500);
  assert.deepEqual(rows.map((r) => [r.product.name, r.isLowest, r.soldOut]), [["In stock", true, false], ["Gone", false, true]]);
  assert.equal(compareBrands([listing("Gone", { 12: 50 }, { stockQty: 0 })], 12, 500)[0].isLowest, false);
});

test("stock is shared by all thicknesses of a listing", () => {
  const a = listing("A", { 8: 62, 12: 60 }, { stockQty: 700 });
  const b = listing("B", { 12: 60 });
  const cart = [makeTmtCartItem(a, 12, 400), makeTmtCartItem(a, 8, 100), makeTmtCartItem(b, 12, 300), { id: "cement", productId: "A", qty: 5 }];
  assert.equal(stockLeft(a, cart), 200);
  assert.equal(stockLeft({ ...a, stockQty: 300 }, cart), 0);
});

test("what one shop can load, bars by weight", () => {
  const list = [listing("A", { 12: 60 }, { stockQty: 200 }), listing("Bars", { 12: 650, 8: 300 }, { sellBy: "PIECE", stockQty: 10 }), listing("Other shop", { 12: 60 }, { vendorId: "v2" })];
  assert.equal(shopStockKg(list, "v1"), 306.6);
});

test("one brand from two shops counts once", () => {
  const shops = ["v1", "v2"].map((vendorId) => listing("Rungta", { 12: 58 }, { id: vendorId, vendorId, masterProductId: "m1" }));
  assert.equal(brandCount(shops), 1);
  assert.equal(brandCount([...shops, listing("Tata", { 12: 69 }, { masterProductId: "m2" })]), 2);
});

test("cart lines that can't be ordered as they stand", () => {
  const steel = listing("A", { 8: 66, 12: 60 }, { stockQty: 500 });
  const cart = [makeTmtCartItem(steel, 8, 200), makeTmtCartItem(steel, 12, 300)];
  const problem = (listings, line = cart[0], items = cart) => lineProblem(line, items, listings, "Varanasi");
  assert.equal(problem([steel]), null); // exactly all the stock
  assert.deepEqual(problem([{ ...steel, stockQty: 450 }]), { text: "Only 450 kg in stock", canLower: true }); // both thicknesses together
  assert.deepEqual(problem([{ ...steel, stockQty: 0 }]), { text: "Out of stock", canLower: false });
  assert.deepEqual(problem([]), { text: "Not on sale in Varanasi now", canLower: false }); // other district, or taken off sale
  assert.deepEqual(problem([steel], { ...cart[0], sizeUnavailable: true }), { text: "This thickness is no longer sold", canLower: false });
});

test("the same load in one other brand", () => {
  const tata = listing("Tata", { 8: 72, 12: 69 });
  const kamdhenu = listing("Kamdhenu", { 8: 64, 12: 62 }, { slabs: [{ minKg: 500, pct: 2 }] });
  const jindal = listing("Jindal", { 8: 318, 12: 690 }, { sellBy: "PIECE" });
  const no8mm = listing("No 8 mm", { 12: 50 });
  const lowStock = listing("Low stock", { 8: 50, 12: 50 }, { stockQty: 499 });
  const all = [tata, kamdhenu, jindal, no8mm, lowStock];
  const { items } = priceCartItems([makeTmtCartItem(tata, 8, 200), makeTmtCartItem(tata, 12, 300)]);

  const offers = loadInOtherBrands(items, 35700, all); // 200 x 72 + 300 x 69 + 600 delivery
  assert.deepEqual(names(offers), ["Kamdhenu", "Jindal"]);
  assert.deepEqual([offers[0].kg, offers[0].cost, offers[0].saving], [500, 31372, 4328]); // 2% off from 500 kg: 200 x 62.72 + 300 x 60.76 + 600
  assert.deepEqual(offers[1].lines, [{ mm: 8, qty: 43 }, { mm: 12, qty: 29 }]); // whole bars, never less steel
  assert.equal(offers[1].kg, 512.96);

  assert.deepEqual(names(loadInOtherBrands(items, 35700, [{ ...lowStock, stockQty: 500 }])), ["Low stock"]); // exactly enough

  // A mixed load can go to a brand that's already in it; two lines of one thickness become one
  const mixed = priceCartItems([makeTmtCartItem(tata, 12, 300), makeTmtCartItem(jindal, 12, 20)]).items;
  const toTata = loadInOtherBrands(mixed, 0, [tata])[0];
  assert.deepEqual(toTata.lines, [{ mm: 12, qty: 514 }]); // 300 + 213.2 kg, rounded up
});
