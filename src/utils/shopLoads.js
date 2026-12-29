// The cart as it travels: every shop sends its own vehicle and collects its own cash (docs/rules.md). Display only.
import { formatQty } from "./steelPricing.js";
import { rupees } from "./priceDisplay.js";

/** How a delivery that is charged by weight or volume was worked out, and what would make it cheaper ("" when nothing would) */
function deliveryNote({ loose, kg, charge, next }) {
  const unit = loose ? "CFT" : "KG";
  const what = loose ? "sand and gitti" : "TMT";
  return {
    key: loose ? "loose" : "tmt",
    free: charge === 0,
    text: `${charge === 0 ? `Free ${what} delivery` : `${loose ? "Sand and gitti" : what} delivery ₹${rupees(charge)}`} for ${formatQty(unit, kg)}`,
    next: next ? `Add ${formatQty(unit, next.addKg)} more ${next.charge === 0 ? "for free delivery" : `to bring it down to ₹${rupees(next.charge)}`}` : "",
  };
}

/**
 * One load per shop: [{ vendorId, shop, items, goods, delivery, off, total, notes }], in the order they came into the cart.
 * off: what the coupon and the wallet take from this shop's part; total: the cash it collects.
 * delivery: from cartDelivery(); orders: orderTotals(delivery.shops, …).orders, one for each of delivery.shops.
 */
export function shopLoads({ items, tmtVendors, delivery, orders }) {
  return delivery.shops.map((shop, i) => {
    const mine = items.filter((item) => item.vendorId === shop.vendorId);
    const name = String(mine.find((item) => item.vendorName)?.vendorName || "").trim();
    return {
      vendorId: shop.vendorId || "",
      shop: name === "District Vendor" ? "" : name, // what a line without a shop's name is given
      items: mine,
      goods: shop.goods,
      delivery: shop.delivery,
      off: (orders[i].discount || 0) + (orders[i].wallet || 0),
      total: orders[i].total,
      notes: tmtVendors.filter((v) => v.vendorId === shop.vendorId).map(deliveryNote),
    };
  });
}

/** Said once above the loads; "" when one shop brings everything */
export const loadsText = (count) => (count > 1 ? `${count} shops deliver this, each with its own vehicle. You pay each one for its part.` : "");
