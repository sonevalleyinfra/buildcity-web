import { test } from "node:test";
import assert from "node:assert/strict";
import { goesWith, hasReceived, listingFor, productFacts, productPhotos, ratingOf, similarTo, unitText } from "./productPage.js";
import { resolveTmt } from "./steelPricing.js";

const here = { id: "r1", name: "Varanasi" };
const listing = (id, over = {}) => ({
  id, name: id, masterProductId: `m-${id}`, categoryName: "Cement", subCategoryName: "PPC", unit: "50kg Bag", price: 350, mrp: 400, stockQty: 50,
  regionId: "r1", regionName: "Varanasi", approvalStatus: "APPROVED", isActive: true, isVendorSuspended: false, vendorName: "Maya", ...over,
});

test("a listing opens by its id, and by its name for old links", () => {
  const products = [listing("a", { name: "Prism PPC" }), listing("b")];
  assert.deepEqual(listingFor(products, "b", here), { listing: products[1], inDistrict: true });
  assert.equal(listingFor(products, "Prism%20PPC", here).listing.id, "a");
  assert.equal(listingFor(products, "nothing", here), null);
  assert.equal(listingFor(products, "100%", here), null); // a broken address is not an error
});

test("a link to another district opens the same product from a shop here", () => {
  const far = listing("far", { name: "Prism PPC", masterProductId: "m1", regionId: "r2", regionName: "Mirzapur" });
  const soldOut = listing("sold", { name: "Prism PPC", masterProductId: "m1", stockQty: 0 });
  const near = listing("near", { name: "Prism PPC", masterProductId: "m1" });
  assert.equal(listingFor([far, soldOut, near], "far", here).listing.id, "near"); // the one that can be bought
  assert.equal(listingFor([far, soldOut], "far", here).listing.id, "sold");
  assert.deepEqual(listingFor([far], "far", here), { listing: far, inDistrict: false });
  // A district whose name only contains ours is another district
  const rural = listing("rural", { regionId: "r3", regionName: "Varanasi Rural" });
  assert.equal(listingFor([rural], "rural", here).inDistrict, false);
});

test("photos: the main one first, without repeats and without the old stock picture", () => {
  const stock = "https://images.unsplash.com/photo-1589939705384-5185137a7f0f?w=600";
  assert.deepEqual(productPhotos({ images: ["a.jpg", "", "b.jpg", "a.jpg", stock] }), ["a.jpg", "b.jpg"]);
  assert.deepEqual(productPhotos({ imageUrl: "a.jpg, b.jpg" }), ["a.jpg", "b.jpg"]);
  assert.deepEqual(productPhotos({ imageUrl: stock }), []);
  assert.deepEqual(productPhotos({}), []);
});

test("units read like words", () => {
  assert.equal(unitText("50kg Bag"), "50 kg bag");
  assert.equal(unitText("1 Litre Can"), "1 litre can");
  assert.equal(unitText("400ml"), "400 ml");
  assert.equal(unitText("Per Piece (12m)"), "Per Piece (12m)");
  assert.equal(unitText("100 CFT"), "100 CFT");
});

test("details leave out what the forms filled in", () => {
  const facts = productFacts(listing("a", { brand: "Prism Cement", type: "PPC Cement", grade: "Standard Grade" }));
  assert.deepEqual(facts, [
    { label: "Brand", value: "Prism Cement" },
    { label: "Type", value: "PPC Cement" },
    { label: "Pack", value: "50 kg bag" },
    { label: "Shop", value: "Maya" },
  ]);
  assert.equal(productFacts(listing("b", { brand: "Generic" })).some((f) => f.label === "Brand"), false);
});

