import test from "node:test";
import assert from "node:assert/strict";
import { masterFieldsForListing } from "./masterEdit.js";

test("an admin edit never replaces a listing's id, price, MRP, stock or packs", () => {
  const listing = { id: "listing-1", masterProductId: "master-1", name: "Old", price: 380, mrp: 400, stockQty: 5, customPacks: null, isActive: true };
  const edit = { id: "master-1", name: "New", price: 350, suggestedPrice: 350, mrp: 999, stockQty: 100, customPacks: { sizeRates: {} }, isActive: false };
  assert.deepEqual({ ...listing, ...masterFieldsForListing(edit) }, { ...listing, name: "New", suggestedPrice: 350 });
});

test("shared details follow the edit; cleared text is kept, missing text is ignored", () => {
  assert.deepEqual(masterFieldsForListing({ brand: "Tata", description: null, imageUrl: "a.png, b.png", grade: "" }), {
    brand: "Tata",
    description: null,
    imageUrl: "a.png, b.png",
    images: ["a.png", "b.png"],
  });
  assert.deepEqual(masterFieldsForListing(null), {});
});
