// Minimum TMT order per shop (docs/rules.md 6.7). The server enforces the same rule in server/src/marts.js.

export const findMart = (marts, slug) => (marts || []).find((m) => m.slug === slug) || null;

// Whole kg still missing at this weight; 0 when it is enough or the mart is switched off
export const missingKg = (kg, mart) => (mart?.isActive && kg < mart.minQty ? Math.ceil(mart.minQty - kg) : 0);

// Shops whose TMT in this cart is below the minimum. tmtVendors comes from priceCartItems.
// Loose material (sand, gitti) has its own minimum per product and never counts here.
export const tmtShortfalls = (tmtVendors, mart) =>
  tmtVendors.filter((v) => !v.loose).map((v) => ({ vendorId: v.vendorId, vendorName: v.vendorName, kg: v.kg, addKg: missingKg(v.kg, mart) })).filter((v) => v.addKg > 0);
