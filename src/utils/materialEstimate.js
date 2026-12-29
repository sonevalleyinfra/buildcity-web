// How much cement, steel, sand, gitti, bricks and paint a job needs. Pure sums: no prices, no products.
// ==== shared body start ====
// Concrete is worked out by volume with the usual dry factor of 1.54. Mortar, brickwork and plaster use the quantities of the
// CPWD Analysis of Rates. Lengths are in feet and thicknesses in inches, the way they are said on site.

const CUM_PER_CFT = 0.0283168;
const SQM_PER_SQFT = 0.092903;
const BAG_KG = 50;
const CEMENT_KG_PER_CUM = 1440;
const DRY_FACTOR = 1.54;

// Parts of cement, sand and gitti
const SLAB_MIX = [1, 1.5, 3]; // M20
const FLOOR_MIX = [1, 2, 4]; // M15
const SLAB_STEEL_KG_PER_CUM = 80;

// One cubic metre of mortar: kilos of cement by mix (1 part cement to n parts sand), and the sand it takes
const MORTAR_CEMENT_KG = { 3: 510, 4: 380, 6: 250 };
const MORTAR_SAND_CUM = 1.07;

const BRICKS_PER_CUM = 494;
const BRICKWORK_MORTAR_CUM = 0.25;

// Mortar for 10 square metres of plaster
const PLASTER = {
  inside: { mm: 12, cum: 0.144, mix: 6 },
  outside: { mm: 20, cum: 0.224, mix: 4 },
  ceiling: { mm: 6, cum: 0.072, mix: 3 },
};

// Square feet one litre covers with two coats
const PAINT_SQFT_PER_LITRE = { inside: 70, outside: 55 };

// A usual brick and RCC house, for each square foot of built-up area
const HOUSE_PER_SQFT = { cement: 0.4, tmt: 4, sandCoarse: 0.7, sandFine: 0.6, gitti: 1.35, bricks: 8, paintInside: 0.05, paintOutside: 0.02 };

const MAX_FEET = 500;
const MAX_AREA = 50000;

// What each job asks for. feet: a length. inches, choice: one of the options. area: square feet. optional: may be left empty.
const WORK_FIELDS = {
  house: [
    { key: "area", type: "area", label: "Built-up area of one floor", start: 1000 },
    { key: "floors", type: "choice", label: "Floors", options: [1, 2, 3, 4], start: 1 },
  ],
  slab: [
    { key: "length", type: "feet", label: "Length", start: 20 },
    { key: "width", type: "feet", label: "Width", start: 15 },
    { key: "thickness", type: "inches", label: "Thickness", options: [4, 5, 6], start: 5 },
  ],
  wall: [
    { key: "length", type: "feet", label: "Length", start: 20 },
    { key: "height", type: "feet", label: "Height", start: 10 },
    { key: "thickness", type: "inches", label: "Thickness", options: [4.5, 9], start: 9 },
    { key: "openings", type: "area", label: "Doors and windows to leave out", optional: true },
  ],
  plaster: [
    { key: "place", type: "choice", label: "Where", options: ["inside", "outside", "ceiling"], start: "inside" },
    { key: "length", type: "feet", label: "Length", start: 20 },
    { key: "height", type: "feet", label: "Height", start: 10 },
    { key: "openings", type: "area", label: "Doors and windows to leave out", optional: true },
  ],
  floor: [
    { key: "length", type: "feet", label: "Length", start: 12 },
    { key: "width", type: "feet", label: "Width", start: 10 },
    { key: "thickness", type: "inches", label: "Thickness", options: [2, 3, 4], start: 4 },
  ],
  paint: [
    { key: "place", type: "choice", label: "Where", options: ["inside", "outside"], start: "inside" },
    { key: "length", type: "feet", label: "Room length", start: 12 },
    { key: "width", type: "feet", label: "Room width", start: 10 },
    { key: "height", type: "feet", label: "Wall height", start: 10 },
    { key: "coats", type: "choice", label: "Coats", options: [1, 2], start: 2 },
    { key: "openings", type: "area", label: "Doors and windows to leave out", optional: true },
  ],
};

// Whole bags, kilos, CFT, bricks and litres. A hair over a whole number is not worth another bag.
const up = (n, step = 1) => Math.max(step, Math.ceil(n / step - 0.05) * step);

const cement = (kg) => ({ material: "cement", unit: "bag", qty: up(kg / BAG_KG) });
const sand = (cum, kind) => ({ material: "sand", kind, unit: "CFT", qty: up(cum / CUM_PER_CFT) });
const gitti = (cum) => ({ material: "gitti", unit: "CFT", qty: up(cum / CUM_PER_CFT) });
const steel = (kg) => ({ material: "tmt", unit: "kg", qty: up(kg, 5) });
const bricks = (n) => ({ material: "bricks", unit: "brick", qty: up(n, 10) });
const paint = (litres, kind) => ({ material: "paint", kind, unit: "litre", qty: up(litres) });

