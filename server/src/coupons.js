// Coupon rules for the admin API. Only coupons saved in the database exist.
const DAY = /^\d{4}-\d{2}-\d{2}$/;

// Today in India, as YYYY-MM-DD
const indiaToday = (now = Date.now()) => new Date(now + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

const isRealDay = (day) => DAY.test(day) && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;

const autoTitle = (c) => `Flat ₹${Number(c.discountAmount)} OFF`;
const autoDesc = (c) => (Number(c.minOrder) > 0 ? `Valid on orders above ₹${Number(c.minOrder)}` : "Valid on every order");

// What the admin sent, ready to save: { value } or { error }. `current` is the saved coupon when editing.
function readCoupon(body = {}, current = null) {
  const value = {};
  const text = (v) => String(v ?? "").trim();

  if (body.code !== undefined || !current) {
    value.code = text(body.code).toUpperCase();
    if (!value.code) return { error: "Coupon code is required." };
  }
  if (body.discountAmount !== undefined || !current) {
    value.discountAmount = text(body.discountAmount) === "" ? NaN : Number(body.discountAmount);
    if (!(value.discountAmount > 0) || !Number.isFinite(value.discountAmount)) return { error: "Enter a discount of more than ₹0." };
  }
  if (body.minOrder !== undefined || !current) {
    // 0 means no minimum
    value.minOrder = body.minOrder === undefined ? 1000 : text(body.minOrder) === "" ? NaN : Number(body.minOrder);
    if (!(value.minOrder >= 0) || !Number.isFinite(value.minOrder)) return { error: "Enter the minimum order amount. Use 0 for no minimum." };
  }
  if (body.expiryDate !== undefined || !current) {
    // Empty means the coupon has no end date
    value.expiryDate = text(body.expiryDate) || null;
    if (value.expiryDate && !isRealDay(value.expiryDate)) return { error: "Enter a valid expiry date." };
    if (value.expiryDate && value.expiryDate < indiaToday()) return { error: "The expiry date is in the past. Choose today or a later date." };
  }
  if (body.isActive !== undefined || !current) value.isActive = body.isActive === undefined ? true : Boolean(body.isActive);

  const expiry = value.expiryDate !== undefined ? value.expiryDate : current.expiryDate;
  if (value.isActive && expiry && expiry < indiaToday()) return { error: `This coupon ended on ${expiry}. Edit it and choose a new expiry date first.` };

  // Customers see these two lines. The automatic ones follow the amounts; the admin's own wording stays.
  if (body.title !== undefined) value.title = text(body.title);
  if (body.desc !== undefined) value.desc = text(body.desc);
  const after = { ...current, ...value };
  if (!after.title || (current && after.title === autoTitle(current))) value.title = autoTitle(after);
  if (!after.desc || (current && after.desc === autoDesc(current))) value.desc = autoDesc(after);
  return { value };
}

module.exports = { indiaToday, readCoupon };
