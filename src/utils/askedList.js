// Turns what the assistant understood (the format is in server/src/assistant/answer.js) into rows for the calculator's list.
// The assistant only reads: it repeats the customer's own numbers, and every sum is done here.
import { needKey } from "./estimateOffers.js";
import { estimateMaterials } from "./materialEstimate.js";
import { isBuildingCement, looseKind, sandGrade, wallPaintPlace } from "./materialKinds.js";
import { tinChoices } from "./paintCart.js";
import { unitParts, unitWordOf } from "./productPacks.js";
import { LOOSE_LOADS, isLoose, round2, standardBarKg } from "./steelPricing.js";

const KG = { kg: 1, quintal: 100, ton: 1000 };
const BAG_KG = 50;
const [TROLLEY, DUMPER] = LOOSE_LOADS;
// Bars of 12 metres in one bundle, as they leave the mill
const BUNDLE_BARS = { 8: 10, 10: 7, 12: 5, 16: 3, 20: 2, 25: 1 };
// More than this of one thing is a slip of the pen
const MAX_QTY = { kg: 1000000, brick: 1000000, other: 100000 };

const MATERIALS = {
  cement: { material: "cement", unit: "bag" },
  tmt: { material: "tmt", unit: "kg" },
  sand: { material: "sand", unit: "CFT" },
  sand_coarse: { material: "sand", kind: "coarse", unit: "CFT" },
  sand_fine: { material: "sand", kind: "fine", unit: "CFT" },
  gitti: { material: "gitti", unit: "CFT" },
  bricks: { material: "bricks", unit: "brick" },
  paint: { material: "paint", unit: "litre" },
  paint_inside: { material: "paint", kind: "inside", unit: "litre" },
  paint_outside: { material: "paint", kind: "outside", unit: "litre" },
};

const ASK = {
  bag: "How many bags?",
  kg: "How many kilos?",
  CFT: "How many CFT? A tractor trolley holds about 100.",
  brick: "How many bricks?",
  litre: "How many litres?",
  other: "How many?",
};

// What a product on sale is, and what it is counted in. The customer's word for it can be wrong: a "1kg Pouch" is not a bag.
function kindOfProduct(product) {
  const own = { material: "other", name: product.name, productId: product.id };
  if (product.tmt && !isLoose(product.tmt)) return { ...MATERIALS.tmt, productId: product.id };
  if (product.tmt) {
    const material = looseKind(product);
    if (!material) return { ...own, unit: "CFT" };
    const kind = material === "sand" && sandGrade(product);
    return { material, ...(kind ? { kind } : {}), unit: "CFT", productId: product.id };
  }
  if (tinChoices(product).some((tin) => tin.ml > 0)) {
    const kind = wallPaintPlace(product);
    return kind ? { material: "paint", kind, unit: "litre", productId: product.id } : { ...own, unit: "litre" };
  }
  if (isBuildingCement(product) && /cement/i.test(product.categoryName || "")) return { ...MATERIALS.cement, productId: product.id };
  return { ...own, unit: unitWordOf(product.unit) };
}

// "1kg Pouch" is 1, "Bag (40 kg)" is 40, "Box" is null
function kgInOne(product) {
  const { name, holds } = unitParts(product?.unit);
  const [, n, unit] = /(\d+(?:\.\d+)?)\s*(kg|gm?)\b/i.exec(`${name} ${holds}`) || [];
  if (!(n > 0)) return null;
  return /kg/i.test(unit) ? Number(n) : Number(n) / 1000;
}

