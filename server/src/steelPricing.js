// TMT pricing for the API: validation, rates, bulk discount and delivery. Pure module: no Express, no Prisma.
// ==== shared body start (src/utils/steelPricing.js and server/src/steelPricing.js must match; see steelPricing.test.js) ====
// TMT rules live in docs/rules.md section 6. Every amount here is in rupees and every weight in kg.

// Nominal weight of one metre of bar (IS 1786)
const STANDARD_KG_PER_M = { 6: 0.222, 8: 0.395, 10: 0.617, 12: 0.888, 16: 1.58, 20: 2.47, 25: 3.85, 28: 4.83, 32: 6.31, 36: 7.99, 40: 9.86 };
const STANDARD_SIZES = Object.keys(STANDARD_KG_PER_M).map(Number);
const DEFAULT_BAR_LENGTH_M = 12;
const DEFAULT_DELIVERY_LIMIT_KG = 1000;
const MAX_SLABS = 10;
const MAX_TMT_KG_QTY = 50000;

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const numberOrNaN = (v) => (v === "" || v === null || v === undefined || typeof v === "boolean" ? NaN : Number(v));

function standardBarKg(mm, lengthM = DEFAULT_BAR_LENGTH_M) {
  return round2((STANDARD_KG_PER_M[mm] || (mm * mm) / 162.2) * lengthM);
}

// The sizeRates object stored inside a customPacks JSON value, or null
function readSizeRates(customPacks) {
  let cp = customPacks;
  if (typeof cp === "string") {
    try { cp = JSON.parse(cp); } catch { return null; }
  }
  return isObject(cp) && isObject(cp.sizeRates) && Array.isArray(cp.sizeRates.sizes) ? cp.sizeRates : null;
}

const unitWord = (sellBy) => (sellBy === "PIECE" ? "bar" : "kg");

function formatQty(sellBy, qty) {
  const n = Number(qty) || 0;
  const text = n.toLocaleString("en-IN");
  if (sellBy !== "PIECE") return `${text} kg`;
  return `${text} ${n === 1 ? "bar" : "bars"}`;
}

// Master setup + one vendor's rates. Unit, sizes and bar weights always come from the master.
// null = not a TMT product with sizes; ready = false until the vendor has set at least one rate.
function resolveTmt(masterCustomPacks, listingCustomPacks) {
  const master = readSizeRates(masterCustomPacks);
  if (!master || master.sizes.length === 0) return null;
  const own = readSizeRates(listingCustomPacks);
  const ownSizes = new Map((own ? own.sizes : []).map((s) => [Number(s.mm), s]));
  const sizes = master.sizes.map((m) => {
    const s = ownSizes.get(Number(m.mm));
    const rate = s ? Number(s.rate) : 0;
    return {
      mm: Number(m.mm),
      kgPerBar: Number(m.kgPerBar),
      suggested: Number(m.rate),
      rate,
      mrp: s ? Math.max(Number(s.mrp) || 0, rate) : 0,
      active: Boolean(s) && s.active !== false && rate > 0,
    };
  });
  return {
    sellBy: master.sellBy === "PIECE" ? "PIECE" : "KG",
    barLengthM: Number(master.barLengthM) || DEFAULT_BAR_LENGTH_M,
    sizes,
    slabs: own && Array.isArray(own.slabs) ? own.slabs : [],
    delivery: own && isObject(own.delivery) ? own.delivery : { limitKg: DEFAULT_DELIVERY_LIMIT_KG, below: 0, above: 0 },
    ready: sizes.some((s) => s.active),
  };
}

const sellableSizes = (tmt) => (tmt ? tmt.sizes.filter((s) => s.active) : []);
const findSize = (tmt, mm) => sellableSizes(tmt).find((s) => s.mm === Number(mm)) || null;

// Cheapest size on sale: what cards, sorting and price filters show as "From ₹x"
function lowestSize(tmt) {
  return sellableSizes(tmt).reduce((best, s) => (!best || s.rate < best.rate ? s : best), null);
}

function lineKg(sellBy, kgPerBar, qty) {
  return sellBy === "PIECE" ? round2(Number(qty) * Number(kgPerBar)) : Number(qty);
}

// Highest discount step reached at this weight
function slabPct(slabs, kg) {
  return (slabs || []).reduce((pct, s) => (kg >= Number(s.minKg) && Number(s.pct) > pct ? Number(s.pct) : pct), 0);
}

function nextSlab(slabs, kg) {
  return (slabs || []).filter((s) => Number(s.minKg) > kg).sort((a, b) => a.minKg - b.minKg)[0] || null;
}

const discountedRate = (rate, pct) => round2(Number(rate) * (1 - pct / 100));

function deliveryCharge(rule, kg) {
  return Math.round(Number(kg >= Number(rule.limitKg) ? rule.above : rule.below) || 0);
}

// lines: [{ listingId, vendorId, mm, qty, tmt }]. Same order out, plus weight per listing and delivery per vendor.
// Discount weight = all sizes of one listing. Delivery weight = all TMT of one vendor; the highest charge applies.
function priceTmtLines(lines) {
  const listingKg = {};
  const vendors = {};
  const weighed = lines.map((line) => {
    const size = findSize(line.tmt, line.mm);
    if (!size) return { ...line, size: null, kg: 0 };
    const kg = lineKg(line.tmt.sellBy, size.kgPerBar, line.qty);
    listingKg[line.listingId] = round2((listingKg[line.listingId] || 0) + kg);
    const v = vendors[line.vendorId] || (vendors[line.vendorId] = { kg: 0, charge: 0, rules: [] });
    v.kg = round2(v.kg + kg);
    v.rules.push(line.tmt.delivery);
    return { ...line, size, kg };
  });
  for (const v of Object.values(vendors)) {
    v.charge = Math.max(...v.rules.map((rule) => deliveryCharge(rule, v.kg)));
  }
  const priced = weighed.map((line) => {
    if (!line.size) return { ...line, pct: 0, unitRate: 0, total: 0 };
    const pct = slabPct(line.tmt.slabs, listingKg[line.listingId]);
    const unitRate = discountedRate(line.size.rate, pct);
    return { ...line, pct, unitRate, total: round2(unitRate * Number(line.qty)) };
  });
  return { lines: priced, listingKg, vendors };
}

