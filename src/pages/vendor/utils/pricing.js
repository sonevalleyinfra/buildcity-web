// MRP ⇄ discount % ⇄ selling price sync, shared by "Add from catalog" and "Edit listing" forms.
// Each helper takes the current { mrp, discountPct, price } and returns the next one.

export const discountFor = (mrp, price) => {
  const m = Number(mrp) || 0;
  const p = Number(price) || 0;
  return m > 0 && p > 0 && p <= m ? Math.round(((m - p) / m) * 100) : 0;
};

// A whole MRP gives a whole price; an MRP with paise keeps them, so 0% off is never above the MRP
const priceFor = (mrp, discountPct) => {
  const m = Number(mrp) || 0;
  const step = Number.isInteger(m) ? 1 : 100;
  return Math.round(m * (1 - (Number(discountPct) || 0) / 100) * step) / step;
};

export const withMrp = (offer, mrp) =>
  Number(mrp) > 0 ? { ...offer, mrp, price: priceFor(mrp, offer.discountPct) } : { ...offer, mrp };

export const withDiscount = (offer, discountPct) =>
  Number(offer.mrp) > 0 ? { ...offer, discountPct, price: priceFor(offer.mrp, discountPct) } : { ...offer, discountPct };

export const withPrice = (offer, price) => ({ ...offer, price, discountPct: discountFor(offer.mrp, price) });