/** The customer's quantity in the unit it is sold in: { qty, sizes? }, or { ask } when that needs an answer first */
function amountOf({ quantity, unit, mm }, { unit: soldIn }, product) {
  const ask = ASK[soldIn] || ASK.other;
  if (!(quantity > 0)) return { ask };
  if (soldIn === "bag" && !product?.unit && unit in KG) return { qty: (quantity * KG[unit]) / BAG_KG };
  if (soldIn === "kg") {
    const isBar = unit === "bar" || unit === "bundle";
    if (isBar && !(mm > 0)) return { ask: "Which thickness?" };
    if (!isBar && !(unit in KG)) return { ask };
    if (unit === "bundle" && !BUNDLE_BARS[mm]) return { ask };
    const bars = isBar ? Math.ceil(quantity * (unit === "bundle" ? BUNDLE_BARS[mm] : 1)) : 0;
    const kg = isBar ? round2(bars * standardBarKg(mm)) : quantity * KG[unit];
    return { qty: kg, ...(mm > 0 ? { sizes: [{ mm, kg, ...(isBar ? { bars } : {}) }] } : {}) };
  }
  if (soldIn === "CFT") {
    const holds = { CFT: 1, trolley: TROLLEY.qty, dumper: DUMPER.qty }[unit];
    return holds ? { qty: quantity * holds } : { ask };
  }
  if (soldIn === "brick" || soldIn === "litre") return unit === soldIn ? { qty: quantity } : { ask };
  // By the bag, pouch, box or piece
  if (unit in KG) {
    const kg = kgInOne(product);
    return kg ? { qty: (quantity * KG[unit]) / kg } : { ask };
  }
  return ["bag", "other", soldIn].includes(unit) ? { qty: quantity } : { ask };
}

function readLine(line, products) {
  const product = products.find((p) => p.id === line.product) || null;
  const what = product ? kindOfProduct(product) : MATERIALS[line.material];
  if (!what) return { elsewhere: line.said };
  const { ask, ...amount } = amountOf(line, what, product);
  if (ask) return { unclear: { said: line.said, ask } };
  if (amount.qty > (MAX_QTY[what.unit] || MAX_QTY.other)) return { unclear: { said: line.said, ask: "Please check this quantity." } };
  const mm = what.material === "gitti" && line.mm > 0 ? { mm: line.mm } : {};
  return { need: { ...what, ...amount, ...mm }, said: line.said };
}

const jobNeeds = (job) => (estimateMaterials(job.work, job)?.needs || []).map((need) => ({ need: { ...need, qty: need.qty * job.count }, said: "" }));

function addSizes(one = [], more = []) {
  const byMm = new Map(one.map((size) => [size.mm, size]));
  for (const size of more) {
    const known = byMm.get(size.mm);
    const bars = known?.bars && size.bars ? { bars: known.bars + size.bars } : {};
    byMm.set(size.mm, known ? { mm: size.mm, kg: round2(known.kg + size.kg), ...bars } : size);
  }
  return [...byMm.values()].sort((a, b) => a.mm - b.mm);
}

/**
 * needs: rows for the list, each thing once and in the order it was first named; `said` holds the customer's own words for it.
 * unclear: [{ said, ask }], lines that need an answer first. elsewhere: what BuildCity doesn't sell yet, in the customer's words.
 */
export function readAsked({ jobs = [], list = [] }, products = []) {
  const read = [...jobs.flatMap(jobNeeds), ...list.map((line) => readLine(line, products))];
  const rows = new Map();
  for (const { need, said } of read) {
    if (!need) continue;
    const key = needKey(need);
    const row = rows.get(key) || { ...need, qty: 0, sizes: undefined, said: [] };
    const sizes = need.sizes ? { sizes: addSizes(row.sizes, need.sizes) } : {};
    rows.set(key, { ...row, ...sizes, qty: row.qty + need.qty, said: said ? [...row.said, said] : row.said });
  }
  return {
    needs: [...rows.values()].map(({ sizes, said, ...need }) => ({ ...need, qty: Math.ceil(round2(need.qty)), ...(sizes ? { sizes } : {}), ...(said.length > 0 ? { said: said.join(", ") } : {}) })),
    unclear: read.flatMap((r) => (r.unclear ? [r.unclear] : [])),
    elsewhere: read.flatMap((r) => (r.elsewhere ? [r.elsewhere] : [])),
  };
}
