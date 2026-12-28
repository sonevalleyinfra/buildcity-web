import test from "node:test";
import assert from "node:assert/strict";
import { WORK_FIELDS, estimateMaterials, fieldProblem, startValues } from "./materialEstimate.js";

const list = (work, values) => {
  const result = estimateMaterials(work, values);
  return Object.fromEntries(result.needs.map((n) => [n.kind ? `${n.material} ${n.kind}` : n.material, n.qty]));
};

test("slab: one cubic metre of M20 is about 8 bags, 15 CFT of sand, 30 CFT of gitti and 80 kg of steel", () => {
  // 35.3147 square feet, 6 inches thick, is half a cubic metre
  const half = list("slab", { length: 35.3147 / 5, width: 5, thickness: 6 });
  assert.deepEqual(half, { cement: 4, tmt: 40, "sand coarse": 8, gitti: 15 }); // 4.03 bags is still 4
  const big = list("slab", { length: 35.3147 * 2, width: 10, thickness: 6 });
  assert.deepEqual(big, { cement: 81, tmt: 800, "sand coarse": 149, gitti: 297 }); // ten cubic metres
});

test("slab: 20 x 15 ft, 5 inches", () => {
  const { size, needs } = estimateMaterials("slab", { length: 20, width: 15, thickness: 5 });
  assert.deepEqual(size, { value: 300, unit: "sq ft" });
  assert.deepEqual(needs.map((n) => [n.material, n.qty, n.unit]), [["cement", 29, "bag"], ["tmt", 285, "kg"], ["sand", 53, "CFT"], ["gitti", 105, "CFT"]]);
});

test("brick wall: 9 inch and half brick", () => {
  // 100 sq ft of 9 inch wall: 75 CFT, about 1,050 bricks, 2.7 bags and 20 CFT of sand
  assert.deepEqual(list("wall", { length: 10, height: 10, thickness: 9 }), { bricks: 1050, cement: 3, "sand fine": 21 });
  // The thin wall takes half the bricks, with a stronger mortar
  assert.deepEqual(list("wall", { length: 10, height: 10, thickness: 4.5 }), { bricks: 530, cement: 2, "sand fine": 10 });
  assert.equal(estimateMaterials("wall", { length: 10, height: 10, thickness: 9, openings: 21 }).size.value, 79);
});

test("plaster: the thicker outside coat takes more; a ceiling has no doors to leave out", () => {
  const wall = { length: 50, height: 10 };
  assert.deepEqual(list("plaster", { place: "inside", ...wall }), { cement: 4, "sand fine": 26 });
  assert.deepEqual(list("plaster", { place: "outside", ...wall }), { cement: 8, "sand fine": 40 });
  assert.equal(estimateMaterials("plaster", { place: "ceiling", length: 10, height: 10, openings: 30 }).size.value, 100);
});

test("floor and paint", () => {
  assert.deepEqual(list("floor", { length: 12, width: 10, thickness: 4 }), { cement: 8, "sand coarse": 18, gitti: 36 });
  // A 12 x 10 room, 10 ft high: 440 sq ft of wall and 120 of ceiling, 8 litres for two coats
  const room = { place: "inside", length: 12, width: 10, height: 10, coats: 2 };
  assert.equal(estimateMaterials("paint", room).size.value, 560);
  assert.deepEqual(list("paint", room), { "paint inside": 8 });
  assert.deepEqual(list("paint", { ...room, coats: 1 }), { "paint inside": 4 });
  assert.equal(estimateMaterials("paint", { ...room, place: "outside", openings: 40 }).size.value, 400);
});

test("house: 1,000 sq ft on two floors", () => {
  const house = list("house", { area: 1000, floors: 2 });
  assert.deepEqual(house, { cement: 800, tmt: 8000, "sand coarse": 1400, "sand fine": 1200, gitti: 2700, bricks: 16000, "paint inside": 100, "paint outside": 40 });
});

test("no answer while a size is missing, zero, negative or not a number", () => {
  const slab = { length: 20, width: 15, thickness: 5 };
  for (const width of ["", undefined, null, 0, -3, "abc", NaN, Infinity, 501]) assert.equal(estimateMaterials("slab", { ...slab, width }), null, String(width));
  assert.equal(estimateMaterials("slab", { ...slab, thickness: 7 }), null);
  assert.equal(estimateMaterials("wall", { length: 10, height: 10, thickness: 9, openings: 100 }), null); // nothing left to build
  assert.equal(estimateMaterials("castle", slab), null);
  assert.equal(estimateMaterials("slab"), null);
  assert.equal(fieldProblem(WORK_FIELDS.slab[0], "600"), "Enter 500 or less.");
  assert.equal(fieldProblem(WORK_FIELDS.wall[3], ""), "");
});

test("typed text works like a number, and every job has an answer before anything is typed", () => {
  assert.deepEqual(list("slab", { length: "20", width: "15", thickness: 5 }), list("slab", { length: 20, width: 15, thickness: 5 }));
  for (const work of Object.keys(WORK_FIELDS)) {
    const start = estimateMaterials(work, startValues(work));
    assert.ok(start.needs.length > 0 && start.needs.every((n) => Number.isInteger(n.qty) && n.qty > 0), work);
  }
});
