// Shop-wide Colorant Rates (₹ extra per litre for Light, Medium, Dark shades)
// Saved both in localStorage (instant live preview on localhost/storefront) and synced to backend.

const STORAGE_KEY = "buildcity_colorant_rates_v1";
const EVENT_NAME = "buildcity_colorant_rates_updated";

const NON_TINTABLE_WORDS = ["putty", "primer", "waterproof", "damp", "roof kool", "wallseal", "seal-o"];

export function isTintablePaint(product) {
  if (!product) return false;
  const cat = String(product.category || product.categoryName || "").toLowerCase();
  if (!cat.includes("paint") && !product.paint) return false;
  const text = [product.subCategoryName, product.type, product.name].filter(Boolean).join(" ").toLowerCase();
  return !NON_TINTABLE_WORDS.some((w) => text.includes(w));
}

export function paintScope(product) {
  if (!product) return "both";
  const text = [product.subCategoryName, product.type, product.name].filter(Boolean).join(" ").toLowerCase();
  const hasExt = /\b(exterior|apex|ultima|weathercoat|weather coat|ace)\b/.test(text);
  const hasInt = /\b(interior|royale|tractor|calista|pure elegance|ever wash|ever clear|ever stay)\b/.test(text);
  if (hasExt && !hasInt) return "exterior";
  if (hasInt && !hasExt) return "interior";
  return "both";
}

function readMap() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function normalizeColorantInput(rates = {}) {
  const num = (v) => Math.max(0, Math.round((Number(v) || 0) * 100) / 100);
  return { light: num(rates.light), medium: num(rates.medium), dark: num(rates.dark) };
}

export function getShopColorantRates(vendorId) {
  const map = readMap();
  const entry = (vendorId && map[String(vendorId)]) || map.default || null;
  if (!entry) return null;
  const norm = normalizeColorantInput(entry);
  return norm.light || norm.medium || norm.dark ? norm : null;
}

export function resolveColorantRates(product) {
  const fromProduct = product?.paint?.shadeRates;
  if (fromProduct && (fromProduct.light || fromProduct.medium || fromProduct.dark)) {
    return fromProduct;
  }
  return getShopColorantRates(product?.vendorId);
}

export function saveShopColorantRates(vendorId, rates) {
  const norm = normalizeColorantInput(rates);
  const map = readMap();
  const key = vendorId ? String(vendorId) : "default";
  map[key] = norm;
  map.default = norm;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { vendorId: key, rates: norm } }));
  } catch {
    // ignore storage errors
  }
  return norm;
}

export const COLORANT_EVENT = EVENT_NAME;
