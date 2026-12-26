// The vendor's "Edit listing" form sends only what the vendor changed. The form can be hours old,
// so sending its stock along with a new price would undo the sales made since it was opened.

// Bulk packs and rates by size, in the shape the server stores
function packSettings(p) {
  const unitMrp = Number(p.mrp) || Math.round((Number(p.price) || 0) * 1.2);
  const notNegative = (v) => Math.max(0, Number(v) || 0);
  const packs = (Array.isArray(p.customPacks) ? p.customPacks : [])
    .filter((pk) => Number(pk.qty) > 1)
    .map((pk) => {
      const qty = Number(pk.qty);
      return {
        label: String(pk.label || "").trim() || `${p.unit || "Unit"}, Pack of ${qty}`,
        qty,
        price: notNegative(pk.price),
        mrp: Math.round(unitMrp * qty),
        stock: notNegative(pk.stock),
      };
    });
  const bulkEnabled = Boolean(p.bulkEnabled && packs.length > 0);
  const mmPricingEnabled = Boolean(p.mmPricingEnabled);
  return { bulkEnabled, mmPricingEnabled, mmRates: mmPricingEnabled ? p.mmRates : null, packs: bulkEnabled ? packs : [] };
}

// opened: the form as it was opened; edited: as it is now. Returns { changes } or { error } to show.
export function listingChanges(opened, edited) {
  if (!(Number(edited.price) > 0)) return { error: "Enter a price above 0." };
  const stock = String(edited.stockQty ?? "").trim();
  if (stock === "" || !Number.isInteger(Number(stock)) || Number(stock) < 0) return { error: "Enter your stock as a whole number. Use 0 if you have none." };
  const changes = {};
  for (const key of ["price", "mrp", "stockQty"]) {
    if (Number(edited[key]) !== Number(opened[key])) changes[key] = Number(edited[key]);
  }
  const packs = packSettings(edited);
  if (JSON.stringify(packs) !== JSON.stringify(packSettings(opened))) changes.customPacks = packs;
  return { changes };
}
