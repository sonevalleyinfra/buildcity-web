// Paints with a price for each tin size (docs/rules.md section 8).
// Same code as src/utils/paintPricing.js, kept equal by src/utils/paintPricing.test.js.

// A tin holding more than this is a typing mistake
const MAX_TIN_ML = 100000;
const MAX_TIN_PRICE = 1000000;

const plain = (value) => {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
};

const paise = (n) => Math.round(Number(n) * 100) / 100;

// "4 Litre", "20 Litre Bucket", "1L Can", "500 ml" as millilitres; null when the text names no volume
function parseTinMl(text) {
  const found = /(\d+(?:\.\d+)?)\s*(ml|millilit(?:re|er)s?|l|ltrs?|lit(?:re|er)s?)\b/i.exec(String(text || ""));
  if (!found) return null;
  const ml = Math.round(Number(found[1]) * (/^m/i.test(found[2]) ? 1 : 1000));
  return ml > 0 && ml <= MAX_TIN_ML ? ml : null;
}

// 4000 as "4 L", 500 as "500 ml"
const tinLabel = (ml) => (Number(ml) >= 1000 ? `${Number(ml) / 1000} L` : `${Number(ml)} ml`);

// Without the space, so the size never splits over two lines
const tinName = (name, ml) => `${name} (${tinLabel(ml).replace(" ", "")})`;

// The tins a paint comes in: the pack sizes the admin ticked, and the tin in its unit. Smallest first.
// Empty for everything that isn't sold in litres.
function offeredTins(master) {
  const packs = plain(master?.customPacks).availablePackSizes;
  if (!Array.isArray(packs) || packs.length === 0) return [];
  return [...new Set([...packs, master.unit].map(parseTinMl).filter(Boolean))].sort((a, b) => a - b);
}

// The shop's own price for each tin, or null for a listing that has one price only
function normalizeShadeRates(raw) {
  const obj = plain(raw);
  const light = Math.max(0, paise(obj.light || 0));
  const medium = Math.max(0, paise(obj.medium || 0));
  const dark = Math.max(0, paise(obj.dark || 0));
  return light || medium || dark ? { light, medium, dark } : null;
}

function tintedTinPrice(basePrice, ml, tier = "white", shadeRates = null) {
  const base = Number(basePrice) || 0;
  if (!base || !tier || tier === "white" || !shadeRates) return base;
  const extraPerLitre = Number(shadeRates[tier]) || 0;
  if (extraPerLitre <= 0) return base;
  const litres = (Number(ml) || 1000) / 1000;
  return Math.round(base + litres * extraPerLitre);
}

function readPaintRates(customPacks) {
  const rawRates = plain(plain(customPacks).paintRates);
  const sizes = rawRates.sizes;
  if (!Array.isArray(sizes) || sizes.length === 0) return null;
  const shadeRates = normalizeShadeRates(rawRates.shadeRates);
  return {
    sizes: sizes
      .map((s) => ({ ml: Number(s?.ml), price: Number(s?.price) || 0, mrp: Number(s?.mrp) || 0, active: s?.active !== false }))
      .filter((s) => s.ml > 0)
      .sort((a, b) => a.ml - b.ml),
    ...(shadeRates ? { shadeRates } : {}),
  };
}

const sellableTins = (paint) => (paint?.sizes || []).filter((s) => s.active && s.price > 0);

const findTin = (paint, ml) => sellableTins(paint).find((s) => s.ml === Number(ml)) || null;

const cheapestTin = (paint) => sellableTins(paint).reduce((low, s) => (!low || s.price < low.price ? s : low), null);

// Stock is one total in whole litres. Tins under a litre round up, so a shop never promises paint it doesn't have.
const tinLitres = (ml, tins) => Math.ceil((Number(ml) * Number(tins)) / 1000);

const maxTins = (ml, stockLitres) => Math.max(0, Math.min(10000, Math.floor((Number(stockLitres) * 1000) / Number(ml)) || 0));

// What the vendor or DR sent, checked against the tins this paint comes in. { value } to save or { error } to show.
function validatePaintRates(input, allowedMl) {
  const sent = plain(input).sizes;
  if (!Array.isArray(sent) || sent.length === 0) return { error: "Enter a price for at least one tin size." };
  const sizes = [];
  for (const row of sent) {
    const ml = Number(row?.ml);
    if (!allowedMl.includes(ml)) return { error: "This paint doesn't come in one of the tin sizes sent. Please refresh and try again." };
    if (sizes.some((s) => s.ml === ml)) return { error: `${tinLabel(ml)} is listed twice.` };
    const active = row.active !== false;
    const price = paise(row.price || 0);
    const mrp = paise(row.mrp || 0);
    if (active) {
      if (!(price > 0) || price > MAX_TIN_PRICE) return { error: `Enter your price for the ${tinLabel(ml)} tin, or untick it.` };
      if (!(mrp > 0) || mrp > MAX_TIN_PRICE) return { error: `Enter the MRP of the ${tinLabel(ml)} tin.` };
      if (price > mrp) return { error: `${tinLabel(ml)}: your price (₹${price}) can't be more than the MRP (₹${mrp}).` };
    }
    // An unticked size keeps its last prices for when it is sold again
    sizes.push({ ml, price: price > 0 ? price : 0, mrp: mrp > 0 ? mrp : 0, active });
  }
  if (!sizes.some((s) => s.active)) return { error: "Tick at least one tin size you sell." };
  const shadeRates = normalizeShadeRates(plain(input).shadeRates);
  return { value: { sizes: sizes.sort((a, b) => a.ml - b.ml), ...(shadeRates ? { shadeRates } : {}) } };
}

module.exports = {
  parseTinMl,
  tinLabel,
  tinName,
  offeredTins,
  normalizeShadeRates,
  tintedTinPrice,
  readPaintRates,
  sellableTins,
  findTin,
  cheapestTin,
  tinLitres,
  maxTins,
  validatePaintRates,
};
