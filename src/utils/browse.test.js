import test from "node:test";
import assert from "node:assert/strict";
import { categoryGroups, chosenGroup, sortProducts } from "./browse.js";

const VARANASI = { id: "r1", name: "Varanasi" };
const listing = (id, categoryName, rest = {}) => ({
  id, name: id, categoryName, regionId: "r1", regionName: "Varanasi", approvalStatus: "APPROVED", isActive: true, price: 100, mrp: 100, stockQty: 10, unit: "Piece", ...rest,
});

test("groups follow the marts, and a category the admin adds comes last under its own name", () => {
  const groups = categoryGroups(
    [listing("b1", "Bricks"), listing("s1", "Sand & Gitti"), listing("c1", "Cement"), listing("g1", "Crushed Stone"), listing("far", "Paints", { regionId: "r2", regionName: "Jaunpur" })],
    VARANASI
  );
  assert.deepEqual(groups.map((g) => [g.key, g.name, g.products.map((p) => p.id)]), [
    ["cement", "Cement", ["c1"]],
    ["sand", "Sand & Aggregates", ["s1", "g1"]],
    ["bricks", "Bricks", ["b1"]],
  ]);
  assert.equal(groups[0].to, "/mart/cement");
  assert.equal(groups[2].to, "/categories?cat=Bricks");
});

test("a link finds its group by any of the names used so far", () => {
  const groups = categoryGroups([listing("s1", "Sand & Aggregate"), listing("t1", "Steel"), listing("b1", "Bricks")], VARANASI);
  for (const cat of ["Sand & Gitti", "Crushed Stone", "sand"]) assert.equal(chosenGroup(cat, groups).key, "sand", cat);
  assert.equal(chosenGroup("Steel", groups).name, "Steel & TMT");
  assert.equal(chosenGroup("bricks", groups).products.length, 1);
  assert.equal(chosenGroup("All", groups), null);
  assert.equal(chosenGroup(null, groups), null);
  // Known, but nothing on sale; and a name nobody uses
  assert.deepEqual([chosenGroup("Plumbing", groups).name, chosenGroup("Plumbing", groups).products.length], ["Plumbing", 0]);
  assert.deepEqual([chosenGroup("Doors", groups).name, chosenGroup("Doors", groups).products.length], ["Doors", 0]);
});

test("sorting goes by the price on the card and keeps what is sold out at the end", () => {
  const products = [
    listing("mid", "Cement", { price: 300, mrp: 400 }),
    listing("gone", "Cement", { price: 10, stockQty: 0 }),
    listing("low", "Cement", { price: 200, mrp: 210 }),
    listing("high", "Cement", { price: 500, mrp: 800 }),
  ];
  const order = (sort) => sortProducts(products, sort).map((p) => p.id);
  assert.deepEqual(order("low"), ["low", "mid", "high", "gone"]);
  assert.deepEqual(order("high"), ["high", "mid", "low", "gone"]);
  assert.deepEqual(order("off"), ["high", "mid", "low", "gone"]);
  assert.deepEqual(order(""), products.map((p) => p.id));
  assert.deepEqual(order("nonsense"), products.map((p) => p.id));
});