// Admin setup. Returns { value } with clean numbers, or { error } with a message for the form.
function validateMasterSizeRates(input) {
  if (!isObject(input) || !Array.isArray(input.sizes) || input.sizes.length === 0) return { error: "Add at least one thickness." };
  if (input.sellBy !== "KG" && input.sellBy !== "PIECE") return { error: "Choose whether this brand is sold per kg or per bar." };
  const barLengthM = input.barLengthM === undefined ? DEFAULT_BAR_LENGTH_M : numberOrNaN(input.barLengthM);
  if (!(barLengthM > 0 && barLengthM <= 30)) return { error: "Bar length must be between 1 and 30 metres." };
  const seen = new Set();
  const sizes = [];
  for (const s of input.sizes) {
    const mm = numberOrNaN(s && s.mm);
    if (!(mm > 0 && mm <= 60)) return { error: "Thickness must be between 1 and 60 mm." };
    if (seen.has(mm)) return { error: `${mm} mm is listed twice.` };
    seen.add(mm);
    const kgPerBar = round2(numberOrNaN(s.kgPerBar));
    if (!(kgPerBar > 0 && kgPerBar <= 1000)) return { error: `Enter the bar weight for ${mm} mm.` };
    const rate = round2(numberOrNaN(s.rate));
    if (!(rate > 0 && rate <= 1000000)) return { error: `Enter the suggested rate for ${mm} mm.` };
    sizes.push({ mm, kgPerBar, rate });
  }
  sizes.sort((a, b) => a.mm - b.mm);
  return { value: { sellBy: input.sellBy, barLengthM, sizes } };
}

// Vendor rates, checked against the master's sizes. Sizes the master no longer has are dropped.
function validateListingSizeRates(input, masterSizeRates) {
  if (!isObject(input) || !Array.isArray(input.sizes)) return { error: "Set your rate for each thickness you sell." };
  const allowed = new Set(masterSizeRates.sizes.map((s) => Number(s.mm)));
  const seen = new Set();
  const sizes = [];
  for (const s of input.sizes) {
    const mm = numberOrNaN(s && s.mm);
    if (!allowed.has(mm)) continue;
    if (seen.has(mm)) return { error: `${mm} mm is listed twice.` };
    seen.add(mm);
    const active = s.active !== false;
    const rate = round2(numberOrNaN(s.rate));
    const rateOk = rate > 0 && rate <= 1000000;
    if (!rateOk) {
      if (active) return { error: `Enter your rate for ${mm} mm or switch it off.` };
      continue;
    }
    const mrp = s.mrp === "" || s.mrp === null || s.mrp === undefined ? rate : round2(numberOrNaN(s.mrp));
    if (!(mrp > 0 && mrp <= 1000000) || mrp < rate) {
      if (active) return { error: `The ${mm} mm rate is higher than its MRP.` };
      continue;
    }
    sizes.push({ mm, rate, mrp, active });
  }
  if (!sizes.some((s) => s.active)) return { error: "Switch on at least one thickness." };
  sizes.sort((a, b) => a.mm - b.mm);

  const rawSlabs = Array.isArray(input.slabs) ? input.slabs : [];
  if (rawSlabs.length > MAX_SLABS) return { error: `Use at most ${MAX_SLABS} discount steps.` };
  const slabs = rawSlabs.map((s) => ({ minKg: round2(numberOrNaN(s && s.minKg)), pct: round2(numberOrNaN(s && s.pct)) }));
  for (let i = 0; i < slabs.length; i++) {
    if (!(slabs[i].minKg > 0) || !(slabs[i].pct > 0 && slabs[i].pct <= 90)) {
      return { error: "Each discount step needs a weight and a discount from 1 to 90%." };
    }
    if (i > 0 && (slabs[i].minKg <= slabs[i - 1].minKg || slabs[i].pct <= slabs[i - 1].pct)) {
      return { error: "Each discount step needs a higher weight and a higher discount than the one before." };
    }
  }

  const d = isObject(input.delivery) ? input.delivery : {};
  const limitKg = round2(numberOrNaN(d.limitKg));
  const below = Math.round(numberOrNaN(d.below));
  const above = Math.round(numberOrNaN(d.above));
  if (!(limitKg > 0)) return { error: "Enter the delivery weight limit in kg." };
  if (!(below >= 0 && below <= 1000000) || !(above >= 0 && above <= 1000000)) {
    return { error: "Enter the delivery charges. Use 0 for free delivery." };
  }
  return { value: { sizes, slabs, delivery: { limitKg, below, above } } };
}
// ==== shared body end ====

module.exports = { STANDARD_SIZES, DEFAULT_BAR_LENGTH_M, DEFAULT_DELIVERY_LIMIT_KG, MAX_TMT_KG_QTY, round2, standardBarKg, readSizeRates, unitWord, formatQty, resolveTmt, sellableSizes, findSize, lowestSize, lineKg, slabPct, nextSlab, discountedRate, deliveryCharge, priceTmtLines, validateMasterSizeRates, validateListingSizeRates };