function concrete(cft, mix) {
  const part = (cft * CUM_PER_CFT * DRY_FACTOR) / (mix[0] + mix[1] + mix[2]);
  return { cement: cement(part * mix[0] * CEMENT_KG_PER_CUM), sand: sand(part * mix[1], "coarse"), gitti: gitti(part * mix[2]) };
}

const mortar = (cum, mix) => ({ cement: cement(cum * MORTAR_CEMENT_KG[mix]), sand: sand(cum * MORTAR_SAND_CUM, "fine") });

const SUMS = {
  house({ area, floors }) {
    const total = area * floors;
    const per = HOUSE_PER_SQFT;
    return {
      size: { value: total, unit: "sq ft" },
      needs: [
        cement(total * per.cement * BAG_KG),
        steel(total * per.tmt),
        sand(total * per.sandCoarse * CUM_PER_CFT, "coarse"),
        sand(total * per.sandFine * CUM_PER_CFT, "fine"),
        gitti(total * per.gitti * CUM_PER_CFT),
        bricks(total * per.bricks),
        paint(total * per.paintInside, "inside"),
        paint(total * per.paintOutside, "outside"),
      ],
    };
  },
  slab({ length, width, thickness }) {
    const cft = (length * width * thickness) / 12;
    const mix = concrete(cft, SLAB_MIX);
    return { size: { value: length * width, unit: "sq ft" }, needs: [mix.cement, steel(cft * CUM_PER_CFT * SLAB_STEEL_KG_PER_CUM), mix.sand, mix.gitti] };
  },
  wall({ length, height, thickness, openings }) {
    const area = length * height - openings;
    const cum = ((area * thickness) / 12) * CUM_PER_CFT;
    // A thin wall is built with the stronger mix
    const mix = mortar(cum * BRICKWORK_MORTAR_CUM, thickness < 9 ? 4 : 6);
    return { size: { value: area, unit: "sq ft" }, needs: [bricks(cum * BRICKS_PER_CUM), mix.cement, mix.sand] };
  },
  plaster({ place, length, height, openings }) {
    const area = length * height - (place === "ceiling" ? 0 : openings);
    const kind = PLASTER[place];
    const mix = mortar(((area * SQM_PER_SQFT) / 10) * kind.cum, kind.mix);
    return { size: { value: area, unit: "sq ft" }, needs: [mix.cement, mix.sand] };
  },
  floor({ length, width, thickness }) {
    const mix = concrete((length * width * thickness) / 12, FLOOR_MIX);
    return { size: { value: length * width, unit: "sq ft" }, needs: [mix.cement, mix.sand, mix.gitti] };
  },
  paint({ place, length, width, height, coats, openings }) {
    // Inside: the four walls and the ceiling of a room. Outside: the walls round the house.
    const area = 2 * (length + width) * height + (place === "inside" ? length * width : 0) - openings;
    return { size: { value: area, unit: "sq ft" }, needs: [paint((area / PAINT_SQFT_PER_LITRE[place]) * (coats / 2), place)] };
  },
};

/** The sizes a job starts with, so there is an answer before anything is typed */
function startValues(work) {
  return Object.fromEntries((WORK_FIELDS[work] || []).filter((f) => f.start !== undefined).map((f) => [f.key, f.start]));
}

/** What is wrong with one value, or "" */
function fieldProblem(field, value) {
  if (field.options) return field.options.includes(value) ? "" : "Choose one.";
  if (value === undefined || value === null || value === "") return field.optional ? "" : "Enter a size.";
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || (n === 0 && !field.optional)) return "Enter a size.";
  const max = field.type === "feet" ? MAX_FEET : MAX_AREA;
  return n > max ? `Enter ${max.toLocaleString("en-IN")} or less.` : "";
}

/**
 * What a job needs: { size: { value, unit }, needs: [{ material, kind?, unit, qty }] }, or null while a size is missing or wrong.
 * material: cement (bags of 50 kg), tmt (kg), sand (CFT; kind coarse or fine), gitti (CFT), bricks, paint (litres; kind inside or outside).
 */
function estimateMaterials(work, values = {}) {
  const fields = WORK_FIELDS[work];
  if (!fields || fields.some((f) => fieldProblem(f, values[f.key]))) return null;
  const input = Object.fromEntries(fields.map((f) => [f.key, typeof f.options?.[0] === "string" ? values[f.key] : Number(values[f.key]) || 0]));
  const result = SUMS[work](input);
  return result.size.value > 0 ? { ...result, size: { ...result.size, value: Math.round(result.size.value) } } : null;
}
// ==== shared body end ====

export { estimateMaterials, fieldProblem, startValues, PAINT_SQFT_PER_LITRE, PLASTER, WORK_FIELDS };
