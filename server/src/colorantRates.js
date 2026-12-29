// Paint mixed in a colour (docs/rules.md 8.5 to 8.7).
// Same code as src/utils/colorantRates.js, kept equal by src/utils/colorantRates.test.js.

// How dark a colour is. A darker one takes more colorant, and the shop asks for more money.
const SHADE_TIERS = ["light", "medium", "dark"];

// ₹ more for a litre. A higher number is a typing mistake.
const MAX_COLORANT_RATE = 1000;

// Sold as they come: no colour is mixed into these
const NEVER_TINTED = /putty|primer|waterproof|damp|roof kool|wallseal|seal-o|spray|aerosol|texture|designer|thinner|varnish|polish|cement/;

function isTintablePaint(product) {
  const category = String(product?.categoryName || product?.category || "").toLowerCase();
  const text = [product?.subCategoryName, product?.type, product?.name].filter(Boolean).join(" ").toLowerCase();
  return category.includes("paint") && !NEVER_TINTED.test(text);
}

const typedRate = (typed, tier) => String(typed?.[tier] ?? "").trim();
const isBlank = (typed) => SHADE_TIERS.every((tier) => typedRate(typed, tier) === "");

// What is wrong with one of the three numbers a shop typed, "" when it is fine. All three empty is fine too: no colours.
function colorantProblem(typed, tier) {
  const text = typedRate(typed, tier);
  if (text === "") return isBlank(typed) ? "" : `Enter the extra for ${tier} colours too. Enter 0 if they cost the same.`;
  return /^\d+(\.\d+)?$/.test(text) && Number(text) <= MAX_COLORANT_RATE ? "" : `Enter a number from 0 to ${MAX_COLORANT_RATE}.`;
}

// { value } to save, null when the shop mixes no colours; or { error, field } to show
function checkColorantRates(typed) {
  const field = SHADE_TIERS.find((tier) => colorantProblem(typed, tier));
  if (field) return { field, error: colorantProblem(typed, field) };
  if (isBlank(typed)) return { value: null };
  return { value: Object.fromEntries(SHADE_TIERS.map((tier) => [tier, Math.round(Number(typedRate(typed, tier)) * 100) / 100])) };
}

// What a shop has saved, or null while it sells its paints as they come
const readColorantRates = (saved) => (saved && typeof saved === "object" ? checkColorantRates(saved).value || null : null);

// Price of one tin in a colour: its own price and the extra for each litre, in whole rupees. Without a tier: as it comes.
function tintedTinPrice(price, ml, tier, rates) {
  const extra = (Number(ml) / 1000) * (Number(rates?.[tier]) || 0);
  return extra > 0 ? Math.round(Number(price) + extra) : Number(price);
}

// A colour from a shade card as it is written on the order: " yr  2052" is "YR 2052". "" when it can't be one.
function cleanShadeCode(text) {
  const code = String(text ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  return /^[A-Z0-9][A-Z0-9 ./-]{1,19}$/.test(code) ? code : "";
}

// "YR 2052 Deep Mustard", or "8765 (dark)" for a colour our list doesn't have: then the customer said how dark it is
const shadeLabel = ({ code, name, tier }) => (name ? `${code} ${name}` : `${code} (${tier})`);

// The line on the cart and on the order. The shop mixes what it reads here.
const nameInColour = (productName, shade) => `${productName}, colour ${shadeLabel(shade)}`;

module.exports = {
  SHADE_TIERS,
  MAX_COLORANT_RATE,
  isTintablePaint,
  colorantProblem,
  checkColorantRates,
  readColorantRates,
  tintedTinPrice,
  cleanShadeCode,
  shadeLabel,
  nameInColour,
};