test("details of TMT and of sand", () => {
  const value = (facts, label) => facts.find((f) => f.label === label)?.value;
  const master = { sizeRates: { sellBy: "KG", barLengthM: 12, sizes: [{ mm: 8, kgPerBar: 4.74, rate: 62 }, { mm: 12, kgPerBar: 10.66, rate: 60 }] } };
  const rates = { sizeRates: { sizes: [{ mm: 8, rate: 62, active: true }, { mm: 12, rate: 60, active: true }], slabs: [], delivery: { limitKg: 1000, below: 500, above: 0 } } };
  const steel = productFacts(listing("t", { categoryName: "Steel", brand: "Rungta", tmt: resolveTmt(master, rates) }));
  assert.equal(value(steel, "Thicknesses"), "8, 12 mm");
  assert.equal(value(steel, "Bar length"), "12 m");
  assert.equal(value(steel, "Pack"), undefined);

  const looseMaster = { sizeRates: { sellBy: "CFT", minQty: 100, sizes: [{ mm: 10, kgPerBar: 1, rate: 60 }, { mm: 20, kgPerBar: 1, rate: 52 }] } };
  const looseRates = { sizeRates: { minQty: 100, sizes: [{ mm: 10, rate: 60, active: true }, { mm: 20, rate: 52, active: true }], slabs: [], delivery: { limitKg: 400, below: 500, above: 0 } } };
  const gitti = productFacts(listing("g", { categoryName: "Sand & Aggregate", brand: "Dala", tmt: resolveTmt(looseMaster, looseRates) }));
  assert.equal(value(gitti, "From"), "Dala");
  assert.equal(value(gitti, "Sizes"), "10 mm, 20 mm");
  assert.equal(value(gitti, "Minimum order"), "100 CFT");
});

test("what goes with it comes from different shelves in turn", () => {
  const products = [
    listing("cement"),
    listing("sand1", { categoryName: "Sand & Aggregate" }), listing("sand2", { categoryName: "Sand & Aggregate" }), listing("sand3", { categoryName: "Sand & Aggregate" }),
    listing("steel1", { categoryName: "Steel" }),
    listing("gone", { categoryName: "Steel", stockQty: 0 }),
    listing("elsewhere", { categoryName: "Steel", regionId: "r2", regionName: "Mirzapur" }),
  ];
  assert.deepEqual(goesWith(products[0], products, here, 3).map((p) => p.id), ["sand1", "steel1", "sand2"]);
  assert.deepEqual(goesWith(listing("x", { categoryName: "Unknown" }), products, here), []);
});

test("a paint is shown with primer before cement, and each product once", () => {
  const products = [
    listing("paint", { categoryName: "Paints", subCategoryName: "Interior" }),
    listing("primer putty", { categoryName: "Paints", subCategoryName: "Primer" }),
    listing("cement"),
  ];
  assert.deepEqual(goesWith(products[0], products, here).map((p) => p.id), ["primer putty", "cement"]);
});

test("similar products: the same kind first, then the rest of the shelf", () => {
  const products = [listing("a"), listing("opc", { subCategoryName: "OPC 53" }), listing("ppc"), listing("steel", { categoryName: "Steel" })];
  assert.deepEqual(similarTo(products[0], products, here).map((p) => p.id), ["ppc", "opc"]);
  assert.deepEqual(similarTo(products[0], products, here, 1).map((p) => p.id), ["ppc"]);
});

test("a rating appears with the first review", () => {
  assert.equal(ratingOf([]), null);
  assert.deepEqual(ratingOf([{ rating: 5 }, { rating: 4 }]), { average: "4.5", count: "2 reviews" });
  assert.deepEqual(ratingOf([{ rating: 4 }]), { average: "4.0", count: "1 review" });
});

test("only a delivered order lets a customer review the product", () => {
  const product = { id: "p1", masterProductId: "m1", name: "Rungta Steel" };
  const order = (status, item) => [{ status, items: [item] }];
  assert.equal(hasReceived(order("DELIVERED", { vendorProductId: "p1" }), product), true);
  assert.equal(hasReceived(order("completed", { id: "p1-pack-5" }), product), true);
  assert.equal(hasReceived(order("DELIVERED", { name: "Rungta Steel (12 mm)" }), product), true); // lines carry the thickness
  assert.equal(hasReceived(order("PLACED", { vendorProductId: "p1" }), product), false);
  assert.equal(hasReceived(order("DELIVERED", { vendorProductId: "p2", name: "Radhe TMX" }), product), false);
  assert.equal(hasReceived(undefined, product), false);
});
