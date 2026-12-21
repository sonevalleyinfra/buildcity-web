import test from "node:test";
import assert from "node:assert/strict";
import { pickServedRegion } from "./servedRegion.js";

const varanasi = { id: "v-1", name: "Varanasi" };
const jaunpur = { id: "j-1", name: "Jaunpur" };

test("a district that is still served is left alone", () => {
  assert.equal(pickServedRegion([varanasi, jaunpur], jaunpur), null);
  assert.equal(pickServedRegion([varanasi], { id: "V-1" }), null);
  assert.equal(pickServedRegion([varanasi], { id: "varanasi", name: " varanasi " }), null); // remembered by name
});

test("a district that was switched off, or never chosen, falls back to one we serve", () => {
  assert.equal(pickServedRegion([varanasi], jaunpur), varanasi);
  assert.equal(pickServedRegion([jaunpur, varanasi], null), varanasi); // Varanasi first when it is served
  assert.equal(pickServedRegion([jaunpur], { id: "m-1", name: "Mirzapur" }), jaunpur);
});

test("with no served list there is nothing to fall back to", () => {
  assert.equal(pickServedRegion([], jaunpur), null);
  assert.equal(pickServedRegion(undefined, jaunpur), null);
});
